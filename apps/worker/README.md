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
adapter matches its `adapter_key` (`myscheme`, `pib`, `nitiwep`, `ncw`, `wcd`, `nbcfdc`, `mudra`). Asking for a key that has no adapter, or (with the
flag on) no source, fails the run. So does a listing or feed in which nothing can be read.

A change waits in the queue once per record: when the source changes again before anyone reviewed it, the waiting
entry is replaced by one with the current content. Two runs at the same time are safe.

## Environment variables (names only)

| Name | Needed | Purpose |
|---|---|---|
| `SUPABASE_URL` | yes | Project API URL |
| `SUPABASE_SERVICE_ROLE_KEY` | yes | Service-role key, from Secret Manager. Never commit it |
| `WORKER_FIXTURES` | no | `1` reads `fixtures/` instead of the network |
| `WORKER_CONTACT_URL` | no | Project contact link added to the user agent (no personal details) |
| `SITE_URL` | for `links`, `alerts`, `ranks` and page refresh | The website's address, such as `https://tanmaysaachi.org` |
| `REVALIDATE_SECRET` | for page refresh | Shared with the website, which needs the same value. Any long random string, from Secret Manager |
| `POSTMARK_SERVER_TOKEN`, `MAIL_FROM` | for `alerts` | Alert, failure and day-75 emails. Any unset: `alerts` fails before it matches anything, the other commands send no mail |
| `SCHEME_REVIEWER_EMAIL` | no | Who gets the source, failed alerts run, day-75 and missed-refund emails. Unset: nobody |
| `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET` | for `refunds` | The website's own two values, from Secret Manager. Either unset: `refunds` is skipped |
| `DATAFORSEO_LOGIN`, `DATAFORSEO_PASSWORD` | for `ranks` | The API login and password of the Foundation's own DataForSEO account, from Secret Manager. Only here, never on the website. Either unset: `ranks` is skipped |
| `VERTEX_PROJECT`, `VERTEX_LOCATION`, `VERTEX_MODEL` | no | AI drafting (§8.6). Any unset: drafting is off |
| `DRAFT_CAP` | no | Drafts per run (default 20; not a number: none) |
| `UNSUBSCRIBE_SECRET` | for `alerts` | The same secret as the web app, or every alert is refused |
| `WHATSAPP_PROVIDER_PHONE_NUMBER_ID`, `WHATSAPP_PROVIDER_TOKEN` | no | WhatsApp alerts. Unset: skipped |
| `SMS_PROVIDER_URL`, `SMS_PROVIDER_TOKEN`, `SMS_PROVIDER_SENDER_ID`, `SMS_PROVIDER_ENTITY_ID` | no | SMS alerts. Unset: skipped |

## Run once against the local Supabase

1. `npx --yes supabase@3.2.0 start`; take the API URL and service-role key from `supabase status`.
2. As an administrator, add a source for each adapter in the admin under **Scheme sources**, switched on,
   and turn on `live_ingestion` in Settings. Use the licence `none published` where none is published.
3. From the repo root (PowerShell): `$env:SUPABASE_URL='...'; $env:SUPABASE_SERVICE_ROLE_KEY='...'; $env:WORKER_FIXTURES='1'; npm run worker:once`
   (or `npm run worker:once -- pib` for one source).

Other commands: `npm run worker:once -- stale` (staleness sweep), `-- links` (broken-link scan),
`-- alerts` (scheme alerts), `-- refunds` (missed Razorpay refunds), `-- retention` (deletes old personal details) and `-- ranks` (keyword positions in Google), all described below. Every command
ends by refreshing the pages that are waiting in `cache_refresh_queue`.

## Turning it on in Google Cloud

The privileged key belongs in production only (TDD §15.1). The one exception, agreed on 2026-12-21: a single trial on
test before launch, after which the job, the account and the key are deleted again (below).

1. All migrations are on the live database. An administrator creates a secret key in Supabase and saves it in Secret Manager as `supabase-service-role-prod`.
   Never paste it anywhere else. For page refresh and alerts, also save `revalidate-secret-prod` and
   `unsubscribe-secret-prod`: the website's own service needs the same two values. Once Razorpay is connected, also save
   the website's Razorpay key id and key secret as `razorpay-key-id-prod` and `razorpay-key-secret-prod`, then do step 2 again.
   For keyword ranks, save DataForSEO's API login and password as `dataforseo-login-prod` and `dataforseo-password-prod` in the same way.
