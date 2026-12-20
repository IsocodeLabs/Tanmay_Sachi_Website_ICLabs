import type { SupabaseClient } from "@supabase/supabase-js";
import { allRows } from "./all-rows.ts";
import { reviewerMail, sendMail } from "./mail.ts";

const DAY = 86_400_000;
export const REMIND_DAYS = 75; // TDD §8.7 / commitment 4: internal reminder
export const STALE_DAYS = 90; // same 90 days as public.schemes_public.is_stale

/**
 * Staleness is derived from verified_at and never stored (commitment 4), so the sweep writes no flag.
 * It reports which thresholds a scheme crossed since the last successful sweep: crossed = past the
 * threshold now, and not yet past it at the last sweep (null = first sweep, so everything past it counts).
 */
export function crossed(verifiedAt: string, now: number, lastSweep: number | null) {
  const v = Date.parse(verifiedAt);
  const past = (days: number, at: number) => at > v + days * DAY; // strict, like `verified_at < now() - interval`
  const hit = (days: number) => past(days, now) && (lastSweep === null || !past(days, lastSweep));
  return { remind: hit(REMIND_DAYS), stale: hit(STALE_DAYS) };
}

type Result = { data: unknown; error: { message: string } | null };
function must<T = any>(r: Result): T {
  if (r.error) throw new Error(r.error.message);
  return r.data as T;
}

/**
 * Daily sweep (TDD §8.7): lists schemes reaching day 75 in the job_runs row, mails that list to the reviewer,
 * and queues page refreshes for schemes reaching day 90. Changes nothing on schemes.
 * A list that could not be mailed fails the sweep, so the next one sends it.
 */
export async function sweepStaleness(db: SupabaseClient, now = Date.now()) {
  const last = must<{ started_at: string } | null>(
    await db.from("job_runs").select("started_at").eq("job", "staleness").eq("status", "succeeded").order("started_at", { ascending: false }).limit(1).maybeSingle(),
  );
  const job = must<{ id: string }>(await db.from("job_runs").insert({ job: "staleness", started_at: new Date(now).toISOString() }).select("id").single());
  const detail: Record<string, unknown> = { since: last?.started_at ?? null };
  let status: "succeeded" | "failed" = "succeeded";
  try {
    const schemes = await allRows<{ id: string; slug: string; verified_at: string }>((from, to) =>
      db.from("schemes").select("id, slug, verified_at").eq("is_published", true).order("id").range(from, to),
    );
    const lastSweep = last ? Date.parse(last.started_at) : null;
    const remind: string[] = [];
    const stale: string[] = [];
    for (const s of schemes) {
      const c = crossed(s.verified_at, now, lastSweep); // published rows always have verified_at (published_is_verified)
      if (c.remind) remind.push(s.slug);
      if (c.stale) stale.push(s.slug);
    }
    // Index pages show the flag too; queue them once when anything went stale. The queue is drained at a limited rate (§5.1).
    const paths = stale.length ? ["en", "hi"].flatMap((l) => [`/${l}/schemes`, ...stale.map((slug) => `/${l}/schemes/${slug}`)]) : [];
    if (paths.length) must(await db.from("cache_refresh_queue").insert(paths.map((path) => ({ path, reason: "staleness" }))));
    Object.assign(detail, { checked: schemes.length, reminders: remind.length, stale: stale.length, queued: paths.length, remind, newly_stale: stale });
    const mail = reviewerMail("staleness", { status, detail });
    const sent = mail && (await sendMail({ to: process.env.SCHEME_REVIEWER_EMAIL ?? "", ...mail }));
    if (sent && "error" in sent) throw new Error(`reminder email not sent: ${sent.error}`);
  } catch (e) {
    status = "failed";
    detail.error = e instanceof Error ? e.message : String(e);
  }
  must(await db.from("job_runs").update({ status, detail, finished_at: new Date().toISOString() }).eq("id", job.id));
  return { status, detail };
}
