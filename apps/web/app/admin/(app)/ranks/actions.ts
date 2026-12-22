"use server";

import { redirect } from "next/navigation";
import type { FormState } from "@/components/admin/content-form";
import { dbErrorMessage } from "@/lib/admin/db-errors";
import { adminDb, requireStaff } from "@/lib/supabase/admin";

/* Keyword ranks (Agreement 3.5): staff list the keywords, an administrator sets the limit, the worker spends (0044). */

export async function addKeyword(_prev: FormState, form: FormData): Promise<FormState> {
  const staff = await requireStaff();
  const keyword = String(form.get("keyword") ?? "").normalize("NFC").trim().replace(/\s+/g, " ");
  const locale = form.get("locale") === "hi" ? "hi" : "en";
  const fail = (message: string, field?: string): FormState => ({ status: "error", message, field, values: { keyword, locale } });
  if (keyword.length < 2 || keyword.length > 100) return fail("Type a keyword of 2 to 100 characters.", "keyword");
  if (keyword.includes(":")) return fail("Leave the colon out. Google reads words such as “site:” as commands, and they cost five times as much.", "keyword");
  const { error } = await (await adminDb()).from("rank_keywords").insert({ keyword, locale, created_by: staff.id });
  if (error?.code === "23505") return fail("That keyword is in the list already for this language.", "keyword");
  if (error) {
    console.error("keyword save failed", error.code);
    return fail(dbErrorMessage(error));
  }
  redirect("/admin/ranks?done=added");
}

export async function setKeywordActive(id: string, active: boolean) {
  await requireStaff();
  const { error } = await (await adminDb()).from("rank_keywords").update({ is_active: active }).eq("id", id);
  if (error) {
    console.error("keyword change failed", error.code);
    redirect(`/admin/ranks?error=${encodeURIComponent(dbErrorMessage(error))}`);
  }
  redirect(`/admin/ranks?done=${active ? "on" : "off"}`);
}

export async function saveLimit(_prev: FormState, form: FormData): Promise<FormState> {
  const staff = await requireStaff("administrator");
  const limit = String(form.get("limit") ?? "").trim();
  const fail = (message: string, field?: string): FormState => ({ status: "error", message, field, values: { limit } });
  if (!/^\d{1,4}(\.\d{1,2})?$/.test(limit) || Number(limit) > 1000) return fail("Type an amount in US dollars from 0 to 1000, such as 5 or 2.50.", "limit");
  const { error } = await (await adminDb())
    .from("site_settings")
    .upsert({ key: "rank_monthly_limit_usd", value: Number(limit), updated_by: staff.id });
  if (error) {
    console.error("rank limit save failed", error.code);
    return fail(dbErrorMessage(error));
  }
  redirect("/admin/ranks?done=limit");
}
