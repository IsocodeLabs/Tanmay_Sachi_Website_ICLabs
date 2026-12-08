import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { randomUUID } from "node:crypto";
import { rupeesToPaise } from "../format/money.ts";
import type { CheckoutRef, Intent } from "../payments/razorpay.ts";
import { looksLikeSpam, overRateLimit } from "./guard.ts";
import { sendMail } from "../mail.ts";
import { newsletterConfirmMail } from "../mail-templates.ts";
import { newsletterRow } from "./newsletter.ts";

/*
 * The Give form (TDD §10.2, donation_intents in 0005 and 0014): the visitor's
 * intention to give, saved before they are sent to the Foundation's hosted
 * Razorpay page. Payment itself is step 7.2.
 */

/** The privacy notice the Give page links to. Bump when that text changes; it is stored with every intent. */
export const GIVE_CONSENT_NOTICE_VERSION = "give-2026-12-03";

export { DESIGNATIONS, FREQUENCIES, PAN_COLLECTION_ENABLED } from "./client.ts";
import { DESIGNATIONS, FREQUENCIES } from "./client.ts";

const FIELDS = ["designation", "amount", "frequency", "name", "email", "address"] as const;
const PROBLEMS = ["amount", "name", "email", "address"] as const;
type Problem = (typeof PROBLEMS)[number];

export const donationSchema = z.object({
  designation: z.enum(DESIGNATIONS.map(([value]) => value) as [string, ...string[]]),
  // A tier's label ("₹2,500") or the amount typed after choosing "Other".
  amount: z.string().transform((v, ctx) => {
    const paise = rupeesToPaise(v);
    if (!paise) {
      ctx.addIssue({ code: "custom", message: "amount" });
      return z.NEVER;
    }
    return paise;
  }),
  frequency: z.enum(FREQUENCIES.map(([value]) => value) as [string, ...string[]]),
  name: z.string().trim().min(1, "name").max(200, "name"),
  email: z.string().trim().max(320, "email").pipe(z.email("email")),
  address: z.string().trim().min(1, "address").max(1000, "address"),
  marketing: z.boolean(),
});

/** What the visitor chose and typed, handed back so a failed send does not empty the form. */
export type DonationValues = Partial<Record<(typeof FIELDS)[number] | "marketing", string>>;

export type DonationState =
  | { status: "idle" }
  | { status: "saved"; intent?: Intent }
  // Razorpay Checkout is opened in the browser with these.
  | ({ status: "checkout"; keyId: string; intentId: string } & CheckoutRef)
  | { status: "invalid"; fields: Problem[]; values: DonationValues }
  | { status: "limited"; values: DonationValues }
  | { status: "error"; values?: DonationValues };

/** The hosted Razorpay page for this environment, or null while payments are not open. */
export function paymentPageUrl(raw = process.env.RAZORPAY_PAGE_URL): string | null {
  if (!raw) return null;
  try {
    return new URL(raw).protocol === "https:" ? raw : null;
  } catch {
    return null;
  }
}

/**
 * Validates and saves a donation intent with the public key, which may add a row
 * but never read one back (TDD §7.5). A ticked "one email a month" also adds an
 * unconfirmed newsletter subscriber. No personal data is logged (§12).
 */
export async function saveDonationIntent(
  db: SupabaseClient | null,
  form: FormData,
  locale: string,
  ip: string,
): Promise<DonationState> {
  if (looksLikeSpam(form)) return { status: "saved" };

  const values: DonationValues = {};
  for (const key of FIELDS) values[key] = String(form.get(key) ?? "");
  if (form.get("marketing")) values.marketing = "on";

  const parsed = donationSchema.safeParse({ ...values, marketing: values.marketing === "on" });
  if (!parsed.success) {
    const messages = new Set(parsed.error.issues.map((i) => i.message));
    const fields = PROBLEMS.filter((f) => messages.has(f));
    return fields.length ? { status: "invalid", fields, values } : { status: "error", values };
  }

  if (!db) return { status: "error", values };
  if (await overRateLimit(db, "give", ip, 5)) return { status: "limited", values };

  const { amount, marketing, ...rest } = parsed.data;
  // Named here because the public key cannot read the row back (0022).
  const id = randomUUID();
  const { error } = await db.from("donation_intents").insert({
    id,
    ...rest,
    amount_paise: amount,
    marketing_consent: marketing,
    consent_notice_version: GIVE_CONSENT_NOTICE_VERSION,
    locale,
  });
  if (error) {
    console.error("donation intent insert failed", error.code);
    return { status: "error", values };
  }

  if (marketing) {
    const { row, token } = newsletterRow(rest.email, locale, GIVE_CONSENT_NOTICE_VERSION);
    const { error: subscribeError } = await db.from("newsletter_subscribers").insert(row);
    // 23505: already on the list. The gift is saved either way.
    if (subscribeError && subscribeError.code !== "23505") {
      console.error("newsletter insert failed", subscribeError.code);
    }
    if (!subscribeError) await sendMail({ to: rest.email, ...newsletterConfirmMail(locale, token) });
  }
  return { status: "saved", intent: { id, amountPaise: amount, frequency: rest.frequency } };
}
