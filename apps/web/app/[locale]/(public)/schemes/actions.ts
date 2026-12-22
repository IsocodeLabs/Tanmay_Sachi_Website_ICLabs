"use server";

import { headers } from "next/headers";
import { hasLocale } from "next-intl";
import { routing } from "@/i18n/routing";
import { getAlertCategories } from "@/lib/content";
import { saveAlertSignup, type AlertState } from "@/lib/forms/alerts";
import { clientIp } from "@/lib/forms/guard";
import { publicDb } from "@/lib/supabase/public";

/** The scheme alert sign-up form (components/alerts/alert-form.tsx). */
export async function signUpForAlerts(_prev: AlertState, form: FormData): Promise<AlertState> {
  const locale = String(form.get("locale"));
  if (!hasLocale(routing.locales, locale)) return { status: "error" };
  // Without the list the form answers with its own error and keeps what was typed.
  const categories = await getAlertCategories().catch(() => []);
  return saveAlertSignup(publicDb(), form, locale, clientIp((await headers()).get("x-forwarded-for")), categories);
}
