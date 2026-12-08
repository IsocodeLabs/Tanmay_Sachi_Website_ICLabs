import { publicDb } from "@/lib/supabase/public";

/*
 * Razorpay webhook (WP2). The web app has no privileged key, so the signature
 * is checked inside Postgres by record_razorpay_event (0022), which also drops
 * replays. 200 tells Razorpay to stop retrying; 400 is a bad signature.
 */
export async function POST(request: Request) {
  const signature = request.headers.get("x-razorpay-signature");
  const body = await request.text();
  // Razorpay's events are a few kB; anything this big is not from them.
  if (!signature || body.length > 1_000_000) return new Response(null, { status: 400 });
  const db = publicDb();
  if (!db) return new Response(null, { status: 503 });
  const { data, error } = await db.rpc("record_razorpay_event", { p_body: body, p_signature: signature });
  if (error) {
    // No body or personal data in the log (TDD §12); Razorpay retries on a 5xx.
    console.error("razorpay webhook failed", error.code);
    return new Response(null, { status: 500 });
  }
  return new Response(null, { status: data === "bad_signature" ? 400 : 200 });
}
