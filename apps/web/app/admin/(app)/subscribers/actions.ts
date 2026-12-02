"use server";

import { redirect } from "next/navigation";
import { dbErrorMessage } from "@/lib/admin/db-errors";
import { adminDb, requireStaff } from "@/lib/supabase/admin";

/** Deletion on request (DPDP Act, TDD §12). Administrators only; the database refuses anyone else. */
export async function deleteSubscriber(kind: "newsletter" | "alerts", id: string, form: FormData) {
  await requireStaff("administrator");
  if (form.get("confirm") !== "on") redirect(`/admin/subscribers?error=${encodeURIComponent("Tick the box to confirm the person asked to be deleted.")}`);
  const table = kind === "newsletter" ? "newsletter_subscribers" : "alert_subscriptions";
  const { error, count } = await (await adminDb()).from(table).delete({ count: "exact" }).eq("id", id);
  if (error || count === 0) {
    if (error) console.error("subscriber delete failed", error.code);
    redirect(`/admin/subscribers?error=${encodeURIComponent(error ? dbErrorMessage(error) : "Nothing was deleted.")}`);
  }
  redirect("/admin/subscribers?deleted=1");
}
