import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { sendMail } from "../mail.ts";
import { alertConfirmMail, alreadySubscribedMail } from "../mail-templates.ts";
import { phoneConfigured, sendPhone, type PhoneChannel, type Template } from "../messaging.ts";
import { siteUrl } from "../seo.ts";
import { ALERT_STATES } from "./client.ts";
import { looksLikeSpam, overRateLimit } from "./guard.ts";
import { MAX_PER_ADDRESS, newsletterRow, unsubscribeToken } from "./newsletter.ts";

/*
 * Scheme alert sign-up (WP17, alert_subscriptions in 0005 and 0028). The same
 * double opt-in as the newsletter: the link goes to the address over its own
 * channel, and nothing is sent until it is used. Sending the alerts themselves
 * is the worker's job (apps/worker/src/alerts.ts).
 */

/** The notice on the sign-up form (messages Alerts.notice). Bump when that text changes; it is stored with every sign-up. */
export const ALERTS_CONSENT_NOTICE_VERSION = "alerts-2026-12-13";

export type AlertChannel = "email" | PhoneChannel;

async function confirmTemplate(db: SupabaseClient | null, channel: PhoneChannel, locale: string): Promise<Template | null> {
  if (!db || !phoneConfigured(channel)) return null;
  const { data, error } = await db.rpc("confirm_template", { p_channel: channel, p_locale: locale });
  if (error) console.error("confirm template read failed", error.code);
  return (data as Template | null) ?? null;
}

/** Email always; WhatsApp and SMS only with a provider and an approved confirmation message. */
export async function alertChannels(db: SupabaseClient | null, locale: string): Promise<AlertChannel[]> {
  const phone = await Promise.all((["whatsapp", "sms"] as const).map(async (c) => ((await confirmTemplate(db, c, locale)) ? [c] : [])));
  return ["email", ...phone.flat()];
}

/** An email in lower case, or an Indian mobile number as +91…; null when it is neither. */
// shortcut: Indian mobile numbers only; accept other country codes if the Foundation ever asks for them.
export function alertAddress(channel: AlertChannel, raw: string): string | null {
  if (channel === "email") {
    const email = raw.trim().toLowerCase();
    return email.length <= 320 && z.email().safeParse(email).success ? email : null;
  }
  const digits = /^(?:\+?91|0)?([6-9]\d{9})$/.exec(raw.replace(/[\s()-]/g, ""))?.[1];
  return digits ? `+91${digits}` : null;
}

export type AlertValues = { channel: string; address: string; states: string[]; categories: string[] };

export type AlertState =
  | { status: "idle" }
  | { status: "sent"; channel: AlertChannel }
  | { status: "invalid"; field: "email" | "phone" | "choices"; values: AlertValues }
  | { status: "limited" | "error"; values?: AlertValues };

const STATE_NAME: Record<string, string> = Object.fromEntries(ALERT_STATES);
const list = (form: FormData, name: string) => [...new Set(form.getAll(name).map(String))];

/**
 * The sign-up form. `categories` are the ones the form offered: the choices are
 * repeated in the confirmation email, so free text must never get in.
 */
export async function saveAlertSignup(db: SupabaseClient | null, form: FormData, locale: string, ip: string, categories: string[]): Promise<AlertState> {
  const values: AlertValues = { channel: String(form.get("channel") ?? "email"), address: String(form.get("address") ?? ""), states: list(form, "states"), categories: list(form, "categories") };
  const channel = (await alertChannels(db, locale)).find((c) => c === values.channel);
  if (!channel) return { status: "error", values };
  if (looksLikeSpam(form)) return { status: "sent", channel };

  const address = alertAddress(channel, values.address);
  if (!address) return { status: "invalid", field: channel === "email" ? "email" : "phone", values };
  if (!values.states.every((s) => s in STATE_NAME) || !values.categories.every((c) => categories.includes(c))) return { status: "invalid", field: "choices", values };

  const stop = unsubscribeToken(address);
  if (!db || !stop) {
    if (!stop) console.error("alert sign-up refused: UNSUBSCRIBE_SECRET is not set");
    return { status: "error", values };
  }
  if (await overRateLimit(db, "alerts", ip, 5)) return { status: "limited", values };
  // Silent: that inbox or phone already has this hour's links.
  if (await overRateLimit(db, "alerts_to", address, MAX_PER_ADDRESS)) return { status: "sent", channel };

  const { token, row } = newsletterRow(address, locale, ALERTS_CONSENT_NOTICE_VERSION);
  const { data, error } = await db.rpc("request_alerts", { p_row: { ...row, email: undefined, channel, address, states: values.states, categories: values.categories } });
  if (error) {
    console.error("alert sign-up failed", error.code);
    return { status: "error", values };
  }

  // One message goes out either way, so neither the answer nor its timing says whether the address was known.
  const active = data === "active";
  let result;
  if (channel === "email") {
    const chosen = [
      values.states.length ? values.states.map((s) => STATE_NAME[s]).join(", ") : "every state",
      values.categories.length ? values.categories.join(", ") : "every category",
    ].join("; ");
    result = await sendMail({ to: address, ...(active ? alreadySubscribedMail(locale, stop) : alertConfirmMail(locale, token, chosen)) });
  } else {
    const template = await confirmTemplate(db, channel, locale);
    const link = active ? `${siteUrl()}/${locale}/preferences?token=${stop}` : `${siteUrl()}/${locale}/newsletter/confirm?list=alerts&token=${token}`;
    if (template) result = await sendPhone(channel, address, template, { link, stop_link: `${siteUrl()}/${locale}/unsubscribe?list=alerts&token=${stop}` });
  }
  return result && "sent" in result && result.sent ? { status: "sent", channel } : { status: "error", values };
}

const preferencesSchema = z.object({
  newsletter: z.object({ segment: z.string().nullable() }).nullable(),
  alerts: z.array(z.object({ channel: z.enum(["email", "whatsapp", "sms"]), states: z.array(z.string()), categories: z.array(z.string()) })),
});
/** The answer of public.subscription_preferences, or null when the address receives nothing. */
export function parsePreferences(data: unknown) {
  const parsed = preferencesSchema.safeParse(data);
  return parsed.success && (parsed.data.newsletter || parsed.data.alerts.length) ? parsed.data : null;
}
