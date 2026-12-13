import type { Metadata } from "next";
import Link from "next/link";
import { adminDb, requireStaff } from "@/lib/supabase/admin";
import { seoPages } from "./pages";

export const metadata: Metadata = { title: "Search and sharing" };

type Row = { path: string; locale: string; noindex: boolean };

const cell = { padding: "10px 8px 10px 0", borderBottom: "1px solid var(--rule)", verticalAlign: "top", overflowWrap: "anywhere" } as const;

export default async function SeoPage() {
  await requireStaff();
  const [en, hi, { data, error }] = await Promise.all([
    seoPages("en"),
    seoPages("hi"),
    (await adminDb()).from("seo_fields").select("path, locale, noindex").returns<Row[]>(),
  ]);
  // An item published only in Hindi has no English page to edit.
  const pages = [...en, ...hi.filter((h) => !en.some((e) => e.path === h.path))];
  const state = (path: string, locale: string) => {
    const row = data?.find((r) => r.path === path && r.locale === locale);
    return !row ? "Default" : row.noindex ? "Hidden from search" : "Edited";
  };
  return (
    <>
      <h1 className="h-xl">Search and sharing</h1>
      <p className="small" style={{ margin: "8px 0 24px" }}>
        How each page appears in search results and when its link is shared. A page uses its own title and text until you change them here.
      </p>
      {error && <p role="alert" className="small">Could not load what was edited.</p>}
      <table style={{ width: "100%", borderCollapse: "collapse" }}>
        <thead>
          <tr style={{ textAlign: "left" }}>
            <th scope="col" style={cell}>Page</th>
            <th scope="col" style={cell}>English</th>
            <th scope="col" style={cell}>Hindi</th>
          </tr>
        </thead>
        <tbody>
          {pages.map((p) => (
            <tr key={p.path}>
              <th scope="row" style={{ ...cell, textAlign: "left", fontWeight: 400 }}>
                {p.title ?? "Home"} <span className="small" style={{ display: "block" }}>{p.path}</span>
              </th>
              {([["en", en, "English"], ["hi", hi, "Hindi"]] as const).map(([locale, list, label]) => (
                <td key={locale} style={cell}>
                  {list.some((x) => x.path === p.path) ? (
                    <Link href={`/admin/seo/edit?${new URLSearchParams({ path: p.path, locale })}`} style={{ textDecoration: "underline" }}>
                      {state(p.path, locale)}
                      <span className="sr-only">, edit {p.title ?? "Home"} in {label}</span>
                    </Link>
                  ) : (
                    "—"
                  )}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}
