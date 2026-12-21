import { setTimeout as sleep } from "node:timers/promises";
import type { SupabaseClient } from "@supabase/supabase-js";
import { collect, DEPTH, LIST_PRICE_USD, missingVars, order } from "./dataforseo.ts";

type Result = { data: unknown; error: { message: string } | null };
function must<T = any>(r: Result): T {
  if (r.error) throw new Error(r.error.message);
  return r.data as T;
}
const message = (e: unknown) => (e instanceof Error ? e.message : String(e));

const POLL_MS = 30_000;
// DataForSEO aims to finish within 45 minutes; the job itself is stopped after 60.
const WAIT_MS = 45 * 60_000;
const CUT_OFF_MS = 2 * 3_600_000;

/**
 * Weekly keyword positions (Agreement 3.5), on the Foundation's own paid account. The row in rank_lookups is written before
 * the request, and the database refuses it when the switch is off, the month's limit is used up, or the keyword was
 * already asked for this week (0044). So a run that is repeated or cut off never pays twice.
 */
export async function trackRanks(db: SupabaseClient, { pollMs = POLL_MS, waitMs = WAIT_MS } = {}) {
  const deadline = Date.now() + waitMs;
  // A run that was cut off never closed its row, which would block every later one.
  must(await db.from("job_runs").update({ status: "failed", detail: { error: "the run was cut off" }, finished_at: new Date().toISOString() })
    .eq("job", "ranks").eq("status", "running").lt("started_at", new Date(Date.now() - CUT_OFF_MS).toISOString()));
  const started = await db.from("job_runs").insert({ job: "ranks" }).select("id").single();
  if (started.error?.code === "23505") return { status: "skipped" as const, detail: { reason: "another ranks run has not finished" } };
  const job = must<{ id: string }>(started);

  const refused: Array<{ keyword: string; error: string }> = [];
  const failed: Array<{ keyword: string; error: string }> = [];
  const detail: Record<string, unknown> = { asked: 0, answered: 0, refused, failed };
  let [asked, answered] = [0, 0];
  let status: "succeeded" | "failed" | "skipped" = "succeeded";
  try {
    const flag = must<{ enabled: boolean } | null>(await db.from("feature_flags").select("enabled").eq("key", "rank_tracking").maybeSingle());
    const missing = [...missingVars(), ...(URL.canParse(process.env.SITE_URL ?? "") ? [] : ["SITE_URL"])];
    if (!flag?.enabled) {
      status = "skipped";
      detail.reason = "Keyword ranks are switched off in Settings.";
    } else if (missing.length) {
      status = "skipped";
      detail.reason = `The background worker has no ${missing.join(", ")}.`;
    } else {
      const host = new URL(process.env.SITE_URL!).hostname.replace(/^www\./, "");
      // shortcut: the first 1,000 keywords (the database's page size); read in pages if a list ever gets that long.
      const keywords = must<Array<{ id: string; keyword: string; locale: "en" | "hi"; is_active: boolean }>>(
        await db.from("rank_keywords").select("id, keyword, locale, is_active").order("created_at"),
      );
      let problem: string | null = null;
      try {
        for (const k of keywords.filter((k) => k.is_active)) {
          const claim = await db.from("rank_lookups").insert({ keyword_id: k.id, depth: DEPTH, expected_cost_usd: LIST_PRICE_USD }).select("id").single();
          if (claim.error?.code === "23505") continue; // asked for this week already
          if (claim.error?.code === "TM044") {
            detail.reason = claim.error.message;
            break;
          }
          const { id } = must<{ id: string }>(claim);
          let answer: Awaited<ReturnType<typeof order>>;
          try {
            answer = await order(k.keyword, k.locale);
          } catch (e) {
            // It stays counted at the expected price, and this week's place stays taken.
            must(await db.from("rank_lookups").update({ status: "failed", error: message(e) }).eq("id", id));
            throw new Error(`"${k.keyword}": ${message(e)}. It counts as spent and is not asked again this week.`);
          }
          if ("refused" in answer) {
            // Nothing was charged, so the place is given back and a later run may ask.
            must(await db.from("rank_lookups").delete().eq("id", id));
            if (answer.account) throw new Error(`DataForSEO refused the account: ${answer.refused}`);
            refused.push({ keyword: k.keyword, error: answer.refused });
            continue;
          }
          must(await db.from("rank_lookups").update({ task_id: answer.taskId, cost_usd: answer.costUsd }).eq("id", id));
          asked++;
        }
      } catch (e) {
        problem = message(e); // what is already paid for is still collected
      }

      // Also what an earlier run paid for and could not wait for.
      let waiting = must<Array<{ id: string; keyword_id: string; task_id: string }>>(
        await db.from("rank_lookups").select("id, keyword_id, task_id").eq("status", "requested").not("task_id", "is", null),
      );
      let collecting: string | null = null;
      while (waiting.length) {
        const left: typeof waiting = [];
        collecting = null;
        for (const w of waiting) {
          let found: Awaited<ReturnType<typeof collect>> = null;
          try {
            found = await collect(w.task_id, host);
          } catch (e) {
            collecting = message(e);
          }
          if (!found) left.push(w);
          else if ("failed" in found) {
            must(await db.from("rank_lookups").update({ status: "failed", error: found.failed }).eq("id", w.id));
            failed.push({ keyword: keywords.find((k) => k.id === w.keyword_id)?.keyword ?? w.keyword_id, error: found.failed });
          } else {
            must(await db.from("rank_lookups").update({ status: "done", position: found.position, url: found.url, checked_at: found.checkedAt }).eq("id", w.id));
            answered++;
          }
        }
        waiting = left;
        if (!waiting.length || Date.now() + pollMs > deadline) break;
        await sleep(pollMs);
      }
      if (waiting.length) detail.waiting = waiting.length; // paid for: the next run collects them
      problem ??= waiting.length ? collecting : null;
      if (problem) throw new Error(problem);
      if (!asked && !answered) {
        if (refused.length || failed.length) status = "failed";
        else if (detail.reason || !keywords.some((k) => k.is_active)) {
          status = "skipped";
          detail.reason ??= "No keyword is followed.";
        }
      }
    }
  } catch (e) {
    status = "failed";
    detail.error = message(e);
  }
  Object.assign(detail, { asked, answered });
  must(await db.from("job_runs").update({ status, detail, finished_at: new Date().toISOString() }).eq("id", job.id));
  return { status, detail };
}
