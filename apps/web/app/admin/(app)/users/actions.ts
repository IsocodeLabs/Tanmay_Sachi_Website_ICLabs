"use server";

import { redirect } from "next/navigation";
import { dbErrorMessage } from "@/lib/admin/db-errors";
import { adminDb, requireStaff } from "@/lib/supabase/admin";

/** Set a colleague's role and active flag. The database refuses self-changes and losing the last administrator (0013). */
export async function saveUser(id: string, form: FormData) {
  await requireStaff("administrator");
  const role = String(form.get("role"));
  if (role !== "administrator" && role !== "editor") redirect(`/admin/users?error=${encodeURIComponent("Choose a role.")}`);
  const { error } = await (await adminDb())
    .from("admin_users")
    .update({ role, is_active: form.get("is_active") === "on" })
    .eq("id", id);
  if (error) {
    console.error("user change failed", error.code);
    redirect(`/admin/users?error=${encodeURIComponent(dbErrorMessage(error))}`);
  }
  redirect("/admin/users?saved=1");
}

/** Put an account already invited from the Supabase dashboard on the staff list (decision D3). */
export async function addStaff(form: FormData) {
  await requireStaff("administrator");
  const role = form.get("role") === "administrator" ? "administrator" : "editor";
  const { error } = await (await adminDb()).rpc("add_staff", {
    p_email: String(form.get("email") ?? ""),
    p_name: String(form.get("name") ?? ""),
    p_role: role,
  });
  if (error) {
    console.error("add staff failed", error.code);
    redirect(`/admin/users?error=${encodeURIComponent(dbErrorMessage(error))}`);
  }
  redirect("/admin/users?saved=1");
}
