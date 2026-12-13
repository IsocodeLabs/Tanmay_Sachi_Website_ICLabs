import type { SupabaseClient } from "@supabase/supabase-js";
import { mentions } from "./content-score.ts";

/*
 * Internal-link suggestions for the article and page editors (Agreement cl. 3.5).
 * Candidates come only from the *_public views, so the database itself keeps
 * unpublished items out.
 */

export type Linkable = { path: string; title: string; text: string; keywords: string[]; categories: string[]; pillars: string[] };
export type Suggestion = { path: string; title: string; why: string };
/** The item being edited; `linked` is every text and address in which a link could already be. */
export type Subject = { path: string; keywords: string[]; categories: string[]; pillars: string[]; linked: string };

const same = (a: string[], b: string[]) => a.some((x) => b.some((y) => mentions(x, y) && mentions(y, x)));
/** "/schemes/mudra" is in "see /en/schemes/mudra." but not in "/schemes/mudra-plus". */
const links = (text: string, path: string) => text.split(path).slice(1).some((after) => !/^[a-z0-9-]/.test(after));

/** At most five, best match first: the same keyword, then the same category, then the same pillar. */
export function suggestLinks(item: Subject, published: Linkable[]): Suggestion[] {
  return published
    .filter((p) => p.path !== item.path && !links(item.linked, p.path))
    .map((p) => {
      const keyword = same(p.keywords, item.keywords) || item.keywords.some((k) => mentions(`${p.title} | ${p.text}`, k));
      const category = same(p.categories, item.categories);
      const pillar = p.pillars.some((x) => item.pillars.includes(x));
      const why = [keyword && "same keyword", category && "same category", pillar && "same pillar"].filter(Boolean).join(", ");
      return { path: p.path, title: p.title, why, rank: (keyword ? 4 : 0) + (category ? 2 : 0) + (pillar ? 1 : 0) };
    })
    .filter((p) => p.rank > 0)
    .sort((a, b) => b.rank - a.rank || a.title.localeCompare(b.title))
    .slice(0, 5)
    .map(({ path, title, why }) => ({ path, title, why }));
}

type Row = { id: string; slug: string; locale: string; title: string; summary: string | null };
const clean = (list: (string | null | undefined)[]) => list.filter((x): x is string => Boolean(x?.trim()));

/**
 * Suggestions for a saved article or site page. An article's categories are its topics and those of its
 * related schemes, and its pillars are the ones those schemes belong to; a site page has only its keywords.
 */
// shortcut: reads every published title and summary (up to 1,000 of each kind) on opening an editor; move the match into SQL if the site outgrows that.
export async function linkSuggestions(db: SupabaseClient, item: { path: string; articleId?: string; keywords: string[]; topics?: string[]; linked: string }): Promise<Suggestion[]> {
  const [articles, projects, pillars, schemes, hindi, pillarSchemes, articleSchemes, targets] = await Promise.all([
    db.from("articles_public").select("id, slug, locale, title, summary, topic").returns<(Row & { topic: string | null })[]>(),
    db.from("projects_public").select("id, slug, locale, title, summary, pillar_slug").returns<(Row & { pillar_slug: string | null })[]>(),
    db.from("pillars_public").select("id, slug, locale, title, summary").returns<Row[]>(),
    db.from("schemes_public").select("id, slug, title, summary, category").returns<(Omit<Row, "locale"> & { category: string | null })[]>(),
    db.from("scheme_translations_public").select("scheme_id, title, summary").returns<{ scheme_id: string; title: string; summary: string | null }[]>(),
    db.from("pillar_schemes_public").select("pillar_id, scheme_id").returns<{ pillar_id: string; scheme_id: string }[]>(),
    db.from("article_schemes").select("article_id, scheme_id, schemes(slug, category)").returns<{ article_id: string; scheme_id: string; schemes: { slug: string; category: string | null } | null }[]>(),
    db.from("article_translations").select("article_id, target_keyword").eq("status", "published").not("target_keyword", "is", null).returns<{ article_id: string; target_keyword: string }[]>(),
  ]);

  const pillarSlug = new Map((pillars.data ?? []).map((p) => [p.id, p.slug]));
  const schemePillars = (id: string) => clean((pillarSchemes.data ?? []).filter((l) => l.scheme_id === id).map((l) => pillarSlug.get(l.pillar_id)));
  const related = (articleId?: string) => (articleSchemes.data ?? []).filter((l) => l.article_id === articleId);
  const viaSchemes = (articleId?: string) => ({
    categories: clean(related(articleId).map((l) => l.schemes?.category)),
    pillars: related(articleId).flatMap((l) => schemePillars(l.scheme_id)),
  });

  // One entry per item: the English title leads, and the text of every published language is searched.
  const merge = <R extends Row>(base: string, rows: R[] | null, more: (own: R[]) => Pick<Linkable, "keywords" | "categories" | "pillars">): Linkable[] =>
    [...new Set((rows ?? []).map((r) => r.id))].map((id) => {
      const own = (rows ?? []).filter((r) => r.id === id);
      const lead = own.find((r) => r.locale === "en") ?? own[0]!;
      return { path: `${base}/${lead.slug}`, title: lead.title, text: clean(own.flatMap((r) => [r.title, r.summary])).join(" | "), ...more(own) };
    });

  const published = [
    ...merge("/knowledge", articles.data, (own) => {
      const via = viaSchemes(own[0]!.id);
      return {
        keywords: (targets.data ?? []).filter((t) => t.article_id === own[0]!.id).map((t) => t.target_keyword),
        categories: [...clean(own.map((r) => r.topic)), ...via.categories],
        pillars: via.pillars,
      };
    }),
    ...merge("/projects", projects.data, (own) => ({ keywords: [], categories: [], pillars: clean(own.map((r) => r.pillar_slug)) })),
    ...merge("/work", pillars.data, (own) => ({ keywords: [], categories: [], pillars: [own[0]!.slug] })),
    ...(schemes.data ?? []).map((s) => ({
      path: `/schemes/${s.slug}`,
      title: s.title,
      text: clean([s.summary, ...(hindi.data ?? []).filter((t) => t.scheme_id === s.id).flatMap((t) => [t.title, t.summary])]).join(" | "),
      keywords: [],
      categories: clean([s.category]),
      pillars: schemePillars(s.id),
    })),
  ];

  const via = viaSchemes(item.articleId);
  return suggestLinks(
    {
      path: item.path,
      keywords: clean(item.keywords),
      categories: [...clean(item.topics ?? []), ...via.categories],
      pillars: via.pillars,
      linked: [item.linked, ...related(item.articleId).map((l) => `/schemes/${l.schemes?.slug}`)].join("\n"),
    },
    published,
  );
}
