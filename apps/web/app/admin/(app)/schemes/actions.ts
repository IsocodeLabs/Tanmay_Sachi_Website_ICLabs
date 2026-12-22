"use server";

import { revalidatePath, revalidateTag } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import type { FormState } from "@/components/admin/content-form";
import { dbErrorMessage } from "@/lib/admin/db-errors";
import { fromCsv } from "@/lib/csv";
import { rupeesToPaise } from "@/lib/format/money";
import { adminDb, requireStaff } from "@/lib/supabase/admin";

/*
 * Schemes (TDD §8.8, §9.1). English lives on the scheme row, Hindi in
 * scheme_translations. Saving goes through public.save_scheme, which writes the
 * revision in the same transaction; the database refuses eligibility language
 * (commitment 6) and publishing without provenance and a named verifier.
 */

const text = (max: number) => z.string().trim().max(max);

const schemeSchema = z.object({
  slug: z.string().trim().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, "slug"),
  status: z.enum(["open", "soon", "changed", "shut"]),
  state: z.string().trim().regex(/^(central|IN-[A-Z]{2})$/, "state"),
  category: text(100),
  women_relevance: z.enum(["", "women_only", "women_priority", "general"]),
  source_name: text(200),
  source_url: text(500).refine((s) => !s || (/^https?:\/\//.test(s) && URL.canParse(s)), "source_url"),
  licence: text(100),
  fetched_at: z.string().trim().regex(/^(\d{4}-\d{2}-\d{2})?$/, "fetched_at"),
  closes_on: z.union([z.literal(""), z.iso.date()], "closes_on"),
  fields: z.string().trim().max(20_000),
  en_title: text(300).min(1, "en_title"),
  en_summary: text(2000),
  hi_title: text(300),
  hi_summary: text(2000),
});

const MESSAGES: Record<string, string> = {
  slug: "The web address may use only lower-case letters, numbers and single hyphens.",
  state: "State must be a code such as IN-MH, or central.",
  source_url: "The official page link must be a full web address (https://…).",
  fetched_at: "Fetched on must be a date written YYYY-MM-DD.",
  closes_on: "Closing date must be a real date written YYYY-MM-DD.",
  en_title: "An English name is required.",
  fields: "Other details must be a JSON object, e.g. {}.",
};

function message(error: { code?: string; message?: string } | null) {
  if (error?.code === "23514") return "Publishing needs a source name, an official page link, a verified date and a named verifier.";
  return dbErrorMessage(error);
}

function revalidateSchemes(id?: string) {
  revalidateTag("schemes");
  for (const locale of ["en", "hi"]) revalidatePath(`/${locale}/schemes`);
  revalidatePath("/admin/schemes");
  if (id) revalidatePath(`/admin/schemes/${id}`);
}

export async function saveScheme(id: string | null, _prev: FormState, form: FormData): Promise<FormState> {
  await requireStaff();
  const values = Object.fromEntries([...form.entries()].map(([k, v]) => [k, String(v)]));
  const parsed = schemeSchema.safeParse(values);
  if (!parsed.success) return { status: "error", message: MESSAGES[parsed.error.issues[0]?.message ?? ""] ?? "Check the form.", field: parsed.error.issues[0]?.path.join("."), values };
  const v = parsed.data;

  let fields: unknown = {};
  try {
    fields = v.fields ? JSON.parse(v.fields) : {};
  } catch {
    return { status: "error", message: MESSAGES.fields!, field: "fields", values };
  }
  if (typeof fields !== "object" || fields === null || Array.isArray(fields)) return { status: "error", message: MESSAGES.fields!, field: "fields", values };

  const db = await adminDb();
  const { data: savedId, error } = await db.rpc("save_scheme", {
    p_id: id,
    p_row: {
      slug: v.slug,
      title: v.en_title,
      summary: v.en_summary || null,
      status: v.status,
      state: v.state,
      category: v.category || null,
      women_relevance: v.women_relevance || null,
      source_name: v.source_name || null,
      source_url: v.source_url || null,
      licence: v.licence || null,
      fetched_at: v.fetched_at || null,
      closes_on: v.closes_on || null,
      fields,
    },
  });
  if (error) {
    console.error("scheme save failed", error.code);
    return { status: "error", message: message(error), field: error.code === "23505" ? "slug" : error.code === "22008" ? "fetched_at" : undefined, values };
  }

  if (v.hi_title) {
    const hi = await db
      .from("scheme_translations")
      .upsert({ scheme_id: savedId, locale: "hi", title: v.hi_title, summary: v.hi_summary || null, ai_drafted: false }, { onConflict: "scheme_id,locale" });
    if (hi.error) {
      console.error("scheme translation save failed", hi.error.code);
      return { status: "error", message: message(hi.error), values };
    }
  }
  revalidateSchemes(savedId as string);
  redirect(`/admin/schemes/${savedId}?saved=1`);
}

/** Publish or withdraw one language. English publishes the scheme itself. */
export async function setSchemePublished(id: string, locale: "en" | "hi", publish: boolean) {
  const staff = await requireStaff();
  const db = await adminDb();
  const now = new Date().toISOString();
  const { error } =
    locale === "en"
      ? await db.from("schemes").update(publish ? { is_published: true, published_at: now, updated_by: staff.id } : { is_published: false, updated_by: staff.id }).eq("id", id)
      : await db
          .from("scheme_translations")
          .update(publish ? { status: "published", approved_by: staff.id, approved_at: now } : { status: "draft" })
          .eq("scheme_id", id)
          .eq("locale", "hi");
  if (error) {
    console.error("scheme publish failed", error.code);
    return { ok: false, message: message(error) };
  }
  revalidateSchemes(id);
  return { ok: true, message: "" };
}

/** A person confirms the details against the official page today (resets the 90-day clock). */
export async function markVerified(id: string, form: FormData) {
  const staff = await requireStaff();
  if (form.get("confirm") !== "on") redirect(`/admin/schemes/${id}?error=${encodeURIComponent("Tick the box to confirm you checked the official page.")}`);
  const { error } = await (await adminDb()).from("schemes").update({ verified_at: new Date().toISOString(), verifying_editor: staff.id }).eq("id", id);
  if (error) {
    console.error("scheme verify failed", error.code);
    redirect(`/admin/schemes/${id}?error=${encodeURIComponent(message(error))}`);
  }
  revalidateSchemes(id);
  redirect(`/admin/schemes/${id}?verified=1`);
}

export async function addTranche(schemeId: string, form: FormData) {
  await requireStaff();
  const get = (k: string) => String(form.get(k) ?? "").trim();
  const back = (m: string) => redirect(`/admin/schemes/${schemeId}?error=${encodeURIComponent(m)}#tranches`);
  const min = get("min") ? rupeesToPaise(get("min")) : null;
  const max = get("max") ? rupeesToPaise(get("max")) : null;
  if (!get("label_en")) back("A band needs an English label.");
  if ((get("min") && min === null) || (get("max") && max === null)) back("Amounts must be rupees, e.g. 50,000 or 2,500.50.");
  if (min === null && max === null && !get("raw_text")) back("Give a minimum, a maximum, or the wording from the source.");

  const db = await adminDb();
  const { data: last } = await db.from("scheme_tranches").select("position").eq("scheme_id", schemeId).order("position", { ascending: false }).limit(1).maybeSingle();
  const { error } = await db.from("scheme_tranches").insert({
    scheme_id: schemeId,
    position: (last?.position ?? 0) + 1,
    label: get("label_hi") ? { en: get("label_en"), hi: get("label_hi") } : { en: get("label_en") },
    min_paise: min,
    max_paise: max,
    raw_text: get("raw_text") ? { en: get("raw_text") } : null,
  });
  if (error) {
    console.error("tranche add failed", error.code);
    back(error.code === "23514" ? "The maximum must not be below the minimum." : message(error));
  }
  revalidateSchemes(schemeId);
  redirect(`/admin/schemes/${schemeId}#tranches`);
}

export async function deleteTranche(schemeId: string, trancheId: string) {
  await requireStaff();
  const { error } = await (await adminDb()).from("scheme_tranches").delete().eq("id", trancheId);
  if (error) {
    console.error("tranche delete failed", error.code);
    redirect(`/admin/schemes/${schemeId}?error=${encodeURIComponent(message(error))}#tranches`);
  }
  revalidateSchemes(schemeId);
  redirect(`/admin/schemes/${schemeId}#tranches`);
}

// Manual import: drafts only, validated, each through save_scheme so it gets its revision.
const importRow = z.object({
  slug: z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/),
  title: z.string().trim().min(1).max(300),
  summary: z.string().trim().max(2000).optional(),
  status: z.enum(["open", "soon", "changed", "shut"]).optional(),
  state: z.string().regex(/^(central|IN-[A-Z]{2})$/).optional(),
  category: z.string().trim().max(100).optional(),
  source_name: z.string().trim().max(200).optional(),
  source_url: z.url({ protocol: /^https?$/ }).max(500).optional(),
  licence: z.string().trim().max(100).optional(),
  fetched_at: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  closes_on: z.iso.date().optional(),
  women_relevance: z.enum(["women_only", "women_priority", "general"]).optional(),
  fields: z.record(z.string(), z.unknown()).optional(),
});

