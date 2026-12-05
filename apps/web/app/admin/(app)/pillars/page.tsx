import type { Metadata } from "next";
import Link from "next/link";
import { adminDb, requireStaff } from "@/lib/supabase/admin";

export const metadata: Metadata = { title: "Pillars" };

type Row = { id: string; slug: string; status: string; position: number; is_published: boolean; pillar_translations: { locale: string; title: string }[] };

const cell = { padding: "10px 8px 10px 0", borderBottom: "1px solid var(--rule)" } as const;

// Pillars are created by the development team (TDD §9.4); staff edit them here.
export default async function PillarsPage() {
  await requireStaff();
  const { data, error } = await (await adminDb())
    .from("pillars")
    .select("id, slug, status, position, is_published, pillar_translations(locale, title)")
    .order("position")
    .returns<Row[]>();
  return (
    <>
      <h1 className="h-xl">Pillars</h1>
      {error && <p role="alert" className="small">Could not load pillars.</p>}
      {data?.length === 0 && <p className="lede" style={{ marginTop: "24px" }}>No pillars loaded yet.</p>}
      {data && data.length > 0 && (
        <table style={{ width: "100%", marginTop: "24px", borderCollapse: "collapse" }}>
          <thead>
            <tr style={{ textAlign: "left" }}>
              <th scope="col" style={cell}>Order</th>
              <th scope="col" style={cell}>Pillar</th>
              <th scope="col" style={cell}>Status</th>
              <th scope="col" style={cell}>Public</th>
            </tr>
          </thead>
          <tbody>
            {data.map((p) => (
              <tr key={p.id}>
                <td style={cell}>{p.position}</td>
                <td style={cell}>
                  <Link href={`/admin/pillars/${p.id}`}>{p.pillar_translations.find((t) => t.locale === "en")?.title ?? p.slug}</Link>
                </td>
                <td style={cell}>{p.status}</td>
                <td style={cell}>{p.is_published ? "Published" : "Draft"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </>
  );
}
