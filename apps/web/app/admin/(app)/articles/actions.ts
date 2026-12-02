"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { dbErrorMessage } from "@/lib/admin/db-errors";
import { adminDb, requireStaff } from "@/lib/supabase/admin";

/*
 * Articles (TDD §9.1 "Articles and site pages", §9.4 publishing rules). Runs as
 * the signed-in staff member; row-level security decides what is allowed.
 * Body text is stored as {"text": "..."} until the public article page renders
 * structured content.
 */

export type ArticleFormState = { status: "idle" } | { status: "error"; message: string; values: Record<string, string> };

const text = (max: number) => z.string().trim().max(max);

const articleSchema = z.object({
  slug: z.string().trim().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, "slug"),
  kind: z.enum(["guide", "research", "field_note"]),
  read_minutes: z.string().trim().regex(/^\d{0,3}$/, "read_minutes"),
  en_title: text(200).min(1, "en_title"),
  en_summary: text(1000),
  en_body: text(100_000),
  hi_title: text(200),
  hi_summary: text(1000),
  hi_body: text(100_000),
});

const FIELD_MESSAGES: Record<string, string> = {
  slug: "The web address may use only lower-case letters, numbers and single hyphens.",
  read_minutes: "Reading time must be a whole number of minutes.",
  en_title: "An English title is required.",
};

export async function saveArticle(id: string | null, _prev: ArticleFormState, form: FormData): Promise<ArticleFormState> {
  const staff = await requireStaff();
  const values = Object.fromEntries([...form.entries()].map(([k, v]) => [k, String(v)]));
  const parsed = articleSchema.safeParse(values);
  if (!parsed.success) {
    return { status: "error", message: FIELD_MESSAGES[parsed.error.issues[0]?.message ?? ""] ?? "Check the form.", values };
  }
  const v = parsed.data;
  const db = await adminDb();

  const article = {
    slug: v.slug,
    kind: v.kind,
    read_minutes: v.read_minutes ? Number(v.read_minutes) : null,
    updated_by: staff.id,
  };
  const saved = id
    ? await db.from("articles").update(article).eq("id", id).select("id").single()
    : await db.from("articles").insert({ ...article, created_by: staff.id }).select("id").single();
  if (saved.error) {
    console.error("article save failed", saved.error.code);
    return { status: "error", message: dbErrorMessage(saved.error), values };
  }
  const articleId = saved.data.id;

  const translations = [
    { locale: "en", title: v.en_title, summary: v.en_summary, body: v.en_body },
    { locale: "hi", title: v.hi_title, summary: v.hi_summary, body: v.hi_body },
  ]
    .filter((t) => t.title) // Hindi is optional until the Foundation supplies it
    .map((t) => ({ article_id: articleId, locale: t.locale, title: t.title, summary: t.summary || null, body: { text: t.body } }));
  const tr = await db.from("article_translations").upsert(translations, { onConflict: "article_id,locale" });
  if (tr.error) {
    console.error("article translation save failed", tr.error.code);
    return { status: "error", message: dbErrorMessage(tr.error), values };
  }

  revalidateArticle(v.slug);
  redirect(`/admin/articles/${articleId}?saved=1`);
}

/** Publish or withdraw one language of an article. English publishes the article itself. */
export async function setArticlePublished(id: string, locale: "en" | "hi", publish: boolean) {
  const staff = await requireStaff();
  const db = await adminDb();
  const now = new Date().toISOString();

  const tr = await db
    .from("article_translations")
    .update(publish ? { status: "published", approved_by: staff.id, approved_at: now } : { status: "draft" })
    .eq("article_id", id)
    .eq("locale", locale);
  if (tr.error) return { ok: false, message: dbErrorMessage(tr.error) };

  if (locale === "en") {
    const { data: current } = await db.from("articles").select("published_at").eq("id", id).single();
    const art = await db
      .from("articles")
      .update({ is_published: publish, published_at: publish ? (current?.published_at ?? now) : current?.published_at, updated_by: staff.id })
      .eq("id", id)
      .select("slug")
      .single();
    if (art.error) return { ok: false, message: dbErrorMessage(art.error) };
    revalidateArticle(art.data.slug);
  }
  revalidatePath(`/admin/articles/${id}`);
  return { ok: true, message: "" };
}

function revalidateArticle(slug: string) {
  for (const locale of ["en", "hi"]) {
    revalidatePath(`/${locale}/knowledge`);
    revalidatePath(`/${locale}/knowledge/${slug}`);
  }
}
