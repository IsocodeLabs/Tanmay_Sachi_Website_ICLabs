import type { Metadata } from "next";
import Link from "next/link";
import { adminDb, requireStaff } from "@/lib/supabase/admin";

export const metadata: Metadata = { title: "Projects" };

type Row = { id: string; slug: string; status: string; is_published: boolean; project_translations: { locale: string; title: string }[] };

export default async function ProjectsPage() {
  await requireStaff();
  const { data, error } = await (await adminDb())
    .from("projects")
    .select("id, slug, status, is_published, project_translations(locale, title)")
    .order("updated_at", { ascending: false })
    .returns<Row[]>();
  return (
    <>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: "16px", flexWrap: "wrap" }}>
        <h1 className="h-xl">Projects</h1>
        <Link className="btn" href="/admin/projects/new">
          New project
        </Link>
      </div>
      {error && <p role="alert" className="small">Could not load projects.</p>}
      {data?.length === 0 && <p className="lede" style={{ marginTop: "24px" }}>No projects yet.</p>}
      {data && data.length > 0 && (
        <table style={{ width: "100%", marginTop: "24px", borderCollapse: "collapse" }}>
          <thead>
            <tr style={{ textAlign: "left", borderBottom: "1px solid var(--rule)" }}>
              <th scope="col" style={{ padding: "8px 8px 8px 0" }}>Project</th>
              <th scope="col" style={{ padding: "8px" }}>Status</th>
              <th scope="col" style={{ padding: "8px" }}>Public</th>
            </tr>
          </thead>
          <tbody>
            {data.map((p) => (
              <tr key={p.id} style={{ borderBottom: "1px solid var(--rule)" }}>
                <td style={{ padding: "10px 8px 10px 0" }}>
                  <Link href={`/admin/projects/${p.id}`}>{p.project_translations.find((t) => t.locale === "en")?.title ?? p.slug}</Link>
                </td>
                <td style={{ padding: "10px 8px" }}>{p.status}</td>
                <td style={{ padding: "10px 8px" }}>{p.is_published ? "Published" : "Draft"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </>
  );
}
