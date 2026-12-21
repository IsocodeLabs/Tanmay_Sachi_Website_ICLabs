import { createHash, createHmac, randomBytes } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { sendMail } from "../mail.ts";
import { alreadySubscribedMail, newsletterConfirmMail } from "../mail-templates.ts";
import { siteUrl } from "../seo.ts";
import { ENQUIRY_TYPES } from "./enquiry.ts";
import { looksLikeSpam, overRateLimit } from "./guard.ts";

/*
 * Newsletter double opt-in (TDD §7.5, newsletter_subscribers in 0005). Only a
 * SHA-256 of the confirmation token is stored, with an expiry; the visitor
 * confirms with `public.confirm_subscription(token_hash)` from the emailed link.
 *
 * Unsubscribe (0024): the token is an HMAC of the address with the server-only
 * UNSUBSCRIBE_SECRET, so any sender holding the secret can rebuild it without
 * storing it; only its SHA-256 is stored, and `public.unsubscribe_newsletter`
 * matches on that. No address ever appears in a link. Scheme alerts (alerts.ts)
 * use the same token, so one link shows everything an address receives.
 * shortcut: rotating UNSUBSCRIBE_SECRET breaks links in mail already sent; keep the old secret until those age out, or add a second hash column.
 */

export const CONFIRM_TOKEN_TTL_MS = 7 * 24 * 60 * 60 * 1000;

/** Both link tokens (confirm and unsubscribe) are 32 random bytes in base64url. */
export const LINK_TOKEN = /^[A-Za-z0-9_-]{43}$/;

export const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

/** The address's unsubscribe token, or null when UNSUBSCRIBE_SECRET is not set. */
export function unsubscribeToken(email: string, secret = process.env.UNSUBSCRIBE_SECRET): string | null {
  return secret ? createHmac("sha256", secret).update(email.trim().toLowerCase()).digest("base64url") : null;
}

/** RFC 8058 one-click headers for every marketing mail, or null when no token can be made. */
export function unsubscribeHeaders(email: string, secret = process.env.UNSUBSCRIBE_SECRET): Record<string, string> | null {
  const token = unsubscribeToken(email, secret);
  return token
    ? {
        "List-Unsubscribe": `<${siteUrl()}/api/unsubscribe?token=${token}>`,
        "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
      }
    : null;
}

/** The two things an address can be subscribed to; the newsletter when a link does not say. */
export type List = "newsletter" | "alerts";
export const listOf = (v: unknown): List => (v === "alerts" ? "alerts" : "newsletter");

/** Calls a token function. False for a malformed or unknown token. */
export async function callWithToken(db: SupabaseClient | null, fn: string, token: string, args: Record<string, unknown> = {}): Promise<boolean> {
  if (!db || !LINK_TOKEN.test(token)) return false;
  const { data, error } = await db.rpc(fn, { p_token_hash: hashToken(token), ...args });
  if (error) console.error(`${fn} failed`, error.code);
  return data === true;
}

/** Unsubscribes the address behind a token from one list. */
export const unsubscribeFrom = (db: SupabaseClient | null, token: string, list: List = "newsletter") =>
  callWithToken(db, list === "alerts" ? "unsubscribe_alerts" : "unsubscribe_newsletter", token);

/** The row to insert and the raw confirmation token to email. */
export function newsletterRow(email: string, locale: string, consentNoticeVersion: string, now = Date.now()) {
  const token = randomBytes(32).toString("base64url");
  const unsubscribe = unsubscribeToken(email);
  return {
    token,
    row: {
      email,
      locale,
      consent_notice_version: consentNoticeVersion,
      confirm_token_hash: hashToken(token),
      token_expires_at: new Date(now + CONFIRM_TOKEN_TTL_MS).toISOString(),
      unsubscribe_token_hash: unsubscribe ? hashToken(unsubscribe) : null,
    },
  };
}

/**
 * Asks to subscribe an address and mails it a link. Safe to repeat: an unconfirmed
 * or unsubscribed address gets a fresh link, a confirmed one is left as it is and is
 * told so by mail. True when a mail went out, whichever it was, so the visitor's
 * answer never says whether the address was known.
 */
export async function requestNewsletter(db: SupabaseClient, email: string, locale: string, consentNoticeVersion: string, segment: string | null = null): Promise<boolean> {
  // Silent: that inbox already has this hour's links.
  if (await overRateLimit(db, "newsletter_to", email.trim().toLowerCase(), MAX_PER_ADDRESS)) return true;
  const { row, token } = newsletterRow(email, locale, consentNoticeVersion);
  const { data, error } = await db.rpc("request_newsletter", { p_row: { ...row, segment } });
  if (error) {
    console.error("newsletter sign-up failed", error.code);
    return false;
  }
  const mail = data === "active" ? alreadySubscribedMail(locale, unsubscribeToken(email)) : newsletterConfirmMail(locale, token);
  const result = await sendMail({ to: email, ...mail });
  return "sent" in result && result.sent;
}

/** The notice on the sign-up form (messages Newsletter.notice). Bump when that text changes; it is stored with every sign-up. */
export const NEWSLETTER_CONSENT_NOTICE_VERSION = "newsletter-2026-12-13";

/** A newsletter segment: one of the seven Contact audiences (0028), or none. */
export const segmentSchema = z.enum(ENQUIRY_TYPES.map(([value]) => value) as [string, ...string[]]).nullable();

const signupSchema = z.object({ email: z.string().trim().toLowerCase().max(320, "email").pipe(z.email("email")), segment: segmentSchema });

export type NewsletterState =
  | { status: "idle" }
  | { status: "sent" }
  | { status: "invalid" | "limited" | "error"; values?: { email: string; segment: string } };

/** Sign-ups one address may ask for in an hour, so the form cannot be used to flood somebody's inbox. */
export const MAX_PER_ADDRESS = 3;

/** The /newsletter form. */
export async function saveNewsletterSignup(db: SupabaseClient | null, form: FormData, locale: string, ip: string): Promise<NewsletterState> {
  if (looksLikeSpam(form)) return { status: "sent" };
  const values = { email: String(form.get("email") ?? ""), segment: String(form.get("segment") ?? "") };
  const parsed = signupSchema.safeParse({ email: values.email, segment: values.segment || null });
  if (!parsed.success) return { status: "invalid", values };
  if (!db) return { status: "error", values };
  if (await overRateLimit(db, "newsletter", ip, 5)) return { status: "limited", values };
  const { email, segment } = parsed.data;
  return (await requestNewsletter(db, email, locale, NEWSLETTER_CONSENT_NOTICE_VERSION, segment)) ? { status: "sent" } : { status: "error", values };
}
