"use server";

import { randomBytes } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { dbErrorMessage } from "@/lib/admin/db-errors";
import { hashToken } from "@/lib/forms/newsletter";
import { sendMail } from "@/lib/mail";
import { donationReceiptMail } from "@/lib/mail-templates";
import { MODE_LABEL, TYPE_LABEL } from "@/lib/receipts";
import { siteUrl } from "@/lib/seo";
import { adminDb, requireStaff } from "@/lib/supabase/admin";

/*
 * 80G receipts (WP3, 0023). The database assigns the number when a receipt is
 * inserted; a receipt is never edited or deleted, only voided with a reason.
 * Administrators only; the database refuses anyone else.
 */

const back = (msg: string, to = "/admin/receipts"): never => redirect(`${to}?error=${encodeURIComponent(msg)}`);
const text = (form: FormData, k: string) => String(form.get(k) ?? "").trim();

export type Issued = { id: string; number: string; link: string; mailed: boolean };

/** Hands the donor's link back to the page instead of redirecting with it: anyone with the link can open the receipt. */
export async function issueReceipt(_prev: Issued | null, form: FormData): Promise<Issued | null> {
  const staff = await requireStaff("administrator");
  const donationId = text(form, "donation_id");
  const name = text(form, "donor_name");
  const address = text(form, "donor_address");
  const email = text(form, "donor_email");
  const mode = text(form, "mode");
  const type = text(form, "donation_type");
  if (!name) back("A receipt needs the donor's name.");
  if (!(mode in MODE_LABEL) || !(type in TYPE_LABEL)) back("Choose the mode of receipt and donation type.");
  const db = await adminDb();
  const { data: d } = await db.from("donations").select("amount_paise, refunded_amount_paise, received_at").eq("id", donationId).single();
  if (!d) back("Donation not found.");
  // The donor's link token: only its hash is stored, the token goes in the link.
  const token = randomBytes(32).toString("base64url");
  const { data, error } = await db
    .from("receipts")
    .insert({
      donation_id: donationId,
      donor_name: name,
      donor_address: address || null,
      donor_email: email || null,
      amount_paise: d!.amount_paise - d!.refunded_amount_paise,
      received_at: d!.received_at,
      mode,
      donation_type: type,
      token_hash: hashToken(token),
      created_by: staff.id,
    })
    .select("id, receipt_number")
    .single();
  if (error || !data) {
    console.error("receipt insert failed", error?.code);
    back(error?.code === "23505" ? "This donation already has a receipt. Void it first to reissue." : dbErrorMessage(error));
  }
  revalidatePath("/admin/receipts");
  const link = `${siteUrl()}/en/receipt/${token}`;
  // The receipt stands even if the mail fails; the administrator then sends the link shown on the page.
  const mail = email ? await sendMail({ to: email, ...donationReceiptMail(name, link) }) : null;
  return { id: data!.id, number: data!.receipt_number, link, mailed: Boolean(mail && "sent" in mail && mail.sent) };
}

export async function voidReceipt(id: string, form: FormData) {
  const staff = await requireStaff("administrator");
  const reason = text(form, "void_reason");
  if (!reason || reason.length > 500) back("Give a reason for voiding (up to 500 characters).", `/admin/receipts/${id}`);
  const { error } = await (await adminDb())
    .from("receipts")
    .update({ voided_at: new Date().toISOString(), void_reason: reason, voided_by: staff.id })
    .eq("id", id)
    .is("voided_at", null);
  if (error) {
    console.error("receipt void failed", error.code);
    back(dbErrorMessage(error), `/admin/receipts/${id}`);
  }
  revalidatePath("/admin/receipts");
  redirect(`/admin/receipts/${id}`);
}

export async function saveFiling(form: FormData) {
  const staff = await requireStaff("administrator");
  const fy = text(form, "financial_year");
  const ack = text(form, "acknowledgement_number");
  const filedOn = text(form, "filed_on");
  if (!/^\d{4}-\d{2}$/.test(fy) || !ack || ack.length > 100 || !/^\d{4}-\d{2}-\d{2}$/.test(filedOn)) {
    back("Enter the Form 10BD acknowledgement number and the date it was filed.");
  }
  const { error } = await (await adminDb())
    .from("form_10bd_filings")
    .upsert({ financial_year: fy, acknowledgement_number: ack, filed_on: filedOn, updated_by: staff.id });
  if (error) {
    console.error("10BD filing save failed", error.code);
    back(dbErrorMessage(error));
  }
  revalidatePath("/admin/receipts");
  redirect(`/admin/receipts?fy=${fy}&saved=1`);
}
