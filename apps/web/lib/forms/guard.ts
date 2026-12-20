import { createHash } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";

/*
 * Checks shared by every visitor form (TDD §12): a honeypot, a minimum time to
 * fill the form, and a per-visitor rate limit kept in the database.
 */

/** A field people never see. */
export { HONEYPOT_FIELD } from "./client.ts";
import { HONEYPOT_FIELD } from "./client.ts";

/** A filled hidden field, or a form sent faster than a person can type (components/ui/waited-field.tsx). Answer as if accepted, write nothing. */
export function looksLikeSpam(form: FormData): boolean {
  return Boolean(form.get(HONEYPOT_FIELD)) || form.get("waited") !== "1";
}

/**
 * The visitor's address from `X-Forwarded-For`. Firebase Hosting drops what the visitor
 * sent and writes their address; Cloud Run then appends Hosting's own, which changes from
 * request to request. So: second from last. IPv6 counts by network (the first four groups),
 * since one device can take any address in it.
 * shortcut: someone calling the run.app address directly can choose this value; put a load balancer with Cloud Armor in front if that is abused.
 */
export function clientIp(forwardedFor: string | null): string {
  const parts = (forwardedFor ?? "").split(",");
  const ip = (parts[parts.length - 2] ?? parts[0] ?? "").trim();
  return ip.includes(":") ? ip.split(":").slice(0, 4).join(":") : ip;
}

/**
 * True when this visitor has sent `bucket` more than `max` times in the window.
 * Only a SHA-256 of form + address, peppered with the server-only FORM_SECRET,
 * reaches the database. If the check itself fails the form still works.
 */
export async function overRateLimit(
  db: SupabaseClient,
  bucket: string,
  ip: string,
  max: number,
  windowSeconds = 3600,
): Promise<boolean> {
  const keyHash = createHash("sha256").update(`${process.env.FORM_SECRET ?? ""}:${bucket}:${ip}`).digest("hex");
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
