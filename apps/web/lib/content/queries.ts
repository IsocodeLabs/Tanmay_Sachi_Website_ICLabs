import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";

/*
 * The public site's reads (TDD §7.2): only *_public views, every row checked
 * with Zod, and an empty result when no database is configured. A failed read
 * throws, so the cache keeps the last good answer instead of remembering an
 * empty one, which would put the design's sample text on a published page. Each
 * function takes the client so the tests can hand in a stub; ./index.ts is
 * what pages import, with the cache tags.
 *
 * Locale: a Hindi page gets the Hindi text where a person has published it,
 * otherwise the English, and `fellBack: true` so the page shows its notice.
 * Nothing here translates.
 */

export type Locale = "en" | "hi";
export type Db = Pick<SupabaseClient, "from"> | null;
type Query = ReturnType<ReturnType<SupabaseClient["from"]>["select"]>;

// No such view or column: the code is newer than the database, so there is nothing to show yet.
const NOT_THERE_YET = ["42P01", "42703", "PGRST205"];

async function read<S extends z.ZodType>(db: Db, view: string, schema: S, filter: (q: Query) => Query = (q) => q): Promise<z.output<S>[]> {
  if (!db) return [];
  const { data, error } = await filter(db.from(view).select("*"));
  if (error) {
    console.error(`${view} read failed`, error.code);
    if (NOT_THERE_YET.includes(error.code)) return [];
    throw new Error(`${view} read failed`);
  }
  return ((data ?? []) as unknown[]).flatMap((row) => {
    const parsed = schema.safeParse(row);
    if (!parsed.success) console.error(`${view} row skipped`, parsed.error.issues.map((i) => i.path.join(".")));
    return parsed.success ? [parsed.data] : [];
  });
}

// jsonb {"en": ..., "hi": ...}; a malformed value reads as absent rather than dropping the row.
const Bi = z.object({ en: z.string().optional(), hi: z.string().optional() }).nullable().catch(null);
type Bi = z.output<typeof Bi>;
// jsonb {"text": ...}, the shape the admin editors write.
const Text = z.object({ text: z.string() }).nullable().catch(null).transform((v) => v?.text ?? null);
const str = z.string().nullable();
// Columns added in 0016: absent until that migration is applied, so a missing value reads as empty rather than dropping the row.
const later = z.string().nullable().catch(null);
const laterNum = z.number().nullable().catch(null);
// jsonb array of {"en": ..., "hi": ...}, e.g. "what we measure".
const BiList = z.array(Bi).catch([]);

/** Picks the Hindi of each {en, hi} value on a Hindi page when present; `fellBack()` says if any was English. */
function localise(locale: Locale) {
  let fell = false;
  const t = (v: Bi): string | null => {
    const hi = locale === "hi" ? v?.hi?.trim() || null : null;
    if (!hi && locale === "hi" && v?.en) fell = true;
    return hi ?? v?.en ?? null;
  };
  return { t, fellBack: () => fell };
}

const locales = (locale: Locale) => (locale === "hi" ? ["hi", "en"] : ["en"]);

/** Views with one row per published translation: keep the page's locale, else English. */
function byLocale<R extends { locale: string }>(rows: R[], key: (r: R) => string, locale: Locale): Array<R & { fellBack: boolean }> {
  const groups = new Map<string, R[]>();
  for (const r of rows) groups.set(key(r), [...(groups.get(key(r)) ?? []), r]);
  return [...groups.values()].flatMap((g) => {
    const row = g.find((r) => r.locale === locale) ?? g.find((r) => r.locale === "en");
    return row ? [{ ...row, fellBack: row.locale !== locale }] : [];
  });
}

// Organisation and trust ------------------------------------------------------

const Organisation = z.object({
  legal_name: Bi,
  legal_form: str,
  registered_address: Bi,
  contacts: z.array(z.object({ role: z.string(), name: z.string(), email: z.string(), phone: z.string(), designation: z.string().catch("") })).catch([]),
  track_record: Bi,
  states_of_operation: z.array(z.string()).catch([]),
});

export async function getOrganisation(db: Db, locale: Locale) {
  const [row] = await read(db, "organisation_record_public", Organisation);
  if (!row) return null;
  const { t, fellBack } = localise(locale);
  return { ...row, legal_name: t(row.legal_name), registered_address: t(row.registered_address), track_record: t(row.track_record), fellBack: fellBack() };
}

