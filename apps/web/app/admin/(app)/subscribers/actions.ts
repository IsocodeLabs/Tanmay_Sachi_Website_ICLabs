"use server";

import { redirect } from "next/navigation";
import { dbErrorMessage } from "@/lib/admin/db-errors";
import { adminDb, requireStaff } from "@/lib/supabase/admin";

const TABLE = { newsletter: "newsletter_subscribers", alerts: "alert_subscriptions", gifts: "donation_intents" } as const;
export type ListKind = keyof typeof TABLE;

/** Deletion on request (DPDP Act, TDD §12). Administrators only; the database refuses anyone else. */
export async function deleteSubscriber(kind: ListKind, id: string, form: FormData) {
  await requireStaff("administrator");
  if (form.get("confirm") !== "on") redirect(`/admin/subscribers?error=${encodeURIComponent("Tick the box to confirm the person asked to be deleted.")}`);
  const { error, count } = await (await adminDb()).from(TABLE[kind]).delete({ count: "exact" }).eq("id", id);
  if (error || count === 0) {
    if (error) console.error("subscriber delete failed", error.code);
    redirect(`/admin/subscribers?error=${encodeURIComponent(error?.code === "23503" ? "This gift has been paid since, so its record is kept." : error ? dbErrorMessage(error) : "Nothing was deleted.")}`);
  }
  redirect("/admin/subscribers?deleted=1");
}
