import { LEGAL_PAGES } from "@/components/legal/legal-page";
import { getArticles, getPage, getPillars, getProjects, getSchemes, type Locale } from "@/lib/content";
import { PAGE_DEFAULTS } from "@/lib/seo";

export type SeoPage = { path: string; title: string | null; description: string | null };

/** Every page the SEO fields apply to: the fixed pages and each published item, with the defaults its language shows. */
export async function seoPages(locale: Locale): Promise<SeoPage[]> {
  const items = (base: string, rows: { slug: string; title: string; summary: string | null }[]) =>
    rows.map((r) => ({ path: `${base}/${r.slug}`, title: r.title, description: r.summary }));
  const [pillars, projects, articles, schemes, legal] = await Promise.all([
    getPillars(locale),
    getProjects(locale),
    getArticles(locale),
    getSchemes(locale),
    Promise.all(Object.keys(LEGAL_PAGES).map((key) => getPage(key, locale))),
  ]);
  // A published legal page is titled by its own text.
  const written = (path: string) => legal.find((p) => p && path === `/${p.key}`)?.title;
  return [
    ...Object.entries(PAGE_DEFAULTS).map(([path, d]: [string, { title?: string; description?: string }]) => ({ path, title: written(path) ?? d.title ?? null, description: d.description ?? null })),
    ...items("/work", pillars),
    ...items("/projects", projects),
    ...items("/knowledge", articles),
    ...items("/schemes", schemes),
  ];
}
