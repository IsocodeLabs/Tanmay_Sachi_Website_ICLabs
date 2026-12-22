import { publicDb } from "@/lib/supabase/public";

/*
 * For the uptime check (TDD §15.2): 200 when the database answers this service, else 503.
 * The pages alone cannot tell: they keep their last good version while the database is down.
 */
export const dynamic = "force-dynamic";

export async function GET() {
  const { error } = (await publicDb()?.from("schemes_public").select("id").limit(1).abortSignal(AbortSignal.timeout(8_000))) ?? { error: true };
  return new Response(error ? "database unreachable" : "ok", { status: error ? 503 : 200, headers: { "Cache-Control": "no-store" } });
}
