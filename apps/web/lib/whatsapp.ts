import type { SupabaseClient } from "@supabase/supabase-js";
import { secretMatches } from "./revalidate.ts";

/*
 * WhatsApp webhook: delivery reports and STOP replies from Meta (0041). The web
 * app has no privileged key, so record_whatsapp_event checks the signature inside
 * Postgres and does the writing. Until WHATSAPP_WEBHOOK_VERIFY_TOKEN is set the
 * address does not exist. Nothing of a call is logged: even Meta's message ids
 * contain the person's number.
 */

const answer = (status: number) => new Response(null, { status });

/** Meta's check when the address is saved in its dashboard: repeat the challenge to a caller that knows our token. */
export function answerChallenge(request: Request): Response {
  const token = process.env.WHATSAPP_WEBHOOK_VERIFY_TOKEN;
  if (!token) return answer(404);
  const query = new URL(request.url).searchParams;
  if (query.get("hub.mode") !== "subscribe" || !secretMatches(query.get("hub.verify_token"), token)) return answer(401);
  return new Response(query.get("hub.challenge"));
}

/** One notification, which may hold many reports and messages. Meta repeats it for days unless the answer is 200. */
export async function receiveNotification(db: SupabaseClient | null, request: Request): Promise<Response> {
  if (!process.env.WHATSAPP_WEBHOOK_VERIFY_TOKEN) return answer(404);
  const signature = request.headers.get("x-hub-signature-256");
  if (!signature) return answer(401);
  const body = await request.text();
  // Meta sends 3 MB at most.
  if (body.length > 4_000_000) return answer(413);
  if (!db) return answer(503);
  const { data, error } = await db.rpc("record_whatsapp_event", { p_body: body, p_signature: signature });
  if (error) {
    console.error("whatsapp webhook failed", error.code);
    return answer(500);
  }
  if (data === "bad_signature") return answer(401);
  // A report overtook the worker's own note of the message: ask for it again.
  if (data === "early") return answer(503);
  // Signed but not JSON we can read: repeating it would not help.
  if (data === "malformed") console.error("whatsapp webhook: unreadable notification dropped");
  return answer(200);
}
