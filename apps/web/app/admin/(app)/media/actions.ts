"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import type { FormState } from "@/components/admin/content-form";
import { suggestAltText, type AltSuggestion } from "@/lib/admin/alt-text";
import { dbErrorMessage } from "@/lib/admin/db-errors";
import { makeVariants, processUpload, publicPathFor } from "@/lib/admin/images";
import { purgePaths, removePublicFiles, type PurgeStatus } from "@/lib/admin/purge";
import { adminDb, requireStaff } from "@/lib/supabase/admin";
import { SLOTS } from "./slots";
import type { Usage } from "./usage";

/*
 * Media library (TDD §9.3). Files live in Supabase Storage: uploads in
 * `media-private`, published variants in `media-public`, which refuses a file
 * unless consent is held (migration 0012). The database refuses publishing
 * without consent (commitment 7), without English alt text, and Hindi without
 * Hindi alt text.
 */

const PRIVATE = "media-private";
const PUBLIC = "media-public";
const text = (max: number) => z.string().trim().max(max);
const bilingual = (en: string, hi: string) => (en ? { en, ...(hi ? { hi } : {}) } : null);
const back = (id: string, params: string) => redirect(`/admin/media/${id}?${params}`);
const fail = (id: string, message: string) => back(id, `error=${encodeURIComponent(message)}`);
const FILES_LEFT = "The picture is not on the site, but its public files could not be deleted. Select Delete public files to try again.";

const detailsSchema = z.object({
  en_alt: text(300).min(1, "en_alt"),
  hi_alt: text(300),
  en_caption: text(500),
  hi_caption: text(500),
  album: text(100),
});

function textValues(form: FormData) {
  return Object.fromEntries([...form.entries()].filter(([, v]) => typeof v === "string").map(([k, v]) => [k, String(v)]));
}

function message(error: { code?: string; message?: string } | null) {
  if (error?.code === "23514") return "That breaks a publishing rule: English alt text is always required, and Hindi alt text while the image is published in Hindi.";
  return dbErrorMessage(error);
}

export async function uploadMedia(_prev: FormState, form: FormData): Promise<FormState> {
  const staff = await requireStaff();
  const values = textValues(form);
  // English alt text is required before the upload completes (constraint alt_en_required).
  const parsed = detailsSchema.safeParse(values);
  if (!parsed.success) {
    return { status: "error", message: parsed.error.issues[0]?.message === "en_alt" ? "Write the English alt text first: what the image shows, for people who cannot see it." : "Check the form.", field: parsed.error.issues[0]?.path.join("."), values };
  }
  const file = form.get("file");
  if (!(file instanceof File)) return { status: "error", message: "Choose an image to upload.", field: "file", values };
  const image = await processUpload(Buffer.from(await file.arrayBuffer()));
  if ("error" in image) return { status: "error", message: image.error, field: "file", values };

  const db = await adminDb();
  const path = `originals/${randomUUID()}.webp`;
  const up = await db.storage.from(PRIVATE).upload(path, image.bytes, { contentType: "image/webp" });
  if (up.error) {
    console.error("media upload failed", up.error.name);
    return { status: "error", message: "The file could not be stored. Try again.", values };
  }
  const v = parsed.data;
  const { data, error } = await db
    .from("media")
    .insert({
      storage_path: path,
      content_hash: image.hash,
      mime_type: "image/webp",
      width: image.width,
      height: image.height,
      alt_text: bilingual(v.en_alt, v.hi_alt),
      caption: bilingual(v.en_caption, v.hi_caption),
      album: v.album || null,
      created_by: staff.id,
      updated_by: staff.id,
    })
    .select("id")
    .single();
  if (error) {
    console.error("media insert failed", error.code);
    await db.storage.from(PRIVATE).remove([path]);
    return { status: "error", message: message(error), values };
  }
  revalidatePath("/admin/media");
  redirect(`/admin/media/${data.id}?uploaded=1`);
}

