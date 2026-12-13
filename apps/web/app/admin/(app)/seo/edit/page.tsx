import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { SeoForm } from "@/components/admin/seo-form";
import type { Locale } from "@/lib/content";
import { hasPublishedContent } from "@/lib/i18n/content";
import { isIndexable, siteUrl } from "@/lib/seo";
import { adminDb, requireStaff } from "@/lib/supabase/admin";
import { supabaseConfig } from "@/lib/supabase/public";
import { saveSeo } from "../actions";
import { seoPages } from "../pages";

export const metadata: Metadata = { title: "Edit search and sharing" };

type Fields = { title: string | null; description: string | null; canonical_path: string | null; og_media_id: string | null; noindex: boolean };
type Image = { id: string; alt_text: { en?: string; hi?: string }; variants: Record<string, string> };

export default async function EditSeoPage({ searchParams }: { searchParams: Promise<{ path?: string; locale?: string; saved?: string }> }) {
  await requireStaff();
  const { path = "", locale: raw, saved } = await searchParams;
  const locale: Locale = raw === "hi" ? "hi" : "en";
  const page = (await seoPages(locale)).find((p) => p.path === path);
  if (!page) notFound();

  const db = await adminDb();
  const [{ data: row, error }, { data: images }, t] = await Promise.all([
    db.from("seo_fields").select("title, description, canonical_path, og_media_id, noindex").eq("path", path).eq("locale", locale).maybeSingle<Fields>(),
    // Only images published in this language with consent on file. shortcut: newest 200, add a search when the library passes that.
    db.from("media_gallery_public").select("id, alt_text, variants").contains("published_locales", [locale]).order("published_at", { ascending: false }).limit(200).returns<Image[]>(),
    getTranslations({ locale, namespace: "Meta" }),
  ]);
  const files = `${supabaseConfig()!.url}/storage/v1/object/public/media-public/`;
  const address = `${siteUrl()}/${locale}${path === "/" ? "" : path}`;
  return (
    <>
      <h1 className="h-xl">{page.title ?? "Home"}</h1>
      <p className="small" style={{ margin: "8px 0 24px", overflowWrap: "anywhere" }}>
        {locale === "en" ? "English" : "Hindi"} · <a href={address} target="_blank" rel="noreferrer" style={{ textDecoration: "underline" }}>{address}</a>
      </p>
      {saved && <p className="small" role="status" style={{ marginBottom: "16px" }}>Saved. The page shows the change on its next visit.</p>}
      {!isIndexable(process.env.ROBOTS_MODE) && <p className="small" style={{ marginBottom: "16px" }}>This copy of the site is closed to search engines, whatever is set here.</p>}
      {!hasPublishedContent(locale) && <p className="small" style={{ marginBottom: "16px" }}>Search engines are not offered Hindi pages until Hindi content is published.</p>}
      {error ? (
        // Saving over fields that failed to load would wipe them.
        <p role="alert" className="small">Could not load this page&apos;s fields. Reload to try again.</p>
      ) : (
        <SeoForm
          // A saved form starts again from what the database now holds.
          key={JSON.stringify(row)}
          action={saveSeo}
          page={{ path, locale, address, defaultTitle: page.title ? `${page.title} · Tanmaysaachi` : t("siteName"), defaultDescription: page.description ?? t("description") }}
          initial={{ title: row?.title ?? "", description: row?.description ?? "", canonical: row?.canonical_path ?? "", og_media_id: row?.og_media_id ?? "", noindex: row?.noindex ? "on" : "" }}
          images={(images ?? []).map((m) => ({
            id: m.id,
            alt: m.alt_text[locale] ?? "",
            url: files + Object.entries(m.variants).sort(([a], [b]) => Number(a) - Number(b))[0]?.[1],
          }))}
        />
      )}
    </>
  );
}