export const CREDENTIAL_KEYS = ["12ab", "80g", "csr1", "fcra", "cin", "pan", "section8", "ngo_darpan"] as const;
export type CredentialKey = (typeof CREDENTIAL_KEYS)[number];
const Credential = z.object({
  key: z.enum(CREDENTIAL_KEYS),
  is_granted: z.boolean(),
  public_note: Bi,
  value: str,
  granted_at: str,
  certificate_path: str,
});
export type Credential = Omit<z.output<typeof Credential>, "public_note"> & { public_note: string | null; fellBack: boolean };

/** Every credential, keyed; one with no row is "not held" (commitment 5), as is everything when there is no database. */
export async function getCredentials(db: Db, locale: Locale): Promise<Record<CredentialKey, Credential>> {
  const rows = await read(db, "credentials_public", Credential);
  const entries = CREDENTIAL_KEYS.map((key): [CredentialKey, Credential] => {
    const row = rows.find((r) => r.key === key);
    if (!row) return [key, { key, is_granted: false, public_note: null, value: null, granted_at: null, certificate_path: null, fellBack: false }];
    const { t, fellBack } = localise(locale);
    return [key, { ...row, public_note: t(row.public_note), fellBack: fellBack() }];
  });
  return Object.fromEntries(entries) as Record<CredentialKey, Credential>;
}

const TeamMember = z.object({
  id: z.string(),
  name: z.string(),
  role: Bi,
  credential_line: Bi,
  declared_interests: Bi,
  is_grievance_officer: z.boolean(),
  position: z.number(),
  // Null unless the portrait is published with consent on file.
  photo_path: str,
});

/** Portraits follow the page-slot rule: a Hindi page gets only one published with Hindi alt text, otherwise none. */
export async function getTeam(db: Db, locale: Locale) {
  const rows = await read(db, "team_members_public", TeamMember, (q) => q.order("position"));
  const paths = rows.flatMap((r) => r.photo_path ?? []);
  // The team view has only the folder of the picture; its sizes are in media_public.
  const media = paths.length ? await read(db, "media_public", PathRow, (q) => q.in("public_path", paths)) : [];
  return rows.map(({ photo_path, ...r }) => {
    const { t, fellBack } = localise(locale);
    return {
      ...r,
      role: t(r.role),
      credential_line: t(r.credential_line),
      declared_interests: t(r.declared_interests),
      // The same file uploaded twice shares one path, so take the first that may show in this language.
      photo: media.flatMap((m) => (m.public_path === photo_path ? toImage(m, locale) ?? [] : []))[0],
      fellBack: fellBack(),
    };
  });
}

const Value = z.object({ id: z.string(), title: Bi, description: Bi, position: z.number() });

export async function getValues(db: Db, locale: Locale) {
  const rows = await read(db, "values_public", Value, (q) => q.order("position"));
  return rows.map((r) => {
    const { t, fellBack } = localise(locale);
    return { ...r, title: t(r.title), description: t(r.description), fellBack: fellBack() };
  });
}

// GAP 9: the only keys the database accepts (0025), in home-page order, with the mockup's labels.
// shortcut: proposed keys; the Foundation must still OK them, then change them here and in 0025's check.
export const METRICS = [
  ["women_supported", "Women supported"],
  ["people_trained", "People trained"],
  ["districts", "Districts"],
  ["projects_completed", "Projects completed"],
] as const;

const Metric = z.object({
  key: z.string(),
  label: Bi,
  value: z.coerce.number().nullable(),
  unit: str,
  source_name: str,
  source_url: str,
  verified_at: z.string(),
});

/**
 * One entry per requested key, in that order. `value` is null unless a
 * verified, published figure exists, and the page renders "—" (commitment 1).
 */
export async function getMetrics(db: Db, locale: Locale, keys: string[]) {
  const rows = await read(db, "metrics_public", Metric, (q) => q.in("key", keys));
  return keys.map((key) => {
    const row = rows.find((r) => r.key === key);
    if (!row) return { key, label: null, value: null, unit: null, source_name: null, source_url: null, verified_at: null, fellBack: false };
    const { t, fellBack } = localise(locale);
    return { ...row, label: t(row.label), fellBack: fellBack() };
  });
}

