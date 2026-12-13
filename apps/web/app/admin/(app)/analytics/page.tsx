import type { Metadata } from "next";
import { getSearchFigures, getUsage } from "@/lib/admin/google";
import { adminDb, requireStaff } from "@/lib/supabase/admin";

export const metadata: Metadata = { title: "Analytics" };

const WEEKS = 12;
const WEEK = 7 * 86_400_000;
const cell = { padding: "8px 8px 8px 0", borderBottom: "1px solid var(--rule)", verticalAlign: "top" } as const;
const section = { borderTop: "1px solid var(--rule)", paddingTop: "24px", marginTop: "40px" } as const;

type Feedback = { article_id: string; helpful: boolean; articles: { slug: string; article_translations: { locale: string; title: string }[] } | null };

export default async function AnalyticsPage() {
  await requireStaff();
  const db = await adminDb();
  // Rendered per request: weeks end today.
  const now = Date.now();
  const since = new Date(now - WEEKS * WEEK).toISOString();
  const [{ data: leads }, { data: feedback }, usage, search] = await Promise.all([
    db.from("leads").select("created_at").gte("created_at", since),
    db.from("article_feedback").select("article_id, helpful, articles(slug, article_translations(locale, title))"),
    getUsage(),
    getSearchFigures(),
  ]);

  // Week 0 is the most recent seven days.
  const weeks = Array.from({ length: WEEKS }, (_, i) => ({ end: new Date(now - i * WEEK), count: 0 }));
  for (const l of leads ?? []) {
    const w = weeks[Math.floor((now - Date.parse(l.created_at)) / WEEK)];
    if (w) w.count++;
  }
  const max = Math.max(1, ...weeks.map((w) => w.count));

  const byArticle = new Map<string, { title: string; yes: number; no: number }>();
  for (const f of (feedback ?? []) as unknown as Feedback[]) {
    const t = f.articles?.article_translations;
    const row = byArticle.get(f.article_id) ?? { title: t?.find((x) => x.locale === "en")?.title ?? t?.[0]?.title ?? f.articles?.slug ?? "Deleted article", yes: 0, no: 0 };
    row[f.helpful ? "yes" : "no"]++;
    byArticle.set(f.article_id, row);
  }
  const articles = [...byArticle].map(([id, r]) => ({ id, ...r })).sort((a, b) => b.yes + b.no - (a.yes + a.no));

  return (
    <>
      <h1 className="h-xl">Analytics</h1>
      <p className="small" style={{ marginTop: "8px" }}>Enquiries and article answers come from this site&apos;s own database. Visitors and searches come from Google, refreshed about once an hour.</p>

      <section aria-labelledby="enq" style={section}>
        <h2 id="enq" className="h-sm">Enquiries and callbacks per week (last {WEEKS} weeks)</h2>
        <table style={{ width: "100%", maxWidth: "640px", borderCollapse: "collapse", marginTop: "8px" }}>
          <thead>
            <tr style={{ textAlign: "left" }}>
              <th scope="col" style={cell}>Week ending</th>
              <th scope="col" style={cell}>Enquiries</th>
            </tr>
          </thead>
          <tbody>
            {weeks.map((w) => (
              <tr key={w.end.toISOString()}>
                <td style={cell}>{w.end.toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata" })}</td>
                <td style={cell}>
                  <span style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                    <span aria-hidden style={{ display: "inline-block", height: "10px", width: `${(w.count / max) * 200}px`, background: "var(--ink)" }} />
                    {w.count}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section aria-labelledby="fb" style={section}>
        <h2 id="fb" className="h-sm">Was this article helpful?</h2>
        {articles.length === 0 ? (
          <p className="small" style={{ marginTop: "8px" }}>No answers yet.</p>
        ) : (
          <table style={{ width: "100%", borderCollapse: "collapse", marginTop: "8px" }}>
            <thead>
              <tr style={{ textAlign: "left" }}>
                <th scope="col" style={cell}>Article</th>
                <th scope="col" style={cell}>Yes</th>
                <th scope="col" style={cell}>No</th>
                <th scope="col" style={cell}>Helpful</th>
              </tr>
            </thead>
            <tbody>
              {articles.map((a) => (
                <tr key={a.id}>
                  <td style={cell}>{a.title}</td>
                  <td style={cell}>{a.yes}</td>
                  <td style={cell}>{a.no}</td>
                  <td style={cell}>{Math.round((a.yes / (a.yes + a.no)) * 100)}%</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      <section aria-labelledby="ga" style={section}>
        <h2 id="ga" className="h-sm">Visitors (Google Analytics, last 28 days)</h2>
        {"note" in usage ? (
          <p className="small" style={{ marginTop: "8px" }}>{usage.note}</p>
        ) : (
          <>
            <p style={{ marginTop: "8px" }}><strong>{count(usage.data.users)}</strong> users · <strong>{count(usage.data.views)}</strong> page views</p>
            <p className="small" style={{ margin: "4px 0 12px" }}>Counts only visitors who accepted analytics cookies, so the real numbers are higher.</p>
            <Figures caption="Most viewed pages" head={["Page", "Views"]} rows={usage.data.pages.map((p) => [p.path, p.views])} />
          </>
        )}
      </section>

      <section aria-labelledby="gsc" style={section}>
        <h2 id="gsc" className="h-sm">Google Search (Search Console)</h2>
        {"note" in search ? (
          <p className="small" style={{ marginTop: "8px" }}>{search.note}</p>
        ) : (
          <>
            <p style={{ marginTop: "8px" }}><strong>{count(search.data.clicks)}</strong> clicks · <strong>{count(search.data.impressions)}</strong> times shown</p>
            <p className="small" style={{ margin: "4px 0 12px" }}>{search.data.from} to {search.data.to}. Google&apos;s figures run a few days behind, and it leaves out rare searches.</p>
            <Figures caption="Top searches" head={["Search", "Clicks", "Times shown"]} rows={search.data.queries.map((q) => [q.query, q.clicks, q.impressions])} />
          </>
        )}
      </section>
    </>
  );
}

const count = (n: number) => n.toLocaleString("en-IN");

function Figures({ caption, head, rows }: { caption: string; head: string[]; rows: (string | number)[][] }) {
  if (rows.length === 0) return <p className="small">{caption}: nothing recorded in this period.</p>;
  return (
    <table style={{ width: "100%", maxWidth: "640px", borderCollapse: "collapse" }}>
      <caption className="small" style={{ textAlign: "left" }}>{caption}</caption>
      <thead>
        <tr style={{ textAlign: "left" }}>
          {head.map((h) => <th key={h} scope="col" style={cell}>{h}</th>)}
        </tr>
      </thead>
      <tbody>
        {rows.map((r) => (
          <tr key={r[0]}>
            {r.map((v, i) => <td key={i} style={{ ...cell, overflowWrap: "anywhere" }}>{typeof v === "number" ? count(v) : v}</td>)}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
