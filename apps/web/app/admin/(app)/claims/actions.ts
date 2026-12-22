"use server";

import { revalidatePath, revalidateTag } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import type { FormState } from "@/components/admin/content-form";
import { dbErrorMessage } from "@/lib/admin/db-errors";
import { adminDb, requireStaff } from "@/lib/supabase/admin";

/* What the Foundation has not yet proven, said plainly (TDD §7.3), on the Accountability page. */

const t = (max: number) => z.string().trim().max(max);
const bilingual = (en: string, hi: string) => (en ? { en, ...(hi ? { hi } : {}) } : null);

const schema = z.object({
  position: z.string().trim().regex(/^\d{0,4}$/, "position"),
  expected_by: z.string().trim().regex(/^(\d{4}-\d{2}-\d{2})?$/, "expected_by"),
  is_published: z.string().optional(),
  en_claim: t(1000).min(1, "en_claim"),
  hi_claim: t(1000),
  en_why: t(5000),
  hi_why: t(5000),
});

const MESSAGES: Record<string, string> = {
  position: "Order must be a whole number.",
  expected_by: "Write the date as YYYY-MM-DD.",
  en_claim: "Write the claim in English.",
};

export async function saveClaim(id: string | null, _prev: FormState, form: FormData): Promise<FormState> {
  const staff = await requireStaff();
  const values = Object.fromEntries([...form.entries()].map(([k, v]) => [k, String(v)]));
  const parsed = schema.safeParse(values);
  if (!parsed.success) return { status: "error", message: MESSAGES[parsed.error.issues[0]?.message ?? ""] ?? "Check the form.", field: parsed.error.issues[0]?.path.join("."), values };
  const v = parsed.data;
  const publish = v.is_published === "on";
  const db = await adminDb();

  const row = {
    claim: bilingual(v.en_claim, v.hi_claim),
    why: bilingual(v.en_why, v.hi_why),
    position: Number(v.position || 0),
    expected_by: v.expected_by || null,
    is_published: publish,
    updated_by: staff.id,
  };
  const saved = id
    ? await db.from("unproven_claims").update(row).eq("id", id).select("id").single()
    : await db.from("unproven_claims").insert({ ...row, created_by: staff.id }).select("id").single();
  if (saved.error) {
    console.error("claim save failed", saved.error.code);
    return { status: "error", message: dbErrorMessage(saved.error), field: saved.error.code === "22008" ? "expected_by" : undefined, values };
  }
  if (publish) await db.from("unproven_claims").update({ published_at: new Date().toISOString() }).eq("id", saved.data.id).is("published_at", null);

  revalidateTag("unproven");
  for (const locale of ["en", "hi"]) revalidatePath(`/${locale}/accountability`);
  redirect(`/admin/claims/${saved.data.id}?saved=1`);
}
