"use server";

import { revalidateTag } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import type { FormState } from "@/components/admin/content-form";
import { dbErrorMessage } from "@/lib/admin/db-errors";
import { ownPath, siteUrl } from "@/lib/seo";
import { adminDb, requireStaff } from "@/lib/supabase/admin";
import { seoPages } from "./pages";

/* Search and sharing (TDD §10.6): title, description, canonical, share image and noindex, per page and language. */

const schema = z.object({
  path: z.string(),
  locale: z.enum(["en", "hi"]),
  title: z.string().trim().max(70, "The title can be at most 70 characters."),
  description: z.string().trim().max(170, "The description can be at most 170 characters."),
  canonical: z.string().trim(),
  og_media_id: z.union([z.literal(""), z.uuid()]),
  noindex: z.literal("on").optional(),
});

/** Saves one page's fields; with every field empty the row goes, and the page is back on its defaults. */
export async function saveSeo(_prev: FormState, form: FormData): Promise<FormState> {
  const staff = await requireStaff();
  const values = Object.fromEntries([...form.entries()].map(([k, v]) => [k, String(v)]));
  const fail = (message: string, field?: string): FormState => ({ status: "error", message, field, values });
  const parsed = schema.safeParse(values);
  if (!parsed.success) return fail(parsed.error.issues[0]?.code === "too_big" ? parsed.error.issues[0].message : "Check the form.", parsed.error.issues[0]?.path.join("."));
  const { path, locale, title, description, og_media_id } = parsed.data;
  if (!(await seoPages(locale)).some((p) => p.path === path)) return fail("That page is not published.");

  let canonical: string | null = null;
  if (parsed.data.canonical) {
    canonical = ownPath(parsed.data.canonical, siteUrl());
    if (!canonical) return fail(`The main version must be a page of this site, such as /${locale}/schemes.`, "canonical");
    const target = { locale: canonical.startsWith("/hi") ? ("hi" as const) : ("en" as const), path: canonical.slice(3) || "/" };
    if (!(await seoPages(target.locale)).some((p) => p.path === target.path)) return fail(`No published page has the address ${canonical}.`, "canonical");
    // A page is already its own main version.
    if (target.locale === locale && target.path === path) canonical = null;
  }

  const db = await adminDb();
  if (og_media_id) {
    // The gallery view holds only published images with consent on file.
    const { data } = await db.from("media_gallery_public").select("id").eq("id", og_media_id).contains("published_locales", [locale]).maybeSingle();
    if (!data) return fail("That image is no longer published in this language. Choose another.", "og_media_id");
  }
  const row = { title: title || null, description: description || null, canonical_path: canonical, og_media_id: og_media_id || null, noindex: parsed.data.noindex === "on" };
  const { error } = Object.values(row).some(Boolean)
    ? await db.from("seo_fields").upsert({ path, locale, ...row, updated_by: staff.id }, { onConflict: "path,locale" })
    : await db.from("seo_fields").delete().eq("path", path).eq("locale", locale);
  if (error) {
    console.error("seo save failed", error.code);
    return fail(dbErrorMessage(error));
  }
  revalidateTag(`seo:${path}`);
  redirect(`/admin/seo/edit?${new URLSearchParams({ path, locale, saved: "1" })}`);
}
