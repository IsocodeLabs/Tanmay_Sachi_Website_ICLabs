# Worker: government scheme engine (Phase 1)

Background service from TDD §6 and §8. Runs as a Cloud Run job; Cloud Scheduler decides when
(ingest nightly, PIB hourly; pass adapter keys to run only those). It is the **only** place the
service-role key is used. `apps/web` never imports it.

It **publishes nothing**. Per source it fetches, normalises to the scheme table's field names,
compares with the stored scheme, and writes `change_signals` (`new` / `changed` / `conflict` /
`disappeared`) with `detail.proposed` for a person to approve in `/admin/schemes/review`.
It also writes `source_runs`, `source_records`, `source_record_versions`, `job_runs`, and
`sources.health_status` / `last_success_at` (healthy; degraded on item errors or a recent
failure; failing after a failure with no success in 36 hours).

A source is skipped (noted in the `job_runs` row) when the `live_ingestion` flag is off, its
`is_enabled` is false, its `access_method` is `manual`, its `crawl_policy` says "disallow", or no
adapter matches its `adapter_key` (`myscheme`, `pib`, `nitiwep`).

## Environment variables (names only)

| Name | Needed | Purpose |
|---|---|---|
| `SUPABASE_URL` | yes | Project API URL |
| `SUPABASE_SERVICE_ROLE_KEY` | yes | Service-role key, from Secret Manager. Never commit it |
| `WORKER_FIXTURES` | no | `1` reads `fixtures/` instead of the network |
| `WORKER_CONTACT_URL` | no | Project contact link added to the user agent (no personal details) |
| `VERTEX_PROJECT`, `VERTEX_LOCATION`, `VERTEX_MODEL` | no | AI drafting (§8.6). Any unset: drafting is off |
| `POSTMARK_SERVER_TOKEN`, `MAIL_FROM` | no | Email through Postmark. Unset: email is skipped |
| `NEXT_PUBLIC_SITE_URL`, `UNSUBSCRIBE_SECRET` | for `alerts` | Site address for links; the same secret as the web app, or every alert is refused |
| `WHATSAPP_PROVIDER_PHONE_NUMBER_ID`, `WHATSAPP_PROVIDER_TOKEN` | no | WhatsApp alerts. Unset: skipped |
| `SMS_PROVIDER_URL`, `SMS_PROVIDER_TOKEN`, `SMS_PROVIDER_SENDER_ID`, `SMS_PROVIDER_ENTITY_ID` | no | SMS alerts. Unset: skipped |

## Run once against the local Supabase

1. `npx --yes supabase@3.2.0 start`; take the API URL and service-role key from `supabase status`.
2. As an administrator, add a row to `sources` for each adapter (`adapter_key`, `name`, `base_url`,
   `access_method`, `licence`, `crawl_policy`) with `is_enabled = true`, and turn on `live_ingestion`
   in Settings. Use `licence = 'none published'` where none is published.
3. From the repo root (PowerShell): `$env:SUPABASE_URL='...'; $env:SUPABASE_SERVICE_ROLE_KEY='...'; $env:WORKER_FIXTURES='1'; npm run worker:once`
   (or `npm run worker:once -- pib` for one source).

## Turning it on in Google Cloud (when the blockers clear)

Run once per environment (`ENV=dev|test|prod`) in Cloud Shell, from the repo root. Needs the
service-role key in Secret Manager first (an administrator adds it; never paste it here). Cloud
Scheduler times are IST (`--time-zone Asia/Kolkata`).

```sh
ENV=dev; P=tanmaysaachi-web; R=asia-south1; SA=worker-$ENV@$P.iam.gserviceaccount.com
gcloud builds submit --project $P --tag $R-docker.pkg.dev/$P/worker/tanmaysaachi-worker:$ENV -f apps/worker/Dockerfile .
gcloud run jobs deploy tanmaysaachi-worker-$ENV --project $P --region $R   --image $R-docker.pkg.dev/$P/worker/tanmaysaachi-worker:$ENV --service-account $SA   --set-env-vars SUPABASE_URL=https://<project>.supabase.co   --set-secrets SUPABASE_SERVICE_ROLE_KEY=supabase-service-role-$ENV:latest --max-retries 1 --task-timeout 20m
for job in "ingest|0 2 * * *|" "pib|0 * * * *|pib" "stale|0 6 * * *|stale" "alerts|30 8-20 * * *|alerts"; do
  IFS='|' read name cron args <<< "$job"
  gcloud scheduler jobs create http worker-$ENV-$name --project $P --location $R --schedule "$cron"     --time-zone Asia/Kolkata --http-method POST --oauth-service-account-email $SA     --uri "https://run.googleapis.com/v2/projects/$P/locations/$R/jobs/tanmaysaachi-worker-$ENV:run"     --message-body "{\"overrides\":{\"containerOverrides\":[{\"args\":[${args:+\"$args\"}]}]}}"
done
```

