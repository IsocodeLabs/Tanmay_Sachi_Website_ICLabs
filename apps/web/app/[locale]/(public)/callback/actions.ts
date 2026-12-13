"use server";

import { headers } from "next/headers";
import { hasLocale } from "next-intl";
import { routing } from "@/i18n/routing";
import { saveCallback, type CallbackState } from "@/lib/forms/callback";
import { clientIp } from "@/lib/forms/guard";
import { publicDb } from "@/lib/supabase/public";

export async function submitCallback(_prev: CallbackState, form: FormData): Promise<CallbackState> {
  const locale = String(form.get("locale"));
  if (!hasLocale(routing.locales, locale)) return { status: "error" };
  return saveCallback(publicDb(), form, locale, clientIp((await headers()).get("x-forwarded-for")));
}
