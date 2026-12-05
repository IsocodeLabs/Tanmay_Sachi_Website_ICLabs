import type { Metadata } from "next";
import Link from "next/link";
import { adminDb, requireStaff } from "@/lib/supabase/admin";
import { KINDS } from "./fields";

export const metadata: Metadata = { title: "Documents" };

const cell = { padding: "10px 8px 10px 0", borderBottom: "1px solid var(--rule)" } as const;
const kindLabel = Object.fromEntries(KINDS) as Record<string, string>;

export default async function DocumentsPage() {
  await requireStaff();
  const { data, error } = await (await adminDb())
    .from("documents")
    .select("id, kind, title, period, file_path, is_published")
    .order("created_at", { ascending: false });
  return (
    <>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: "16px", flexWrap: "wrap" }}>
        <h1 className="h-xl">Documents</h1>
        <Link className="btn" href="/admin/documents/new">New document</Link>
      </div>
      {error && <p role="alert" className="small">Could not load documents.</p>}
      {data?.length === 0 && <p className="lede" style={{ marginTop: "24px" }}>No documents yet.</p>}
      {data && data.length > 0 && (
        <table style={{ width: "100%", marginTop: "24px", borderCollapse: "collapse" }}>
          <thead>
            <tr style={{ textAlign: "left" }}>
              <th scope="col" style={cell}>Document</th>
              <th scope="col" style={cell}>Kind</th>
              <th scope="col" style={cell}>Period</th>
              <th scope="col" style={cell}>File</th>
              <th scope="col" style={cell}>Public</th>
            </tr>
          </thead>
          <tbody>
            {data.map((d) => (
              <tr key={d.id}>
                <td style={cell}>
                  <Link href={`/admin/documents/${d.id}`}>{(d.title as { en?: string } | null)?.en ?? "Untitled"}</Link>
                </td>
                <td style={cell}>{kindLabel[d.kind] ?? d.kind}</td>
                <td style={cell}>{d.period ?? "—"}</td>
                <td style={cell}>{d.file_path ? "PDF" : "None"}</td>
                <td style={cell}>{d.is_published ? "Published" : "Draft"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </>
  );
}
