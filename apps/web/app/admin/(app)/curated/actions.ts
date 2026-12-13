"use server";

import { revalidatePath, revalidateTag } from "next/cache";
import { redirect } from "next/navigation";
import { dbErrorMessage } from "@/lib/admin/db-errors";
import { adminDb, requireStaff } from "@/lib/supabase/admin";

/* Curated questions on the Ask page (TDD §9.1): staff add, order and publish them. */

const back = (error?: { code?: string; message: string } | null) => {
  if (error) {
    console.error("curated question change failed", error.code);
    redirect(`/admin/curated?error=${encodeURIComponent(dbErrorMessage(error))}`);
  }
  revalidateTag("curated-questions");
  for (const locale of ["en", "hi"]) revalidatePath(`/${locale}/ask`);
  redirect("/admin/curated");
};

export async function addQuestion(form: FormData) {
  const staff = await requireStaff();
  const en = String(form.get("en") ?? "").trim();
  const hi = String(form.get("hi") ?? "").trim();
  if (!en || en.length > 300 || hi.length > 300) redirect(`/admin/curated?error=${encodeURIComponent("A question needs English text, up to 300 characters.")}`);
  const db = await adminDb();
  const { data: last } = await db.from("curated_questions").select("position").order("position", { ascending: false }).limit(1).maybeSingle();
  const { error } = await db.from("curated_questions").insert({
    question: hi ? { en, hi } : { en },
    position: (last?.position ?? 0) + 1,
    created_by: staff.id,
    updated_by: staff.id,
  });
  back(error);
}

export async function setQuestionPublished(id: string, publish: boolean) {
  const staff = await requireStaff();
  const { error } = await (await adminDb())
    .from("curated_questions")
    .update({ is_published: publish, published_at: publish ? new Date().toISOString() : null, updated_by: staff.id })
    .eq("id", id);
  back(error);
}

/** Swap positions with the neighbour above (-1) or below (+1). */
export async function moveQuestion(id: string, dir: -1 | 1) {
  const staff = await requireStaff();
  const db = await adminDb();
  const { data: rows, error } = await db.from("curated_questions").select("id, position").order("position").order("created_at");
  if (error || !rows) return back(error);
  const i = rows.findIndex((r) => r.id === id);
  const a = rows[i];
  const b = rows[i + dir];
  if (!a || !b) return back();
  // Renumber everything so ties from older rows cannot make a swap a no-op.
  const order = rows.map((r) => r.id);
  [order[i], order[i + dir]] = [b.id, a.id];
  for (const [n, rid] of order.entries()) {
    const { error: e } = await db.from("curated_questions").update({ position: n + 1, updated_by: staff.id }).eq("id", rid);
    if (e) return back(e);
  }
  back();
}

export async function deleteQuestion(id: string) {
  await requireStaff();
  const { error } = await (await adminDb()).from("curated_questions").delete().eq("id", id);
  back(error);
}

const slugList = (v: FormDataEntryValue | null) => [...new Set(String(v ?? "").split(",").map((s) => s.trim()).filter(Boolean))].slice(0, 50);

/** Save a question's short answer and replace the schemes and articles that go with it (GAP 18), given as web addresses separated by commas. */
export async function saveQuestion(id: string, form: FormData) {
  const staff = await requireStaff();
  const db = await adminDb();
  const fail = (message: string) => redirect(`/admin/curated?error=${encodeURIComponent(message)}`);
  const en = String(form.get("answer_en") ?? "").trim();
  const hi = String(form.get("answer_hi") ?? "").trim();
  if (en.length > 1000 || hi.length > 1000 || (hi && !en)) return fail("An answer needs English text, up to 1,000 characters in each language.");
  const want = { schemes: slugList(form.get("schemes")), articles: slugList(form.get("articles")) };
  const found = { schemes: [] as { id: string; slug: string }[], articles: [] as { id: string; slug: string }[] };
  for (const table of ["schemes", "articles"] as const) {
    if (!want[table].length) continue;
    const { data, error } = await db.from(table).select("id, slug").in("slug", want[table]);
    if (error) return back(error);
    const missing = want[table].filter((s) => !data.some((x) => x.slug === s));
    if (missing.length) return fail(`No ${table === "schemes" ? "scheme" : "article"} has the web address ${missing.join(", ")}.`);
    found[table] = data;
  }
  const { error: answerError } = await db.from("curated_questions").update({ answer: en ? (hi ? { en, hi } : { en }) : null, updated_by: staff.id }).eq("id", id);
  if (answerError) return back(answerError);
  for (const [table, col, rows] of [
    ["curated_question_schemes", "scheme_id", found.schemes],
    ["curated_question_articles", "article_id", found.articles],
  ] as const) {
    const { error } = await db.from(table).delete().eq("question_id", id);
    if (error) return back(error);
    if (rows.length) {
      const { error: e } = await db.from(table).insert(rows.map((r) => ({ question_id: id, [col]: r.id })));
      if (e) return back(e);
    }
  }
  back();
}