`$SA` needs `roles/run.invoker` on the job and `roles/secretmanager.secretAccessor` on the secret.
Then, in admin: add the `sources` rows, enable them, and turn on the `live_ingestion` flag.
shortcut: the Artifact Registry repo `worker` and the per-environment service account are not created by any script yet; create them once by hand.

## Staleness sweep (§8.7, daily)

`npm run worker:once -- stale`. Staleness is derived from `verified_at` and never stored, so the sweep
changes no scheme. For published schemes that crossed a threshold since the last successful sweep it
lists day-75 schemes in its `job_runs` row (`job = 'staleness'`, `detail.remind`) as the reviewer
reminder, and queues `/{en,hi}/schemes` plus each day-90 scheme's page in `cache_refresh_queue`.

## Scheme alerts (WP17, hourly by day)

`npm run worker:once -- alerts`. Does nothing while the `outbound_alerts` flag is off. A database trigger records an
event when a published women-only or women-priority scheme opens, changes or shuts; this command adds "closes within 7
days" from `schemes.closes_on` (once per closing date), matches events to confirmed subscribers, and sends. An event
older than 7 days is dropped, so turning the flag on does not send old news.

**At most once.** One `outbox` row exists per event and subscription, and it is marked `sending` before the provider is
called. After a crash or a timeout nobody can tell whether the message left, so it is marked `failed` and not sent again:
a person may miss one alert, but never gets it twice. A clear refusal is retried on later runs, three tries in all.
Results are in `outbox` (provider's message id or the reason) and `job_runs` (counts, no addresses).

`src/messaging.ts` is a copy of `apps/web/lib/messaging.ts`; change both (a test compares them). WhatsApp uses Meta's
Cloud API template message. The SMS request shape is a placeholder until a provider is chosen. Both send only a wording
marked Approved in `/admin/message-templates`. No delivery reports or bounces are read yet.

## AI drafting (§8.6)

`src/drafting.ts` exports `draftSummary(record, { budget })`: one plain-language **English** summary from the record's own
fields, via Gemini Flash on Vertex AI (REST `generateContent`, fixed JSON response schema, token from the Cloud Run
metadata server). No Hindi is drafted: no machine-translated Hindi until the client decides. `budget.remaining` is the
per-run cap. It never throws: without the `VERTEX_*` variables, past the cap, or on any error it returns `{ rejected }`.
`src/validate.ts` rejects a draft with any number, amount, date, month or percentage not in the source (digits,
grouping, lakh/crore and number words normalised), eligibility wording ("you are eligible", "guaranteed", ...), or empty,
over-length or non-English output. An accepted draft is `{ summary_en, ai_drafted: true }`, a suggestion for the review
queue only. Not yet called by the engine.

Tests: `npm run test:worker`. Typecheck: `npm run typecheck:worker`.

## Fixture-only (not live yet)

- **myScheme**: no public API or licence terms. Fixture only until the Foundation has formal access
  (Digital India Corporation / MeitY); staff import is the fallback.
- **NITI Aayog WEP**: data endpoint not identified; fixture only.
- **PIB**: parses standard RSS from the source's `base_url`. The feed address and language
  parameter must be confirmed before it is switched on.

`fixtures/*` are invented records in our own shape, with `example.invalid` links.

## Women-relevance suggestion (§8.5)

Each `new` / `changed` / `conflict` signal carries `detail.suggestions.women_relevance` =
`{ score, likely, reasons }` (category 3, `Women`/`Girl Child` tag 2, each title/eligibility/description
keyword 1; negated mentions such as "not for women" are listed but not counted). It sits beside
`detail.proposed`, never in it, so approving a change never sets `schemes.women_relevance`; a person
chooses that in the scheme editor. The Hindi words are in `HINDI_TERMS_FOR_FOUNDATION_REVIEW`
(`src/classify.ts`) for the Foundation to review.

## PIB targeted re-fetch (§8.1, §8.3)

When a new PIB item names a published scheme linked to a catalogue record, the same run re-fetches
that catalogue source (same polite client and request budget) and compares only the named records,
so a fresh `changed` signal sits next to the high-priority one. Results are under `refetch` in the
PIB entry of the `job_runs` detail. Disabled, manual or disallowed sources are skipped.

Not built yet: draining `cache_refresh_queue`, an emailed day-75 reminder,
showing the women-relevance suggestion and AI draft in the review page, and the failure email (a failed run
exits non-zero for the scheduler to alert on).
