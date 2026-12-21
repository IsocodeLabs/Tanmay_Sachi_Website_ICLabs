/**
 * Run every enabled source once: `node src/run.ts [adapter_key ...]`; `node src/run.ts stale` runs the staleness sweep (§8.7),
 * `links` the broken-link scan (§10.6), `alerts` sends scheme alerts, `refunds` records Razorpay refunds the webhook missed,
 * `retention` deletes personal details whose period is over, `ranks` looks up the followed keywords in Google. Every run then refreshes the pages waiting in cache_refresh_queue.
 * Cloud Run job entry point; Cloud Scheduler decides when (TDD §6.2).
 * This process is the only holder of the service-role key; it never reaches apps/web.
 */
import { createClient } from "@supabase/supabase-js";
import { runAlerts } from "./alerts.ts";
import { runOnce } from "./engine.ts";
import { scanLinks } from "./links.ts";
import { reviewerMail, sendMail } from "./mail.ts";
import { trackRanks } from "./ranks.ts";
import { checkRefunds } from "./refunds.ts";
import { drainRefreshQueue } from "./refresh.ts";
import { runRetention } from "./retention.ts";
import { sweepStaleness } from "./stale.ts";

const url = process.env.SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
// A key with a line break inside would be quoted in full by the HTTP library's error, and so end up in the logs.
if (!url || !key || /\s/.test(key)) {
  console.error("Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY (no space or line break in the key).");
  process.exit(2);
}

const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
const args = process.argv.slice(2);
const result = args[0] === "stale"
  ? await sweepStaleness(db)
  : args[0] === "links"
  ? await scanLinks(db)
  : args[0] === "alerts"
  ? await runAlerts(db)
  : args[0] === "refunds"
  ? await checkRefunds(db)
  : args[0] === "retention"
  ? await runRetention(db)
  : args[0] === "ranks"
  ? await trackRanks(db)
  : await runOnce(db, { only: args, fixtures: process.env.WORKER_FIXTURES === "1" });
console.log(JSON.stringify(result, null, 2));
// The staleness sweep mails its own list; the link scan, the data-keeping job and the ranks mail nothing.
// shortcut: a refused "stopped working" mail is not sent again, the non-zero exit and the admin's source health still show it; keep a sent mark if mails get lost.
const mail = ["links", "stale", "retention", "ranks"].includes(args[0] ?? "") ? null : reviewerMail(args[0] === "alerts" || args[0] === "refunds" ? args[0] : "ingest", result);
if (mail) await sendMail({ to: process.env.SCHEME_REVIEWER_EMAIL ?? "", ...mail });
const refresh = await drainRefreshQueue(db);
console.log(JSON.stringify({ refresh }));
// A failed run exits non-zero so the scheduler raises an alert (§6.2).
process.exitCode = result.status === "failed" || ("failed" in refresh && refresh.failed > 0) ? 1 : 0;
