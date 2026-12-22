"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath, revalidateTag } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import type { FormState } from "@/components/admin/content-form";
import { dbErrorMessage } from "@/lib/admin/db-errors";
import { adminDb, requireStaff } from "@/lib/supabase/admin";
import { KINDS } from "./fields";

/*
 * Reports and filings on the Accountability page (TDD §7.3), and the profile linked on the Partner page. The database
 * refuses publishing a document without a PDF (published_has_file, 0019).
 */

const BUCKET = "documents-public";
const MAX_PDF_BYTES = 10 * 1024 * 1024; // the bucket's file_size_limit (0020)

const t = (max: number) => z.string().trim().max(max);
const bilingual = (en: string, hi: string) => (en ? { en, ...(hi ? { hi } : {}) } : null);

const schema = z.object({
  kind: z.enum(KINDS.map(([k]) => k) as [string, ...string[]]),
  period: t(50),
  is_published: z.string().optional(),
  en_title: t(300).min(1, "en_title"),
  hi_title: t(300),
});

function documentRefusal(error: { code?: string; message?: string }) {
  if (error.code !== "23514") return dbErrorMessage(error);
  // The profile kind is accepted once migration 0045 is applied.
  return error.message?.includes("documents_kind_check") ? "This kind of document cannot be saved yet. Tell the development team." : "A published document needs a PDF.";
}

export async function saveDocument(id: string | null, _prev: FormState, form: FormData): Promise<FormState> {
  const staff = await requireStaff();
  const values = Object.fromEntries([...form.entries()].filter(([, v]) => typeof v === "string").map(([k, v]) => [k, String(v)]));
  const parsed = schema.safeParse(values);
  if (!parsed.success) return { status: "error", message: parsed.error.issues[0]?.message === "en_title" ? "An English title is required." : "Check the form.", field: parsed.error.issues[0]?.path.join("."), values };
  const v = parsed.data;
  const publish = v.is_published === "on";
  const db = await adminDb();

  // A new PDF, if one was chosen. Checked by size and by its first bytes, not by the name the browser sends.
  const file = form.get("file");
  let file_path: string | undefined;
  if (file instanceof File && file.size > 0) {
    if (file.size > MAX_PDF_BYTES) return { status: "error", message: "The PDF must be 10 MB or smaller.", field: "file", values };
    const bytes = Buffer.from(await file.arrayBuffer());
    if (bytes.subarray(0, 5).toString("latin1") !== "%PDF-") return { status: "error", message: "That file is not a PDF.", field: "file", values };
    file_path = `${randomUUID()}.pdf`;
    const up = await db.storage.from(BUCKET).upload(file_path, bytes, { contentType: "application/pdf" });
    if (up.error) {
      console.error("document upload failed", up.error.name);
      return { status: "error", message: "The PDF could not be stored. Try again.", values };
    }
  }

  // shortcut: a replaced PDF stays in the bucket; delete old files by hand (Supabase Storage) if space matters.
  const row = { kind: v.kind, period: v.period || null, ...(file_path ? { file_path } : {}), title: bilingual(v.en_title, v.hi_title), is_published: publish, updated_by: staff.id };
  const saved = id
    ? await db.from("documents").update(row).eq("id", id).select("id").single()
    : await db.from("documents").insert({ ...row, created_by: staff.id }).select("id").single();
  if (saved.error) {
    console.error("document save failed", saved.error.code);
    if (file_path) await db.storage.from(BUCKET).remove([file_path]);
    return { status: "error", message: documentRefusal(saved.error), values };
  }
  if (publish) await db.from("documents").update({ published_at: new Date().toISOString() }).eq("id", saved.data.id).is("published_at", null);

  revalidateTag("documents");
  for (const locale of ["en", "hi"]) for (const page of ["accountability", "partner"]) revalidatePath(`/${locale}/${page}`);
  redirect(`/admin/documents/${saved.data.id}?saved=1`);
}