2. In Cloud Shell, as the project owner, with a fresh copy of the branch live is deployed from (`main` today):
   `rm -rf ~/worker && git clone --depth 1 -b main https://github.com/acrosstekdevelopment/Tanmay_Sachi_Web_Platform.git ~/worker && bash ~/worker/apps/worker/setup.sh prod`.
   It checks the key against that environment's database, creates the account and the job, and runs `ingest` and `stale` once.
   Run the same line after every worker change: merging does not update the job.
3. For mail, add `MAIL_FROM` and `SCHEME_REVIEWER_EMAIL` (variables) and `POSTMARK_SERVER_TOKEN` (secret) to the job before the
   schedules. Schemes that passed day 75 before that are only listed in `job_runs` (`detail.remind`), never emailed. A source already down by then sends no
   "stopped working" email either: look at **Scheme sources** in the admin once.
4. Create the schedules (times are IST; run again, it only answers `ALREADY_EXISTS` for each one):

```sh
E=prod; P=tanmaysaachi-web; R=asia-south1; SA=worker-$E@$P.iam.gserviceaccount.com
gcloud services enable cloudscheduler.googleapis.com --project $P
gcloud run jobs add-iam-policy-binding tanmaysaachi-worker-$E --project $P --region $R \
  --member serviceAccount:$SA --role roles/run.jobsExecutorWithOverrides
for job in "ingest|0 2 * * *|" "pib|15 * * * *|pib" "stale|0 6 * * *|stale" "links|0 4 * * 0|links" "alerts|30 8-20 * * *|alerts" "refunds|0 5 * * *|refunds" "retention|0 3 * * *|retention" "ranks|0 3 * * 1|ranks"; do
  IFS='|' read name cron args <<< "$job"
  gcloud scheduler jobs create http worker-$E-$name --project $P --location $R --schedule "$cron" \
    --time-zone Asia/Kolkata --http-method POST --oauth-service-account-email $SA \
    --uri "https://run.googleapis.com/v2/projects/$P/locations/$R/jobs/tanmaysaachi-worker-$E:run" \
    --message-body "{\"overrides\":{\"containerOverrides\":[{\"args\":[${args:+\"$args\"}]}]}}"
done
```

5. In the admin: add the sources, switch them on, and turn on the `live_ingestion` flag.

For AI drafting `$SA` also needs `roles/aiplatform.user`. No automatic retries: a retry can succeed with nothing left to do
and hide the failure. The next scheduled run is the retry.

**Removing the trial on test:** `gcloud config set project tanmaysaachi-web`,
`gcloud run jobs delete tanmaysaachi-worker-test --region asia-south1`,
`gcloud secrets delete supabase-service-role-test`,
`gcloud iam service-accounts delete worker-test@tanmaysaachi-web.iam.gserviceaccount.com`, then delete the key itself in
Supabase (non-production project, Settings, API Keys, Secret keys). Only that last step makes the key useless. Leave the
publishable key alone: the website uses it.

## Staleness sweep (§8.7, daily)

`npm run worker:once -- stale`. Staleness is derived from `verified_at` and never stored, so the sweep
changes no scheme. For published schemes that crossed a threshold since the last successful sweep it
lists day-75 schemes in its `job_runs` row (`job = 'staleness'`, `detail.remind`), emails that list to
`SCHEME_REVIEWER_EMAIL` (a refused email fails the sweep, so the next one sends it), and queues `/{en,hi}/schemes` plus each day-90 scheme's page in `cache_refresh_queue`.

## Page refresh (`cache_refresh_queue`)

After every command, `src/refresh.ts` posts each waiting path to `POST {SITE_URL}/api/revalidate` with the
`x-revalidate-secret` header, one at a time. A row is marked done (`processed_at`) only when the site answers
200, so anything that fails waits for the next run, and the run exits non-zero. The site refuses every call
while its own `REVALIDATE_SECRET` is unset, and accepts only paths under `/en` and `/hi`.
Limit: with several website instances running, only the one that answers refreshes at once; the others follow
within five minutes, when their cached data expires.

## Broken-link scan (`links`, weekly)

