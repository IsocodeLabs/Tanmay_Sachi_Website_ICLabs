import type { Metadata } from "next";
import Link from "next/link";
import { Badge } from "@/components/ui/primitives";
import { adminDb, requireStaff } from "@/lib/supabase/admin";
import { STATUS_BADGE, STATUS_LABEL } from "./fields";

export const metadata: Metadata = { title: "Schemes" };

type Row = {
  id: string;
  slug: string;
  title: string;
  status: keyof typeof STATUS_LABEL;
  state: string;
  category: string | null;
  verified_at: string | null;
  is_published: boolean;
};

const DAY = 86_400_000;

/** Commitment 4: age is derived from the verified date; reminder at 75 days, stale at 90. */
function age(verifiedAt: string | null, now: number) {
  if (!verifiedAt) return { days: null, label: "Never verified", flag: "stale" as const };
  const days = Math.floor((now - Date.parse(verifiedAt)) / DAY);
  if (days >= 90) return { days, label: `${days} days: stale`, flag: "stale" as const };
  if (days >= 75) return { days, label: `${days} days: check soon`, flag: "due" as const };
  return { days, label: `${days} days`, flag: null };
}

export default async function SchemesPage({ searchParams }: { searchParams: Promise<{ state?: string; category?: string; stale?: string; imported?: string }> }) {
  await requireStaff();
  const sp = await searchParams;
  const db = await adminDb();
  let query = db.from("schemes").select("id, slug, title, status, state, category, verified_at, is_published").order("title");
  if (sp.state) query = query.eq("state", sp.state);
  if (sp.category) query = query.eq("category", sp.category);
  const [{ data, error }, { data: all }, { count: openSignals }] = await Promise.all([
    query.returns<Row[]>(),
    db.from("schemes").select("state, category"),
    db.from("change_signals").select("id", { count: "exact", head: true }).eq("status", "open"),
  ]);

  // Rendered per request, so the age is current. eslint's purity rule does not apply to server components.
  const now = Date.now();
  const rows = (data ?? []).map((s) => ({ ...s, age: age(s.verified_at, now) })).filter((s) => !sp.stale || s.age.flag);
  const states = [...new Set((all ?? []).map((r) => r.state))].sort();
  const categories = [...new Set((all ?? []).map((r) => r.category).filter(Boolean) as string[])].sort();

  return (
    <>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: "16px", flexWrap: "wrap" }}>
        <h1 className="h-xl">Schemes</h1>
        <span style={{ display: "flex", gap: "12px", flexWrap: "wrap" }}>
          <Link className="btn ghost" href="/admin/schemes/review">Review queue ({openSignals ?? 0})</Link>
          <Link className="btn ghost" href="/admin/schemes/import">Import</Link>
          <Link className="btn" href="/admin/schemes/new">New scheme</Link>
        </span>
      </div>
      {sp.imported && <p className="small" role="status" style={{ marginTop: "12px" }}>{sp.imported} imported as drafts.</p>}

      <form method="get" style={{ display: "flex", gap: "12px", alignItems: "flex-end", flexWrap: "wrap", margin: "24px 0" }}>
        <div className="field" style={{ marginBottom: 0 }}>
          <label htmlFor="f-state">State</label>
          <select id="f-state" name="state" defaultValue={sp.state ?? ""}>
            <option value="">All</option>
            {states.map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
        </div>
        <div className="field" style={{ marginBottom: 0 }}>
          <label htmlFor="f-category">Category</label>
          <select id="f-category" name="category" defaultValue={sp.category ?? ""}>
            <option value="">All</option>
            {categories.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
        </div>
        <label style={{ display: "flex", gap: "8px", alignItems: "center", paddingBottom: "10px" }}>
          <input type="checkbox" name="stale" value="1" defaultChecked={Boolean(sp.stale)} style={{ width: "auto" }} />
          Due or stale only
        </label>
        <button className="btn sm" type="submit">Filter</button>
      </form>

      {error && <p role="alert" className="small">Could not load schemes.</p>}
      {rows.length === 0 && !error && <p className="lede">No schemes{sp.state || sp.category || sp.stale ? " match these filters" : " yet"}.</p>}
      {rows.length > 0 && (
        <table style={{ width: "100%", borderCollapse: "collapse" }}>
          <thead>
            <tr style={{ textAlign: "left", borderBottom: "1px solid var(--rule)" }}>
              <th scope="col" style={{ padding: "8px 8px 8px 0" }}>Name</th>
              <th scope="col" style={{ padding: "8px" }}>Status</th>
              <th scope="col" style={{ padding: "8px" }}>State</th>
              <th scope="col" style={{ padding: "8px" }}>Since verified</th>
              <th scope="col" style={{ padding: "8px" }}>Site</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((s) => (
              <tr key={s.id} style={{ borderBottom: "1px solid var(--rule)" }}>
                <td style={{ padding: "10px 8px 10px 0" }}><Link href={`/admin/schemes/${s.id}`}>{s.title}</Link></td>
                <td style={{ padding: "10px 8px" }}><Badge variant={STATUS_BADGE[s.status]}>{STATUS_LABEL[s.status]}</Badge></td>
                <td style={{ padding: "10px 8px" }}>{s.state}</td>
                <td style={{ padding: "10px 8px", color: s.age.flag === "stale" ? "var(--coral-ink)" : undefined, fontWeight: s.age.flag ? 600 : undefined }}>{s.age.label}</td>
                <td style={{ padding: "10px 8px" }}>{s.is_published ? "Published" : "Draft"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </>
  );
}
