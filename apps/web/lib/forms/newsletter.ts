import { createHash, randomBytes } from "node:crypto";

/*
 * Newsletter double opt-in (TDD §7.5, newsletter_subscribers in 0005). Only a
 * SHA-256 of the confirmation token is stored, with an expiry; the visitor
 * confirms with `public.confirm_subscription(token_hash)`. Sending the email is
 * step 7.2, so for now the row simply stays unconfirmed.
 */

export const CONFIRM_TOKEN_TTL_MS = 7 * 24 * 60 * 60 * 1000;

export const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

/** The row to insert and the raw token to email (step 7.2; until then nothing sends it). */
export function newsletterRow(email: string, locale: string, consentNoticeVersion: string, now = Date.now()) {
  const token = randomBytes(32).toString("base64url");
  return {
    token,
    row: {
      email,
      locale,
      consent_notice_version: consentNoticeVersion,
      confirm_token_hash: hashToken(token),
      token_expires_at: new Date(now + CONFIRM_TOKEN_TTL_MS).toISOString(),
    },
  };
}
