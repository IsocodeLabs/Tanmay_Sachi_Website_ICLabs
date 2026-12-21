import type { SupabaseClient } from "@supabase/supabase-js";

/*
 * Daily check for refunds whose webhook never arrived (0038). Online refunds are recorded only from
 * Razorpay's notice, so a lost one would leave the raised figures and the Form 10BD file too high.
 * Each recent refund goes to record_razorpay_refund, which takes the webhook's own steps keyed by the
 * refund id: one already recorded comes back 'replayed' and changes nothing, so it never counts twice.
 * job_runs and the logs get Razorpay ids only, never donor details.
 */

const API = "https://api.razorpay.com/v1/refunds";
const PAGE = 100; // the most Razorpay lists at once
// Razorpay filters by the day a refund was made, and a refund can stay pending for days before it is processed.
export const WINDOW_DAYS = 30;

type Refund = { id: string; payment_id: string };
type Result = { data: unknown; error: { message: string } | null };
function must<T = any>(r: Result): T {
  if (r.error) throw new Error(r.error.message);
  return r.data as T;
}

async function listPage(auth: string, from: number, skip: number): Promise<Refund[]> {
  let res: Response;
  try {
    res = await fetch(`${API}?from=${from}&count=${PAGE}&skip=${skip}`, {
      headers: { Accept: "application/json", Authorization: `Basic ${auth}` },
      signal: AbortSignal.timeout(15_000),
    });
  } catch (e) {
    throw new Error(`Razorpay could not be reached: ${(e as { cause?: { code?: string } }).cause?.code ?? (e instanceof Error ? e.name : "error")}`);
  }
  if (!res.ok) throw new Error(`Razorpay answered HTTP ${res.status}`);
  const items = ((await res.json().catch(() => null)) as { items?: unknown } | null)?.items;
  if (!Array.isArray(items)) throw new Error("Razorpay answered without a list of refunds");
  return items as Refund[];
}

/** One run: list the last WINDOW_DAYS of refunds and record the ones the database does not have. */
export async function checkRefunds(db: SupabaseClient, now = Date.now()) {
  const job = must<{ id: string }>(await db.from("job_runs").insert({ job: "refunds" }).select("id").single());
  const recorded: Array<{ refund: string; payment: string }> = [];
  const typedIn: string[] = [];
  const detail: Record<string, unknown> = { recorded, typed_in: typedIn };
  let status: "succeeded" | "failed" | "skipped" = "succeeded";
  // Trimmed as the service-role key is: a secret saved with a line break at its end would be refused.
  const [keyId, keySecret] = [process.env.RAZORPAY_KEY_ID?.trim(), process.env.RAZORPAY_KEY_SECRET?.trim()];
  try {
    if (!keyId || !keySecret) {
      status = "skipped";
      detail.reason = "RAZORPAY_KEY_ID or RAZORPAY_KEY_SECRET is not set";
    } else {
      const auth = Buffer.from(`${keyId}:${keySecret}`).toString("base64");
      const from = Math.floor(now / 1000) - WINDOW_DAYS * 86_400;
      let listed = 0;
      for (let skip = 0; ; skip += PAGE) {
        const refunds = await listPage(auth, from, skip);
        listed += refunds.length;
        // The database decides what is new; 0038 says what each answer means.
        for (const r of refunds) {
          const answer = must<string>(await db.rpc("record_razorpay_refund", { p_refund: r }));
          if (answer === "accepted") recorded.push({ refund: r.id, payment: r.payment_id });
          if (answer === "typed_in") typedIn.push(r.id);
        }
        if (refunds.length < PAGE) break;
      }
      detail.listed = listed;
    }
  } catch (e) {
    status = "failed";
    detail.error = e instanceof Error ? e.message : String(e);
  }
  must(await db.from("job_runs").update({ status, detail, finished_at: new Date().toISOString() }).eq("id", job.id));
  return { status, detail };
}
