# TASK 2: Everything left to finish the platform (build → test → launch → handover)

**For:** any Claude session (or developer) picking this up cold. Read this whole file and `task2-lists.md` first.
**What this is:** the complete remaining work after Task 1. Every item is a numbered work package (WP) with *why*, *depends on*, *do*, and *done when*. Work packages marked **[client]** cannot finish until the Foundation supplies something; build everything around them and leave a clearly marked gap, never an invented value.
**Companion files:**
- `TASKS/task2-lists.md`: every list (client inputs, 18 content gaps, 14 unbuilt templates, open decisions, letters to send).
- `Tanmaysaachi_Content_Request.docx` (project root, outside the repo): the 94-item request sent to the Foundation, 14 sections. `task2-lists.md` §A maps each section to the WP that consumes it.
- Inside the repo: `docs/tasks/task1.md`, `task1-progress.md` (the log, append to it), `task1-content-map.md`, `task1-template-coverage.md`, `docs/admin-manual.md`, `docs/device-check.md`, `docs/environments.md`, `docs/branches.md`, `apps/worker/README.md`.

**Contract basis:** Agreement cl. 3.1-3.7, PRD v2.0, TDD v2.0 (§5-§14, Appendix A/C).
**Status when written:** 2026-12-03. `origin/dev` at `39b8094` (PRs #22-#34 merged). `test` and `prod` untouched by this work. Live site: `main` (`ab0ed5d`, an early build) on Cloud Run asia-south1 behind Firebase Hosting at `tanmaysaachi.org`; none of PRs #22-#34 is live.

---

## 0. Ground rules (same as Task 1, restated so this file stands alone)

1. **Only `tanmaysaachi/` is pushed to GitHub.** `TASKS/`, the PDFs, the vault and the docx are local. Never `git add` anything outside the repo.
2. **Authority, highest wins:** Agreement > TDD.pdf v2.0 > PRD v2.0 > BUILD_GUIDE / builder.html. `TDD.md` is an older export; read `TDD.pdf` when they differ.
3. **Branch flow:** feature branch → PR into `dev` → (when told) PR `dev` → `test`. Direct pushes to `dev`/`test`/`prod` are rejected by rulesets. Never use "bypass rules". **Never** open a PR into `prod`/`main`, deploy to Cloud Run, or apply migrations to the live Supabase project without the user saying so in words. The user has approved merging your own PRs into `dev` once every check is green.
   - `gh` is not installed: open PRs in Chrome at `https://github.com/acrosstekdevelopment/Tanmay_Sachi_Web_Platform/compare/dev...<branch>?expand=1`.
   - CI (`.github/workflows/ci.yml`): "Build, types, lint, SQL tests, licences" + Playwright matrix. About 7 minutes. While it runs, build the next WP in a separate git worktree.
4. **Never invent** legal text, registration numbers, figures, names, photos, contact details or Hindi. Placeholders keep the mockup's `.ph` / "Illustrative" treatment. Mark each gap in code with `// content-gap:` so it can be grepped.
5. **No machine-translated Hindi** until the Foundation decides otherwise in writing. `messages/hi.json` stays `{}` for missing keys (English fallback); `npm run i18n:check` lists what the Foundation must translate.
6. **The service-role key lives only in `apps/worker`** (read in `src/run.ts`). The web app runs as the visitor (anon) or the signed-in staff member; RLS decides. If something seems to need the service role in the web app, stop and ask.
7. **Database rules are the source of truth.** Every new rule is a constraint/trigger/policy plus a test in `supabase/tests/` that tries to break it. New migrations continue from `0016_*.sql`.
8. **PAN is never stored or read until a Cloud KMS key exists** (`PAN_COLLECTION_ENABLED = false` in `apps/web/lib/forms/client.ts`). Same for any other government ID.
9. Pin new dependencies exactly, at a version ≥ 2 weeks old. `next-intl` stays 4.4.0. ESLint forbids `.at()`, `structuredClone`, `Object.hasOwn`, `replaceAll` (device floor, see `COMPATIBILITY.md`).
10. Match the surrounding code. Server actions: Zod, typed state, no personal data in logs (`lib/forms/*` is the pattern). Public reads go through `lib/content` (cached with `unstable_cache` + tags); admin writes call `revalidateTag`.
11. Do not touch the user's other Supabase project (`icl-crm`) or anything on port 3000. The user's email is private: never put it in code, commits, user agents or requests.
12. Append a dated entry to `docs/tasks/task1-progress.md` for every WP you finish: what changed, what was checked, what was **not** checked.

---

## 1. Where things are now

Repo `C:\ADEX Project\Isocode Client Projects\Tanmay Sachi\tanmaysaachi`, npm workspaces `apps/web` (Next.js 15.5, React 19, TS strict, next-intl 4.4.0, Supabase JS, Zod 4) and `apps/worker` (Node ≥ 22.18 runs TS directly).

**Built and verified locally (dev server + local Supabase):**
- All 14 approved-design public pages read the database through `lib/content`, with mockup fallback when empty; dynamic `[slug]` pages for pillars, projects, articles, **schemes** (new, design not yet approved) and an **attributions** page. Unknown slugs 404. No horizontal overflow at 360 px.
- Forms: contact (rate-limited), give (donation *intent* only, no payment), article feedback. Honeypot + min-time + `bump_rate_limit`.
- SEO: robots/sitemap gated by `ROBOTS_MODE`, canonical, DB redirects.
- Admin (`/admin`): sign-in + two-step, staff roles, content CRUD for pages/articles/projects/pillars/schemes/organisation/curated questions/media (consent, withdrawal), enquiries (delete = administrator), subscribers (export), donations (manual gifts/refunds with raised preview), scheme review queue (approve/reject change signals, shows women-relevance suggestion and AI draft).
- Worker: myScheme/NITI WEP (fixture-only) and PIB (RSS) adapters, diff → `change_signals`, health status, staleness sweep, women-relevance score, AI drafting module (off until `VERTEX_*` set), PIB targeted re-fetch. 34 tests.

**Not on the live database:** migrations `0008`-`0015`. Live Supabase (`yvrkzyzsltyfemzsgrqk`, Mumbai) is on the FREE plan with a "grace period is over" banner.
**Deployed today (2026-12-04):** `main` → Cloud Run `tanmaysaachi-web` (asia-south1, project `tanmaysaachi-web`) → Firebase Hosting → `tanmaysaachi.org`; do not touch without explicit say-so. `dev` → `tanmaysaachi-web-dev` → `dev.tanmaysaachi.org`, `test` → `tanmaysaachi-web-test` → `test.tanmaysaachi.org` (Firebase sites `tanmaysaachi-dev` / `tanmaysaachi-test`, Hostinger CNAMEs), noindex. Auto-deploy on push to `dev`/`test`: `.github/workflows/deploy.yml` (PR #35), keyless via Workload Identity Federation (`gh-deployer`). **dev and test read the live Supabase project**, which lacks migrations 0008-0015 (see WP14). Not deployed: the worker, Scheduler, `admin.tanmaysaachi.org`.

**How to run and test:**
- Local DB: `npx --yes supabase@3.2.0 start` (container `supabase_db_tanmaysaachi`); keys via `npx supabase status -o env`. Put them in `apps/web/.env.local` (names in `apps/web/.env.example`).
- Web: `npm run dev` (the previous session used port 3100; port 3000 belongs to another app, do not use it). Admin user: create in local Supabase auth, add to staff table (see `docs/admin-manual.md`).
- Checks: `npm run typecheck`, `npm run lint`, `npm run test:unit`, `npm run i18n:check`, `npm run db:test` (SQL migrations + tests; `TASKS/tools/pg-dry-run.mjs` is a local PGlite dry run), `npm run test:worker`, `npm run typecheck:worker`, Playwright via CI.
- Worker locally: see `apps/worker/README.md` (`WORKER_FIXTURES=1 npm run worker:once`).

---

## 2. Work packages, in priority order

Priority: **P0** blocks launch · **P1** contract scope, needed before handover · **P2** polish.

### WP1 (P0) Women-first scheme listing  *(no client input needed; build first)*
**Why:** the brief is "show all relevant schemes for women, kept up to date". Today `/schemes` shows every published scheme, the filter chips do nothing, and the review queue would receive all ~3,272 myScheme schemes.
**Do:**
1. `lib/content` `getSchemes`: public list = `women_relevance in ('women_only','women_priority')`, `women_only` first. Home page uses the same query. Scheme detail pages for `general` schemes stay reachable by URL only if published (decide: keep, it does no harm).
2. Worker `engine.ts`: for catalogue adapters, write a `new` signal only when `classifyWomenRelevance(rec).score >= 2`; below that, store the `source_record` but no signal. `changed`/`disappeared` signals for schemes already in `schemes` are always written. Make the threshold an env var `WOMEN_SIGNAL_MIN` (default 2). Test both sides of the threshold.
3. Review page approve form: preselect `women_relevance` from the suggestion (`likely` → `women_priority`, score ≥ 5 with a women-only phrase → `women_only`), still editable, still required before publish.
4. Filter chips on `/schemes`: either wire them to query params (category/state/status) or remove them. Ask the user; default is wire them using existing columns only.
**Done when:** a general scheme never appears on `/schemes` or home; a fixture with score 1 creates no signal, score 3 does; tests pass; progress log updated.

### WP2 (P0) [client] Payments: Razorpay one-time and monthly
**Why:** the Give form stops at a stored intent; no money can be taken. Contract scope.
**Depends on:** Razorpay account in the Foundation's name (KYC done), API key id/secret and webhook secret in Secret Manager, decision hosted Payment Page vs Checkout (recommend Checkout + Orders API so each payment links to its intent).
**Do:**
1. Migration `0016_payments.sql`: `payments` (intent id, razorpay order/payment ids, amount paise, status, raw event hash), idempotent on payment id; donations row created **only** from a verified webhook.
2. Server action: create Razorpay order for an intent; client opens Checkout. Route handler `/api/razorpay/webhook`: verify `X-Razorpay-Signature` (HMAC-SHA256, constant-time compare), handle `payment.captured`, `payment.failed`, `refund.processed`, `subscription.*`. This route needs to write as a trusted party: use a `security definer` function callable with a shared secret check, **not** the service-role key in the web app (rule 6), or move webhook handling into the worker as a small Cloud Run service. Decide and record it.
3. Monthly: UPI Autopay / card mandates via Razorpay Subscriptions (plan per amount or "Other" via addon). Cancel link in emails.
4. `/donate/thanks` return page (template 27, needs design approval) showing status from the database, never from the query string.
5. Test with Razorpay **test mode** keys and test cards only.
**Done when:** a test payment end-to-end creates exactly one donation, replaying the webhook creates none, a bad signature is refused, raised figures update, refund reduces them.

### WP3 (P0) [client] Receipts, 80G, Form 10BD/10BE, encrypted PAN
**Depends on:** 80G registration number + validity dates, 12A/12AB number, trust PAN, registered address, authorised signatory name/designation and signature image, receipt number format, Cloud KMS key (`projects/…/keyRings/…/cryptoKeys/pan`), mail provider (WP4).
**Do:**
1. KMS envelope encryption for PAN: encrypt in a server action/function with a KMS-wrapped data key; store ciphertext + key version + last 4 only. Decrypt only in the 10BD export path, administrator role, audited. Then set `PAN_COLLECTION_ENABLED = true` and validate PAN format (`[A-Z]{5}[0-9]{4}[A-Z]`) server-side.
2. Receipt numbering: per financial year sequence in the database (no gaps, no reuse), e.g. `TSF/2026-27/000123`, generated on captured payment.
3. Receipt PDF (server-side, pinned library) with the legal fields from the request docx §11; emailed on capture; downloadable in admin.
4. Form 10BD: admin export (CSV in the Income Tax portal's column order) per FY, administrator only. Form 10BE: after 10BD is filed, upload the ARN/date, generate each donor's certificate PDF and email it.
5. Admin screens: receipts list, resend, void (with reason, never delete).
**Done when:** a test donation produces a numbered receipt and email; 10BD export matches the portal template; PAN is unreadable in the database dump without KMS; tests cover numbering under concurrency.

### WP4 (P0) [client] Email provider and all outbound mail
**Depends on:** provider choice (recommend one with an India region or good deliverability, e.g. Amazon SES Mumbai or Postmark), sending domain, SPF/DKIM/DMARC DNS records added by whoever controls DNS, from-address.
**Do:** one small `lib/mail` (web) and `src/mail.ts` (worker) over the provider's HTTP API; templates for: newsletter double opt-in confirm (token already stored, `CONFIRM_TOKEN_TTL_MS`), unsubscribe (`/unsubscribe`, `/preferences`, templates 25-26), donation receipt (WP3), 10BE certificate, scheme alerts (if the design gets an alert UI), worker failure email, day-75 staleness reminder, enquiry notification to staff. Every marketing mail carries one-click unsubscribe (List-Unsubscribe header).
**Done when:** each template sends in a staging run to a test inbox; unsubscribe works without login; no personal data in logs.

### WP5 (P0) [client] Scheme engine: go live
**Depends on:** endpoint/permission replies (letters in `task2-lists.md` §E), Vertex project + region decision, mail (WP4).
**Do:**
1. **myScheme live adapter** once access is granted (API Setu or Digital India Corporation/MeitY data share). Until then: admin CSV/JSON **import** of myScheme exports as the fallback, feeding the same normaliser and `change_signals`.
2. **NITI Aayog WEP** live adapter once the endpoint is known; else manual source.
3. **PIB**: confirm the RSS feed URL and language parameter, seed the `sources` row (by an administrator in the admin UI, with the real licence text).
4. **Failure email**: on a failed run or a source turning `failing`, email the scheme reviewer (WP4).
5. **Day-75 reminder email** from the staleness job's `detail.remind` list.
6. **Drain `cache_refresh_queue`**: worker calls an authenticated revalidate route on the web app (shared secret header, `revalidatePath`/`revalidateTag`), marks rows done.
7. **Vertex AI**: set `VERTEX_PROJECT/LOCATION/MODEL`, grant the worker's service account `roles/aiplatform.user`, keep `DRAFT_CAP`. Hindi drafting stays off unless the Foundation approves AI Hindi in writing (§D decision 6).
8. **Cloud Scheduler**: ingest nightly 02:00 IST, PIB hourly, staleness daily 06:00 IST, each a Cloud Run job execution with args.
**Done when:** on the test environment a scheduled run creates signals from at least one live source, a forced failure sends an email, a day-90 scheme's page refreshes after the queue drains.

### WP6 (P1) [client] Content gaps and schema additions
**Depends on:** the Foundation's answers (docx §1-§9) for values; the schema can be built now.
**Do:** close the 18 gaps in `task2-lists.md` §B (status column says which are done). Each schema gap = one migration + public view column + `lib/content` field + admin editor field + test. Do them as one migration `0017_content_gaps.sql` if possible. Then remove the matching `// content-gap:` fallbacks only where real content exists.
**Done when:** every row in §B is "done" or "decided: not needed" with the user's decision noted.

### WP7 (P1) Remaining templates (needs design approval first)
**Depends on:** the client/designer approving each template's design (Appendix A rows "To be designed and approved").
**Do:** build the 12 unbuilt templates in `task2-lists.md` §C in the existing visual language, plus `error.tsx`/`global-error.tsx` (500). Legal pages (privacy, terms, donation policy, refund, grievance) render admin-editable `pages` content; the text must come from the Foundation's lawyer. Get approval for the already-built scheme detail and 404.
**Done when:** each route renders in EN, falls back cleanly in HI, is in the sitemap where public, passes Playwright layout/a11y.

### WP8 (P1) [client] Hindi
**Depends on:** the Foundation's translator. **Do:** export `npm run i18n:check` output as a sheet for them, import their `hi.json`; Hindi CMS fields are filled by staff in the admin. Turn on hreflang for pages with published Hindi (`hasPublishedContent`). **Done when:** `i18n:check` reports zero missing keys and `/hi` pages show Hindi where published.

### WP9 (P1) [client] Analytics
GA4 with consent: `NEXT_PUBLIC_GA4_MEASUREMENT_ID`, load only after the visitor accepts the consent banner (DPDP Act; decline by default). Needs the Foundation's GA4 property. **Done when:** no GA request before consent, events after.

### WP10 (P1) Known defects and open decisions
1. **Mobile drawer on iOS 14.0-14.4 / Chrome < 87**: `.drawer{position:fixed;inset:0}` collapses. Replace `inset` with `top/right/bottom/left` (and check `gap` usages in the drawer). See `COMPATIBILITY.md` known gaps.
2. Resolve every decision in `task2-lists.md` §D and record the answer in the progress log.
**Done when:** drawer works on an iOS 14 simulator/BrowserStack; §D has no open rows.

### WP11 (P0, only on explicit say-so) Promote, provision, deploy
In this order, **each step only after the user says so**:
1. PR `dev` → `test`; merge when green.
2. Supabase: upgrade plan (free tier grace period is over), apply `0008`-`0015` and every new migration to live via `supabase db push` against a **backup first**; run `supabase/tests` against it.
3. GCP: Artifact Registry, Secret Manager (Supabase keys, Razorpay, mail, revalidate secret), Cloud Run service `web` (test + prod), Cloud Run job `worker`, Scheduler (WP5.8), KMS key (WP3). Env names in `.env.example` and `apps/worker/README.md`; `ROBOTS_MODE=index` **only** on prod.
4. Domain + TLS, DNS records for mail (WP4).
5. Seed real organisation data through the admin (never through SQL seed).
6. PR `test` → `prod` only on explicit instruction.
**Done when:** test environment fully working end-to-end; prod waits for the go-live OK.

### WP12 (P1) Verification before handover
1. Real-device check: `docs/device-check.md` on a real Android 7 and iOS 14 phone (needs a person with the devices).
2. WCAG 2.1 AA audit (Agreement requires it): axe in Playwright already runs; add a manual keyboard/screen-reader pass and write `docs/accessibility-audit.md`.
3. Security pass: RLS tests for every new table, webhook signature tests, rate limits on every public form, headers (CSP, HSTS) on Cloud Run.
4. Load: a quick k6/autocannon run on `/`, `/schemes` to confirm caching holds.

### WP13 (P1) Handover
Finish `docs/admin-manual.md` (remove "Not available yet" lines as features land; add payments, receipts, 10BD/10BE, scheme engine operations, failure handling), a runbook `docs/operations.md` (deploy, rollback, rotate keys, restore backup, re-run worker), and a final status table in the progress log. Transfer of accounts per the docx §12.

### WP14 (P0) Separate databases for dev and test
**Why:** dev and test currently read and write the **live** Supabase project, so test enquiries and donations land in live tables, and the newer features fail there because migrations 0008-0015 are not applied. `docs/environments.md` requires one Supabase project per environment.
**Do:** create a Supabase project for `test` (and one for `dev`, or share one non-production project), Mumbai region; apply all migrations + `seed.sql`; run `supabase/tests`; set `NEXT_PUBLIC_SUPABASE_URL` / `NEXT_PUBLIC_SUPABASE_ANON_KEY` on `tanmaysaachi-web-dev` / `-test` (`gcloud run services update ... --update-env-vars`); create a staff admin in each. Never copy live personal data down un-anonymised.
**Done when:** admin sign-in, contact, give and feedback forms work on dev.tanmaysaachi.org and test.tanmaysaachi.org, and no test row appears in the live project.

---

## 3. Suggested order and parallelism

Start now (no client input): **WP14**, **WP1**, schema half of **WP6**, **WP10.1**, the code skeletons of **WP2/WP3/WP4** against test keys and a mock mail transport, **WP12.2-12.3**.
Unblocked by client answers: WP2-WP5 go-live parts, WP6 content, WP7 (design approvals), WP8, WP9.
Last, on explicit say-so only: **WP11**, then WP12.1 on the test environment, then WP13.

Run independent WPs in separate git worktrees (each needs node_modules junctions for root and `apps/web`); never two writers on the same files; agents must not edit `task1-progress.md` (the main session appends to it).
