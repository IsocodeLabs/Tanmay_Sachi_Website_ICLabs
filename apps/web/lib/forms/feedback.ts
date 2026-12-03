import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { looksLikeSpam, overRateLimit } from "./guard.ts";

/*
 * "Was this useful?" under an article (article_feedback in 0003). Anonymous:
 * no name or address is asked for. The database accepts feedback only for a
 * published article (0007).
 */

/** The three answers in the Approved Design's order. */
export const FEEDBACK_ANSWERS = [
  ["yes", "Yes"],
  ["partly", "Partly"],
  ["no", "No"],
] as const;

export const feedbackSchema = z.object({
  slug: z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/),
  answer: z.enum(FEEDBACK_ANSWERS.map(([value]) => value) as [string, ...string[]]),
});

export type FeedbackState = { status: "idle" } | { status: "sent" } | { status: "limited" } | { status: "error" };

/**
 * Saves one answer with the public key. The table has a yes/no column, so
 * "Partly" is stored as not helpful with the comment "partly" (the form has no
 * free-text box, so the comment is otherwise unused).
 */
export async function saveArticleFeedback(
  db: SupabaseClient | null,
  form: FormData,
  locale: string,
  ip: string,
): Promise<FeedbackState> {
  if (looksLikeSpam(form)) return { status: "sent" };
  const parsed = feedbackSchema.safeParse({ slug: form.get("slug"), answer: form.get("answer") });
  if (!parsed.success || !db) return { status: "error" };
  if (await overRateLimit(db, "feedback", ip, 20)) return { status: "limited" };

  const { data, error: findError } = await db
    .from("articles_public")
    .select("id")
    .eq("slug", parsed.data.slug)
    .limit(1)
    .maybeSingle();
  if (findError || !data) {
    console.error("feedback article lookup failed", findError?.code ?? "not_published");
    return { status: "error" };
  }

  const { answer } = parsed.data;
  const { error } = await db.from("article_feedback").insert({
    article_id: data.id,
    locale,
    helpful: answer === "yes",
    comment: answer === "partly" ? "partly" : null,
  });
  if (error) {
    console.error("article feedback insert failed", error.code);
    return { status: "error" };
  }
  return { status: "sent" };
}
