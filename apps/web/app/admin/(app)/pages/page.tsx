import type { Metadata } from "next";
import Link from "next/link";
import { adminDb, requireStaff } from "@/lib/supabase/admin";

export const metadata: Metadata = { title: "Site pages" };

type Row = { id: string; key: string; is_published: boolean; page_translations: { locale: string; title: string; status: string }[] };

export default async function PagesPage() {
  await requireStaff();
  const { data, error } = await (await adminDb())
    .from("pages")
    .select("id, key, is_published, page_translations(locale, title, status)")
    .order("key")
    .returns<Row[]>();
  return (
    <>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: "16px", flexWrap: "wrap" }}>
        <h1 className="h-xl">Site pages</h1>
        <Link className="btn" href="/admin/pages/new">
          New page
        </Link>
      </div>
      {error && <p role="alert" className="small">Could not load pages.</p>}
      {data?.length === 0 && <p className="lede" style={{ marginTop: "24px" }}>No pages yet.</p>}
      {data && data.length > 0 && (
        <table style={{ width: "100%", marginTop: "24px", borderCollapse: "collapse" }}>
          <thead>
            <tr style={{ textAlign: "left", borderBottom: "1px solid var(--rule)" }}>
              <th scope="col" style={{ padding: "8px 8px 8px 0" }}>Page</th>
              <th scope="col" style={{ padding: "8px" }}>English</th>
              <th scope="col" style={{ padding: "8px" }}>Hindi</th>
            </tr>
          </thead>
          <tbody>
            {data.map((p) => {
              const en = p.page_translations.find((t) => t.locale === "en");
              const hi = p.page_translations.find((t) => t.locale === "hi");
              return (
                <tr key={p.id} style={{ borderBottom: "1px solid var(--rule)" }}>
                  <td style={{ padding: "10px 8px 10px 0" }}>
                    <Link href={`/admin/pages/${p.id}`}>{en?.title ?? p.key}</Link> <span className="small">/{p.key}</span>
                  </td>
                  <td style={{ padding: "10px 8px" }}>{p.is_published && en?.status === "published" ? "Published" : (en?.status ?? "—")}</td>
                  <td style={{ padding: "10px 8px" }}>{hi?.status ?? "Not written"}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
    </>
  );
}
