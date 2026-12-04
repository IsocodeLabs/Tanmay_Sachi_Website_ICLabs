"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { dbErrorMessage } from "@/lib/admin/db-errors";
import { adminDb, requireStaff } from "@/lib/supabase/admin";
import { SETTINGS, type SettingKey } from "./fields";

const fail = (message: string): never => redirect(`/admin/settings?error=${encodeURIComponent(message)}`);
const back = (error: { code?: string; message: string } | null, flash: string) => {
  if (error) {
    console.error("settings change failed", error.code);
    fail(dbErrorMessage(error));
  }
  redirect(`/admin/settings?${flash}=1`);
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
  back(error, "flag");
}

export async function saveSetting(key: SettingKey, form: FormData) {
  const staff = await requireStaff("administrator");
  const def = SETTINGS[key];
  if (!def) fail("Unknown setting.");
  const raw = String(form.get("value") ?? "").trim();
  const db = await adminDb();
  if (!raw) {
    const { error } = await db.from("site_settings").delete().eq("key", key);
    return back(error, "setting");
  }
  const problem = await def.check(raw, db);
  if (problem) fail(problem);
  const { error } = await db
    .from("site_settings")
    .upsert({ key, value: raw, updated_by: staff.id, updated_at: new Date().toISOString() });
  if (!error) for (const locale of ["en", "hi"]) revalidatePath(`/${locale}`);
  back(error, "setting");
}
