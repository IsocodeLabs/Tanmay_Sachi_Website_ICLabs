"use server";

import { redirect } from "next/navigation";
import type { FormState } from "@/components/admin/content-form";
import { dbErrorMessage } from "@/lib/admin/db-errors";
import { ENQUIRY_TYPES } from "@/lib/forms/client";
import { adminDb, requireStaff } from "@/lib/supabase/admin";
import { RETENTION_FIELDS } from "./fields";

const fail = (message: string): never => redirect(`/admin/settings?error=${encodeURIComponent(message)}`);
const back = (error: { code?: string; message: string } | null, done = "flag") => {
  if (error) {
    console.error("settings change failed", error.code);
    fail(dbErrorMessage(error));
  }
  redirect(`/admin/settings?${done}=1`);
};

/** Turn a feature switch on or off; the reason is required and kept with who and when. */
export async function setFlag(key: string, enabled: boolean, form: FormData) {
  const staff = await requireStaff("administrator");
  const reason = String(form.get("reason") ?? "").trim();
  if (!reason || reason.length > 200) fail("Give a one-line reason for the change (up to 200 characters).");
  const { error } = await (await adminDb())
    .from("feature_flags")
    .update({ enabled, note: reason, updated_by: staff.id, updated_at: new Date().toISOString() })
    .eq("key", key);
  back(error);
}

/** How many days each kind of personal detail is kept (0042). An empty box is left out, which means "keep". */
export async function saveRetention(_prev: FormState, form: FormData): Promise<FormState> {
  const staff = await requireStaff("administrator");
  const values = Object.fromEntries(RETENTION_FIELDS.map(({ name }) => [name, String(form.get(name) ?? "").trim()]));
  const set = Object.entries(values).filter(([, v]) => v);
  const wrong = set.find(([, v]) => !/^\d{1,4}$/.test(v) || Number(v) < 7 || Number(v) > 3650);
  if (wrong) {
    return { status: "error", message: "Give whole days from 7 to 3650, or leave the box empty to keep those details.", field: wrong[0], values };
  }
  const { error } = await (await adminDb())
    .from("site_settings")
    .upsert({ key: "retention_days", value: Object.fromEntries(set.map(([k, v]) => [k, Number(v)])), updated_by: staff.id });
  if (error) {
    console.error("retention days save failed", error.code);
    return { status: "error", message: dbErrorMessage(error), values };
  }
  redirect("/admin/settings?saved=1");
}

/** Choose who receives each enquiry type (migration 0043). Empty = nobody chosen. */
export async function setEnquiryRoutes(form: FormData) {
  const staff = await requireStaff("administrator");
  const { error } = await (await adminDb())
    .from("enquiry_routes")
    .upsert(ENQUIRY_TYPES.map(([type]) => ({ enquiry_type: type, owner_id: String(form.get(type) ?? "") || null, updated_by: staff.id })));
  back(error, "routes");
}
