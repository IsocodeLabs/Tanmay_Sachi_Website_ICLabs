"use server";

import { revalidatePath, revalidateTag } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import type { FormState } from "@/components/admin/content-form";
import { dbErrorMessage } from "@/lib/admin/db-errors";
import { PILLARS, saveTranslations, setPublished } from "@/lib/admin/translated";
import { adminDb, requireStaff } from "@/lib/supabase/admin";

/*
 * Pillars (TDD §9.1). Created by the development team (Phase 1); staff edit
 * them here. Same bilingual save and per-language publish as projects.
 */

const t = (max: number) => z.string().trim().max(max);
const bilingual = (en: string, hi: string) => (en ? { en, ...(hi ? { hi } : {}) } : null);
const lines = (text: string) => text.split("\n").map((l) => l.trim()).filter(Boolean);

const schema = z.object({
  slug: z.string().trim().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, "slug"),
  status: z.enum(["active", "design", "planned"]),
  position: z.string().trim().regex(/^\d{0,4}$/, "position"),
  hero_media_id: z.string().trim(),
  en_title: t(200).min(1, "en_title"),
  hi_title: t(200),
  ...Object.fromEntries(["spine", "summary", "body", "measures"].flatMap((f) => [[`en_${f}`, t(50_000)], [`hi_${f}`, t(50_000)]])),
});

const MESSAGES: Record<string, string> = {
  slug: "The web address may use only lower-case letters, numbers and single hyphens.",
  position: "Order must be a whole number.",
  en_title: "An English title is required.",
};

export async function savePillar(id: string, _prev: FormState, form: FormData): Promise<FormState> {
  const staff = await requireStaff();
  const values = Object.fromEntries([...form.entries()].map(([k, v]) => [k, String(v)]));
  const parsed = schema.safeParse(values);
  if (!parsed.success) return { status: "error", message: MESSAGES[parsed.error.issues[0]?.message ?? ""] ?? "Check the form.", field: parsed.error.issues[0]?.path.join("."), values };
  const data = parsed.data as Record<string, string | undefined>;
  const v = (key: string) => data[key] ?? "";
  const db = await adminDb();

  const { error } = await db
    .from("pillars")
    .update({
      slug: v("slug"),
      status: v("status"),
      position: Number(v("position") || 0),
      hero_media_id: v("hero_media_id") || null,
      measures: lines(v("en_measures")).map((en, i) => bilingual(en, lines(v("hi_measures"))[i] ?? "")),
      updated_by: staff.id,
    })
    .eq("id", id);
  if (error) {
    console.error("pillar save failed", error.code);
    return { status: "error", message: dbErrorMessage(error), field: error.code === "23505" ? "slug" : undefined, values };
  }
  const failed = await saveTranslations(
    db,
    PILLARS,
    id,
    (["en", "hi"] as const).map((l) => ({
      locale: l,
      title: v(`${l}_title`),
      spine: v(`${l}_spine`) || null,
      summary: v(`${l}_summary`) || null,
      body: { text: v(`${l}_body`) },
    })),
  );
  if (failed) return { status: "error", message: failed, values };
  revalidatePillar(v("slug"));
  redirect(`/admin/pillars/${id}?saved=1`);
}

export async function setPillarPublished(id: string, locale: "en" | "hi", publish: boolean) {
  const staff = await requireStaff();
  const db = await adminDb();
  const message = await setPublished(db, PILLARS, id, locale, publish, staff.id);
  if (message) return { ok: false, message };
  const { data } = await db.from("pillars").select("slug").eq("id", id).single();
  if (data) revalidatePillar(data.slug);
  revalidatePath(`/admin/pillars/${id}`);
  return { ok: true, message: "" };
}

function revalidatePillar(slug: string) {
  revalidateTag("pillars"); // the home page lists pillars too
  revalidateTag(`pillar:${slug}`);
  revalidateTag("media"); // the hero image is read with the photo slots
  for (const locale of ["en", "hi"]) {
    revalidatePath(`/${locale}/work`);
    revalidatePath(`/${locale}/work/${slug}`);
  }
}
