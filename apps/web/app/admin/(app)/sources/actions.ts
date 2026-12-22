"use server";

import { revalidateTag } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import type { FormState } from "@/components/admin/content-form";
import { dbErrorMessage } from "@/lib/admin/db-errors";
import { adminDb, requireStaff } from "@/lib/supabase/admin";
import { ADAPTERS, METHOD_KEYS } from "./fields";

/* Scheme sources (Agreement 3.4). Administrators only, in the database too (0004). */

const schema = z.object({
  name: z.string().trim().min(1, "Give the source a name.").max(120, "The name can be up to 120 characters."),
  base_url: z.url({ protocol: /^https$/, error: "The address must be a full web address starting with https://." }).max(500, "That address is too long."),
  access_method: z.enum(METHOD_KEYS, "Choose how the source is read."),
  licence: z.string().trim().min(1, "Enter the licence, or “none published”.").max(300, "The licence can be up to 300 characters."),
  crawl_policy: z.string().trim().max(500, "The crawl policy can be up to 500 characters."),
});
const readerSchema = z.enum(ADAPTERS.map(([k]) => k), "Choose a reader.");

/** Add a source (id null) or change one. The reader is set once: stored records belong to it. */
export async function saveSource(id: string | null, _prev: FormState, form: FormData): Promise<FormState> {
  await requireStaff("administrator");
  const values = Object.fromEntries([...form.entries()].map(([k, v]) => [k, String(v)]));
  const fail = (message: string, field?: string): FormState => ({ status: "error", message, field, values });
  const parsed = schema.safeParse({ ...values, base_url: values.base_url?.trim() });
  if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? "Check the form.", parsed.error.issues[0]?.path.join("."));
  const row = { ...parsed.data, crawl_policy: parsed.data.crawl_policy || null, is_enabled: values.is_enabled === "on" };

  const db = await adminDb();
  let error: { code?: string; message?: string } | null;
  if (id) {
    const { data, error: e } = await db.from("sources").update(row).eq("id", id).select("id");
    error = e ?? (data.length ? null : { code: "42501" }); // row-level security hides the row instead of raising
  } else {
    const reader = readerSchema.safeParse(values.adapter_key);
    if (!reader.success) return fail("Choose a reader.", "adapter_key");
    ({ error } = await db.from("sources").insert({ ...row, adapter_key: reader.data }));
  }
  if (error) {
    console.error("source save failed", error.code);
    return fail(error.code === "23505" ? "That reader already has a source. Change the existing one instead." : dbErrorMessage(error), error.code === "23505" ? "adapter_key" : undefined);
  }
  revalidateTag("schemes"); // the home and schemes pages name the sources that have synced
  redirect("/admin/sources?saved=1");
}
