import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { getSeo, type Locale } from "@/lib/content";
import { isIndexable, mergeSeo, PAGE_DEFAULTS, type StaticPath } from "@/lib/seo";
import { supabaseConfig } from "@/lib/supabase/public";

/*
 * Every public page's generateMetadata (TDD §10.6): what staff set in admin SEO
 * over the page's own defaults. The read is cached like the page's content, so
 * the page stays prerendered.
 */

/** `path` has no locale prefix. `ownImage`: the route has its own opengraph-image file; other pages share the site's. */
export async function pageMetadata(
  path: string,
  locale: Locale,
  defaults: { title?: string | null; description?: string | null },
  { type, ownImage }: { type?: "website" | "article"; ownImage?: boolean } = {},
): Promise<Metadata> {
  const [fields, t] = await Promise.all([getSeo(path, locale), getTranslations({ locale, namespace: "Meta" })]);
  const base = supabaseConfig()?.url;
  const siteName = t("siteName");
  const image =
    fields?.image && base
      ? { url: `${base}/storage/v1/object/public/media-public/${fields.image}`, alt: fields.image_alt }
      : ownImage
        ? undefined
        : { url: `/${locale}/opengraph-image`, alt: siteName, width: 1200, height: 630 };
  return mergeSeo(fields, defaults, { indexable: isIndexable(process.env.ROBOTS_MODE), siteName, type, image });
}

/** generateMetadata for a page whose title is fixed in PAGE_DEFAULTS. `intro`: the messages whose `lede` also describes the page to search engines. */
export const staticMetadata =
  (path: StaticPath, intro?: string) =>
  async ({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> =>
{
    const locale = (await params).locale as Locale;
    const t = await getTranslations({ locale, namespace: "Titles" });
    const key = path.slice(1);
    const text = (suffix: string) => (t.has(`${key}${suffix}`) ? t(`${key}${suffix}`) : undefined);
    const lede = intro && (await getTranslations({ locale, namespace: intro }))("lede");
    return pageMetadata(path, locale, { ...PAGE_DEFAULTS[path], ...(lede && { description: lede }), ...(key && text("") && { title: text("") }), ...(key && text("-description") && { description: text("-description") }) });
  };
