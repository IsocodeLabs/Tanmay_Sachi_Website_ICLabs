import { createHash } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";

/*
 * Checks shared by every visitor form (TDD §12): a honeypot, a minimum time to
 * fill the form, and a per-visitor rate limit kept in the database.
 */

/** A field people never see, and a minimum time to fill the form. */
export { HONEYPOT_FIELD } from "./client.ts";
import { HONEYPOT_FIELD } from "./client.ts";
export const MIN_FILL_MS = 3000;

/** A filled hidden field, or a form sent faster than a person can type. Answer as if accepted, write nothing. */
export function looksLikeSpam(form: FormData, now = Date.now()): boolean {
  const startedAt = Number(form.get("started_at"));
  return Boolean(form.get(HONEYPOT_FIELD)) || !startedAt || now - startedAt < MIN_FILL_MS;
}

/**
 * The visitor's address from `X-Forwarded-For`. Cloud Run appends the address it
 * saw, so the last entry is the one the visitor cannot forge.
 * shortcut: assumes Cloud Run with no load balancer in front; with one, take the second-to-last.
 */
export function clientIp(forwardedFor: string | null): string {
  const parts = (forwardedFor ?? "").split(",");
  return (parts[parts.length - 1] ?? "").trim();
}

/**
 * True when this visitor has sent `bucket` more than `max` times in the window.
 * Only a SHA-256 of form + address reaches the database. If the check itself
 * fails (for example the function is not deployed yet) the form still works.
 * shortcut: an unsalted hash of an IPv4 address can be brute-forced; add a server-side pepper once one exists.
 */
export async function overRateLimit(
  db: SupabaseClient,
  bucket: string,
  ip: string,
  max: number,
  windowSeconds = 3600,
): Promise<boolean> {
  const keyHash = createHash("sha256").update(`${bucket}:${ip}`).digest("hex");
  const { data, error } = await db.rpc("bump_rate_limit", {
    p_bucket: bucket,
    p_key_hash: keyHash,
    p_window_seconds: windowSeconds,
    p_max: max,
  });
  if (error) {
    console.error("rate limit check failed", error.code);
    return false;
  }
  return data === false;
}
