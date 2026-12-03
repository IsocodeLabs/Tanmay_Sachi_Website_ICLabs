import type { MetadataRoute } from "next";

/*
 * Robots and sitemap rules (TDD §10.6). Pure functions so they can be tested
 * without Next; app/robots.ts and app/sitemap.ts feed them the environment.
 */

/** Only ROBOTS_MODE=index is indexed; unset or anything else stays noindex (.env.example). */
export const isIndexable = (mode: string | undefined) => mode === "index";

/** The public origin without a trailing slash, read at run time (each Cloud Run environment has its own). */
export function siteUrl(): string {
  const name = "NEXT_PUBLIC_SITE_URL";
  return (process.env[name] || "http://localhost:3000").replace(/\/+$/, "");
}

export function robotsFor(mode: string | undefined, site: string): MetadataRoute.Robots {
  return {
    // Test and development environments disallow everything; production never the admin.
    rules: isIndexable(mode) ? { userAgent: "*", allow: "/", disallow: "/admin" } : { userAgent: "*", disallow: "/" },
    sitemap: `${site}/sitemap.xml`,
  };
}

/** A page without its locale prefix ("/" is the home page) and the locales it is published in. */
export type SitemapPage = { path: string; locales: readonly string[] };

const localeUrl = (site: string, locale: string, path: string) => `${site}/${locale}${path === "/" ? "" : path}`;

/**
 * One entry per published locale version, each listing its sibling versions as
 * hreflang alternates (TDD §5.2: only versions that exist). `hidden` holds
 * "locale:path" keys marked noindex in seo_fields; they are left out.
 */
export function sitemapEntries(site: string, pages: readonly SitemapPage[], hidden: ReadonlySet<string> = new Set()): MetadataRoute.Sitemap {
  return pages.flatMap(({ path, locales }) => {
    const shown = locales.filter((locale) => !hidden.has(`${locale}:${path}`));
    const languages = Object.fromEntries(shown.map((locale) => [locale, localeUrl(site, locale, path)]));
    return shown.map((locale) => ({ url: localeUrl(site, locale, path), alternates: { languages } }));
  });
}

/** Rows of a *_public view (one per published translation) grouped into pages under `base`. */
export function pagesFromRows(base: string, rows: readonly { slug: string; locale: string }[], allowed: readonly string[]): SitemapPage[] {
  const bySlug = new Map<string, string[]>();
  for (const { slug, locale } of rows) {
    if (!allowed.includes(locale)) continue;
    const locales = bySlug.get(slug) ?? [];
    if (!locales.includes(locale)) locales.push(locale);
    bySlug.set(slug, locales);
  }
  return Array.from(bySlug, ([slug, locales]) => ({ path: `${base}/${slug}`, locales }));
}
