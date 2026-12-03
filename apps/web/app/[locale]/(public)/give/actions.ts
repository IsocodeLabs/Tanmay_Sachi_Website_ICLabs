"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { hasLocale } from "next-intl";
import { routing } from "@/i18n/routing";
import { paymentPageUrl, saveDonationIntent, type DonationState } from "@/lib/forms/donation";
import { clientIp } from "@/lib/forms/guard";
import { publicDb } from "@/lib/supabase/public";

/**
 * Saves the Give form as a donation intent, then sends the visitor to the
 * Foundation's hosted Razorpay page. While no page is configured, the form
 * says plainly that payments are not open yet.
 */
export async function submitDonationIntent(_prev: DonationState, form: FormData): Promise<DonationState> {
  const locale = String(form.get("locale"));
  if (!hasLocale(routing.locales, locale)) return { status: "error" };
  const ip = clientIp((await headers()).get("x-forwarded-for"));
  const state = await saveDonationIntent(publicDb(), form, locale, ip);
  const paymentUrl = paymentPageUrl();
  if (state.status === "saved" && paymentUrl) redirect(paymentUrl);
  return state;
}
