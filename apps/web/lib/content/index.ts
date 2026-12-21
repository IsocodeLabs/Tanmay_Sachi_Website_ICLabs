import { unstable_cache } from "next/cache";
import { publicDb } from "@/lib/supabase/public";
import * as q from "./queries";

/*
 * What the public pages call (task 1 A2). Every read is cached under tags so
 * the admin's publish step can refresh exactly what changed:
 *   revalidateTag("schemes") / ("scheme:<slug>"), ("articles") / ("article:<slug>"),
 *   ("projects") / ("project:<slug>") (giving tiers included), ("pillars") / ("pillar:<slug>"),
 *   ("pages") / ("page:<key>"), and one tag each for "organisation", "credentials",
 *   "team", "values", "metrics", "documents", "unproven", "curated-questions", "media",
 *   and ("seo:<path>") for a page's search title, description and share image.
 */

export type { CredentialKey, Locale, SlotImage } from "./queries";
export { CREDENTIAL_KEYS, METRICS } from "./queries";

// When a refresh fails, the last good answer stays and the next visit tries again.
const REVALIDATE = 300;

function cached<A extends unknown[], R>(key: string, read: (db: q.Db, ...args: A) => Promise<R>, tags: (...args: A) => string[]) {
  return (...args: A): Promise<R> =>
    unstable_cache(() => read(publicDb(), ...args), [key, ...args.map(String)], { tags: tags(...args), revalidate: REVALIDATE })();
}

export const getOrganisation = cached("organisation", q.getOrganisation, () => ["organisation"]);
export const getCredentials = cached("credentials", q.getCredentials, () => ["credentials"]);
export const getTeam = cached("team", q.getTeam, () => ["team"]);
export const getValues = cached("values", q.getValues, () => ["values"]);
export const getMetrics = cached("metrics", q.getMetrics, () => ["metrics"]);
export const getDocuments = cached("documents", q.getDocuments, () => ["documents"]);
export const getUnproven = cached("unproven", q.getUnproven, () => ["unproven"]);
export const getCuratedQuestions = cached("curated-questions", q.getCuratedQuestions, () => ["curated-questions"]);
export const getPage = cached("page", q.getPage, (key) => ["pages", `page:${key}`]);
export const getPillars = cached("pillars", q.getPillars, () => ["pillars"]);
export const getPillarBySlug = cached("pillar", q.getPillarBySlug, (slug) => ["pillars", `pillar:${slug}`]);
export const getProjects = cached("projects", q.getProjects, () => ["projects"]);
export const getProjectBySlug = cached("project", q.getProjectBySlug, (slug) => ["projects", `project:${slug}`]);
export const getGivingTiers = cached("giving-tiers", q.getGivingTiers, () => ["projects"]);
export const getArticles = cached("articles", q.getArticles, () => ["articles"]);
export const getArticleBySlug = cached("article", q.getArticleBySlug, (slug) => ["articles", `article:${slug}`]);
export const getSchemes = cached("schemes", q.getSchemes, () => ["schemes"]);
export const getWomenSchemes = cached("women-schemes", q.getWomenSchemes, () => ["schemes"]);
export const getAlertCategories = cached("alert-categories", q.getAlertCategories, () => ["schemes"]);
export const getSyncStatus = cached("sync-status", q.getSyncStatus, () => ["schemes"]);
export const getSchemeBySlug =cached("scheme", q.getSchemeBySlug, (slug) => ["schemes", `scheme:${slug}`]);
export const getAttributions = cached("attributions", q.getAttributions, () => ["schemes"]);
export const getRelatedSchemes = cached("related-schemes", q.getRelatedSchemes, (_locale, of) => ["schemes", of === "pillar" ? "pillars" : "articles"]);
// The media admin refreshes these with revalidatePath("/", "layout") on save, publish, unpublish and withdrawal.
export const getSlotImages = cached("slot-images", q.getSlotImages, () => ["media"]);
export const getGallery = cached("gallery", q.getGallery, () => ["media"]);
export const getSeo = cached("seo", q.getSeo, (path) => [`seo:${path}`]);
export { SEARCH_MAX } from "./queries";
// Not cached: every visitor's words would become a cache entry. Reads only search_public, already limited to published rows.
export const searchSite = (locale: q.Locale, raw: string) => q.searchSite(publicDb(), locale, raw);
