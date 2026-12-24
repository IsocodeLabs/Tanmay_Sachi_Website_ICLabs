import type { Metadata } from "next";
import { RaisedPreview } from "@/components/admin/raised-preview";
import { Button } from "@/components/ui/primitives";
import { formatPaise } from "@/lib/format/money";
import { DESIGNATIONS } from "@/lib/forms/client";
import { razorpayKeys, refundArrives } from "@/lib/payments/razorpay";
import { adminDb, requireStaff } from "@/lib/supabase/admin";
import { recordDonation, recordRefund } from "./actions";

export const metadata: Metadata = { title: "Donations" };

type Donation = {
  id: string;
  amount_paise: number;
  refunded_amount_paise: number;
  refund_note: string | null;
  payment_status: string;
  offline_flag: boolean;
  razorpay_payment_id: string | null;
  received_at: string;
  audit_note: string | null;
  project_id: string | null;
  donation_intents: { designation: string } | null; // null for a gift typed in by staff
};

const cell = { padding: "8px 8px 8px 0", borderBottom: "1px solid var(--rule)", verticalAlign: "top" } as const;

export default async function DonationsPage({ searchParams }: { searchParams: Promise<{ error?: string; saved?: string }> }) {
  await requireStaff("administrator");
  const { error, saved } = await searchParams;
  const db = await adminDb();
  const [{ data: donations }, { data: projects }] = await Promise.all([
    db.from("donations").select("*, donation_intents(designation)").order("received_at", { ascending: false }).limit(500).returns<Donation[]>(),
    db.from("projects").select("id, slug, project_translations(locale, title)").order("updated_at", { ascending: false }),
  ]);
  const projectList = (projects ?? []).map((p: { id: string; slug: string; project_translations: { locale: string; title: string }[] }) => ({
    id: p.id,
    title: p.project_translations.find((t) => t.locale === "en")?.title ?? p.slug,
  }));
  // The raised figure each project shows now, so the effect of a new entry is visible before saving.
  const raised = new Map(
    await Promise.all(projectList.map(async (p) => [p.id, Number((await db.rpc("project_raised_paise", { p_project: p.id })).data ?? 0)] as const)),
  );
  const title = new Map(projectList.map((p) => [p.id, p.title]));
  const raisedById = Object.fromEntries(raised);
  const online = razorpayKeys() !== null;

  return (
    <>
      <h1 className="h-xl">Donations</h1>
      <p className="small" style={{ margin: "8px 0 20px" }}>
        Administrators only.{" "}
        {online
          ? "Online gifts and their refunds are recorded here by themselves when Razorpay reports them. Make a refund of an online gift in the Razorpay dashboard and do not enter it here, or it would count twice. Enter offline gifts, and their refunds, by hand."
          : "Online payments are not set up on this server, so nothing is recorded by itself. Enter gifts made on the Foundation's Razorpay page here with their payment ID. Make their refunds in the Razorpay dashboard, then record them here with a note."}
      </p>
      {saved && <p className="small" role="status">Saved.</p>}
      {error && <p className="small" role="alert" style={{ color: "var(--coral-ink)" }}>{error}</p>}

      <section aria-labelledby="record" style={{ border: "1px solid var(--rule)", padding: "20px", margin: "16px 0 32px", maxWidth: "760px" }}>
        <h2 id="record" className="h-sm">Record a gift</h2>
        <form action={recordDonation} style={{ display: "flex", gap: "12px", flexWrap: "wrap", alignItems: "flex-end", marginTop: "12px" }}>
          <div className="field" style={{ flex: "1 1 140px", marginBottom: 0 }}>
            <label htmlFor="amount">Amount (₹)</label>
            <input id="amount" name="amount" inputMode="decimal" required />
          </div>
          <div className="field" style={{ flex: "1 1 160px", marginBottom: 0 }}>
            <label htmlFor="received_on">Received on</label>
            <input id="received_on" name="received_on" type="date" required />
          </div>
          <div className="field" style={{ flex: "2 1 260px", marginBottom: 0 }}>
            <label htmlFor="project_id">For project</label>
            <select id="project_id" name="project_id" defaultValue="">
              <option value="">General (no project)</option>
              {projectList.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.title} (raised so far {formatPaise(raised.get(p.id) ?? 0)})
                </option>
              ))}
            </select>
          </div>
          <div className="field" style={{ flex: "1 1 200px", marginBottom: 0 }}>
            <label htmlFor="razorpay_payment_id">Razorpay payment ID</label>
            <input id="razorpay_payment_id" name="razorpay_payment_id" aria-describedby="rp-hint" />
            <div className="hint" id="rp-hint">Leave empty for an offline gift.{online && " Online gifts arrive by themselves: enter one only if it is missing, always with its payment ID, so it cannot be counted twice."}</div>
          </div>
          <div className="field" style={{ flex: "2 1 260px", marginBottom: 0 }}>
            <label htmlFor="audit_note">Audit note</label>
            <input id="audit_note" name="audit_note" aria-describedby="note-hint" />
            <div className="hint" id="note-hint">Required for offline gifts, e.g. cheque number and bank.</div>
          </div>
          <Button type="submit">Record</Button>
          <RaisedPreview raised={raisedById} amountField="amount" sign={1} />
        </form>
      </section>

      {(donations ?? []).length === 0 ? (
        <p className="lede">No donations recorded yet.</p>
      ) : (
        <table style={{ width: "100%", borderCollapse: "collapse" }}>
          <thead>
            <tr style={{ textAlign: "left" }}>
              <th scope="col" style={cell}>Received</th>
              <th scope="col" style={cell}>Amount</th>
              <th scope="col" style={cell}>Project</th>
              <th scope="col" style={cell}>How</th>
              <th scope="col" style={cell}>Refunded</th>
              <th scope="col" style={cell}><span className="sr-only">Record a refund</span></th>
            </tr>
          </thead>
          <tbody>
            {(donations ?? []).map((d) => (
              <tr key={d.id}>
                <td style={cell}>{new Date(d.received_at).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata" })}</td>
                <td style={cell}>{formatPaise(d.amount_paise)}</td>
                <td style={cell}>
                  {d.project_id ? title.get(d.project_id) : "General"}
                  {!d.project_id && d.donation_intents && <div className="small">Donor chose: {DESIGNATIONS.find(([v]) => v === d.donation_intents?.designation)?.[1]}</div>}
                </td>
                <td style={cell}>
                  {d.offline_flag ? "Offline" : "Razorpay"}
                  <div className="small">{d.audit_note ?? d.razorpay_payment_id}</div>
                </td>
                <td style={cell}>
                  {d.refunded_amount_paise > 0 ? formatPaise(d.refunded_amount_paise) : "—"}
                  {d.refund_note && <div className="small">{d.refund_note}</div>}
                </td>
                <td style={cell}>
                  {d.refunded_amount_paise < d.amount_paise && (refundArrives(d.razorpay_payment_id) ? (
                    <span className="small">Refund in Razorpay</span>
                  ) : (
                    <form action={recordRefund.bind(null, d.id)} style={{ display: "flex", gap: "6px", flexWrap: "wrap", alignItems: "center" }}>
                      <label className="sr-only" htmlFor={`r-${d.id}`}>Refund amount (₹)</label>
                      <input id={`r-${d.id}`} name="refund" placeholder="₹" inputMode="decimal" required style={{ width: "90px" }} />
                      <label className="sr-only" htmlFor={`n-${d.id}`}>Refund note</label>
                      <input id={`n-${d.id}`} name="refund_note" placeholder="Note" required style={{ width: "160px" }} />
                      <Button type="submit" ghost sm>Refund<span className="sr-only"> {formatPaise(d.amount_paise)}, {new Date(d.received_at).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata" })}</span></Button>
                      {d.project_id && <RaisedPreview raised={{ [d.project_id]: raised.get(d.project_id) ?? 0 }} amountField="refund" projectId={d.project_id} sign={-1} />}
                    </form>
                  ))}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </>
  );
}
