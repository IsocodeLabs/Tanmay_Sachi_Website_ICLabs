"use server";

import { revalidatePath, revalidateTag } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import type { FormState } from "@/components/admin/content-form";
import { dbErrorMessage } from "@/lib/admin/db-errors";
import { parseSources } from "@/lib/content/article";
import { ARTICLES, saveTranslations, setPublished } from "@/lib/admin/translated";
import { adminDb, requireStaff } from "@/lib/supabase/admin";

/*
 * Articles (TDD §9.1 "Articles and site pages", §9.4). Runs as the signed-in
 * staff member; row-level security decides what is allowed. Body text is
 * stored as {"text": "..."} until the public article page renders structured content.
 */

const text = (max: number) => z.string().trim().max(max);

const articleSchema = z.object({
  slug: z.string().trim().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, "slug"),
  kind: z.enum(["guide", "research", "field_note", "method_note", "data_note"]),
  read_minutes: z.string().trim().regex(/^\d{0,3}$/, "read_minutes"),
  related_schemes: text(2000).default(""),
  sources: text(20_000).default(""),
  en_title: text(200).min(1, "en_title"),
  en_summary: text(1000),
  en_target_keyword: text(100),
  en_topic: text(100),
  en_side_note: text(300),
  en_body: text(100_000),
  hi_title: text(200),
  hi_summary: text(1000),
  hi_target_keyword: text(100),
  hi_topic: text(100),
  hi_side_note: text(300),
  hi_body: text(100_000),
});

const FIELD_MESSAGES: Record<string, string> = {
  slug: "The web address may use only lower-case letters, numbers and single hyphens.",
  read_minutes: "Reading time must be a whole number of minutes.",
  en_title: "An English title is required.",
};

export async function saveArticle(id: string | null, _prev: FormState, form: FormData): Promise<FormState> {
  const staff = await requireStaff();
  const values = Object.fromEntries([...form.entries()].map(([k, v]) => [k, String(v)]));
  const parsed = articleSchema.safeParse(values);
  if (!parsed.success) {
    return { status: "error", message: FIELD_MESSAGES[parsed.error.issues[0]?.message ?? ""] ?? "Check the form.", field: parsed.error.issues[0]?.path.join("."), values };
  }
  const v = parsed.data;
  const sources = parseSources(v.sources);
  if ("error" in sources) return { status: "error", message: sources.error, field: "sources", values };
  const db = await adminDb();
  const slugs = [...new Set(v.related_schemes.split(",").map((s) => s.trim()).filter(Boolean))];
  const { data: schemes } = slugs.length ? await db.from("schemes").select("id, slug").in("slug", slugs) : { data: [] };
  const missing = slugs.filter((s) => !schemes?.some((x) => x.slug === s));
  if (missing.length) return { status: "error", message: `No scheme has the web address ${missing.join(", ")}.`, field: "related_schemes", values };

  const article = { slug: v.slug, kind: v.kind, read_minutes: v.read_minutes ? Number(v.read_minutes) : null, sources: sources.sources, updated_by: staff.id };
  const saved = id
    ? await db.from("articles").update(article).eq("id", id).select("id").single()
    : await db.from("articles").insert({ ...article, created_by: staff.id }).select("id").single();
  if (saved.error) {
    console.error("article save failed", saved.error.code);
    return { status: "error", message: dbErrorMessage(saved.error), field: saved.error.code === "23505" ? "slug" : undefined, values };
  }

  const failed = await saveTranslations(db, ARTICLES, saved.data.id, [
    { locale: "en", title: v.en_title, summary: v.en_summary || null, body: { text: v.en_body }, target_keyword: v.en_target_keyword || null, topic: v.en_topic || null, side_note: v.en_side_note || null },
    { locale: "hi", title: v.hi_title, summary: v.hi_summary || null, body: { text: v.hi_body }, target_keyword: v.hi_target_keyword || null, topic: v.hi_topic || null, side_note: v.hi_side_note || null },
  ]);
  if (failed) return { status: "error", message: failed, values };

  // Replace the links. With none to save, a failed delete is ignored: before migration 0017 the table does not exist.
  const cleared = await db.from("article_schemes").delete().eq("article_id", saved.data.id);
  if (slugs.length) {
    const links = slugs.map((s, position) => ({ article_id: saved.data.id, scheme_id: schemes!.find((x) => x.slug === s)!.id, position }));
    const linked = cleared.error ?? (await db.from("article_schemes").insert(links)).error;
    if (linked) {
      console.error("article schemes save failed", linked.code);
      return { status: "error", message: dbErrorMessage(linked), values };
    }
  }

  revalidateArticle(v.slug);
  redirect(`/admin/articles/${saved.data.id}?saved=1`);
}

/** Publish or withdraw one language of an article. English publishes the article itself. */
export async function setArticlePublished(id: string, locale: "en" | "hi", publish: boolean) {
  const staff = await requireStaff();
  const db = await adminDb();
  const message = await setPublished(db, ARTICLES, id, locale, publish, staff.id);
  if (message) return { ok: false, message };
  const { data } = await db.from("articles").select("slug").eq("id", id).single();
  if (data) revalidateArticle(data.slug);
  revalidatePath(`/admin/articles/${id}`);
  return { ok: true, message: "" };
}

function revalidateArticle(slug: string) {
  revalidateTag("articles");
  for (const locale of ["en", "hi"]) {
    revalidatePath(`/${locale}/knowledge`);
    revalidatePath(`/${locale}/knowledge/${slug}`);
  }
}