export async function saveMedia(id: string, _prev: FormState, form: FormData): Promise<FormState> {
  const staff = await requireStaff();
  const values = textValues(form);
  const parsed = detailsSchema.safeParse(values);
  if (!parsed.success) return { status: "error", message: "English alt text is required.", field: parsed.error.issues[0]?.path.join("."), values };
  const v = parsed.data;
  const notes = Object.fromEntries(SLOTS.map(([slot]) => [slot, (values[`art_${slot}`] ?? "").trim().slice(0, 500)]).filter(([, n]) => n));
  const { error } = await (await adminDb())
    .from("media")
    .update({ alt_text: bilingual(v.en_alt, v.hi_alt), caption: bilingual(v.en_caption, v.hi_caption), album: v.album || null, art_direction: notes, updated_by: staff.id })
    .eq("id", id);
  if (error) {
    console.error("media save failed", error.code);
    return { status: "error", message: message(error), values };
  }
  revalidatePath("/", "layout"); // alt text may show on any page that uses the image
  redirect(`/admin/media/${id}?saved=1`);
}

/** An English alt text suggestion for a person to edit. Saves nothing; refused unless consent is held (see lib/admin/alt-text.ts). */
export async function suggestAlt(id: string): Promise<AltSuggestion> {
  await requireStaff();
  const db = await adminDb();
  const { data: m } = await db.from("media").select("storage_path, consent_status").eq("id", id).maybeSingle();
  if (!m) return { error: "That image no longer exists." };
  return suggestAltText(m.consent_status, async () => {
    const { data } = await db.storage.from(PRIVATE).download(m.storage_path);
    return data && Buffer.from(await data.arrayBuffer());
  });
}

/** Records a named consent (TDD §9.3 step 3); the image then counts as held. */
export async function addConsent(id: string, form: FormData) {
  const staff = await requireStaff();
  const get = (k: string) => String(form.get(k) ?? "").trim();
  const minor = form.get("is_minor") === "on";
  if (!get("who") || !get("how") || !get("consented_on") || !get("scope") || !get("reference")) fail(id, "Fill in who, how, the date, the scope and the reference.");
  if (minor && !get("guardian_name")) fail(id, "A minor's consent needs the parent or guardian's name.");
  const db = await adminDb();
  const { error } = await db.from("media_consents").insert({
    media_id: id,
    who: get("who").slice(0, 200),
    how: get("how").slice(0, 200),
    consented_on: get("consented_on"),
    scope: get("scope").slice(0, 500),
    reference: get("reference").slice(0, 200),
    is_minor: minor,
    guardian_name: minor ? get("guardian_name").slice(0, 200) : null,
    created_by: staff.id,
  });
  if (error) {
    console.error("consent insert failed", error.code);
    fail(id, message(error));
  }
  // The trigger copies the reference from the register; held is never typed by hand.
  const held = await db.from("media").update({ consent_status: "held", updated_by: staff.id }).eq("id", id);
  if (held.error) {
    console.error("consent status failed", held.error.code);
    fail(id, message(held.error));
  }
  back(id, "consent=1");
}

/**
 * Publish as one logical step (TDD §9.3 step 4): claim the content-addressed
 * path, copy the variants to the public store (refused there without consent),
 * then publish. Any failure undoes the earlier steps.
 */
