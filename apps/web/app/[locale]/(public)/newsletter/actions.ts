"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { hasLocale } from "next-intl";
import { routing } from "@/i18n/routing";
import { clientIp } from "@/lib/forms/guard";
import { callWithToken, listOf, saveNewsletterSignup, segmentSchema, unsubscribeFrom, type NewsletterState } from "@/lib/forms/newsletter";
import { publicDb } from "@/lib/supabase/public";

/** The /newsletter form. */
export async function subscribeNewsletter(_prev: NewsletterState, form: FormData): Promise<NewsletterState> {
  return saveNewsletterSignup(publicDb(), form, localeOf(form), clientIp((await headers()).get("x-forwarded-for")));
}

/*
 * The confirm and unsubscribe buttons. Both act on a button press, never on
 * opening the link, so mail scanners that follow links change nothing.
 */

const localeOf = (form: FormData) => {
  const locale = String(form.get("locale"));
  return hasLocale(routing.locales, locale) ? locale : routing.defaultLocale;
};

export async function confirmSubscription(form: FormData) {
  const ok = await callWithToken(publicDb(), "confirm_subscription", String(form.get("token") ?? ""));
  redirect(`/${localeOf(form)}/newsletter/confirm?list=${listOf(form.get("list"))}&done=${ok ? "yes" : "no"}`);
}

export async function unsubscribe(form: FormData) {
  const list = listOf(form.get("list"));
  const ok = await unsubscribeFrom(publicDb(), String(form.get("token") ?? ""), list);
  redirect(`/${localeOf(form)}/unsubscribe?list=${list}&done=${ok ? "yes" : "no"}`);
}

/** Saves one form of the preferences page. The token says whose; the database refuses choices that do not fit. */
export async function savePreferences(form: FormData) {
  const token = String(form.get("token") ?? "");
  const segment = segmentSchema.safeParse(String(form.get("segment") ?? "") || null);
  const ok =
    listOf(form.get("list")) === "alerts"
      ? await callWithToken(publicDb(), "set_alert_choices", token, { p_channel: String(form.get("channel")), p_states: form.getAll("states").map(String), p_categories: form.getAll("categories").map(String) })
      : segment.success && (await callWithToken(publicDb(), "set_newsletter_segment", token, { p_segment: segment.data }));
  redirect(`/${localeOf(form)}/preferences?token=${encodeURIComponent(token)}&saved=${ok ? "yes" : "no"}`);
}
