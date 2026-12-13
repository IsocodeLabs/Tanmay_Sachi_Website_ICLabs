import type { Metadata } from "next";
import Link from "next/link";
import { adminDb, requireStaff } from "@/lib/supabase/admin";
import { HEALTH, RUN_STATUS, when } from "./fields";

export const metadata: Metadata = { title: "Scheme sources" };

type Row = {
  id: string;
  name: string;
  health_status: string;
  last_success_at: string | null;
  is_enabled: boolean;
  source_runs: { started_at: string; status: string; error: string | null }[];
};
const cell = { padding: "10px 8px 10px 0", verticalAlign: "top" } as const;

export default async function SourcesPage({ searchParams }: { searchParams: Promise<{ saved?: string }> }) {
  const staff = await requireStaff();
  const isAdmin = staff.role === "administrator";
  const { saved } = await searchParams;
  const db = await adminDb();
  const [{ data, error }, { data: flag }] = await Promise.all([
    db
      .from("sources")
      .select("id, name, health_status, last_success_at, is_enabled, source_runs(started_at, status, error)")
      .order("name")
      .order("started_at", { referencedTable: "source_runs", ascending: false })
      .limit(1, { referencedTable: "source_runs" })
      .returns<Row[]>(),
    db.from("feature_flags").select("enabled").eq("key", "live_ingestion").maybeSingle(),
  ]);
  const rows = data ?? [];

  return (
    <>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: "16px", flexWrap: "wrap" }}>
        <h1 className="h-xl">Scheme sources</h1>
        {isAdmin && <Link className="btn" href="/admin/sources/new">New source</Link>}
      </div>
      <p className="small" style={{ margin: "8px 0 20px" }}>
        The government sources the scheme engine reads. Nothing it finds is published: changes wait in the <Link href="/admin/schemes/review">review queue</Link>.
        {!isAdmin && " Only administrators can add or change a source."}
      </p>
      {saved && <p className="small" role="status">Saved.</p>}
      {!flag?.enabled && (
        <p style={{ marginBottom: "16px" }}>
          <strong>Nightly ingestion is switched off</strong>, so no source is read. An administrator turns it on under Settings.
        </p>
      )}

      {error && <p role="alert" className="small">Could not load the sources.</p>}
      {rows.length === 0 && !error && <p className="lede">No sources yet.</p>}
      {rows.length > 0 && (
        <div style={{ overflowX: "auto" }}>
          <table style={{ width: "100%", borderCollapse: "collapse" }}>
            <thead>
              <tr style={{ textAlign: "left", borderBottom: "1px solid var(--rule)" }}>
                <th scope="col" style={cell}>Source</th>
                <th scope="col" style={cell}>Health</th>
                <th scope="col" style={cell}>Last success</th>
                <th scope="col" style={cell}>Last run</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((s) => {
                const run = s.source_runs[0];
                const bad = s.is_enabled && (s.health_status === "failing" || s.health_status === "degraded");
                return (
                  <tr key={s.id} style={{ borderBottom: "1px solid var(--rule)" }}>
                    <td style={cell}><Link href={`/admin/sources/${s.id}`}>{s.name}</Link></td>
                    <td style={{ ...cell, color: bad ? "var(--coral-ink)" : undefined, fontWeight: bad ? 600 : undefined }}>
                      {s.is_enabled ? HEALTH[s.health_status] ?? s.health_status : "Switched off"}
                    </td>
                    <td style={cell}>{when(s.last_success_at)}</td>
                    <td style={cell}>
                      {run ? `${RUN_STATUS[run.status] ?? run.status}, ${when(run.started_at)}` : "None yet"}
                      {run?.error && <span className="small" style={{ display: "block", overflowWrap: "anywhere" }}>{run.error}</span>}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
