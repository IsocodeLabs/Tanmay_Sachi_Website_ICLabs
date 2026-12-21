import type { SupabaseClient } from "@supabase/supabase-js";
import { sendMail } from "../mail.ts";
import { enquiryNotifyMail } from "../mail-templates.ts";

/**
 * Emails whoever is chosen for this enquiry type in Settings (migration 0043), or STAFF_NOTIFY_EMAIL when
 * nobody is, the lookup fails, or the email to them is refused. Call it after the enquiry is saved; it never
 * throws. Staff get the type and an admin link only; the visitor's details stay in the database.
 */
export async function notifyStaff(db: SupabaseClient, enquiryType: string, callback = false): Promise<void> {
  const { data, error } = await db.rpc("enquiry_notify_email", { p_type: enquiryType });
  if (error) console.error("enquiry routing lookup failed", error.code);
  const shared = process.env.STAFF_NOTIFY_EMAIL || "";
  const mail = enquiryNotifyMail(enquiryType, callback);
  const result = await sendMail({ to: data || shared, ...mail });
  // Postmark refuses an address that has bounced before; without this nobody would be told.
  if (data && "sent" in result && !result.sent) await sendMail({ to: shared, ...mail });
}
