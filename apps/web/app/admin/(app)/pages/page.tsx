import type { Metadata } from "next";
import Link from "next/link";
import { LEGAL_PAGES } from "@/components/legal/legal-page";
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
  const unwritten = data ? Object.entries(LEGAL_PAGES).filter(([key]) => !data.some((p) => p.key === key)) : [];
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
      {unwritten.length > 0 && (
        <section aria-labelledby="legal-unwritten" style={{ marginTop: "32px" }}>
          <h2 id="legal-unwritten" className="h-sm">Legal pages not written yet</h2>
          <p className="small" style={{ margin: "4px 0 8px" }}>The site shows &quot;This page is awaiting the Foundation&apos;s text&quot; until each is published. The accessibility page shows a built-in statement instead.</p>
          <ul>
            {unwritten.map(([key, title]) => (
              <li key={key} style={{ padding: "4px 0" }}>
                {title} <span className="small">/{key}</span> · <Link href={`/admin/pages/new?key=${key}`}>Write it</Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