`npm run worker:once -- links` reads `{SITE_URL}/sitemap.xml`, then every page in it, and checks each link on
those pages once with the same polite client (robots.txt, gaps, one request at a time). Broken means 404, 410,
other 4xx, 5xx, no DNS record or no answer. A site that answers 401, 403 or 429, or whose robots.txt says no,
is counted but not called broken. Results replace `link_scan_results` only when a scan completes, so a fixed
link disappears and a failed scan keeps the last list. Staff see them under **Broken links** in the admin.
Private, loopback and link-local addresses are refused, also after a redirect or a DNS lookup
(`src/guarded-fetch.ts`); only `SITE_URL` itself may be local. Scheme sources are fetched under the same rule, and
any answer over 10 MB is given up.
The sitemap is empty and robots.txt refuses everything unless the website runs with `ROBOTS_MODE=index`, so on
dev and test the scan fails with that message.

## Scheme alerts (WP17, hourly by day)

`npm run worker:once -- alerts`. Does nothing while the `outbound_alerts` flag is off. A database trigger records an
event when a published women-only or women-priority scheme opens, changes or shuts; this command adds "closes within 7
days" from `schemes.closes_on` (once per closing date), matches events to confirmed subscribers, and sends. An event
older than 7 days is dropped, so turning the flag on does not send old news.

