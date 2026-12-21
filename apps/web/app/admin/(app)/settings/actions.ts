"use server";

import { redirect } from "next/navigation";
import { dbErrorMessage } from "@/lib/admin/db-errors";
import { ENQUIRY_TYPES } from "@/lib/forms/client";
import { adminDb, requireStaff } from "@/lib/supabase/admin";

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

/** Choose who receives each enquiry type (migration 0043). Empty = nobody chosen. */
export async function setEnquiryRoutes(form: FormData) {
  const staff = await requireStaff("administrator");
  const { error } = await (await adminDb())
    .from("enquiry_routes")
    .upsert(ENQUIRY_TYPES.map(([type]) => ({ enquiry_type: type, owner_id: String(form.get(type) ?? "") || null, updated_by: staff.id })));
  back(error, "routes");
}
