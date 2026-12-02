import type { Metadata } from "next";
import Link from "next/link";
import { adminDb, requireStaff } from "@/lib/supabase/admin";

export const metadata: Metadata = { title: "Articles" };

type Row = {
  id: string;
  slug: string;
  kind: string;
  is_published: boolean;
  updated_at: string;
  article_translations: { locale: string; title: string; status: string }[];
};

export default async function ArticlesPage() {
  await requireStaff();
  const { data, error } = await (await adminDb())
    .from("articles")
    .select("id, slug, kind, is_published, updated_at, article_translations(locale, title, status)")
    .order("updated_at", { ascending: false })
    .returns<Row[]>();

  return (
    <>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: "16px", flexWrap: "wrap" }}>
        <h1 className="h-xl">Articles</h1>
        <Link className="btn" href="/admin/articles/new">
          New article
        </Link>
      </div>
      {error && <p role="alert" className="small">Could not load articles.</p>}
      {data?.length === 0 && <p className="lede" style={{ marginTop: "24px" }}>No articles yet.</p>}
      {data && data.length > 0 && (
        <table style={{ width: "100%", marginTop: "24px", borderCollapse: "collapse" }}>
          <thead>
            <tr style={{ textAlign: "left", borderBottom: "1px solid var(--rule)" }}>
              <th scope="col" style={{ padding: "8px 8px 8px 0" }}>Title</th>
              <th scope="col" style={{ padding: "8px" }}>Kind</th>
              <th scope="col" style={{ padding: "8px" }}>English</th>
              <th scope="col" style={{ padding: "8px" }}>Hindi</th>
            </tr>
          </thead>
          <tbody>
            {data.map((a) => {
              const en = a.article_translations.find((t) => t.locale === "en");
              const hi = a.article_translations.find((t) => t.locale === "hi");
              return (
                <tr key={a.id} style={{ borderBottom: "1px solid var(--rule)" }}>
                  <td style={{ padding: "10px 8px 10px 0" }}>
                    <Link href={`/admin/articles/${a.id}`}>{en?.title ?? a.slug}</Link>
                  </td>
                  <td style={{ padding: "10px 8px" }}>{a.kind.replace("_", " ")}</td>
                  <td style={{ padding: "10px 8px" }}>{a.is_published && en?.status === "published" ? "Published" : (en?.status ?? "—")}</td>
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
