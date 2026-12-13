import type { Metadata } from "next";
import { adminDb, requireStaff } from "@/lib/supabase/admin";
import { when } from "../sources/fields";

export const metadata: Metadata = { title: "Broken links" };

const cell = { padding: "10px 8px 10px 0", verticalAlign: "top" } as const;

export default async function LinksPage() {
  await requireStaff();
  const db = await adminDb();
  const [{ data, error }, { data: scan }] = await Promise.all([
    db.from("link_scan_results").select("url, found_on, status_code, error, checked_at").order("url").order("found_on"),
    db.from("job_runs").select("started_at, status, detail").eq("job", "links").order("started_at", { ascending: false }).limit(1).maybeSingle(),
  ]);
  const links = new Map<string, NonNullable<typeof data>>();
  for (const r of data ?? []) links.set(r.url, [...(links.get(r.url) ?? []), r]);
  const detail = (scan?.detail ?? {}) as { pages?: number; links?: number; refused?: number; robots?: number; error?: string };

  return (
    <>
      <h1 className="h-xl">Broken links</h1>
      <p className="small" style={{ margin: "8px 0 20px" }}>
        Links on the public pages that lead nowhere. Fix the link on the page it was found on; it leaves this list after the next scan. Up to ten pages are shown for each link.
      </p>
      <p style={{ marginBottom: "20px" }}>
        {!scan && "No scan has run yet."}
        {scan?.status === "running" && `A scan started ${when(scan.started_at)} and has not finished.`}
        {scan?.status === "failed" && <strong>The last scan, {when(scan.started_at)}, failed: {detail.error ?? "no reason recorded"}. The list below is from the scan before it.</strong>}
        {scan?.status === "succeeded" &&
          `Last scan ${when(scan.started_at)}: ${detail.links} links on ${detail.pages} pages. ${(detail.refused ?? 0) + (detail.robots ?? 0)} could not be judged because the other site refuses automated checks.`}
      </p>

      {error && <p role="alert" className="small">Could not load the results.</p>}
      {!error && links.size === 0 && scan?.status === "succeeded" && <p className="lede">No broken links.</p>}
      {links.size > 0 && (
        <div style={{ overflowX: "auto" }}>
          <table style={{ width: "100%", borderCollapse: "collapse" }}>
            <thead>
              <tr style={{ textAlign: "left", borderBottom: "1px solid var(--rule)" }}>
                <th scope="col" style={cell}>Link</th>
                <th scope="col" style={cell}>Problem</th>
                <th scope="col" style={cell}>Found on</th>
                <th scope="col" style={cell}>Last check</th>
              </tr>
            </thead>
            <tbody>
              {[...links].map(([url, rows]) => {
                const first = rows[0]!;
                return (
                  <tr key={url} style={{ borderBottom: "1px solid var(--rule)" }}>
                    <td style={{ ...cell, overflowWrap: "anywhere", minWidth: "160px" }}>
                      {/^https?:\/\/./.test(url) ? <a href={url} target="_blank" rel="noopener noreferrer">{url}<span className="sr-only"> (opens in a new tab)</span></a> : url || "(empty)"}
                    </td>
                    <td style={cell}>{first.status_code ? `Answered ${first.status_code}` : first.error}</td>
                    <td style={{ ...cell, overflowWrap: "anywhere" }}>
                      <ul style={{ margin: 0, padding: 0, listStyle: "none" }}>
                        {rows.map((r) => (
                          <li key={r.found_on}><a href={r.found_on} target="_blank">{r.found_on}<span className="sr-only"> (opens in a new tab)</span></a></li>
                        ))}
                      </ul>
                    </td>
                    <td style={cell}>{when(first.checked_at)}</td>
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
