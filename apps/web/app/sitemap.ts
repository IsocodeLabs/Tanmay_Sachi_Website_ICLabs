import type { MetadataRoute } from "next";
import { routing } from "@/i18n/routing";
import { hasPublishedContent } from "@/lib/i18n/content";
import { isIndexable, pagesFromRows, siteUrl, sitemapEntries, type SitemapPage } from "@/lib/seo";
import { publicDb } from "@/lib/supabase/public";

// Runtime env and published content, not a build-time snapshot.
export const dynamic = "force-dynamic";

// Public pages without the locale prefix. Admin pages are never listed (TDD §12).
const STATIC_PATHS = ["/", "/work", "/projects", "/schemes", "/knowledge", "/partner", "/accountability", "/about", "/give", "/contact", "/ask", "/attributions", "/gallery",
  "/privacy", "/terms", "/donation-policy", "/refund-policy", "/grievance", "/newsletter"];

// Detail pages: the public view holding one row per published translation, and the route it lives under.
const DETAIL_VIEWS = [
  ["pillars_public", "/work"],
  ["projects_public", "/projects"],
  ["articles_public", "/knowledge"],
] as const;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  // Non-indexable pages are excluded (TDD §10.6); outside production that is every page.
  if (!isIndexable(process.env.ROBOTS_MODE)) return [];
  // A locale shown only as the English fallback is noindex, so it is not listed either (TDD §5.2).
  const locales = routing.locales.filter(hasPublishedContent);
  const pages: SitemapPage[] = STATIC_PATHS.map((path) => ({ path, locales }));
  const hidden = new Set<string>();

  const db = publicDb();
  if (db) {
    // A failed read leaves that view out rather than failing the whole sitemap.
    for (const [view, base] of DETAIL_VIEWS) {
      const { data } = await db.from(view).select("slug, locale");
      pages.push(...pagesFromRows(base, data ?? [], locales));
    }
    // Schemes keep English on the base row and other languages in a translations view.
    const [{ data: schemes }, { data: translations }] = await Promise.all([
      db.from("schemes_public").select("id, slug"),
      db.from("scheme_translations_public").select("scheme_id, locale"),
    ]);
    const slugOf = new Map<string, string>((schemes ?? []).map((s: { id: string; slug: string }) => [s.id, s.slug]));
    const schemeRows = [
      ...Array.from(slugOf.values(), (slug) => ({ slug, locale: "en" })),
      ...(translations ?? []).flatMap((t: { scheme_id: string; locale: string }) => {
        const slug = slugOf.get(t.scheme_id);
        return slug ? [{ slug, locale: t.locale }] : [];
      }),
    ];
    pages.push(...pagesFromRows("/schemes", schemeRows, locales));
    const { data } = await db.from("seo_fields_public").select("path, locale").eq("noindex", true);
    for (const row of data ?? []) hidden.add(`${row.locale}:${row.path}`);
  }
  return sitemapEntries(siteUrl(), pages, hidden);
}