const Document = z.object({
  id: z.string(),
  kind: z.enum(["annual_report", "audited_accounts", "policy", "registration", "other", "utilisation_statement", "income_tax_filing", "organisation_profile"]),
  title: Bi,
  period: str,
  file_path: z.string(),
});

export async function getDocuments(db: Db, locale: Locale) {
  const rows = await read(db, "documents_public", Document, (q) => q.order("period", { ascending: false, nullsFirst: false }));
  return rows.map((r) => {
    const { t, fellBack } = localise(locale);
    return { ...r, title: t(r.title), fellBack: fellBack() };
  });
}

const Unproven = z.object({ id: z.string(), claim: Bi, why: Bi, position: z.number(), expected_by: later });

export async function getUnproven(db: Db, locale: Locale) {
  const rows = await read(db, "unproven_claims_public", Unproven, (q) => q.order("position"));
  return rows.map((r) => {
    const { t, fellBack } = localise(locale);
    return { ...r, claim: t(r.claim), why: t(r.why), fellBack: fellBack() };
  });
}

// Counts and date of the linked published schemes and articles (0025); absent before it, read as none.
const Question = z.object({ id: z.string(), question: Bi, position: z.number(), scheme_count: laterNum, article_count: laterNum, updated_at: later, answer: Bi.optional() });

export async function getCuratedQuestions(db: Db, locale: Locale) {
  const rows = await read(db, "curated_questions_public", Question, (q) => q.order("position"));
  return rows.map((r) => {
    const { t, fellBack } = localise(locale);
    return { ...r, question: t(r.question), answer: t(r.answer ?? null), fellBack: fellBack() };
  });
}

// Editorial content: one row per published translation ------------------------

const Page = z.object({ key: z.string(), locale: z.string(), title: z.string(), body: Text });

export async function getPage(db: Db, key: string, locale: Locale) {
  const rows = await read(db, "pages_public", Page, (q) => q.eq("key", key).in("locale", locales(locale)));
  return byLocale(rows, (r) => r.key, locale)[0] ?? null;
}

const Pillar = z.object({
  id: z.string(),
  slug: z.string(),
  status: z.enum(["active", "design", "planned"]),
  position: z.number(),
  locale: z.string(),
  title: z.string(),
  spine: str,
  summary: str,
  body: Text,
  measures: BiList,
});

/** "What we measure" in the page's language; a Hindi page falls back per item. */
function measured<R extends { measures: Bi[]; fellBack: boolean }>(r: R, locale: Locale): Omit<R, "measures"> & { measures: string[] } {
  const { t, fellBack } = localise(locale);
  const measures = r.measures.flatMap((m) => t(m) ?? []);
  return { ...r, measures, fellBack: r.fellBack || fellBack() };
}

export async function getPillars(db: Db, locale: Locale) {
  const rows = await read(db, "pillars_public", Pillar, (q) => q.in("locale", locales(locale)).order("position"));
  return byLocale(rows, (r) => r.id, locale).map((r) => measured(r, locale));
}

export async function getPillarBySlug(db: Db, slug: string, locale: Locale) {
  const rows = await read(db, "pillars_public", Pillar, (q) => q.eq("slug", slug).in("locale", locales(locale)));
  return byLocale(rows, (r) => r.id, locale).map((r) => measured(r, locale))[0] ?? null;
}

const Project = z.object({
  id: z.string(),
  slug: z.string(),
  pillar_slug: str,
  status: z.enum(["upcoming", "active", "completed"]),
  progress_percent: z.number().nullable(),
  location: Text,
  is_featured: z.boolean(),
  published_at: str,
  locale: z.string(),
  title: z.string(),
  summary: str,
  body: Text,
  unknowns: Text,
  state: later,
  district: later,
  community: Bi,
  participants: laterNum,
  start_date: later,
  delivery_partner: later,
  measures: BiList,
  outcomes: Bi,
  utilisation: Bi,
  shortfall_note: Bi,
  // Added in 0045: absent until that migration is applied.
  plan: Text,
  // Total only, and null unless the project opted in (0016).
  raised_paise: laterNum,
});

