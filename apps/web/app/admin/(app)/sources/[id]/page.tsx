import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ContentForm } from "@/components/admin/content-form";
import { adminDb, requireStaff } from "@/lib/supabase/admin";
import { saveSource } from "../actions";
import { ADAPTERS, HEALTH, RUN_STATUS, countsText, sourceFields, when } from "../fields";

export const metadata: Metadata = { title: "Scheme source" };

const cell = { padding: "10px 8px 10px 0", verticalAlign: "top" } as const;

export default async function SourcePage({ params }: { params: Promise<{ id: string }> }) {
  const staff = await requireStaff();
  const { id } = await params;
  const db = await adminDb();
  const [{ data: source }, { data: runs, error }] = await Promise.all([
    db.from("sources").select("name, base_url, access_method, licence, crawl_policy, adapter_key, health_status, last_success_at, is_enabled").eq("id", id).maybeSingle(),
    db.from("source_runs").select("id, started_at, status, counts, error").eq("source_id", id).order("started_at", { ascending: false }).limit(20),
  ]);
  if (!source) notFound();

  return (
    <>
      <h1 className="h-xl">{source.name}</h1>
      <p style={{ margin: "8px 0 24px" }}>
        {source.is_enabled ? HEALTH[source.health_status] ?? source.health_status : "Switched off"}. Last success: {when(source.last_success_at)}.
        <span className="small" style={{ display: "block", overflowWrap: "anywhere" }}>
          Reader: {ADAPTERS.find(([k]) => k === source.adapter_key)?.[1] ?? source.adapter_key}. Reads {source.base_url}
        </span>
      </p>

      <section aria-labelledby="runs" style={{ marginBottom: "40px" }}>
        <h2 id="runs" className="h-sm">Recent runs</h2>
        {error && <p role="alert" className="small">Could not load the runs.</p>}
        {!error && !runs?.length && <p className="small" style={{ marginTop: "8px" }}>This source has not been read yet.</p>}
        {Boolean(runs?.length) && (
          <div style={{ overflowX: "auto" }}>
            <table style={{ width: "100%", borderCollapse: "collapse" }}>
              <thead>
                <tr style={{ textAlign: "left", borderBottom: "1px solid var(--rule)" }}>
                  <th scope="col" style={cell}>Started</th>
                  <th scope="col" style={cell}>Result</th>
                  <th scope="col" style={cell}>Found</th>
                  <th scope="col" style={cell}>Errors</th>
                </tr>
              </thead>
              <tbody>
                {runs!.map((r) => (
                  <tr key={r.id} style={{ borderBottom: "1px solid var(--rule)" }}>
                    <td style={cell}>{when(r.started_at)}</td>
                    <td style={cell}>{RUN_STATUS[r.status] ?? r.status}</td>
                    <td style={cell}>{countsText(r.counts)}</td>
                    <td style={{ ...cell, overflowWrap: "anywhere" }}>{r.error ?? "None"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {staff.role === "administrator" ? (
        <section aria-labelledby="edit">
          <h2 id="edit" className="h-sm" style={{ marginBottom: "16px" }}>Change this source</h2>
          <ContentForm
            action={saveSource.bind(null, id)}
            initial={{
              name: source.name,
              base_url: source.base_url,
              access_method: source.access_method,
              licence: source.licence,
              crawl_policy: source.crawl_policy ?? "",
              is_enabled: source.is_enabled ? "on" : "",
            }}
            fields={sourceFields(false)}
            translated={[]}
            submitLabel="Save source"
          />
        </section>
      ) : (
        <p className="small">Only administrators can change a source.</p>
      )}
    </>
  );
}
