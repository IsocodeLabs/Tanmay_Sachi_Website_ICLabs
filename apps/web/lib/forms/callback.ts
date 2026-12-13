import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { sendMail } from "../mail.ts";
import { enquiryNotifyMail } from "../mail-templates.ts";
import { CALLBACK_TIMES } from "./client.ts";
import { CONTACT_CONSENT_NOTICE_VERSION, ENQUIRY_TYPES } from "./enquiry.ts";
import { looksLikeSpam, overRateLimit } from "./guard.ts";

/*
 * "Request a callback" (WP23). A callback is a row in `leads` with a preferred
 * time and no message (migration 0029), so staff work it like any enquiry.
 */

const digits = (v: string) => v.replace(/\D/g, "").length;

export const callbackSchema = z.object({
  name: z.string().trim().min(1, "name").max(200, "name"),
  // 10 digits (an Indian mobile, or a landline with its STD code) to 15, the longest international number.
  phone: z
    .string()
    .trim()
    .max(40, "phone")
    .regex(/^[+\d\s().-]+$/, "phone")
    .refine((v) => digits(v) >= 10 && digits(v) <= 15, "phone"),
  callback_time: z.enum(CALLBACK_TIMES),
  enquiry_type: z.enum(ENQUIRY_TYPES.map(([value]) => value) as [string, ...string[]]),
});

const PROBLEMS = ["name", "phone"] as const;

/** What the visitor typed, handed back so a failed send does not empty the form. */
export type CallbackValues = Partial<Record<keyof z.infer<typeof callbackSchema>, string>>;

export type CallbackState =
  | { status: "idle" }
  | { status: "sent" }
  | { status: "invalid"; fields: Array<(typeof PROBLEMS)[number]>; values: CallbackValues }
  | { status: "limited"; values: CallbackValues }
  | { status: "error"; values?: CallbackValues };

/** Saves a callback with the public key, which may add a lead but never read one back. No personal data is logged (§12). */
export async function saveCallback(db: SupabaseClient | null, form: FormData, locale: string, ip: string): Promise<CallbackState> {
  // Spam is answered as if it were accepted and quietly dropped.
  if (looksLikeSpam(form)) return { status: "sent" };

  const values: CallbackValues = {};
  for (const key of ["name", "phone", "callback_time", "enquiry_type"] as const) values[key] = String(form.get(key) ?? "");

  const parsed = callbackSchema.safeParse(values);
  if (!parsed.success) {
    const messages = new Set(parsed.error.issues.map((i) => i.message));
    const fields = PROBLEMS.filter((f) => messages.has(f));
    return fields.length ? { status: "invalid", fields, values } : { status: "error", values };
  }

  if (!db) return { status: "error", values };
  if (await overRateLimit(db, "callback", ip, 5)) return { status: "limited", values };
  const { error } = await db.from("leads").insert({
    ...parsed.data,
    source_page: `/${locale}/callback`,
    locale,
    // The form shows the Contact form's notice (messages Contact.notice), so it records that version.
    consent_notice_version: CONTACT_CONSENT_NOTICE_VERSION,
  });
  if (error) {
    console.error("callback insert failed", error.code);
    return { status: "error", values };
  }
  // Staff get the topic and an admin link only; the name and number stay in the database.
  await sendMail({ to: process.env.STAFF_NOTIFY_EMAIL ?? "", ...enquiryNotifyMail(parsed.data.enquiry_type, true) });
  return { status: "sent" };
}