function projectText(r: z.output<typeof Project> & { fellBack: boolean }, locale: Locale) {
  const { t, fellBack } = localise(locale);
  const out = measured(r, locale);
  const text = { community: t(r.community), outcomes: t(r.outcomes), utilisation: t(r.utilisation), shortfall_note: t(r.shortfall_note) };
  return { ...out, ...text, fellBack: out.fellBack || fellBack() };
}

/** Featured first, then newest; optionally one pillar's projects. */
export async function getProjects(db: Db, locale: Locale, pillarSlug?: string) {
  const rows = await read(db, "projects_public", Project, (q) => {
    const scoped = q.in("locale", locales(locale)).order("is_featured", { ascending: false }).order("published_at", { ascending: false });
    return pillarSlug ? scoped.eq("pillar_slug", pillarSlug) : scoped;
  });
  return byLocale(rows, (r) => r.id, locale).map((r) => projectText(r, locale));
}

const Objective = z.object({ id: z.string(), project_id: z.string(), position: z.number(), body: Bi, locked_at: str });
const Addition = z.object({ id: z.string(), project_id: z.string(), body: Bi, added_at: z.string() });
const CostLine = z.object({
  id: z.string(),
  project_id: z.string(),
  position: z.number(),
  label: Bi,
  unit_label: Bi,
  unit_cost_paise: z.number(),
  quantity: z.number(),
  note: Bi,
});
const GivingTier = z.object({
  id: z.string(),
  project_id: z.string(),
  position: z.number(),
  units: z.number(),
  label: Bi,
  unit_label: Bi,
  amount_paise: z.number(),
  is_adjusted: z.boolean(),
  adjustment_reason: str,
  adjusted_at: str,
});

/** Tiers derived from cost lines (commitment 3); all published projects', or one project's. */
export async function getGivingTiers(db: Db, locale: Locale, projectId?: string) {
  const rows = await read(db, "giving_tiers_public", GivingTier, (q) => (projectId ? q.eq("project_id", projectId) : q).order("position"));
  return rows.map((r) => {
    const { t, fellBack } = localise(locale);
    return { ...r, label: t(r.label), unit_label: t(r.unit_label), fellBack: fellBack() };
  });
}

/** A project with its locked objectives, dated additions, cost lines and giving tiers. */
export async function getProjectBySlug(db: Db, slug: string, locale: Locale) {
  const rows = await read(db, "projects_public", Project, (q) => q.eq("slug", slug).in("locale", locales(locale)));
  const project = byLocale(rows, (r) => r.id, locale).map((r) => projectText(r, locale))[0];
  if (!project) return null;
  const forProject = (q: Query) => q.eq("project_id", project.id);
  const [objectives, additions, costLines, tiers] = await Promise.all([
    read(db, "project_objectives_public", Objective, (q) => forProject(q).order("position")),
    read(db, "project_objective_additions_public", Addition, (q) => forProject(q).order("added_at")),
    read(db, "project_cost_lines_public", CostLine, (q) => forProject(q).order("position")),
    getGivingTiers(db, locale, project.id),
  ]);
  const { t, fellBack } = localise(locale);
  const result = {
    ...project,
    objectives: objectives.map((o) => ({ ...o, body: t(o.body) })),
    additions: additions.map((a) => ({ ...a, body: t(a.body) })),
    cost_lines: costLines.map((c) => ({ ...c, label: t(c.label), unit_label: t(c.unit_label), note: t(c.note) })),
    giving_tiers: tiers,
  };
  return { ...result, fellBack: project.fellBack || fellBack() || tiers.some((g) => g.fellBack) };
}

