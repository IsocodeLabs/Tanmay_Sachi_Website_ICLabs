import type { Metadata, MetadataRoute } from "next";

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

type PageDefaults = { title?: string; description?: string };

/** The fixed public pages search engines may list, with the title each has until staff edit it (admin SEO). */
export const PAGE_DEFAULTS = {
  "/": {},
  "/work": { title: "Our work" },
  "/projects": { title: "Projects" },
  "/schemes": { title: "Schemes and updates" },
  "/knowledge": { title: "Knowledge base" },
  "/partner": { title: "Partner with us" },
  "/accountability": { title: "Accountability" },
  "/about": { title: "About" },
  "/give": { title: "Give" },
  "/contact": { title: "Contact" },
  "/callback": { title: "Request a callback" },
  "/newsletter": { title: "Newsletter" },
  "/ask": { title: "Ask" },
  "/attributions": { title: "Sources and attributions" },
  "/gallery": { title: "Gallery", description: "Photographs from our work, published with the consent of the people in them." },
  "/privacy": { title: "Privacy policy" },
  "/terms": { title: "Terms of use" },
  "/donation-policy": { title: "Donation policy" },
  "/refund-policy": { title: "Refund and cancellation policy" },
  "/grievance": { title: "Grievance redressal" },
  "/accessibility": { title: "Accessibility" },
} as const satisfies Record<string, PageDefaults>;
export type StaticPath = keyof typeof PAGE_DEFAULTS;

/** What staff set for one page in one language; null or false means "use the default". */
export type SeoFields = { title: string | null; description: string | null; noindex: boolean; canonical_path: string | null };
export type ShareImage = { url: string; alt: string; width?: number; height?: number };

/**
 * A page's metadata: staff's fields over the page's defaults. A key is left out
 * when there is nothing to say, so the layout's value stands. `noindex` only ever
 * hides a page: ROBOTS_MODE and unpublished languages are settled by the layout.
 * Twitter tags are filled in by Next from the Open Graph ones.
 */
export function mergeSeo(
  fields: SeoFields | null,
  defaults: { title?: string | null; description?: string | null },
  site: { indexable: boolean; siteName: string; type?: "website" | "article"; image?: ShareImage },
): Metadata {
  const description = fields?.description || defaults.description;
  // "./" is the page's own address.
  const canonical = fields?.canonical_path ?? "./";
  return {
    // A written title is used exactly as typed; a default gets the layout's " · Tanmaysaachi".
    ...(fields?.title ? { title: { absolute: fields.title } } : defaults.title && { title: defaults.title }),
    ...(description && { description }),
    ...(fields?.noindex && { robots: { index: false, follow: site.indexable } }),
    alternates: { canonical },
    // Without `images`, Next uses the route's own opengraph-image file.
    openGraph: { type: site.type ?? "website", siteName: site.siteName, url: canonical, ...(site.image && { images: [site.image] }) },
  };
}

// What the share image's three fonts cover (lib/share-image.tsx). The image library cannot shape Devanagari (it
// misplaces vowel signs and splits conjuncts), and it would fetch any other
// missing glyph from the internet, so such a title gets the site's image.
const DRAWABLE = /^[\u0020-\u007E\u00A0-\u0148\u014A-\u017F\u2013\u2014\u2018\u2019\u201C\u201D\u2022\u2026\u20B9]+$/;
export const isDrawable = (title: string) => DRAWABLE.test(title);

/** The path of an address on this site ("/en/work"), or null for any other address; migration 0030 checks the same shape. */
export function ownPath(input: string, site: string): string | null {
  if (!URL.canParse(input, site)) return null;
  const url = new URL(input, site);
  const path = url.pathname.replace(/\/$/, "");
  const own = url.origin === new URL(site).origin && !url.search && !url.hash && !url.username;
  return own && /^\/(en|hi)(\/[a-z0-9]+(-[a-z0-9]+)*)*$/.test(path) ? path : null;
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
