"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { hasLocale } from "next-intl";
import { routing } from "@/i18n/routing";
import { paymentPageUrl, saveDonationIntent, type DonationState } from "@/lib/forms/donation";
import { clientIp } from "@/lib/forms/guard";
import { createCheckout, razorpayKeys } from "@/lib/payments/razorpay";
import { publicDb } from "@/lib/supabase/public";

/**
 * Saves the Give form as a donation intent, then opens Razorpay Checkout for it
 * when this environment has Razorpay keys. Without keys it falls back to the
 * hosted Razorpay page, and without that the form says payments are not open yet.
 */
export async function submitDonationIntent(_prev: DonationState, form: FormData): Promise<DonationState> {
  const locale = String(form.get("locale"));
  if (!hasLocale(routing.locales, locale)) return { status: "error" };
  const ip = clientIp((await headers()).get("x-forwarded-for"));
  const state = await saveDonationIntent(publicDb(), form, locale, ip);
  if (state.status !== "saved" || !state.intent) return state.status === "saved" ? { status: "saved" } : state;

  const keys = razorpayKeys();
  if (keys) {
    const ref = await createCheckout(keys, state.intent);
    return ref ? { status: "checkout", keyId: keys.publicKeyId, intentId: state.intent.id, ...ref } : { status: "error" };
  }
  const paymentUrl = paymentPageUrl();
  if (paymentUrl) redirect(paymentUrl);
  return { status: "saved" };
}