export async function importSchemes(_prev: FormState, form: FormData): Promise<FormState> {
  await requireStaff();
  const raw = String(form.get("json") ?? "");
  const values = { json: raw };
  let data: unknown;
  if (/^\s*[[{]/.test(raw)) {
    try {
      data = JSON.parse(raw);
    } catch {
      return { status: "error", message: "That is not valid JSON.", field: "json", values };
    }
  } else data = fromCsv(raw); // a CSV file's text, or cells pasted from a spreadsheet with a header row
  const parsed = z.array(importRow).min(1).max(200).safeParse(Array.isArray(data) ? data : [data]);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    return { status: "error", message: `Entry ${Number(issue?.path[0] ?? 0) + 1}: ${issue?.path.slice(1).join(".") || "entry"} is missing or not valid. Nothing was imported.`, field: "json", values };
  }
  const db = await adminDb();
  for (const [i, row] of parsed.data.entries()) {
    const { error } = await db.rpc("save_scheme", { p_id: null, p_row: row });
    if (error) {
      console.error("scheme import failed", error.code);
      const saved =
        i === 0
          ? "Nothing was imported. Correct it in the box and import again."
          : `The ${i === 1 ? "entry" : `${i} entries`} before it ${i === 1 ? "is" : "are"} already saved as drafts, listed under Schemes. In the box on this page, delete ${i === 1 ? "that entry" : `those ${i} entries`} (keep the row of column names, if there is one), correct ${row.slug}, then import again.`;
      return { status: "error", message: `Entry ${i + 1} (${row.slug}): ${message(error)} ${saved}`, field: "json", values };
    }
  }
  revalidatePath("/admin/schemes");
  redirect(`/admin/schemes?imported=${parsed.data.length}`);
}

export async function approveSignal(signalId: string, form: FormData) {
  await requireStaff();
  const get = (k: string) => String(form.get(k) ?? "").trim();
  if (get("en_summary").length > 2000 || get("hi_title").length > 300 || get("hi_summary").length > 2000) {
    redirect(`/admin/schemes/review/${signalId}?error=${encodeURIComponent("That is longer than allowed.")}`);
  }
  const relevance = z.enum(["women_only", "women_priority", "general"]).safeParse(get("women_relevance"));
  if (!relevance.success) redirect(`/admin/schemes/review/${signalId}?error=${encodeURIComponent("Choose the women's relevance before approving.")}`);
  const db = await adminDb();
  // approve_change_signal applies detail.proposed, so the person's choice goes there; the classifier's guess never does (TDD §8.5).
  const { data: sig } = await db.from("change_signals").select("detail").eq("id", signalId).eq("status", "open").maybeSingle();
  if (sig) {
    const detail = (sig.detail ?? {}) as { proposed?: Record<string, unknown> };
    const { error: setError } = await db
      .from("change_signals")
      .update({ detail: { ...detail, proposed: { ...detail.proposed, women_relevance: relevance.data } } })
      .eq("id", signalId)
      .eq("status", "open");
    if (setError) {
      console.error("signal relevance save failed", setError.code);
      redirect(`/admin/schemes/review/${signalId}?error=${encodeURIComponent(message(setError))}`);
    }
  }
  const { data: schemeId, error } = await db.rpc("approve_change_signal", {
    p_signal: signalId,
    p_summary: get("en_summary"),
    p_hi_title: get("hi_title"),
    p_hi_summary: get("hi_summary"),
  });
  if (error) {
    console.error("signal approve failed", error.code);
    redirect(`/admin/schemes/review/${signalId}?error=${encodeURIComponent(message(error))}`);
  }
  revalidateSchemes(schemeId as string);
  redirect("/admin/schemes/review?approved=1");
}

export async function dismissSignal(signalId: string, form: FormData) {
  await requireStaff();
  const reason = String(form.get("reason") ?? "").trim().slice(0, 1000);
  const { error } = await (await adminDb()).rpc("dismiss_change_signal", { p_signal: signalId, p_reason: reason });
  if (error) {
    console.error("signal dismiss failed", error.code);
    redirect(`/admin/schemes/review/${signalId}?error=${encodeURIComponent(message(error))}`);
  }
  revalidatePath("/admin/schemes/review");
  redirect("/admin/schemes/review?dismissed=1");
}
