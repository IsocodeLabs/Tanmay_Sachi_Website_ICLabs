"use server";

import { revalidatePath, revalidateTag } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import type { FormState } from "@/components/admin/content-form";
import { dbErrorMessage } from "@/lib/admin/db-errors";
import { PROJECTS, saveTranslations, setPublished } from "@/lib/admin/translated";
import { rupeesToPaise } from "@/lib/format/money";
import { adminDb, requireStaff } from "@/lib/supabase/admin";

/*
 * Projects (TDD §9.1, commitments 2 and 3). The database enforces the rules;
 * these actions collect input and explain refusals:
 * - objectives lock when the project is published; later changes are dated additions;
 * - giving tiers derive from a cost line; only an administrator may adjust one,
 *   with a reason, the person and the time recorded;
 * - a completed project needs outcomes, utilisation and a shortfall note to publish.
 */

const t = (max: number) => z.string().trim().max(max);
const bilingual = (en: string, hi: string) => (en ? { en, ...(hi ? { hi } : {}) } : null);
const lines = (text: string) => text.split("\n").map((l) => l.trim()).filter(Boolean);

const schema = z.object({
  slug: z.string().trim().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, "slug"),
  pillar_id: z.string().trim(),
  status: z.enum(["upcoming", "active", "completed"]),
  progress_percent: z.string().trim().regex(/^(100|[1-9]?\d)?$/, "progress"),
  location: t(200),
  is_featured: z.string().optional(),
  state: t(100),
  district: t(100),
  participants: z.string().trim().regex(/^\d{0,7}$/, "participants"),
  start_date: z.string().trim().regex(/^(\d{4}-\d{2}-\d{2})?$/, "start_date"),
  delivery_partner: t(200),
  show_raised: z.string().optional(),
  en_title: t(200).min(1, "en_title"),
  hi_title: t(200),
  ...Object.fromEntries(
    ["summary", "body", "plan", "unknowns", "outcomes", "utilisation", "shortfall_note", "community", "measures"].flatMap((f) => [
      [`en_${f}`, t(50_000)],
      [`hi_${f}`, t(50_000)],
    ]),
  ),
});

const MESSAGES: Record<string, string> = {
  slug: "The web address may use only lower-case letters, numbers and single hyphens.",
  progress: "Progress must be a whole number from 0 to 100.",
  participants: "Participants must be a whole number.",
  start_date: "Write the start date as YYYY-MM-DD.",
  en_title: "An English title is required.",
};

export async function saveProject(id: string | null, _prev: FormState, form: FormData): Promise<FormState> {
  const staff = await requireStaff();
  const values = Object.fromEntries([...form.entries()].map(([k, v]) => [k, String(v)]));
  const parsed = schema.safeParse(values);
  if (!parsed.success) return { status: "error", message: MESSAGES[parsed.error.issues[0]?.message ?? ""] ?? "Check the form.", field: parsed.error.issues[0]?.path.join("."), values };
  const data = parsed.data as Record<string, string | undefined>;
  const v = (key: string) => data[key] ?? "";
  const db = await adminDb();

  // Before migration 0045 there is no plan column: asked first, so a refusal leaves nothing half saved.
  const { error: noPlan } = await db.from("project_translations").select("plan").limit(1);
  if (noPlan && (noPlan.code !== "42703" || v("en_plan") || v("hi_plan"))) {
    console.error("project plan unavailable", noPlan.code);
    return { status: "error", message: noPlan.code === "42703" ? "\"What we will do\" cannot be saved yet, so nothing was saved. Empty that field to save the rest, and tell the development team." : dbErrorMessage(noPlan), field: noPlan.code === "42703" ? (v("en_plan") ? "en_plan" : "hi_plan") : undefined, values };
  }

  const project = {
    slug: v("slug"),
    pillar_id: v("pillar_id") || null,
    status: v("status"),
    progress_percent: v("progress_percent") ? Number(v("progress_percent")) : null,
    location: v("location") ? { text: v("location") } : null,
    is_featured: v("is_featured") === "on",
    outcomes: bilingual(v("en_outcomes"), v("hi_outcomes")),
    utilisation: bilingual(v("en_utilisation"), v("hi_utilisation")),
    shortfall_note: bilingual(v("en_shortfall_note"), v("hi_shortfall_note")),
    state: v("state") || null,
    district: v("district") || null,
    community: bilingual(v("en_community"), v("hi_community")),
    participants: v("participants") ? Number(v("participants")) : null,
    start_date: v("start_date") || null,
    delivery_partner: v("delivery_partner") || null,
    measures: lines(v("en_measures")).map((en, i) => bilingual(en, lines(v("hi_measures"))[i] ?? "")),
    show_raised: v("show_raised") === "on",
    updated_by: staff.id,
  };
  const saved = id
    ? await db.from("projects").update(project).eq("id", id).select("id").single()
    : await db.from("projects").insert({ ...project, created_by: staff.id }).select("id").single();
  if (saved.error) {
    console.error("project save failed", saved.error.code);
    return {
      status: "error",
      message: saved.error.code === "23514" ? "A published, completed project needs outcomes, utilisation and a shortfall note in English." : dbErrorMessage(saved.error),
      field: saved.error.code === "23505" ? "slug" : saved.error.code === "22008" ? "start_date" : undefined,
      values,
    };
  }
  const failed = await saveTranslations(
    db,
    PROJECTS,
    saved.data.id,
    (["en", "hi"] as const).map((l) => ({
      locale: l,
      title: v(`${l}_title`),
      summary: v(`${l}_summary`) || null,
      body: { text: v(`${l}_body`) },
      ...(noPlan ? {} : { plan: v(`${l}_plan`) ? { text: v(`${l}_plan`) } : null }),
      unknowns: v(`${l}_unknowns`) ? { text: v(`${l}_unknowns`) } : null,
    })),
  );
  if (failed) return { status: "error", message: failed, values };
  revalidateProject(v("slug"));
  redirect(`/admin/projects/${saved.data.id}?saved=1`);
}

