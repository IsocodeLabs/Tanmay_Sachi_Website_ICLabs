import type { Metadata } from "next";
import { Button } from "@/components/ui/primitives";
import { allRows } from "@/lib/all-rows";
import { formatPaise } from "@/lib/format/money";
import { ENQUIRY_TYPES } from "@/lib/forms/client";
import { adminDb, requireStaff } from "@/lib/supabase/admin";
import { deleteSubscriber, type ListKind } from "./actions";

export const metadata: Metadata = { title: "Subscribers" };

type Sub = { id: string; address: string; created_at: string; confirmed?: boolean; detail: string };

// Addresses are partly hidden on screen; the full address is only needed to send, which the background service does.
const mask = (a: string) => (a.includes("@") ? a.replace(/^(.).*(@.*)$/, "$1•••$2") : a.replace(/.(?=.{3})/g, "•"));
const cell = { padding: "8px 8px 8px 0", borderBottom: "1px solid var(--rule)", verticalAlign: "top" } as const;

export default async function SubscribersPage({ searchParams }: { searchParams: Promise<{ error?: string; deleted?: string; segment?: string }> }) {
  await requireStaff("administrator");
  const { error, deleted, ...rest } = await searchParams;
  const segment = ENQUIRY_TYPES.find(([v]) => v === rest.segment)?.[0];
  const db = await adminDb();
  const [news, alerts, gifts] = await Promise.all([
    allRows((from, to) => {
      const newsletter = db.from("newsletter_subscribers").select("id, email, locale, segment, confirmed_at, unsubscribed_at, created_at");
      return (segment ? newsletter.eq("segment", segment) : newsletter).order("created_at", { ascending: false }).order("id").range(from, to);
    }),
    allRows((from, to) => db.from("alert_subscriptions").select("id, channel, address, states, categories, double_opt_in_confirmed, unsubscribed_at, created_at").order("created_at", { ascending: false }).order("id").range(from, to)),
    // Only those with no recorded gift: the Foundation must keep the rest, and the database refuses to delete them.
    allRows((from, to) => db.from("donation_intents").select("id, name, email, amount_paise, created_at, donations()").is("donations", null).order("created_at", { ascending: false }).order("id").range(from, to)),
  ]);
  const segmentLabel = Object.fromEntries(ENQUIRY_TYPES) as Record<string, string>;
  const lists: Array<[string, ListKind, Sub[]]> = [
    ["Newsletter", "newsletter", news.data.map((n) => ({ id: n.id, address: n.email, created_at: n.created_at, confirmed: Boolean(n.confirmed_at) && !n.unsubscribed_at, detail: [n.locale, ...(n.segment ? [segmentLabel[n.segment]] : [])].join(", ") }))],
    ["Scheme alerts", "alerts", alerts.data.map((a) => ({ id: a.id, address: a.address, created_at: a.created_at, confirmed: a.double_opt_in_confirmed && !a.unsubscribed_at, detail: [a.channel, ...(a.states ?? []), ...(a.categories ?? [])].join(", ") }))],
    ["Gifts started but not paid", "gifts", gifts.data.map((g) => ({ id: g.id, address: g.email, created_at: g.created_at, detail: `${g.name}, ${formatPaise(g.amount_paise)}` }))],
  ];

  return (
    <>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: "16px", flexWrap: "wrap" }}>
        <h1 className="h-xl">Subscribers</h1>
        {/* A plain link: a file download, not a page. */}
        <a className="btn ghost sm" href={`/admin/subscribers/export${segment ? `?segment=${segment}` : ""}`}>Export CSV</a>
      </div>
      <p className="small" style={{ margin: "8px 0 20px" }}>Visible to administrators only. Addresses are masked here and shown in full only in the export, so keep that file safe. Delete a person here when they ask (DPDP Act, TDD §12).</p>
      {deleted && <p className="small" role="status">Deleted.</p>}
      {error && <p className="small" role="alert" style={{ color: "var(--coral-ink)" }}>{error}</p>}
      {(news.error || alerts.error || gifts.error) && <p className="small" role="alert" style={{ color: "var(--coral-ink)" }}>These lists are not complete: some could not be read. Reload the page to try again.</p>}
      <form style={{ display: "flex", gap: "12px", alignItems: "flex-end", flexWrap: "wrap" }}>
        <div className="field" style={{ margin: 0 }}>
          <label htmlFor="segment">Newsletter segment</label>
          <select id="segment" name="segment" defaultValue={segment ?? ""}>
            <option value="">Everyone, scheme alerts and unpaid gifts</option>
            {ENQUIRY_TYPES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
        </div>
        <Button type="submit" ghost>Filter</Button>
      </form>
      {lists.filter(([, kind]) => !segment || kind === "newsletter").map(([title, kind, rows]) => (
        <section key={kind} aria-labelledby={kind} style={{ marginTop: "28px", position: "relative", overflowX: "auto" }}>
          <h2 id={kind} className="h-sm">{title} ({kind === "gifts" ? rows.length : `${rows.filter((r) => r.confirmed).length} confirmed of ${rows.length}`})</h2>
          {rows.length === 0 ? (
            <p className="small">Nobody yet.</p>
          ) : (
            <table style={{ width: "100%", borderCollapse: "collapse", marginTop: "8px" }}>
              <thead>
                <tr style={{ textAlign: "left" }}>
                  <th scope="col" style={cell}>Address</th>
                  <th scope="col" style={cell}>Details</th>
                  <th scope="col" style={cell}>Since</th>
                  {kind !== "gifts" && <th scope="col" style={cell}>Confirmed</th>}
                  <th scope="col" style={cell}><span className="sr-only">Delete on request</span></th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id}>
                    <td style={cell}>{mask(r.address)}</td>
                    <td style={cell}>{r.detail}</td>
                    <td style={cell}>{new Date(r.created_at).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata" })}</td>
                    {kind !== "gifts" && <td style={cell}>{r.confirmed ? "Yes" : "No"}</td>}
                    <td style={cell}>
                      <form action={deleteSubscriber.bind(null, kind, r.id)} style={{ display: "flex", gap: "8px", alignItems: "center" }}>
                        <label className="small" style={{ display: "flex", gap: "6px", alignItems: "center" }}>
                          <input type="checkbox" name="confirm" required style={{ width: "auto" }} />
                          They asked to be deleted
                        </label>
                        <Button type="submit" ghost sm>Delete</Button>
                      </form>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
      ))}
    </>
  );
}
