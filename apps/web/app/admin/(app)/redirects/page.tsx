import type { Metadata } from "next";
import Link from "next/link";
import { Button } from "@/components/ui/primitives";
import { adminDb, requireStaff } from "@/lib/supabase/admin";
import { deleteRedirect, setRedirectActive } from "./actions";

export const metadata: Metadata = { title: "Redirects" };

const DONE: Record<string, string> = { saved: "Saved.", on: "Switched on.", off: "Switched off.", deleted: "Deleted." };

const cell = { padding: "10px 8px 10px 0", verticalAlign: "middle", overflowWrap: "anywhere" } as const;

export default async function RedirectsPage({ searchParams }: { searchParams: Promise<{ done?: string; count?: string; error?: string }> }) {
  await requireStaff("administrator");
  const sp = await searchParams;
  // shortcut: the list shows the first 1,000 (the database's page size); add a search box if the site ever has more.
  const { data, count, error } = await (await adminDb())
    .from("redirects")
    .select("id, from_path, to_path, status_code, is_active, is_external", { count: "exact" })
    .order("from_path");
  const done = sp.done === "imported" ? `${Number(sp.count) || 0} imported.` : DONE[sp.done ?? ""];

  return (
    <>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: "16px", flexWrap: "wrap" }}>
        <h1 className="h-xl">Redirects</h1>
        <span style={{ display: "flex", gap: "12px", flexWrap: "wrap" }}>
          <Link className="btn ghost" href="/admin/redirects/import">Import</Link>
          <Link className="btn" href="/admin/redirects/new">New redirect</Link>
        </span>
      </div>
      <p className="small" style={{ margin: "8px 0 20px", maxWidth: "640px" }}>
        Send visitors of an old address to a new one. A change reaches the site within a minute.
      </p>
      {done && <p className="small" role="status">{done}</p>}
      {sp.error && <p className="small" role="alert" style={{ color: "var(--coral-ink)" }}>{sp.error}</p>}
      {error && <p role="alert" className="small">Could not load redirects.</p>}
      {data?.length === 0 && <p className="lede" style={{ marginTop: "24px" }}>No redirects yet.</p>}
      {data && count !== null && count > data.length && <p className="small">Showing the first {data.length} of {count}.</p>}
      {data && data.length > 0 && (
        <table style={{ width: "100%", marginTop: "24px", borderCollapse: "collapse" }}>
          <thead>
            <tr style={{ textAlign: "left", borderBottom: "1px solid var(--rule)" }}>
              <th scope="col" style={cell}>Old address</th>
              <th scope="col" style={cell}>New address</th>
              <th scope="col" style={cell}>State</th>
              <th scope="col" style={cell}>Change</th>
            </tr>
          </thead>
          <tbody>
            {data.map((r) => (
              <tr key={r.id} style={{ borderBottom: "1px solid var(--rule)" }}>
                <td style={cell}>
                  <Link href={`/admin/redirects/${r.id}`}>{r.from_path}</Link>
                </td>
                <td style={cell}>
                  {r.to_path}
                  {r.is_external && <span className="small" style={{ display: "block" }}>Outside address</span>}
                </td>
                <td style={cell}>{r.is_active ? "On" : "Off"} · {r.status_code}</td>
                <td style={cell}>
                  <span style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
                    <form action={setRedirectActive.bind(null, r.id, !r.is_active)}>
                      <Button type="submit" ghost sm>Switch {r.is_active ? "off" : "on"}<span className="sr-only"> {r.from_path}</span></Button>
                    </form>
                    <form action={deleteRedirect.bind(null, r.id)}>
                      <Button type="submit" ghost sm>Delete<span className="sr-only"> {r.from_path}</span></Button>
                    </form>
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </>
  );
}
