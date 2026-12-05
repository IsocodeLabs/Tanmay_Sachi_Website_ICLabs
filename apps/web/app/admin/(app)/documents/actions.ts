"use server";

import { revalidatePath, revalidateTag } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import type { FormState } from "@/components/admin/content-form";
import { dbErrorMessage } from "@/lib/admin/db-errors";
import { adminDb, requireStaff } from "@/lib/supabase/admin";
import { KINDS } from "./fields";

/*
 * Reports and filings on the Accountability page (TDD §7.3). The database
 * refuses publishing a document without a file (published_has_file).
 */

const t = (max: number) => z.string().trim().max(max);
const bilingual = (en: string, hi: string) => (en ? { en, ...(hi ? { hi } : {}) } : null);

const schema = z.object({
  kind: z.enum(KINDS.map(([k]) => k) as [string, ...string[]]),
  period: t(50),
  media_id: z.string().trim(),
  is_published: z.string().optional(),
  en_title: t(300).min(1, "en_title"),
  hi_title: t(300),
});

export async function saveDocument(id: string | null, _prev: FormState, form: FormData): Promise<FormState> {
  const staff = await requireStaff();
  const values = Object.fromEntries([...form.entries()].map(([k, v]) => [k, String(v)]));
  const parsed = schema.safeParse(values);
  if (!parsed.success) return { status: "error", message: parsed.error.issues[0]?.message === "en_title" ? "An English title is required." : "Check the form.", values };
  const v = parsed.data;
  const publish = v.is_published === "on";
  const db = await adminDb();

  // shortcut: a file is chosen from the media library, which takes images only (bucket allows image/webp); add a PDF upload path there when filings must be PDFs.
  const row = { kind: v.kind, period: v.period || null, media_id: v.media_id || null, title: bilingual(v.en_title, v.hi_title), is_published: publish, updated_by: staff.id };
  const saved = id
    ? await db.from("documents").update(row).eq("id", id).select("id").single()
    : await db.from("documents").insert({ ...row, created_by: staff.id }).select("id").single();
  if (saved.error) {
    console.error("document save failed", saved.error.code);
    return { status: "error", message: saved.error.code === "23514" ? "A published document needs a file." : dbErrorMessage(saved.error), values };
  }
  if (publish) await db.from("documents").update({ published_at: new Date().toISOString() }).eq("id", saved.data.id).is("published_at", null);

  revalidateTag("documents");
  for (const locale of ["en", "hi"]) revalidatePath(`/${locale}/accountability`);
  redirect(`/admin/documents/${saved.data.id}?saved=1`);
}
