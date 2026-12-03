"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { dbErrorMessage } from "@/lib/admin/db-errors";
import { adminDb, requireStaff } from "@/lib/supabase/admin";
import { STATUSES } from "./data";

/** Assign an owner and move an enquiry through new → in progress → closed (TDD §9.1). */
export async function updateEnquiry(id: string, form: FormData) {
  await requireStaff();
  const status = String(form.get("status"));
  const owner = String(form.get("assigned_owner") ?? "");
  if (!STATUSES.some(([s]) => s === status)) redirect(`/admin/enquiries/${id}?error=${encodeURIComponent("Choose a status.")}`);
  const { error } = await (await adminDb()).from("leads").update({ status, assigned_owner: owner || null }).eq("id", id);
  if (error) {
    console.error("enquiry update failed", error.code);
    redirect(`/admin/enquiries/${id}?error=${encodeURIComponent(dbErrorMessage(error))}`);
  }
  revalidatePath("/admin/enquiries");
  redirect(`/admin/enquiries/${id}?saved=1`);
}

/** Deletion on request (DPDP Act, TDD §12). Administrators only, as for subscribers; the database refuses anyone else. */
export async function deleteEnquiry(id: string, form: FormData) {
  await requireStaff("administrator");
  if (form.get("confirm") !== "on") redirect(`/admin/enquiries/${id}?error=${encodeURIComponent("Tick the box to confirm the person asked to be deleted.")}`);
  const { error, count } = await (await adminDb()).from("leads").delete({ count: "exact" }).eq("id", id);
  if (error || count === 0) {
    if (error) console.error("enquiry delete failed", error.code);
    redirect(`/admin/enquiries/${id}?error=${encodeURIComponent(error ? dbErrorMessage(error) : "Nothing was deleted.")}`);
  }
  revalidatePath("/admin/enquiries");
  redirect("/admin/enquiries?deleted=1");
}
