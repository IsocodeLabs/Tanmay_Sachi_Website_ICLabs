import { createHash, createHmac, randomBytes } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { siteUrl } from "../seo.ts";

/*
 * Newsletter double opt-in (TDD §7.5, newsletter_subscribers in 0005). Only a
 * SHA-256 of the confirmation token is stored, with an expiry; the visitor
 * confirms with `public.confirm_subscription(token_hash)` from the emailed link.
 *
 * Unsubscribe (0024): the token is an HMAC of the address with the server-only
 * UNSUBSCRIBE_SECRET, so any sender holding the secret can rebuild it without
 * storing it; only its SHA-256 is stored, and `public.unsubscribe_newsletter`
 * matches on that. No address ever appears in a link.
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

/** Unsubscribes the address behind a token. False for a malformed or unknown token. */
export async function unsubscribeNewsletter(db: SupabaseClient | null, token: string): Promise<boolean> {
  if (!db || !LINK_TOKEN.test(token)) return false;
  const { data, error } = await db.rpc("unsubscribe_newsletter", { p_token_hash: hashToken(token) });
  if (error) console.error("unsubscribe failed", error.code);
  return data === true;
}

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
