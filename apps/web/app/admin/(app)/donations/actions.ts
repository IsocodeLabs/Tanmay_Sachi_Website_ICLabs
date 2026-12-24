"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { dbErrorMessage } from "@/lib/admin/db-errors";
import { rupeesToPaise } from "@/lib/format/money";
import { refundArrives } from "@/lib/payments/razorpay";
import { adminDb, requireStaff } from "@/lib/supabase/admin";

/*
 * Donations (TDD §9.1, §10.3): offline gifts (cheque, bank transfer) are
 * recorded here with an audit note, and so are their refunds. With Razorpay set
 * up, online gifts and their refunds are recorded by its webhook (0022); without
 * it they are typed in here too. Administrators only; the database refuses anyone else.
 */

const back = (msg: string): never => redirect(`/admin/donations?error=${encodeURIComponent(msg)}`);

export async function recordDonation(form: FormData) {
  const staff = await requireStaff("administrator");
  const paise = rupeesToPaise(String(form.get("amount") ?? ""));
  const receivedOn = String(form.get("received_on") ?? "");
  const note = String(form.get("audit_note") ?? "").trim();
  const project = String(form.get("project_id") ?? "");
  const paymentId = String(form.get("razorpay_payment_id") ?? "").trim();
  const offline = !paymentId;
  if (!paise) back("Enter the amount received, above zero.");
  // The date decides the tax year on the receipt.
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());
  if (!/^\d{4}-\d{2}-\d{2}$/.test(receivedOn) || receivedOn > today) back("Enter the date the money was received, today or earlier.");
  if (offline && !note) back("An offline gift needs an audit note (for example the cheque number).");

  const { error } = await (await adminDb()).from("donations").insert({
    amount_paise: paise,
    received_at: new Date(`${receivedOn}T12:00:00+05:30`).toISOString(),
    project_id: project || null,
    payment_status: offline ? "offline" : "captured",
    offline_flag: offline,
    razorpay_payment_id: paymentId || null,
    audit_note: note || null,
    created_by: staff.id,
  });
  if (error) {
    console.error("donation insert failed", error.code);
    back(error.code === "23505" ? "That Razorpay payment is already recorded." : dbErrorMessage(error));
  }
  done(project);
}

export async function recordRefund(id: string, form: FormData) {
  await requireStaff("administrator");
  const paise = rupeesToPaise(String(form.get("refund") ?? ""));
  const note = String(form.get("refund_note") ?? "").trim();
  if (!paise || !note) back("A refund needs an amount above zero and a note.");
  const db = await adminDb();
  const { data: d } = await db.from("donations").select("amount_paise, refunded_amount_paise, project_id, razorpay_payment_id").eq("id", id).single();
  if (!d) back("Donation not found.");
  if (refundArrives(d!.razorpay_payment_id)) back("Make this refund in the Razorpay dashboard. It is recorded here by itself, so entering it too would count it twice.");
  const total = d!.refunded_amount_paise + paise!;
  if (total > d!.amount_paise) back("Refunds cannot exceed the amount given.");
  const { error } = await db
    .from("donations")
    .update({ refunded_amount_paise: total, refund_note: note, payment_status: total === d!.amount_paise ? "refunded" : undefined })
    .eq("id", id);
  if (error) {
    console.error("refund update failed", error.code);
    back(dbErrorMessage(error));
  }
  done(d!.project_id ?? "");
}

function done(projectId: string) {
  revalidatePath("/admin/donations");
  if (projectId) revalidatePath(`/admin/projects/${projectId}`);
  redirect("/admin/donations?saved=1");
}