export async function publishMedia(id: string) {
  const staff = await requireStaff();
  const db = await adminDb();
  const { data: m } = await db.from("media").select("storage_path, content_hash, width, alt_text, consent_status").eq("id", id).single();
  if (!m) return fail(id, "That image no longer exists.");
  if (m.consent_status !== "held") return fail(id, "Record a named consent before publishing (commitment 7).");

  const publicPath = publicPathFor(m.content_hash);
  const claim = await db.from("media").update({ public_path: publicPath }).eq("id", id);
  if (claim.error) return fail(id, message(claim.error));

  const uploaded: string[] = [];
  const undo = async (why: string) => {
    const left = uploaded.length > 0 && (await db.storage.from(PUBLIC).remove(uploaded)).error;
    await db.from("media").update({ variants: {}, ...(left ? {} : { public_path: null }) }).eq("id", id);
    fail(id, `${why} ${left ? FILES_LEFT : "Nothing was published."}`);
  };

  const original = await db.storage.from(PRIVATE).download(m.storage_path);
  if (original.error) return undo("The original file could not be read.");
  const variants: Record<string, string> = {};
  for (const v of await makeVariants(Buffer.from(await original.data.arrayBuffer()), m.width)) {
    const path = `${publicPath}/${v.width}.webp`;
    const up = await db.storage.from(PUBLIC).upload(path, v.bytes, { contentType: "image/webp", upsert: false });
    // Same bytes, same path: an earlier publish of identical content already put it there.
    if (up.error && !/exists/i.test(up.error.message)) {
      console.error("public copy failed", up.error.name);
      return undo("The public store refused the file.");
    }
    if (!up.error) uploaded.push(path);
    variants[String(v.width)] = path;
  }

  const hasHindiAlt = Boolean((m.alt_text as { hi?: string })?.hi);
  const { error } = await db
    .from("media")
    .update({ is_published: true, published_at: new Date().toISOString(), published_locales: hasHindiAlt ? ["en", "hi"] : ["en"], variants, updated_by: staff.id })
    .eq("id", id);
  if (error) {
    console.error("media publish failed", error.code);
    return undo(message(error));
  }
  revalidatePath("/", "layout");
  back(id, "published=1");
}

/** Also the second try when an earlier one, or a withdrawal, could not delete the public files. */
export async function unpublishMedia(id: string) {
  const staff = await requireStaff();
  const db = await adminDb();
  const { data: m } = await db.from("media").select("public_path, consent_status").eq("id", id).single();
  if (!m) return fail(id, "That image no longer exists.");
  // The same file uploaded twice shares one public folder: keep it while the other picture is published. Asked first, so a failure changes nothing.
  const shared = await db.from("media").select("id", { count: "exact", head: true }).eq("public_path", m.public_path ?? "").eq("is_published", true).neq("id", id);
  if (shared.error) return fail(id, message(shared.error));
  const { error } = await db.from("media").update({ is_published: false, published_locales: [], updated_by: staff.id }).eq("id", id);
  if (error) return fail(id, message(error));
  revalidatePath("/", "layout");
  const keep = Boolean(shared.count) && m.consent_status !== "withdrawn";
  if (!keep) {
    const paths = await removePublicFiles(db.storage.from(PUBLIC), m.public_path);
    if (!paths) return fail(id, FILES_LEFT);
    await purgePaths(paths);
  }
  await db.from("media").update({ public_path: null, variants: {} }).eq("id", id);
  back(id, keep ? "unpublished_shared=1" : "unpublished=1");
}

export type WithdrawalReport =
  | { status: "idle" }
  | { status: "error"; message: string }
  /** `purges` is null when the public files could not be deleted. */
  | { status: "done"; affected: Usage[]; purges: { path: string; status: PurgeStatus }[] | null };

/** Consent withdrawal (TDD §9.3 step 5), administrators only; the database refuses anyone else: unpublish, delete the public files, purge, refresh pages, report. */
export async function withdrawConsent(id: string, _prev: WithdrawalReport, form: FormData): Promise<WithdrawalReport> {
  await requireStaff("administrator");
  if (form.get("confirm") !== "on") return { status: "error", message: "Tick the box to confirm the person withdrew consent." };
  const db = await adminDb();
  const { data: m } = await db.from("media").select("public_path").eq("id", id).single();
  if (!m) return { status: "error", message: "The picture could not be read. Try again." };
  const { data: affected, error } = await db.rpc("withdraw_media_consent", { p_media: id });
  if (error) {
    console.error("consent withdrawal failed", error.code);
    return { status: "error", message: message(error) };
  }
  const paths = await removePublicFiles(db.storage.from(PUBLIC), m.public_path);
  const purges = paths && (await purgePaths(paths));
  if (paths) await db.from("media").update({ public_path: null, variants: {} }).eq("id", id);
  // Every page that may show the image is rebuilt on its next visit.
  revalidatePath("/", "layout");
  return { status: "done", affected: (affected ?? []) as Usage[], purges };
}
