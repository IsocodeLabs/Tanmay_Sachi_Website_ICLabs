"use server";

import { revalidatePath, revalidateTag } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import type { FormState } from "@/components/admin/content-form";
import { dbErrorMessage } from "@/lib/admin/db-errors";
import { METRICS } from "@/lib/content/queries";
import { adminDb, requireStaff } from "@/lib/supabase/admin";

/*
 * Home-page figures (content map GAP 9, commitment 1). A value needs a source
 * and a person who checked it; ticking the box records who and when, and the
 * date is kept while the value and source stay the same.
 */

const t = (max: number) => z.string().trim().max(max);

const schema = z.object({
  key: z.enum(METRICS.map(([key]) => key) as [string, ...string[]]),
  value: z.string().trim().regex(/^(\d{1,12}(\.\d{1,4})?)?$/, "value"),
  unit: t(20),
  source_name: t(200),
  source_url: z.string().trim().regex(/^(https?:\/\/\S+)?$/, "source_url").max(2000),
  verified: z.string().optional(),
  is_published: z.string().optional(),
  en_label: t(200),
  hi_label: t(200),
});

const MESSAGES: Record<string, string> = {
  value: "The value must be a number, for example 1200 or 12.5.",
  source_url: "The source web address must start with https:// or http://.",
};

export async function saveMetric(id: string | null, _prev: FormState, form: FormData): Promise<FormState> {
  const staff = await requireStaff();
  const values = Object.fromEntries([...form.entries()].map(([k, v]) => [k, String(v)]));
  const parsed = schema.safeParse(values);
  if (!parsed.success) return { status: "error", message: MESSAGES[parsed.error.issues[0]?.message ?? ""] ?? "Check the form.", field: parsed.error.issues[0]?.path.join("."), values };
  const v = parsed.data;
  const value = v.value ? Number(v.value) : null;
  const verified = v.verified === "on";
  const publish = v.is_published === "on";
  if (value !== null && !(v.source_name && v.source_url && verified))
    return { status: "error", message: "A value needs its source, the source's web address and the checked box.", field: !v.source_name ? "source_name" : !v.source_url ? "source_url" : "verified", values };
  if (publish && !verified) return { status: "error", message: "Only a checked figure can be shown on the site.", field: "verified", values };

  const db = await adminDb();
  const { data: prev } = id ? await db.from("metrics").select("value, source_url, verified_at, verified_by, published_at").eq("id", id).maybeSingle() : { data: null };
  const unchanged = prev?.verified_at && (prev.value === null ? null : Number(prev.value)) === value && prev.source_url === (v.source_url || null);
  const row = {
    key: v.key,
    label: v.en_label ? { en: v.en_label, ...(v.hi_label ? { hi: v.hi_label } : {}) } : null,
    value,
    unit: v.unit || null,
    source_name: v.source_name || null,
    source_url: v.source_url || null,
    verified_at: verified ? (unchanged ? prev.verified_at : new Date().toISOString()) : null,
    verified_by: verified ? (unchanged ? prev.verified_by : staff.id) : null,
    is_published: publish,
    published_at: publish ? (prev?.published_at ?? new Date().toISOString()) : null,
    updated_by: staff.id,
  };
  const saved = id
    ? await db.from("metrics").update(row).eq("id", id).select("id").single()
    : await db.from("metrics").insert({ ...row, created_by: staff.id }).select("id").single();
  if (saved.error) {
    console.error("metric save failed", saved.error.code);
    // 23505 here is the key, not a web address.
    const message = saved.error.code === "23505" ? "That figure already has a record; edit it from the list." : dbErrorMessage(saved.error);
    return { status: "error", message, field: saved.error.code === "23505" ? "key" : undefined, values };
  }

  revalidateTag("metrics");
  for (const locale of ["en", "hi"]) {
    revalidatePath(`/${locale}`);
    revalidatePath(`/${locale}/partner`);
  }
  redirect(`/admin/metrics/${saved.data.id}?saved=1`);
}
