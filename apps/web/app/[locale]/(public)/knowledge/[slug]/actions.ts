"use server";

import { headers } from "next/headers";
import { hasLocale } from "next-intl";
import { routing } from "@/i18n/routing";
import { saveArticleFeedback, type FeedbackState } from "@/lib/forms/feedback";
import { clientIp } from "@/lib/forms/guard";
import { publicDb } from "@/lib/supabase/public";

/** Records a "Was this useful?" answer. Anonymous; nothing can be read back. */
export async function submitArticleFeedback(_prev: FeedbackState, form: FormData): Promise<FeedbackState> {
  const locale = String(form.get("locale"));
  if (!hasLocale(routing.locales, locale)) return { status: "error" };
  const ip = clientIp((await headers()).get("x-forwarded-for"));
  return saveArticleFeedback(publicDb(), form, locale, ip);
}
