import type { SupabaseClient } from "@supabase/supabase-js";
import { dbErrorMessage } from "./db-errors";

/*
 * Shared saving and publishing for bilingual content (TDD §7.1, §9.4): a base
 * row with is_published / published_at, and one translation row per locale
 * with its own status and approver. English publishes the base row; Hindi is
 * published separately.
 */

export type Kind = { base: "articles" | "pages" | "projects" | "pillars"; translations: string; fk: string };

export const ARTICLES: Kind = { base: "articles", translations: "article_translations", fk: "article_id" };
export const PAGES: Kind = { base: "pages", translations: "page_translations", fk: "page_id" };
export const PROJECTS: Kind = { base: "projects", translations: "project_translations", fk: "project_id" };
export const PILLARS: Kind = { base: "pillars", translations: "pillar_translations", fk: "pillar_id" };

/** Upserts English and any Hindi translation that has a title; Hindi stays optional. */
export async function saveTranslations(db: SupabaseClient, kind: Kind, id: string, rows: Array<Record<string, unknown> & { locale: string; title: string }>) {
  const present = rows.filter((r) => r.title).map((r) => ({ ...r, [kind.fk]: id }));
  const { error } = await db.from(kind.translations).upsert(present, { onConflict: `${kind.fk},locale` });
  if (error) console.error(`${kind.translations} save failed`, error.code);
  return error ? dbErrorMessage(error) : null;
}

/** Publishes or withdraws one language. Returns an error message, or null. */
export async function setPublished(db: SupabaseClient, kind: Kind, id: string, locale: "en" | "hi", publish: boolean, staffId: string) {
  const now = new Date().toISOString();
  const tr = await db
    .from(kind.translations)
    .update(publish ? { status: "published", approved_by: staffId, approved_at: now } : { status: "draft" })
    .eq(kind.fk, id)
    .eq("locale", locale);
  if (tr.error) return dbErrorMessage(tr.error);
  if (locale !== "en") return null;

  const { data: current } = await db.from(kind.base).select("published_at").eq("id", id).single();
  const base = await db
    .from(kind.base)
    .update({ is_published: publish, published_at: publish ? (current?.published_at ?? now) : current?.published_at, updated_by: staffId })
    .eq("id", id);
  if (base.error) {
    // Keep the two rows consistent if the base row refused (e.g. a completed project without its outcomes).
    if (publish) await db.from(kind.translations).update({ status: "draft" }).eq(kind.fk, id).eq("locale", "en");
    return dbErrorMessage(base.error);
  }
  return null;
}
