/**
 * Run every enabled source once: `node src/run.ts [adapter_key ...]`; `node src/run.ts stale` runs the staleness sweep (§8.7), `alerts` sends scheme alerts.
 * Cloud Run job entry point; Cloud Scheduler decides when (TDD §6.2).
 * This process is the only holder of the service-role key; it never reaches apps/web.
 */
import { createClient } from "@supabase/supabase-js";
import { runAlerts } from "./alerts.ts";
import { runOnce } from "./engine.ts";
import { reviewerMail, sendMail } from "./mail.ts";
import { sweepStaleness } from "./stale.ts";

const url = process.env.SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) {
  console.error("Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY.");
  process.exit(2);
}

const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
const args = process.argv.slice(2);
const result = args[0] === "stale"
  ? await sweepStaleness(db)
  : args[0] === "alerts" ? await runAlerts(db)
  : await runOnce(db, { only: args, fixtures: process.env.WORKER_FIXTURES === "1" });
console.log(JSON.stringify(result, null, 2));
const mail = reviewerMail(args[0] === "stale" ? "staleness" : args[0] === "alerts" ? "alerts" : "ingest", result);
if (mail) await sendMail({ to: process.env.SCHEME_REVIEWER_EMAIL ?? "", ...mail });
// A failed run exits non-zero so the scheduler raises an alert (§6.2).
process.exitCode = result.status === "failed" ? 1 : 0;