const Article = z.object({
  id: z.string(),
  slug: z.string(),
  kind: z.enum(["guide", "research", "field_note", "method_note", "data_note"]),
  read_minutes: z.number().nullable(),
  related_article_ids: z.array(z.string()),
  published_at: str,
  locale: z.string(),
  title: z.string(),
  summary: str,
  body: Text,
  // Unused: the contents list is built from the body's headings (lib/content/article.ts).
  toc: z.unknown(),
  // The article's own list since 0025 (title, url, date?); anything else reads as none.
  sources: z.array(z.object({ title: z.string(), url: z.string().regex(/^https?:\/\//), date: z.string().optional() })).catch([]),
  topic: later,
  side_note: later,
  updated_at: later,
});

/** Newest first. shortcut: lists carry each article's body; select fewer columns if the library grows large. */
export async function getArticles(db: Db, locale: Locale) {
  const rows = await read(db, "articles_public", Article, (q) => q.in("locale", locales(locale)).order("published_at", { ascending: false }));
  return byLocale(rows, (r) => r.id, locale);
}

export async function getArticleBySlug(db: Db, slug: string, locale: Locale) {
  const rows = await read(db, "articles_public", Article, (q) => q.eq("slug", slug).in("locale", locales(locale)));
  return byLocale(rows, (r) => r.id, locale)[0] ?? null;
}

// Schemes: English on the base row, other languages in scheme_translations ----

const Scheme = z.object({
  id: z.string(),
  slug: z.string(),
  title: z.string(),
  summary: str,
  status: z.enum(["open", "soon", "changed", "shut"]),
  state: z.string(),
  category: str,
  fields: z.record(z.string(), z.unknown()).catch({}),
  source_name: str,
  source_url: str,
  licence: str,
  fetched_at: str,
  verified_at: str,
  women_relevance: z.enum(["women_only", "women_priority", "general"]).nullable(),
  is_stale: z.boolean(),
  closes_on: later,
});
const SchemeTranslation = z.object({ scheme_id: z.string(), locale: z.string(), title: z.string(), summary: str, body: Text });
const Tranche = z.object({
  id: z.string(),
  scheme_id: z.string(),
  position: z.number(),
  label: Bi,
  min_paise: z.number().nullable(),
  max_paise: z.number().nullable(),
  raw_text: Bi,
});
const Attribution = z.object({ scheme_id: z.string(), source_name: z.string(), source_url: z.string(), licence: z.string(), fetched_at: z.string() });

async function readSchemes(db: Db, locale: Locale, filter: (q: Query) => Query) {
  const base = await read(db, "schemes_public", Scheme, filter);
  if (!base.length) return [];
  const ids = base.map((s) => s.id);
  const [translations, tranches] = await Promise.all([
    read(db, "scheme_translations_public", SchemeTranslation, (q) => q.in("scheme_id", ids).in("locale", locales(locale))),
    read(db, "scheme_tranches_public", Tranche, (q) => q.in("scheme_id", ids).order("position")),
  ]);
  return base.map((s) => {
    const own = translations.find((r) => r.scheme_id === s.id && r.locale === locale);
    const en = translations.find((r) => r.scheme_id === s.id && r.locale === "en");
    const { t, fellBack } = localise(locale);
    const bands = tranches.filter((b) => b.scheme_id === s.id).map((b) => ({ ...b, label: t(b.label), raw_text: t(b.raw_text) }));
    return {
      ...s,
      title: own?.title ?? s.title,
      summary: own?.summary ?? s.summary,
      body: (own ?? en)?.body ?? null,
      tranches: bands,
      fellBack: (locale !== "en" && !own) || fellBack(),
    };
  });
}

/** Published schemes by title; `is_stale` drives the undismissable 90-day banner (commitment 4). */
export async function getSchemes(db: Db, locale: Locale) {
  return readSchemes(db, locale, (q) => q.order("title"));
}

/** The public lists (home, /schemes): women-only first, then women-priority. General schemes stay reachable by their own page. */
export async function getWomenSchemes(db: Db, locale: Locale) {
  // 'women_only' sorts before 'women_priority'.
  return readSchemes(db, locale, (q) => q.in("women_relevance", ["women_only", "women_priority"]).order("women_relevance").order("title"));
}

/** The categories a scheme alert can be about: those of the schemes on the public lists. */
export async function getAlertCategories(db: Db) {
  const rows = await read(db, "schemes_public", z.object({ category: str }), (q) => q.in("women_relevance", ["women_only", "women_priority"]));
  return [...new Set(rows.flatMap((r) => (r.category ? [r.category] : [])))].sort();
}

const SyncStatus = z.object({ sources: z.array(z.string()), last_sync: str, awaiting: z.number() });

/** Which sources have really synced, when, and how many changes wait for review (0021); null until that view exists. */
export async function getSyncStatus(db: Db) {
  const [row] = await read(db, "scheme_sync_public", SyncStatus);
  return row ?? null;
}

export async function getSchemeBySlug(db: Db, slug: string, locale: Locale) {
  const [scheme] = await readSchemes(db, locale, (q) => q.eq("slug", slug));
  if (!scheme) return null;
  const attributions = await read(db, "attributions_public", Attribution, (q) => q.eq("scheme_id", scheme.id));
  return { ...scheme, attributions };
}

/** Every published scheme's provenance records, for the public attributions page (TDD §8.10). */
export async function getAttributions(db: Db) {
  return read(db, "attributions_public", Attribution, (q) => q.order("source_name"));
}

const SchemeLink = z.object({ scheme_id: z.string(), position: z.number() });

/** Schemes linked to a pillar or an article (GAP 6), in the order staff set. Empty until 0017 is applied. */
export async function getRelatedSchemes(db: Db, locale: Locale, of: "pillar" | "article", id: string) {
  const links = await read(db, `${of}_schemes_public`, SchemeLink, (q) => q.eq(`${of}_id`, id).order("position"));
  if (!links.length) return [];
  const schemes = await readSchemes(db, locale, (q) => q.in("id", links.map((l) => l.scheme_id)));
  return links.flatMap((l) => schemes.filter((s) => s.id === l.scheme_id));
}

// Page-slot images (GAP 1) ------------------------------------------------------

const ImageRow = z.object({
  variants: z.record(z.string(), z.string()).catch({}),
  width: z.number().nullable(),
  height: z.number().nullable(),
  alt_text: Bi,
  published_locales: z.array(z.string()),
});
const SlotRow = ImageRow.extend({ slot: z.string() });
const PathRow = ImageRow.extend({ public_path: z.string() });
export type SlotImage = { variants: Record<string, string>; width: number | null; height: number | null; alt: string };

const toImage = (r: z.output<typeof ImageRow>, locale: Locale): SlotImage | null =>
  r.published_locales.includes(locale) && Object.keys(r.variants).length
    ? { variants: r.variants, width: r.width, height: r.height, alt: r.alt_text?.[locale] ?? "" }
    : null;

/** One image per slot key (admin media/slots.ts); a Hindi page gets only images published with Hindi alt text (commitment 7). Empty until 0017 is applied. */
export async function getSlotImages(db: Db, locale: Locale): Promise<Record<string, SlotImage>> {
  const rows = await read(db, "media_slots_public", SlotRow);
  return Object.fromEntries(
    rows.flatMap((r) => {
      const image = toImage(r, locale);
      return image ? [[r.slot, image]] : [];
    }),
  );
}

// Page metadata ----------------------------------------------------------------

const Seo = z.object({
  title: str,
  description: str,
  noindex: z.boolean(),
  canonical_path: later,
  og_image_variants: z.record(z.string(), z.string()).nullable().catch(null),
  og_image_alt: Bi,
});

/** What staff set for one page in one language (admin SEO); null while the page uses its defaults. */
export async function getSeo(db: Db, path: string, locale: Locale) {
  const [row] = await read(db, "seo_fields_public", Seo, (q) => q.eq("path", path).eq("locale", locale));
  if (!row) return null;
  // The largest published size; search engines and chat apps scale it down.
  const image = Object.entries(row.og_image_variants ?? {}).sort(([a], [b]) => Number(b) - Number(a))[0]?.[1] ?? null;
  return { title: row.title, description: row.description, noindex: row.noindex, canonical_path: row.canonical_path, image, image_alt: row.og_image_alt?.[locale] ?? "" };
}

// Search and gallery (0026) -------------------------------------------------

export const SEARCH_MAX = 100;

/** Visitor text to a prefix tsquery ("women:* & loan:*"): letters, marks and digits only, at most 8 words; "" when nothing is left. */
export function toSearchQuery(raw: string): string {
  const words = raw.slice(0, SEARCH_MAX).toLowerCase().match(/[\p{L}\p{M}\p{N}]+/gu) ?? [];
  return words.slice(0, 8).map((w) => `${w}:*`).join(" & ");
}

const Hit = z.object({ kind: z.enum(["scheme", "article", "project"]), id: z.string(), slug: z.string(), locale: z.string(), title: z.string(), summary: str });
const HIT_BASE = { scheme: "/schemes", article: "/knowledge", project: "/projects" } as const;

// Schemes are written in English until their Hindi is, so a Hindi question also looks for these English words.
// Keys are the start of a word, without the dot below (ज for ज़). shortcut: common needs only, drop it once schemes have Hindi.
const HINDI_NEEDS: Record<string, string> = {
  "सिलाई": "tailoring sewing", "बिजनेस": "business", "व्यवसाय": "business", "कारोबार": "business", "उद्यम": "business", "शुरू": "business",
  "लोन": "loan", "ऋण": "loan", "कर्ज": "loan", "गारंटी": "collateral", "बैंक": "bank", "ट्रेनिंग": "training", "प्रशिक्षण": "training", "हुनर": "skill", "कौशल": "skill",
  "नौकरी": "job employment", "रोजगार": "job employment", "समूह": "group", "किसान": "farmer", "खेती": "farmer", "पेंशन": "pension", "विधवा": "widow",
  "गर्भवती": "pregnant", "प्रसव": "pregnant", "स्वास्थ्य": "health", "इलाज": "health", "बेटी": "girl daughter", "बेटियों": "girl daughter", "लडकी": "girl", "लडकियों": "girl", "कन्या": "girl",
  "शादी": "marriage", "विवाह": "marriage", "पढाई": "school college", "शिक्षा": "school college", "छात्रवृत्ति": "scholarship", "छात्रावास": "hostel", "हॉस्टल": "hostel", "हिंसा": "violence",
};

/** "मुझे लोन चाहिए" to ["loan:*"]. */
export function hindiNeeds(raw: string): string[] {
  const words = raw.slice(0, SEARCH_MAX).normalize("NFC").replace(/\u093c/g, "").match(/[\p{L}\p{M}]+/gu) ?? [];
  const found = Object.keys(HINDI_NEEDS).filter((key) => words.some((w) => w.startsWith(key)));
  return [...new Set(found.flatMap((key) => (HINDI_NEEDS[key] ?? "").split(" ")))].map((w) => `${w}:*`);
}

/** Published women's schemes, articles and projects matching every word, or else any longer word; a Hindi page gets English per item where Hindi is not published. */
export async function searchSite(db: Db, locale: Locale, raw: string) {
  const query = toSearchQuery(raw);
  if (!query) return [];
  // shortcut: ranks at most 200 matches here (a view cannot order by ts_rank through PostgREST); add an rpc with ts_rank if the site outgrows that.
  const find = (words: string) => read(db, "search_public", Hit, (q) =>
    q.in("locale", locales(locale)).textSearch("search_vector", words, { config: "simple" }).order("kind").order("title").limit(200));
  let rows = await find(query);
  // A whole sentence rarely matches word for word: then any of its longer words will do.
  const any = [...(query.includes(" & ") ? query.split(" & ").filter((w) => w.length > 6) : []), ...hindiNeeds(raw)];
  if (!rows.length && any.length) rows = await find(any.join(" | "));
  // Best match first: a searched word counts double in the title.
  const terms = (any.length ? any : query.split(" & ")).map((w) => w.slice(0, -2));
  const count = (text: string | null) => {
    const words = (text ?? "").toLowerCase().match(/[\p{L}\p{M}\p{N}]+/gu) ?? [];
    return terms.filter((term) => words.some((w) => w.startsWith(term))).length;
  };
  return byLocale(rows, (r) => `${r.kind}:${r.id}`, locale)
    .map((r) => ({ ...r, href: `${HIT_BASE[r.kind]}/${r.slug}`, score: 2 * count(r.title) + count(r.summary) }))
    .sort((a, b) => b.score - a.score)
    .slice(0, 50);
}

const GalleryRow = ImageRow.extend({ id: z.string(), caption: Bi });

/** Newest published images with consent on file; like page slots, a Hindi page gets only images published with Hindi alt text (commitment 7). */
export async function getGallery(db: Db, locale: Locale) {
  // shortcut: newest 60 images, no paging; add paging or albums when the library passes that.
  const rows = await read(db, "media_gallery_public", GalleryRow, (q) => q.order("published_at", { ascending: false }).limit(60));
  return rows.flatMap((r) => {
    const alt = r.alt_text?.[locale]?.trim();
    if (!alt || !r.published_locales.includes(locale) || !Object.keys(r.variants).length) return [];
    return [{ id: r.id, variants: r.variants, width: r.width, height: r.height, alt, caption: r.caption?.[locale] ?? null }];
  });
}
