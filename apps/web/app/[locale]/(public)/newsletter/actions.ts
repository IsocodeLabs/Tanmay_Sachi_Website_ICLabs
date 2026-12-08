"use server";

import { redirect } from "next/navigation";
import { hasLocale } from "next-intl";
import { routing } from "@/i18n/routing";
import { hashToken, unsubscribeNewsletter } from "@/lib/forms/newsletter";
import { publicDb } from "@/lib/supabase/public";

/*
 * The confirm and unsubscribe buttons. Both act on a button press, never on
 * opening the link, so mail scanners that follow links change nothing.
 */

const localeOf = (form: FormData) => {
  const locale = String(form.get("locale"));
  return hasLocale(routing.locales, locale) ? locale : routing.defaultLocale;
};

export async function confirmSubscription(form: FormData) {
  const db = publicDb();
  const token = String(form.get("token") ?? "");
  let ok = false;
  if (db && token) {
    const { data, error } = await db.rpc("confirm_subscription", { p_token_hash: hashToken(token) });
    if (error) console.error("confirm failed", error.code);
    ok = data === true;
  }
  redirect(`/${localeOf(form)}/newsletter/confirm?done=${ok ? "yes" : "no"}`);
}

export async function unsubscribe(form: FormData) {
  const ok = await unsubscribeNewsletter(publicDb(), String(form.get("token") ?? ""));
  redirect(`/${localeOf(form)}/unsubscribe?done=${ok ? "yes" : "no"}`);
}