**At most once.** One `outbox` row exists per event and subscription, and it is marked `sending` before the provider is
called. After a crash or a timeout nobody can tell whether the message left, so it is marked `failed` and not sent again:
a person may miss one alert, but never gets it twice. A clear refusal is retried on later runs, three tries in all.
When the provider takes none of a full batch of ten, the run stops and fails, so the other alerts keep their tries.
An alert still waiting after 7 days is marked `skipped`.
Results are in `outbox` (provider's message id or the reason) and `job_runs` (counts, no addresses). For WhatsApp the website
later changes `accepted` to `delivered` or `failed` from Meta's reports (migration 0041), so the run's own counts do not include those.

`src/messaging.ts` is a copy of `apps/web/lib/messaging.ts`; change both (a test compares them). WhatsApp uses Meta's
Cloud API template message. The SMS request shape is a placeholder until a provider is chosen. Both send only a wording
marked Approved in `/admin/message-templates`. Email bounces and SMS delivery reports are not read yet.

## Missed refunds (`refunds`, daily)

`npm run worker:once -- refunds`. Refunds of online gifts are recorded only from Razorpay's webhook. If one is lost, the
raised figures and the Form 10BD file stay too high. This command lists the refunds made in the last 30 days from Razorpay's
API and gives each to `record_razorpay_refund` (migration 0038), which takes the same steps as the webhook, keyed by the
refund id. A refund already recorded changes nothing, whichever of the two saw it first. Without the two keys the run is
marked `skipped`.

It emails `SCHEME_REVIEWER_EMAIL` only when it recorded a missed refund or failed. `job_runs` (`job = 'refunds'`) and the
logs hold Razorpay ids, never donor details. Three kinds of refund are left alone:

- **Not processed yet** (pending or failed). A later check picks it up, if it is processed within 30 days of being made.
- **For a payment that is not in Donations.** There is no figure to lower. If the gift is added later, the next check records its refund,
  unless the webhook had already delivered it: then lower the gift by hand from `razorpay_events`.
- **Possibly typed in already.** Staff can type refunds in until Razorpay is connected. When a gift shows more refunded than
  its recorded refunds explain, a new one is listed under `detail.typed_in` for a person to compare with Razorpay. No email is sent for it.

## Data keeping (`retention`, daily)

`npm run worker:once -- retention` calls `run_retention` (migration 0042), which deletes personal details whose time is over, in
one transaction. While the `retention_job` flag is off it deletes nothing and the run is marked `skipped`. Either way `job_runs`
(`job = 'retention'`) gets a number per kind under `detail.deleted` or `detail.would_delete`, never a name or an address;
`null` means no period is set, so that kind is kept. It sends no email.

| Kind | Due |
|---|---|
| `volunteer_applications` | 1 year after arriving, unless the status is `placed`. Fixed: it is the one period the privacy policy gives |
| `enquiries`, `callbacks` | days after the last change to a `closed` one |
| `giving_details` | days after the Give form was sent, if no gift or successful payment is linked to it |
| `newsletter_signups`, `alert_signups` | days after the last confirmation link ran out, if never confirmed. An alert sign-up's `outbox` rows go with it |
| `article_feedback` | days after the answer |

The days are the Foundation's, typed in the admin under **Settings** and kept in `site_settings` (`retention_days`). The database takes
whole numbers from 7 to 3650: a payment or a confirmation can still be under way in the first week.

Never deleted: gifts, receipts, Form 10BD filings and payment events (Razorpay's ids and amounts, no personal details; the refund
check needs them). Triggers refuse it to everyone. The rate limit's hashes are not in the list because the rate limit
removes its own after two days (0014). Rows go for good; copies stay in database backups until those expire.
Before turning the flag on, follow `docs/operations.md`, "Background worker".

## Keyword ranks (`ranks`, weekly)

`npm run worker:once -- ranks`. Looks up every keyword followed under **Keyword ranks** in the admin and stores the first
organic result on this site's own address (`SITE_URL`, with or without `www.`): position, page, date and cost, in `rank_lookups`.
Adverts and other boxes are not counted. The search is Google in India, on a phone, in the keyword's language, first 30 results.

The provider is DataForSEO, on the Foundation's own pay-as-you-go account. Everything specific to it is in `src/dataforseo.ts`.
It uses the cheapest way on offer, the standard queue: a task is posted and charged, and its result is collected free of charge some
minutes later. On 2026-12-21 the price list said US$0.0006 for ten results, so US$0.0018 for a keyword; 20 keywords a week come to about
US$0.16 a month. The run waits up to 45 minutes. What has not arrived by then is collected, free of charge, by the next run.
`resolve_poisoned_results` is sent as off: DataForSEO turns it on by default from 2026-12-21, and it costs one more page.

**Money.** The database refuses the row that has to exist before each request (`0044`) when:

- the `rank_tracking` switch is off, no monthly limit is set, or the request would go over the limit (Indian calendar month);
- the keyword was already asked for this week (Monday to Sunday), so running the command again pays for nothing twice.

A request that got no clear answer (a timeout, a server error) counts at the last known price, is not asked again that week, and stops
the run: run the command again for the rest. A clear refusal costs nothing and is not counted. If DataForSEO raises its price, one
request can go over the limit by the difference; from then on the new price is used. As a second limit, set a daily
one in DataForSEO's own dashboard.

Only one `ranks` run can be open at a time (a unique index on `job_runs`); a second one is refused. A run that was cut off blocks
others for two hours, then the next one closes it. With the switch off or a variable missing, the run is `skipped`, nothing is
requested, and the admin shows the reason. No email is sent; a failed run exits non-zero and shows in the admin.
Never tried against a real DataForSEO account: the tests use the answers in its documentation.

## AI drafting (§8.6)

`src/drafting.ts` exports `draftSummary(record, { budget })`: one plain-language summary in English and one in Hindi from the record's own
fields, via Gemini Flash on Vertex AI (REST `generateContent`, fixed JSON response schema, token from the Cloud Run
metadata server). The Foundation agreed to Hindi first drafts that a person corrects; a Hindi name is never drafted. `budget.remaining` is the
per-run cap. It never throws: without the `VERTEX_*` variables, past the cap, or on any error it returns `{ rejected }`.
`src/validate.ts` rejects a draft with any number, amount, date, month or percentage not in the source (digits,
grouping, lakh/crore and number words normalised), eligibility wording ("you are eligible", "guaranteed", ...), or empty,
over-length or wrong-language output. Hindi is checked the same way against the same record; if only the Hindi fails, the
English is kept with the reason in `hi_rejected`. An accepted draft is `{ summary_en, summary_hi, ai_drafted: true }`, a suggestion for the review
queue only: the engine calls it for `new` and `changed` signals, stores the result in `detail.draft`, and the review
page (`/admin/schemes/review/[id]`) shows it.

Tests: `npm run test:worker`. Typecheck: `npm run typecheck:worker`.

## Where each source stands (checked 2026-12-13)

- **PIB: works live.** Use this address for the source, with access method "Feed":
  `https://www.pib.gov.in/RssMain.aspx?ModId=6&Lang=1&Regid=3&reg=3`. It returned 20 English items. The link
  PIB itself prints on `https://www.pib.gov.in/ViewRss.aspx?reg=3&lang=1` leaves out `&reg=3`; earlier the same day
  it opened PIB's error page, and later it redirected to the **Hindi** feed (`Lang=2`), whose titles never match
  our English scheme names. PIB sends its error page with status 200, so the adapter fails the run when the
  answer is not RSS. Items carry a title and a link only, no dates. PIB publishes no robots.txt. Its
  [copyright policy](https://www.pib.gov.in/content/102_2_Copyright-Policy.aspx) allows reproduction free of charge,
  without prior approval, if accurate and with the source named; third-party material is excluded. Its terms say
  nothing about automated reading. `fixtures/pib-live.xml` is that response cut to three items (source: PIB).
- **NITI Aayog WEP: not automated; permission is unclear.** `https://wep.gov.in/robots.txt` allows every agent, but
  the site has no copyright or reuse policy: its `/terms-and-conditions` page covers partnerships only, and
  `/disclaimer` covers liability only. The scheme pages are drawn by a script from `https://api.wep.gov.in/api/`
  (paths such as `web/schemes-list`), an internal service with no documentation, terms or robots.txt. It was not
  called. Next step: ask NITI Aayog for written permission or an official data source. Until then, staff import.
- **myScheme: not automated.** Its terms do not allow automated access without written permission. Staff import until
  the Foundation has formal access (Digital India Corporation / MeitY).

  **When permission arrives:** write `fetch` in `src/adapters/myscheme.ts` for the route, limits and credit line they
  give, change `parse` to their real record, and replace the fixture with a trimmed real answer. Then add the source in
  the admin and switch it on. Everything after the reader (comparison, review, publishing) stays the same, and the other
  sources can stay on or be switched off one by one. A scheme already on the site is matched by its slug only; under
  another name it arrives as new, and the reviewer rejects the duplicate. Published schemes are never removed by the switch.

### The four sources used until then (checked 2026-12-24)

Add each in the admin with access method "Web page". Their wording goes to the reviewer as `source_text` and is never
proposed for publication: staff write the summary in their own words.

| Reader | Address to read | robots.txt | Reuse terms to record |
|---|---|---|---|
| `ncw` | `https://www.ncw.gov.in/publications/women-centric-schemes-by-different-ministries-of-government-of-india-goi/` | allows all | Free after permission ([policy](https://www.ncw.gov.in/website-policies/copyright-policy/)) |
| `wcd` | `https://wcd.gov.in/` | allows all | Free after permission by email ([policy](https://wcd.gov.in/pages/privacy)) |
| `nbcfdc` | `https://nbcfdc.gov.in/` | none published | Free, no permission needed ([policy](https://nbcfdc.gov.in/nbcfdc/web/en/website-policies)) |
| `mudra` | `https://www.mudra.org.in/` | none published | None found |

The pages `wcd`, `nbcfdc` and `mudra` read are listed in `src/adapters/official-pages.ts`; the address in the admin is
only for show. `ncw` reads the address in the admin. The Commission last changed its list in May 2025 and it has
mistakes, so check each scheme on its own official page before approving.

`fixtures/ncw.html` and the `official-*` files for WCD and MUDRA keep the real pages' layout with invented wording, since
those sites require permission or state no terms; the two NBCFDC files are real excerpts, which its policy allows.
The other `fixtures/*` are invented records in our own shape, with `example.invalid` links.

## Women-relevance suggestion (§8.5)

Each `new` / `changed` / `conflict` signal carries `detail.suggestions.women_relevance` =
`{ score, likely, reasons }` (category 3, `Women`/`Girl Child` tag 2, each title/eligibility/description
keyword 1; negated mentions such as "not for women" are listed but not counted). It sits beside
`detail.proposed`, never in it: the reviewer chooses the relevance before approving, or in the scheme editor. The Hindi words are in `HINDI_TERMS_FOR_FOUNDATION_REVIEW`
(`src/classify.ts`) for the Foundation to review.

## PIB targeted re-fetch (§8.1, §8.3)

When a new PIB item names a published scheme linked to a catalogue record, the same run re-fetches
that catalogue source (same polite client and request budget) and compares only the named records,
so a fresh `changed` signal sits next to the high-priority one. Results are under `refetch` in the
PIB entry of the `job_runs` detail. Disabled, manual or disallowed sources are skipped.

## Source emails: once down, once back

`SCHEME_REVIEWER_EMAIL` gets one email when a source stops working and one when it works again (`src/mail.ts`).
Each source is compared with its own previous finished run (`previous` in its `job_runs` entry): failed now after a
success, or on its first run, is "stopped working"; succeeded now after a failure is "working again". A source that
keeps failing sends nothing, so a day-long PIB outage sends two emails, not 24. One email lists both groups.
An error that stops the whole run (a mistyped command, a database error) is treated the same way against the previous
ingest run (`previous_error`): one email when it starts, one when a run gets through again. Skipped runs do not count.
The nightly and hourly runs are one series here, so an error only one of them hits is emailed again after the other
succeeds. A refused email is not sent again. Every failed run still exits non-zero, for the scheduler to alert on.
