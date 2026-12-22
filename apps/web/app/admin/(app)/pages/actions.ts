"use server";

import { revalidatePath, revalidateTag } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import type { FormState } from "@/components/admin/content-form";
import { dbErrorMessage } from "@/lib/admin/db-errors";
import { PAGES, saveTranslations, setPublished } from "@/lib/admin/translated";
import { adminDb, requireStaff } from "@/lib/supabase/admin";
import { PAGE_KEYS } from "./fields";

// Site pages (TDD §9.1): About and the legal pages, by key.

const schema = z.object({
  key: z.enum(PAGE_KEYS, "key"),
  en_title: z.string().trim().min(1, "en_title").max(200),
  en_target_keyword: z.string().trim().max(100),
  en_body: z.string().trim().max(100_000),
  hi_title: z.string().trim().max(200),
  hi_target_keyword: z.string().trim().max(100),
  hi_body: z.string().trim().max(100_000),
});

const MESSAGES: Record<string, string> = {
  key: "Choose which page of the site this text is for.",
  en_title: "An English title is required.",
};

export async function savePage(id: string | null, _prev: FormState, form: FormData): Promise<FormState> {
  const staff = await requireStaff();
  const values = Object.fromEntries([...form.entries()].map(([k, v]) => [k, String(v)]));
  const parsed = schema.safeParse(values);
  if (!parsed.success) return { status: "error", message: MESSAGES[parsed.error.issues[0]?.message ?? ""] ?? "Check the form.", field: parsed.error.issues[0]?.path.join("."), values };
  const v = parsed.data;
  const db = await adminDb();

  const saved = id
    ? await db.from("pages").update({ key: v.key, updated_by: staff.id }).eq("id", id).select("id").single()
    : await db.from("pages").insert({ key: v.key, created_by: staff.id, updated_by: staff.id }).select("id").single();
  if (saved.error) {
    console.error("page save failed", saved.error.code);
    return { status: "error", message: dbErrorMessage(saved.error), field: saved.error.code === "23505" ? "key" : undefined, values };
  }
  const failed = await saveTranslations(db, PAGES, saved.data.id, [
    { locale: "en", title: v.en_title, target_keyword: v.en_target_keyword || null, body: { text: v.en_body } },
    { locale: "hi", title: v.hi_title, target_keyword: v.hi_target_keyword || null, body: { text: v.hi_body } },
  ]);
  if (failed) return { status: "error", message: failed, values };
  revalidatePage(v.key);
  redirect(`/admin/pages/${saved.data.id}?saved=1`);
}

export async function setPagePublished(id: string, locale: "en" | "hi", publish: boolean) {
  const staff = await requireStaff();
  const db = await adminDb();
  const message = await setPublished(db, PAGES, id, locale, publish, staff.id);
  if (message) return { ok: false, message };
  const { data } = await db.from("pages").select("key").eq("id", id).single();
  if (data) revalidatePage(data.key);
  revalidatePath(`/admin/pages/${id}`);
  return { ok: true, message: "" };
}

function revalidatePage(key: string) {
  revalidateTag(`page:${key}`);
  for (const locale of ["en", "hi"]) revalidatePath(`/${locale}/${key}`);
}
