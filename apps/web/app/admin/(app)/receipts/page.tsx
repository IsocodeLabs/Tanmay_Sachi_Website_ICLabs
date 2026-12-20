import type { Metadata } from "next";
import Link from "next/link";
import { Button } from "@/components/ui/primitives";
import { formatDate } from "@/lib/format/date";
import { formatPaise } from "@/lib/format/money";
import { financialYear, MODE_LABEL, TYPE_LABEL, type Receipt } from "@/lib/receipts";
import { adminDb, requireStaff } from "@/lib/supabase/admin";
import { issueReceipt, saveFiling } from "./actions";
import { RECEIPT_COLUMNS } from "./data";

export const metadata: Metadata = { title: "Receipts" };

type Unreceipted = {
  id: string;
  amount_paise: number;
  refunded_amount_paise: number;
  received_at: string;
  offline_flag: boolean;
  audit_note: string | null;
  donation_intents: { name: string; email: string; address: string | null } | null;
};

const cell = { padding: "8px 8px 8px 0", borderBottom: "1px solid var(--rule)", verticalAlign: "top" } as const;

export default async function ReceiptsPage({ searchParams }: { searchParams: Promise<{ fy?: string; error?: string; saved?: string }> }) {
  await requireStaff("administrator");
  const params = await searchParams;
  const fy = /^\d{4}-\d{2}$/.test(params.fy ?? "") ? params.fy! : financialYear();
  const db = await adminDb();
  const [{ data: receipts }, { data: years }, { data: filing }, { data: donations }, { data: live }] = await Promise.all([
    db.from("receipts").select(RECEIPT_COLUMNS).eq("financial_year", fy).order("serial", { ascending: false }).returns<Receipt[]>(),
    db.from("receipts").select("financial_year"),
    db.from("form_10bd_filings").select("acknowledgement_number, filed_on").eq("financial_year", fy).maybeSingle(),
    // shortcut: only the latest 500 gifts are offered for a receipt; page this when there are more.
    db
      .from("donations")
      .select("id, amount_paise, refunded_amount_paise, received_at, offline_flag, audit_note, donation_intents(name, email, address)")
      .in("payment_status", ["captured", "offline"])
      .order("received_at", { ascending: false })
      .limit(500)
      .returns<Unreceipted[]>(),
    db.from("receipts").select("donation_id").is("voided_at", null),
  ]);
  const receipted = new Set((live ?? []).map((r) => r.donation_id));
  const pending = (donations ?? []).filter((d) => !receipted.has(d.id) && d.amount_paise > d.refunded_amount_paise);
  const fys = [...new Set([financialYear(), fy, ...(years ?? []).map((y) => y.financial_year as string)])].sort().reverse();

  return (
    <>
      <h1 className="h-xl">Receipts</h1>
      <p className="small" style={{ margin: "8px 0 20px" }}>
        80G receipts, numbered without gaps per financial year (April to March). A receipt is never deleted: void it with a reason and its number stays used. The details printed on receipts are set on the <Link href="/admin/organisation">Organisation record</Link>.
      </p>
      {params.saved && <p className="small" role="status">Saved.</p>}
      {params.error && <p className="small" role="alert" style={{ color: "var(--coral-ink)" }}>{params.error}</p>}

      <form style={{ display: "flex", gap: "12px", alignItems: "flex-end", flexWrap: "wrap", marginBottom: "16px" }}>
        <div className="field" style={{ marginBottom: 0 }}>
          <label htmlFor="fy">Financial year</label>
          <select id="fy" name="fy" defaultValue={fy}>
            {fys.map((y) => <option key={y} value={y}>{y}</option>)}
          </select>
        </div>
        <Button type="submit" ghost sm>Show</Button>
        <a className="btn ghost sm" href={`/admin/receipts/10bd?fy=${fy}`}>Form 10BD (CSV) for {fy}</a>
      </form>

      {(receipts ?? []).length === 0 ? (
        <p className="lede">No receipts in {fy}.</p>
      ) : (
        <table style={{ width: "100%", borderCollapse: "collapse" }}>
          <thead>
            <tr style={{ textAlign: "left" }}>
              <th scope="col" style={cell}>Number</th>
              <th scope="col" style={cell}>Received</th>
              <th scope="col" style={cell}>Donor</th>
              <th scope="col" style={cell}>Amount</th>
              <th scope="col" style={cell}>Status</th>
            </tr>
          </thead>
          <tbody>
            {(receipts ?? []).map((r) => (
              <tr key={r.id}>
                <td style={cell}><Link href={`/admin/receipts/${r.id}`}>{r.receipt_number}</Link></td>
                <td style={cell}>{formatDate(r.received_at)}</td>
                <td style={cell}>{r.donor_name}</td>
                <td style={cell}>{formatPaise(r.amount_paise)}</td>
                <td style={cell}>{r.voided_at ? <>Void<div className="small">{r.void_reason}</div></> : "Issued"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      <section aria-labelledby="filing" style={{ border: "1px solid var(--rule)", padding: "20px", margin: "32px 0", maxWidth: "760px" }}>
        <h2 id="filing" className="h-sm">Form 10BD filing for {fy}</h2>
        <p className="small" style={{ margin: "8px 0 12px" }}>
          After filing Form 10BD on the income-tax portal, enter its acknowledgement number here to produce the Form 10BE certificates for donors.
        </p>
        <form action={saveFiling} style={{ display: "flex", gap: "12px", flexWrap: "wrap", alignItems: "flex-end" }}>
          <input type="hidden" name="financial_year" value={fy} />
          <div className="field" style={{ flex: "2 1 240px", marginBottom: 0 }}>
            <label htmlFor="ack">Acknowledgement number</label>
            <input id="ack" name="acknowledgement_number" defaultValue={filing?.acknowledgement_number ?? ""} required maxLength={100} />
          </div>
          <div className="field" style={{ flex: "1 1 160px", marginBottom: 0 }}>
            <label htmlFor="filed_on">Filed on</label>
            <input id="filed_on" name="filed_on" type="date" defaultValue={filing?.filed_on ?? ""} required />
          </div>
          <Button type="submit" sm>Save</Button>
          {filing && <Link className="btn ghost sm" href={`/admin/receipts/10be?fy=${fy}`}>Form 10BE certificates</Link>}
        </form>
      </section>

      <section aria-labelledby="pending">
        <h2 id="pending" className="h-sm">Gifts without a receipt</h2>
        {pending.length === 0 ? (
          <p className="small" style={{ marginTop: "8px" }}>Every recorded gift has a receipt.</p>
        ) : (
          pending.map((d) => (
            <form key={d.id} action={issueReceipt.bind(null, d.id)} style={{ display: "flex", gap: "12px", flexWrap: "wrap", alignItems: "flex-end", padding: "12px 0", borderBottom: "1px solid var(--rule)" }}>
              <div style={{ flex: "1 1 160px" }}>
                <strong>{formatPaise(d.amount_paise - d.refunded_amount_paise)}</strong>
                <div className="small">{formatDate(d.received_at)} · {d.offline_flag ? `Offline: ${d.audit_note ?? ""}` : "Razorpay"}</div>
              </div>
              {[
                ["donor_name", "Donor name", d.donation_intents?.name],
                ["donor_address", "Donor address", d.donation_intents?.address],
                ["donor_email", "Donor email", d.donation_intents?.email],
              ].map(([n, label, value]) => (
                <div key={n} className="field" style={{ flex: "1 1 180px", marginBottom: 0 }}>
                  <label htmlFor={`${n}-${d.id}`}>{label}</label>
                  <input id={`${n}-${d.id}`} name={n!} type={n === "donor_email" ? "email" : "text"} defaultValue={value ?? ""} required={n === "donor_name"} />
                </div>
              ))}
              <div className="field" style={{ flex: "1 1 160px", marginBottom: 0 }}>
                <label htmlFor={`mode-${d.id}`}>Mode</label>
                <select id={`mode-${d.id}`} name="mode" defaultValue={d.offline_flag ? "" : "electronic"} required>
                  <option value="" disabled>Choose</option>
                  {Object.entries(MODE_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                </select>
              </div>
              <div className="field" style={{ flex: "1 1 140px", marginBottom: 0 }}>
                <label htmlFor={`type-${d.id}`}>Donation type</label>
                <select id={`type-${d.id}`} name="donation_type" defaultValue="others">
                  {Object.entries(TYPE_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                </select>
              </div>
              <Button type="submit" sm>Issue receipt</Button>
            </form>
          ))
        )}
      </section>
    </>
  );
}