export async function setProjectPublished(id: string, locale: "en" | "hi", publish: boolean) {
  const staff = await requireStaff();
  const db = await adminDb();
  const message = await setPublished(db, PROJECTS, id, locale, publish, staff.id);
  if (message) {
    return {
      ok: false,
      message: message.startsWith("Some details") ? "A completed project needs outcomes, utilisation and a shortfall note before it can be published." : message,
    };
  }
  await afterChange(db, id);
  return { ok: true, message: "" };
}

// Small forms on the project page: each redirects back with ?error= on refusal.

export async function addCostLine(projectId: string, form: FormData) {
  const staff = await requireStaff();
  const label = String(form.get("label") ?? "").trim();
  const paise = rupeesToPaise(String(form.get("unit_cost") ?? ""));
  const quantity = Number(form.get("quantity") || 1);
  if (!label || !paise || !Number.isInteger(quantity) || quantity < 1) back(projectId, "A cost line needs a label, a cost per unit above zero and a whole quantity.");
  const db = await adminDb();
  const { error } = await db.from("project_cost_lines").insert({
    project_id: projectId,
    label: { en: label },
    unit_cost_paise: paise,
    quantity,
    created_by: staff.id,
    updated_by: staff.id,
  });
  await done(db, projectId, error);
}

export async function deleteCostLine(projectId: string, lineId: string) {
  await requireStaff();
  const db = await adminDb();
  const { error } = await db.from("project_cost_lines").delete().eq("id", lineId);
  if (error?.code === "23503") back(projectId, "Remove the giving tiers made from this cost line first.");
  await done(db, projectId, error);
}

export async function addTier(projectId: string, form: FormData) {
  await requireStaff();
  const units = Number(form.get("units") || 1);
  if (!Number.isInteger(units) || units < 1) back(projectId, "Units must be a whole number of at least 1.");
  const db = await adminDb();
  const { error } = await db.from("giving_tiers").insert({ project_id: projectId, cost_line_id: String(form.get("cost_line_id")), units });
  await done(db, projectId, error);
}

export async function deleteTier(projectId: string, tierId: string) {
  await requireStaff();
  const db = await adminDb();
  const { error } = await db.from("giving_tiers").delete().eq("id", tierId);
  await done(db, projectId, error);
}

/** Administrator-only (the database also refuses editors): a recorded, explained adjustment. */
export async function adjustTier(projectId: string, tierId: string, form: FormData) {
  const staff = await requireStaff("administrator");
  const paise = rupeesToPaise(String(form.get("amount") ?? ""));
  const reason = String(form.get("reason") ?? "").trim();
  if (!paise || !reason) back(projectId, "An adjustment needs an amount above zero and a reason.");
  const db = await adminDb();
  const { error } = await db
    .from("giving_tiers")
    .update({ amount_override_paise: paise, override_reason: reason, overridden_by: staff.id, overridden_at: new Date().toISOString() })
    .eq("id", tierId);
  await done(db, projectId, error);
}

export async function clearTierAdjustment(projectId: string, tierId: string) {
  await requireStaff("administrator");
  const db = await adminDb();
  const { error } = await db
    .from("giving_tiers")
    .update({ amount_override_paise: null, override_reason: null, overridden_by: null, overridden_at: null })
    .eq("id", tierId);
  await done(db, projectId, error);
}

export async function addObjective(projectId: string, form: FormData) {
  await requireStaff();
  const text = String(form.get("text") ?? "").trim();
  if (!text) back(projectId, "Write the objective first.");
  const db = await adminDb();
  const { error } = await db.from("project_objectives").insert({ project_id: projectId, body: { en: text } });
  await done(db, projectId, error);
}

export async function deleteObjective(projectId: string, objectiveId: string) {
  await requireStaff();
  const db = await adminDb();
  const { error } = await db.from("project_objectives").delete().eq("id", objectiveId);
  await done(db, projectId, error);
}

/** After publication objectives are locked; changes are new, dated rows shown publicly. */
export async function addObjectiveAddition(projectId: string, form: FormData) {
  const staff = await requireStaff();
  const text = String(form.get("text") ?? "").trim();
  if (!text) back(projectId, "Write the addition first.");
  const db = await adminDb();
  const { error } = await db.from("project_objective_additions").insert({ project_id: projectId, body: { en: text }, added_by: staff.id });
  await done(db, projectId, error);
}

type Db = Awaited<ReturnType<typeof adminDb>>;

async function done(db: Db, projectId: string, error: { code?: string; message?: string } | null) {
  if (error) {
    console.error("project change refused", error.code);
    back(projectId, dbErrorMessage(error));
  }
  await afterChange(db, projectId);
  redirect(`/admin/projects/${projectId}`);
}

function back(projectId: string, message: string): never {
  redirect(`/admin/projects/${projectId}?error=${encodeURIComponent(message)}`);
}

async function afterChange(db: Db, projectId: string) {
  const { data } = await db.from("projects").select("slug").eq("id", projectId).single();
  if (data) revalidateProject(data.slug);
  revalidatePath(`/admin/projects/${projectId}`);
}

function revalidateProject(slug: string) {
  revalidateTag("projects"); // home and work pages list projects too
  for (const locale of ["en", "hi"]) {
    revalidatePath(`/${locale}/projects`);
    revalidatePath(`/${locale}/projects/${slug}`);
    revalidatePath(`/${locale}/give`);
  }
}
