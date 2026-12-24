# Task 1 progress

## 2026-12-02 · Part B, Stage 1 (partial): migration 0008

The user marked the foundation (Part A) as accepted and asked to build ahead, so Part B started without A2-A6.

Added `supabase/migrations/0008_admin_support.sql`:
- Two-step sign-in enforced in the database: `app.staff_role()` returns a role only for an `aal2` session.
- `organisation_record` (one row; administrators write) and `organisation_record_public`.
- `curated_questions` and `curated_questions_public`.
- Consent register `media_consents`; a trigger allows `media.consent_status = 'held'` only with a non-withdrawn record and copies its reference; `app.withdraw_media_consent(id)` unpublishes and returns the affected usages from `media_usages`.
- `donations.project_id`, `refunded_amount_paise`, `refund_note` (a refund needs a note); `app.project_raised_paise(project)` = gifts minus refunds, visible only to roles that can read donations.
- `projects.outcomes`, `utilisation`, `shortfall_note`; a completed project cannot be published without all three.

Added `supabase/tests/0003_admin_access.sql` (editor / administrator / inactive / aal1 matrix plus the rules above). `npm run db:test`: all migrations and tests pass. Mutation check: removing the `aal2` condition makes the test fail as intended.

Deferred from Stage 1, deliberately: storage buckets and policies (with Stage 5, where uploads are built), helper views for the dashboard (the admin can query the tables), `bump_rate_limit` (forms, Part A A3), the last-administrator rule (with the Users module).

Not applied to any live database. Blocking decisions before Stage 2 (admin sign-in): D1 (a separate test Supabase project) and D3 (how staff accounts are invited).

## 2026-12-03 · Part B, Stage 2: admin sign-in and shell

- `/admin` is its own English-only area (`app/admin/`, own root layout); `middleware.ts` routes it away from next-intl and adds a per-request CSP nonce (`strict-dynamic`), `x-robots-tag: noindex, nofollow`, `cache-control: no-store`, referrer and permissions policies, and refreshes the Supabase session cookie.
- Sign-in (`/admin/sign-in`, email + password), two-step (`/admin/two-step`: enrol a TOTP authenticator with QR/key, or enter the current code), `/admin/no-access`, sign-out. `requireStaff()` in `lib/supabase/admin.ts` guards every page under `app/admin/(app)/`; the database independently refuses non-`aal2` sessions (0008).
- Uses `@supabase/ssr` 0.12.7 with the publishable key only; URL and key are read at run time and passed to the browser forms, so Cloud Run builds need no build-time env.
- Local dev: `apps/web/.env.local` points at the local Supabase; two test staff (administrator, editor) were created there, credentials in `supabase/.env.local` (gitignored). The local stack runs only db, auth, REST and gateway (Studio, storage, realtime, mail, edge functions, analytics switched off in `config.toml` to fit memory).
- Verified in a browser against local Supabase: `/admin` → sign-in; password-only session is held at two-step; QR enrolment and code verification → dashboard showing name and role; sign-out → sign-in. No console or CSP errors.
- `tests/e2e/admin.spec.ts`: redirect without a locale, headers, no public page links to `/admin`, axe on sign-in and no-access. i18n specs still pass.

Deferred: admin hostname (`admin.<domain>`, a DNS/Firebase change), session-length settings, navigation for modules not yet built.

## 2026-12-03 · Part B, Stages 3-4 (first slice): Articles

Stage 3's "build the whole editing kit first" was replaced by one complete module, adding shared pieces only as it needs them:
- `lib/admin/db-errors.ts`: plain-language messages for database refusals (unique slug, rule checks, permission, trigger messages).
- `components/admin/publish-controls.tsx`: per-language Publish / Withdraw with a stated reason whenever a button is disabled.
- Admin header navigation (Dashboard, Articles).

Articles (`/admin/articles`, `/new`, `/[id]`): list with English/Hindi state; create and edit slug, kind, reading time, and English + optional Hindi title, summary and body; publishing English publishes the article (sets `published_at` once), Hindi publishes separately and only after English; approver and time are stamped from the signed-in staff member; publishing refreshes `/{en,hi}/knowledge` and the article path. Body is stored as `{"text": ...}` until the public article page renders structured content (Part A, A2).

Verified in a browser against local Supabase as the test administrator: create → saved draft (not public), publish English → row in `articles_public`, Hindi publish shows "Write the Hindi version first.", withdraw → gone from `articles_public`; the publishable key still cannot read `articles`.

Next slices reuse the same pattern: site pages, projects (cost lines, tiers, objectives, completion), schemes (with revisions and review queue), organisation record, curated questions.

## 2026-12-03 · Part B, Stage 4: site pages and projects

- Shared: `components/admin/content-form.tsx` (one bilingual form driven by a field list; Articles moved onto it), `lib/admin/translated.ts` (save translations; publish/withdraw per language, English publishes the base row and is rolled back if the base row is refused).
- Money: `lib/money.ts` (rupees ↔ whole paise with string arithmetic, Indian grouping) with `lib/money.test.ts` on Node's built-in test runner; `npm run test:unit` added to CI.
- Site pages (`/admin/pages`): key, English/Hindi title and body, per-language publish, refreshes `/{locale}/{key}`.
- Projects (`/admin/projects`): details incl. pillar, status, progress, location, featured, English/Hindi title/summary/body/unknowns and completion fields (outcomes, utilisation, shortfall note); per-language publish (publishing locks objectives in the database); cost lines (₹ in, paise stored); giving tiers derived from cost lines, adjustment administrator-only with amount + reason, shown as "adjusted from … on … : reason"; objectives editable until publish, then dated additions only; raised figure for administrators via `public.project_raised_paise` (migration 0009, not callable by visitors). Refreshes `/{locale}/projects`, the project page and `/{locale}/give`.
- Verified in a browser on local Supabase: ₹2,500.50 × 4 = ₹10,002; 2-unit tier ₹5,001; publish → objective locked and add-objective form replaced by dated additions; admin adjustment → `giving_tiers_public.is_adjusted` with reason; marking the published project completed without outcomes refused with a plain message; site page published into `pages_public`.

Not applied to the live database: migrations 0008 and 0009.

## 2026-12-03 · Client accepted the foundation; Part B operations modules

The user reported the client accepts the foundation; small foundation fixes (Part A: public pages reading data, remaining forms, Hindi, real-phone check, template audit) are deferred to the end, before Final Delivery.

- `lib/csv.ts` (+ test): every cell quoted; spreadsheet formula injection defused (`= + - @` tab/CR prefixed with `'`). Exports carry a UTF-8 byte-order mark so Excel shows Hindi correctly.
- Enquiries (`/admin/enquiries`, staff): filter by status and type, detail with contact links and consent-notice version, assign owner, status new → in progress → closed, CSV export of the filtered list (`/admin/enquiries/export`).
- Subscribers (`/admin/subscribers`, administrators): newsletter and alert lists with confirmed counts, addresses masked on screen, delete on request behind a confirmation tick (DPDP).
- Donations (`/admin/donations`, administrators): record Razorpay or offline gifts (offline needs an audit note), per-project "raised so far" shown in the picker, refunds recorded with a note and capped at the amount given (database also checks).
- `.sr-only` utility added to `globals.css` (screen-reader-only labels in admin tables).
- Verified in a browser on local Supabase: public Contact form → enquiry in admin → assigned and moved to in progress → CSV export with the injected formula neutralised; offline ₹1,000 gift → raised ₹1,000; ₹200 refund → raised ₹800; ₹900 refund refused; test subscriber masked, deleted on request.

## 2026-12-03 · Organisation record, curated questions, schemes

- Organisation record (`/admin/organisation`): administrators edit legal name/address (EN + HI), legal form, grievance officer (picked from team members) and contact points; editors read only.
- Curated questions (`/admin/curated`): add (EN, optional HI typed by a person), reorder, publish/withdraw, delete; visitors see only published ones.
- Schemes (`/admin/schemes`), migration **0010_scheme_admin.sql** + `supabase/tests/0004_scheme_admin.sql`:
  - Commitment 6 in the database: a trigger refuses scheme or Hindi text with eligibility language ("you are eligible", "you qualify", "you are entitled", "आप पात्र/योग्य/हकदार"); the admin shows the database's message.
  - `public.save_scheme(id, row)`: create/edit plus a `scheme_revisions` row in the same transaction; only material fields are taken. Amount-band changes write a revision by trigger.
  - List with status badges, days since verified (75 = check soon, 90 = stale, never verified), filters by state, category, due/stale. Editor: all fields, Hindi name/summary, "Mark verified" (needs a confirmation tick), per-language publish (blocked with the reason until source, link and verifier exist), amount bands (₹ in, paise stored, source wording fallback), read-only revisions.
  - Review queue (`/admin/schemes/review`): open `change_signals` oldest first; side-by-side diff with changed fields highlighted, link to the official page, edit EN summary + HI, **approve** (`public.approve_change_signal`: applies proposed values, stamps verifier + date, publishes, writes revision, resolves, one transaction) or **reject** with a required reason (`public.dismiss_change_signal`). The engine will write `detail.proposed` with the scheme's field names.
  - Manual import (`/admin/schemes/import`): pasted JSON validated with Zod, saved as drafts through `save_scheme`.
  - Verified in a browser on local Supabase: eligibility wording refused; create → verify → publish → visible in `schemes_public`; band ₹0–₹50,000 in `scheme_tranches_public`; change approved (status and summary applied, revision "Source change"); second change rejected with reason; import of a bad slug refused, a good one saved as draft; filters.

Not applied to the live database: migrations 0008, 0009 and 0010.

## 2026-12-03 · Media library, consent register and publish gate

- Local Supabase now runs Storage (`supabase/config.toml`); restart with the pinned CLI: `npx --yes supabase@3.2.0 stop` / `start`.
- Migration **0011_media_admin.sql**: `public.withdraw_media_consent` (caller's rights) wraps `app.withdraw_media_consent`.
- Migration **0012_storage.sql** (the PGlite harness skips `*_storage.sql`): buckets `media-private` (staff) and `media-public` (public read); a file may be written to `media-public` only under the `public_path` of a media row whose consent is held. Verified on local Supabase: an administrator writing an unclaimed public path is refused; staff may write private; anon may write nothing.
- `lib/admin/images.ts` (+ tests): content sniffed by `sharp` (JPEG, PNG, WebP, AVIF; SVG and non-images refused), 10 MB cap, re-encoded to WebP with all metadata dropped (EXIF GPS removed), long edge capped at 2560; variants 480/960/1600 never upscaled; content-addressed folder `media/ab/cd/<sha256>`. `sharp` 0.35.5 is now a direct dependency of `apps/web` (D4: it loads on Windows; the Linux build installs its own binary).
- `lib/admin/purge.ts`: CDN purge adapter reporting `not_configured` per path until `CDN_INVALIDATION_SA` exists (D5).
- Media pages (`/admin/media`): grid with signed previews; upload needs English alt text first; detail with alt text and caption EN + HI, album, art-direction note per Approved Design slot (home hero, home "where we work", work technology, pillar, about, person portrait); consent register (who, how, date, scope, reference, minor + guardian); publish = claim path → copy variants to the public bucket → publish, undone on any failure; Hindi publishes only with Hindi alt text; unpublish deletes the public files; withdrawal unpublishes, deletes the public files, refreshes pages and shows a report of affected pages and each path's purge status.
- Admin CSP `img-src` allows the Supabase host (signed previews); server-action body limit 11 MB.
- Verified in a browser on local Supabase: upload without alt text refused; 1200×800 JPEG stored as WebP privately; publish disabled with the reason until consent recorded; publish → three variants in `media-public`, public URL 200, private URL refused, `media_public` shows it; withdrawal → files deleted (public URL 400), report listed each path "purge not configured", status withdrawn.
- Media usages stay empty until page editors gain image pickers (they record `media_usages`); the withdrawal report says so honestly.

Not applied to the live database: migrations 0008-0012. Applying 0012 there also needs Storage enabled in that project.

## 2026-12-03 · Settings and users

- Migration **0013_admin_users_guard.sql** + `supabase/tests/0005_admin_users_guard.sql`: nobody can deactivate themselves or change their own role, and the last active administrator cannot be demoted, deactivated or deleted (trigger, serialised with an advisory lock; applies to dashboard edits too). `public.add_staff(email, name, role)`: administrators only; puts an account already invited from the Supabase dashboard on the staff list (D3), refusing unknown or duplicate emails.
- Settings (`/admin/settings`, administrators): feature switches with a required one-line reason stored in `note` with who/when (IST); integration cards for Brevo, WhatsApp, Razorpay, Google Analytics, Vertex AI read only whether the variables are present, never their values; `site_settings` editor limited to an allow-list (`featured_project`, checked against published projects).
- Users (`/admin/users`, administrators): role and active flag per colleague, your own row read-only, invite steps and the add-to-staff form.
- Verified in a browser on local Supabase: switch turned on with a reason and shown with name and time; unknown project slug refused, published one saved; uninvited email refused with the database's message; editor deactivated. The new DB test passes on local Supabase. (Run on that database, 0003 trips on enquiries left from earlier browser tests, and 0004's Hindi is mangled by the PowerShell pipe; both pass on a fresh database.)
- Not done: a public read of allow-listed `site_settings` (the home page does not read the database yet; part of the deferred public-pages work).

Not applied to the live database: migrations 0008-0013.

## 2026-12-03 · Dashboard and analytics

- Dashboard (`/admin`, all staff): counts of scheme changes waiting for review, published schemes due (75 days) or stale (90), new enquiries; the schemes to check (oldest first); five most recent enquiries; scheme source health with an honest empty state while no sources exist. The scheme-age rule now lives once in `schemes/fields.ts`.
- Analytics (`/admin/analytics`, all staff): enquiries per week for the last 12 weeks, "was this helpful" answers per article, and a Google Analytics card that says "Not connected" and estimates nothing (D6).
- Verified in a browser on local Supabase with temporary data: an 80-day-old scheme listed as "check soon"; 2 yes / 1 no shown as 67%; data removed afterwards.

## 2026-12-03 · Organisation content (read-only)

- `/admin/content` (all staff, "Org content" in the nav): read-only lists of pillars, team members, values, documents, credentials, metrics and "what we haven't proven", with the note "Loaded by the development team on the Foundation's instruction (Phase 1)" and that editing arrives later (TDD v2.0 §9.4, Open Decision 12). No edit forms.
- Bilingual fields show English and say "Hindi missing" when there is no Hindi (pillars: no `hi` translation row). Published/draft state per row; images and files link to the media detail.
- Credentials list every key the schema knows; a key with no granted row says "Not held".
- Metrics show source (linked), verified date (IST) and verifier; a metric without verification shows "—", never a number (commitment 1).
- Playwright: `/admin/content` added to the unauthenticated-redirect list. Checked with `tsc --noEmit` and ESLint only (no browser run).
## 2026-12-03 · A2 steps 1-3: content map, data layer, formatters (foundation only)

- `docs/tasks/task1-content-map.md`: all 14 public pages, each piece of content mapped to its `*_public` view and reader, plus 18 findings for content with no home in the schema (page-slot images, scheme sync status, project facts, raised figure for visitors, measured-by lists, related schemes, completed-project outcomes, metric keys, article metadata and kinds, NGO Darpan ID, and more). No tables invented.
- `apps/web/lib/content/`: `queries.ts` (pure, takes the client) and `index.ts` (what pages import: each read wrapped in `unstable_cache` with tags `schemes`/`scheme:<slug>`, `articles`/`article:<slug>`, `projects`/`project:<slug>`, `pillars`/`pillar:<slug>`, `pages`/`page:<key>`, and one per trust view; revalidate 300 s). Functions: getOrganisation, getCredentials, getTeam, getValues, getMetrics, getDocuments, getUnproven, getCuratedQuestions, getPage, getPillars, getPillarBySlug, getProjects, getProjectBySlug, getGivingTiers, getArticles, getArticleBySlug, getSchemes, getSchemeBySlug. Anonymous client only, Zod per row (bad rows skipped, logged by path), `[]`/`null` when unconfigured or on error (code logged). Hindi when published else English with `fellBack: true`. Rendering rules carried in the data: `getMetrics(keys)` returns `value: null` for any key without a verified row; `getCredentials` returns every key, missing ones not held.
- `apps/web/lib/format/`: `money.ts` (moved from `lib/money.ts`, admin imports updated; `formatPaise` takes `en`/`hi`, Indian grouping in both) and `date.ts` (`formatDate`, India calendar day). Tests for both locales.
- Tests: `node --test lib/content/queries.test.ts lib/format/*.test.ts` (stubbed client: fallback, validation, empty states, metrics, credentials, schemes).
- Not done (next): wiring the 14 pages to `lib/content`, `dynamicParams`, admin publish calling `revalidateTag`, Playwright baselines, the base-table read guard test.
## 2026-12-03 · Admin gaps against Stages 5-6

- Migration **0015_admin_gaps.sql** + `supabase/tests/0007_admin_gaps.sql`: `app.withdraw_media_consent` (and so `public.withdraw_media_consent`) refuses anyone but an administrator (errcode 42501); deleting a row of `leads` is now administrator-only (the `leads_delete` policy uses `app.is_admin()`; editors still read, assign and update).
- Media detail: withdrawal is shown to administrators only; editors see "Only an administrator can withdraw consent". The action calls `requireStaff("administrator")`.
- Enquiry detail: "Delete on request" (DPDP Act) for administrators with a confirm tick, then back to the list with "Enquiry deleted."; editors are told to ask an administrator. Decision: administrators only, matching Subscribers and the grievance route on the Contact page (deletion is a data-principal request, not day-to-day enquiry handling).
- Subscribers: `/admin/subscribers/export` (administrators) downloads both lists as one CSV with full addresses, via `toCsv`; the screen stays masked.
- Donations: a live "Raised figure ₹X → ₹Y" preview under the gift form (for the chosen project) and under each refund form, from the figures `project_raised_paise` already gives the page (`components/admin/raised-preview.tsx`). A refund on an online gift linked to its project only through the intent shows no preview (the row has no `project_id`).
- `docs/admin-manual.md` does not exist yet, so there was nothing to update.
- Checks: `tsc`, ESLint on the changed files and the PGlite dry run (all migrations and tests) pass. Not exercised in a browser or on local Supabase.

Not applied to the live database: migrations 0008-0013 and 0015.
## 2026-12-03 · A5 device floor and A6 template coverage

- A5: `browserslist` unchanged and matches `COMPATIBILITY.md`; floor lint (`eslint app components lib`) passes. `COMPATIBILITY.md` now records Next.js's built-in client polyfills and a "known gaps" table: `app/globals.css` uses `inset` (Chrome 87 / Safari 14.1), flexbox `gap` (84 / 14.1), `clamp()` (79 / 13.1), `:focus-visible` and `env()` above the stated floor. **Real problem, not fixed (report only):** `.drawer{position:fixed;inset:0}` collapses the mobile menu on iOS 14.0-14.4 and on Chrome/WebView below 87.
- `docs/device-check.md`: checklist for a real Android 7 and iOS 14 phone, 14 EN pages + contact form. **Pending**, waiting on a person with those devices; nothing ticked.
- A6: `docs/tasks/task1-template-coverage.md`. TDD v2.0 Appendix A: 15 of 29 templates built (14 approved-design pages + 404 sample); 14 not built, none of them approved-design rows. Recommendation: a new "supporting templates" task, not Part A; user to decide.
- 2026-12-03 · Admin manual first draft: `docs/admin-manual.md` (staff-facing, task-oriented, matches the built admin; planned items marked "Not available yet").
## 2026-12-03 · A3: the remaining public forms

Inventory (`grep -rn "<form\|<input\|<textarea\|<select"` over the public `app/` and `components/`):

| Form | Result |
|---|---|
| Contact | Done earlier; now also rate-limited (5 an hour per visitor) through the shared checks. |
| Callback request | No form exists: the footer and Ask "Request a callback" are links to Contact, whose form already takes a phone number. Nothing to build. |
| Partner enquiry | No form on the Partner page. Nothing to build. |
| Give donation intent | Built (`donation_intents`). |
| Newsletter signup | No standalone signup in the design. The Give form's "Send me one email a month" tick stores `marketing_consent` and adds an unconfirmed `newsletter_subscribers` row (token hash + 7-day expiry only, nothing sent). |
| Alert subscription | No alert UI on Schemes. Deferred until the design has one. |
| Article "Was this useful?" | Built (`article_feedback`). |
| Knowledge search, Ask box | UI only, unchanged. |

- Migration **0014_rate_limit.sql** + `supabase/tests/0006_rate_limit.sql`: `public.bump_rate_limit(bucket, key_hash, window_seconds, max)`, security definer, anon may execute; accepts only a 64-hex SHA-256 key (a raw IP is refused), fixed windows up to a day, rows older than two days cleared. `rate_limits` stays closed to everyone. Also `donation_intents.designation` ("Where should it go?": most needed, women's independence, learning, skills, a specific project), insertable by anon; without it the visitor's choice would be dropped.
- `lib/forms/guard.ts`: honeypot + minimum time (moved from `enquiry.ts`), client address (last `X-Forwarded-For` entry, which Cloud Run appends), rate limit on `sha256(bucket:ip)`. A failing check lets the form through (the function is not on the live database yet).
- Give (`lib/forms/donation.ts`, `give/actions.ts`, `components/give/give-form.tsx`): amount from the chosen tier or an "Other" amount field shown only when Other is pressed (rupees in, whole paise stored via `rupeesToPaise`), frequency, designation, name, email, address (required, as its placeholder says), consent-notice version `give-2026-12-03`. **PAN field hidden** (`PAN_COLLECTION_ENABLED = false`) and never read until a KMS key exists (D8). After saving, redirect to `RAZORPAY_PAGE_URL` (https only); while unset, the form says online giving opens soon and nothing was charged. Toggle groups and the amount picker carry their choice in hidden inputs, so the form posts without JavaScript with the mockup defaults.
- Article feedback (`lib/forms/feedback.ts`, `knowledge/[slug]/actions.ts`, `components/knowledge/article-feedback.tsx`): the three chips are submit buttons; "Partly" is stored as not helpful with comment `partly` (the column is yes/no). The database accepts feedback only for a published article and the article page is still static, so until that article is in `articles_public` the visitor sees "could not record your answer".
- EN strings under `Give`, `Feedback`, `Contact.limited`. `hi.json` stays `{}`: per `messages/README.md` a missing key falls back to English, whereas an empty Hindi string would replace English with a blank; `npm run i18n:check` lists the new keys for the Foundation.
- Checks: `tsc` clean, ESLint clean on changed files, `node --test lib/forms/forms.test.ts` (10 tests, Supabase stubbed), `pg-dry-run` all ok, `i18n:check` ok. Not exercised against a real database or in a browser (no dev server in this run).

Not applied to the live database: migrations 0008-0014.

## 2026-12-03 · Scheme engine worker (Phase 1)

- New workspace **`apps/worker`** (TDD §6, §8): Cloud Run job, TypeScript run directly by Node (≥ 22.18), the only holder of `SUPABASE_SERVICE_ROLE_KEY`. `npm run worker:once [-- <adapter_key>…]`, `npm run test:worker`, `npm run typecheck:worker`. `apps/worker/Dockerfile`; root `Dockerfile` now copies the worker's `package.json` so `npm ci` matches the lockfile.
- Adapter registry keyed by `sources.adapter_key` (`myscheme`, `pib`, `nitiwep`): fetch → parse → normalise to scheme field names. Skipped and noted in `job_runs` when `live_ingestion` is off, the source is switched off, `access_method = 'manual'` or `crawl_policy` says disallow.
- Comparison writes `change_signals` (`new` / `changed` / `conflict` / `disappeared`) with `detail.proposed` in the fields `approve_change_signal` reads; never edits or publishes schemes. A staff edit the source did not touch is left alone; staff + source changing a field is a `conflict`. Re-runs do not duplicate signals (content hash in `detail.hash`). PIB items naming a published scheme raise a `changed` signal with nothing proposed and `priority: high`.
- Writes `source_runs`, `source_records`, `source_record_versions`, `job_runs`, `sources.health_status` / `last_success_at` (§8.9). Polite client: generic user agent, robots.txt, timeouts, back-off on 429/5xx, request budget.
- **Fixture-only**: myScheme and NITI WEP (endpoints, formats and terms unconfirmed); PIB reads RSS from `base_url` but its feed address and language parameter are unconfirmed. No migration; no sources rows seeded (no official URLs invented).
- Checked: `tsc --noEmit` and 11 `node --test` tests (diff logic, the three parsers on fixtures, skip rules, robots.txt). Not run against any database.
## 2026-12-03 · SEO basics: robots, sitemap, canonical, redirects

- `lib/seo.ts` (+ `lib/seo.test.ts`, run by `npm run test:unit`): one rule for indexing, `ROBOTS_MODE=index` only (unset or anything else is noindex, as `.env.example` says); the layout now uses it too.
- `app/robots.ts`: noindex → `Disallow: /`; index → allow all except `/admin`. Always names `/sitemap.xml`. Read per request (`force-dynamic`), so one image serves every environment.
- `app/sitemap.ts`: empty unless indexable. Static public routes plus published slugs from `pillars_public` (/work), `projects_public` (/projects), `articles_public` (/knowledge), one entry per published locale with hreflang alternates for the versions that exist (today English only, as `hasPublishedContent` says). Pages marked noindex in `seo_fields_public` are left out. Without Supabase: static routes only.
- Locale layout: `alternates.canonical: "./"` (each page canonical to itself). hreflang lives in the sitemap, because a layout cannot see the page path without making every page dynamic.
- Middleware: active rows of `redirects_public` (anon-readable since 0007) redirect with their status code, cached for 60 s; admin paths untouched; paths with a file extension are outside the middleware matcher, so not redirected.
- Not done: seo_fields title/description overrides on pages and the admin SEO editor (step 7.1); slug pages are still `dynamicParams = false` placeholders, so a published slug in the sitemap 404s until the pages read the database.

## 2026-12-04 · dev and test environments with auto-deploy

- Cloud Run (asia-south1, project `tanmaysaachi-web`): `tanmaysaachi-web-dev` and `tanmaysaachi-web-test`, same env as the live service except `ROBOTS_MODE=noindex` and their own `NEXT_PUBLIC_SITE_URL`. Firebase Hosting sites `tanmaysaachi-dev` / `tanmaysaachi-test` rewrite to them; Hostinger CNAMEs `dev` → `tanmaysaachi-dev.web.app`, `test` → `tanmaysaachi-test.web.app`. Live `tanmaysaachi-web` / `main` untouched.
- `.github/workflows/deploy.yml`: on push to `dev` or `test`, deploy that branch with `gcloud run deploy --source`. Keyless (Workload Identity Federation pool `github`, provider `github`, service account `gh-deployer`), trusted only for this repository's `refs/heads/dev` and `refs/heads/test`; skipped on the IsocodeLabs mirror.
- Both environments still read the live Supabase project, which lacks migrations 0008-0015: admin and the newer forms fail there until migrations are applied or each environment gets its own project.

## 2026-12-05 · Unblocked work: WP1, WP6 gaps, 500 pages, iOS 14 shell, runbook

- Shared non-production Supabase `tanmaysaachi-nonprod` for dev and test (migrations 0001-0016 + seed). Live project untouched.
- #36 admin layout `force-dynamic` (sign-in was frozen "not available" at build); #38 Give monthly-to-yearly total, public security headers. Promoted to test (#37, #39).
- #41: `[locale]/error.tsx`, `global-error.tsx`, `admin/error.tsx`; mobile shell flex `gap` replaced with sibling margins for iOS 14.0-14.4; `docs/operations.md` runbook.
- #42 (WP1): public schemes list and home show women_only + women_priority only; `/schemes` chips are links over status/category/state; worker queues a new record only at `WOMEN_SIGNAL_MIN` (default 2); approve form requires a women's-relevance choice. Decisions D1-D3 taken at their defaults.
- #43 (WP6): migration 0016 for gaps 3, 4, 5, 7, 10, 11, 13, 14, 15, 16 and contact `designation` (17). Raised figure public only as a total and only when staff tick `show_raised`. Applied to non-prod by hand; its DB test passed there and rolled back.
- Not checked: chips and the new fields in a browser with real data (non-prod has no women schemes or published projects yet, so pages show placeholders); real devices; Hindi.

## 2026-12-13 · Agreement features that need nothing from the client (#67)

- **Schemes:** PIB feed read live in English (20 items, by hand); NITI WEP stays on fixtures until NITI Aayog permits reuse. `/admin/sources`, `POST /api/revalidate` (`REVALIDATE_SECRET`), `schemes.closes_on`.
- **Alerts (0028):** sign-up with double opt-in, one event per scheme change, at-most-once sending, `alerts` worker command. Email first; WhatsApp and SMS senders stay off until a provider and an approved wording exist (`/admin/message-templates`).
- **Newsletter:** `/newsletter` sign-up, segments, `/preferences`. Sending an issue is not built (open decision).
- **SEO (0030, 0031):** `/admin/seo` with preview, page metadata from the database, structured data, share images, `/admin/redirects` with CSV import, weekly broken-link scan, content check, link suggestions.
- **Also:** `/callback` (0029), GA4 and Search Console figures, alt-text suggestions, staff-written answers for Ask (0032), `docs/architecture.md`.
- **Fixed:** the minimum fill time on prerendered forms was counted from the build, so it never caught anything; the browser now sets the start time (`<StartedAt />`).
- **Migration order:** 0028-0032 must be in a database before this code runs on it. There is no 0027.
- Checked: typecheck, lint, unit, worker and SQL tests, production build. Not checked: signed-in admin screens, real email, WhatsApp, SMS, Google or Vertex calls, real devices.

## 2026-12-20 · Foundation content, first batch: what the code needed

The Foundation answered the content request. Its text, numbers and files are entered as data, not code.

- **Body text** (pages, articles): lists (`- `), numbered steps (`1. `) and tables (` | `), drawn by `components/ui/text-block.tsx`. The policies need all three.
- **About:** the line "This one is named after a person" and the closing paragraph show only until the Foundation's own story is published; the origin of the name was never confirmed.
- **Raised amounts:** the Foundation chose not to show them. Nothing about money raised appears unless staff switch it on for a project (`show_raised`, off by default).
- **Receipts (0033):** `TMEF/2026-27/0001`. The number widens past 9999.
- **Hindi drafts (decision D-A: yes):** the worker drafts a Hindi summary beside the English one, with figures, months and eligibility wording checked in Hindi. The review page shows it outside the box, so approving never publishes it uncorrected. A Hindi scheme name is never drafted.
- **Footer and Contact page** now read the organisation and credentials records. Both were still mockup text, though the admin said otherwise.
- Checked: typecheck, lint, unit, worker and SQL tests; the pages at 1280 and 375 px against a local stand-in database holding the Foundation's text. Not checked: a real Vertex AI call (the worker is not deployed).

## 2026-12-20 · First testing round (admin, security, public pages, accessibility, speed)

Tested on test.tanmaysaachi.org with made-up records. The Foundation's text, four policy PDFs and two pictures are loaded there.

Fixed:

- **Database (0034, run on non-production):** writes through the public views are revoked, and only administrators change a consent record. The unused PAN columns are gone. Not run on the live database.
- **Admin:** the Receipts page opens. The "Featured project" setting, which nothing read, is removed: the tick on the project decides. Two switches that nothing reads say so (search indexing, retention).
- **Forms:** they no longer compare the visitor's clock with ours, which silently dropped messages from a fast clock (`WaitedField`). The hourly limit counts the visitor, not Firebase Hosting's changing address. Contact refuses a phone number without enough digits. After an answer the focus goes to the first field to fix.
- **Give:** credentials come from the database, 80G wording shows only once 80G is granted (receipts too), the policy links work, the least gift is ₹1.
- **Navigation:** the mobile header now serves up to 1000 px; between 820 and 860 px there was no menu at all. The menu keeps the focus. The language switch keeps the search or the link's token.
- **Search and filters:** the search boxes on Ask, Knowledge and the mobile header search. Projects filter by status and Knowledge by topic, once something is published. The microphones are gone until Phase 2 (TDD open decision 3).
- **Speed:** English pages no longer load the Hindi font; fonts and logos are cached for a week.

Left open:

- Form field outlines are fainter than WCAG 1.4.11 asks (1.59:1, needs 3:1). Darkening them changes the approved design.
- Sample text (`.ph`) fails contrast; it goes at launch.
- Pages are not kept in Hosting's cache, probably because of the `NEXT_LOCALE` cookie. Caching them would show edits up to 5 minutes late.
- Largest paint on a slow phone is about 1.3 to 2.8 s with much noise; measure again on a quiet connection before quoting it.
- Not checked: real phones, TalkBack, VoiceOver, NVDA, Razorpay, WhatsApp, SMS.

## 2026-12-21 · First testing round, second part

- **First visit after a quiet spell:** pages were built without a database, so the first visitor after the server woke up saw placeholder text instead of the Foundation's address and policies. Pages are now built on the first request, never ahead. Checked on dev.
- **Receipts, tried on test:** a receipt was issued for a ₹1 test entry (`TMEF/2026-27/0001`), its donor link opened, it appeared in the Form 10BD file, and voiding it marked the receipt void and took it out of the file. The test projects, article, scheme and claim are withdrawn; published records cannot be deleted, by design.
- **Worker:** 15 fixes before its first real run (overlapping runs, lists over 1,000 rows, reverted or unreadable sources, missing mail settings, provider outages, alerts older than 7 days). The README's deploy steps are corrected. Still never run against a real service.
- **Manuals:** admin manual, runbook, architecture and environments checked against the code; `docs/training.md` is new.
- **Accessibility:** `/accessibility` page (our wording, the Foundation approves it), titles for not-found pages, landmarks, table headings and heading levels. Long registration numbers no longer overflow the Partner page at 320 px.
- **Gifts for a project (0036):** "Fund this project" now opens the Give page for that project, and the gift counts for it. Before, the project was lost. With Razorpay connected, the admin no longer takes a refund of an online gift by hand, because it would count twice. The thank-you page no longer promises a receipt by a certain time.
- **Objectives (0036):** they stay closed after a project is withdrawn, not only while it is published.
- **Pictures (0036):** "Where it is used" and the consent report read the real places. A pillar's own hero image shows on its page.
- **Admin:** "Save draft" is "Save", and a published record says that saving changes the live page at once. Site pages are chosen from a list.
- **Libraries:** zod 4.6.7 and semver patched. `next` 15.5.31 closes three advisories but was released on 15 December: take it from 29 December (two-week rule). `next-intl` stays at 4.4.0 because newer versions need `@swc/core`; its open-redirect trick was tried on dev with seven addresses and none left the site.

## 2026-12-21 · Hindi draft of the public pages

- Page text moved from the code into `messages/en.json` (749 strings); the visible English is unchanged on the 30 pages compared before the last merge with dev. `messages/hi.json` holds an AI draft of 740.
- `HINDI_APPROVED` in `lib/i18n/content.ts` is `false`: dev and test show the draft with a notice, and a site running with `ROBOTS_MODE=index` keeps English under `/hi`. Set it to `true` only after the Foundation's named person approves the Hindi.
- A live service without `ROBOTS_MODE=index` would show the draft. `/hi` stays `noindex` until approval.
- Left in English on purpose: consent wording, policies, receipts, sample text.
- `npm run i18n:check -- --sheet` writes every string for the checker; `-- --import <file>` loads the corrected file.
- Checked at 360, 1000 and 1280 px: no sideways scroll, no script errors. Not checked: Hindi pages filled from the database.

## 2026-12-21 · Worker set-up script

- `apps/worker/setup.sh test|prod`, run in Cloud Shell by the project owner, replaces the hand-typed commands in the worker's README. It checks the key without printing it, gives the worker its own account that can read only its own secrets, creates the Cloud Run job and runs `ingest` and `stale` once.
- **Exception to TDD §15.1** (the privileged key exists only in production), agreed for one trial: a key of the shared non-production database is used on test, with `live_ingestion` and `outbound_alerts` off. The job, the account and the key are deleted afterwards. The script refuses to run on test while either switch is on.
- Tried with stand-ins for the Google tools in sixteen situations. First real runs on 2026-12-21: the key check, account, image, job and both first runs (ingest and stale) completed. The first upload from Cloud Shell was refused, so Cloud Build is the fallback. Afterwards the job, the account and the key were deleted, in Google Cloud and in Supabase.
- **Table rights on the live database:** Supabase's new defaults give new tables no read or write rights by themselves, so staff and the worker could have been refused on the tables 0008 to 0036 create. `0037` covers it (below); apply it in the same go as 0008 to 0036.

## 2026-12-21 · Hindi approved

- The Foundation approved the Hindi (told to us by the project owner), so `HINDI_APPROVED` is `true`: no draft notice, and a launched site shows Hindi and offers it to search engines. This replaces the "keeps English under /hi" note above.
- Non-production database: "Our story" is published in Hindi; the values, notes, policy titles and picture descriptions have Hindi. Nothing is loaded on live yet.
- The privacy and refund policies (unpublished drafts in the admin) and the nine consent lines were drafted after the approval and still need it.

## 2026-12-21 · Table rights written out (0037)

- `0037` grants what Supabase's old defaults gave: the background service everything on every table and view and EXECUTE on every function in `public`, staff everything on base tables protected by row-level security (all of ours). Staff's rights on views and functions come from earlier migrations; views stay read-only for signed-in accounts (0034) and the anonymous role gets nothing. Its last two lines set the new defaults, so later tables get rights only from the migration that creates them.
- Checked in a throwaway database, comparing every right of `anon`, `authenticated` and `service_role` on tables, views, sequences, functions and columns: 0001 to 0007 under the old defaults and 0008 to 0037 under the new ones match a model of today's non-production database (0001 to 0036 under the old defaults). The real projects' defaults were not read.
- `npm run db:test` now runs everything twice: under the old defaults (catches extra rights, as before) and under the new ones (catches missing grants). Without 0037 the second pass fails; `tests/0027` fails if a later migration forgets its grants.
- Supabase announced the change for existing projects from 30 October 2026, then postponed it with no new date. `0037` is NOT yet applied anywhere.

## 2026-12-21 · Hindi consent wording and policies

- The project owner approved the Hindi of the nine consent and form notices (`messages/hi.json`, now 749 of 749) and of the privacy and refund policies (published on the non-production database). `npm run i18n:check -- --strict` passes.

## 2026-12-21 · Google figures, field outlines, refund check, source emails, portraits

- **Google figures work on the test site.** `/admin/analytics` reads Analytics property 571135059 and Search Console. Both show 0: nothing recorded yet. The first property number written down (550914555) belonged to another website.
- **Form field outlines** now measure 4.66:1 or more on every background (needs 3:1), with a thicker outline on focus and error. This closes the point left open earlier. It is a small visible change made as accessibility remediation (Agreement 3.9); the Foundation has not been told yet.
- **Daily refund check** (`0038`, worker command `refunds`, 05:00): records refunds whose webhook was lost, by the webhook's own steps, so a refund counts once. The moved steps were compared with `0022`: identical. Known gap: on a gift with a refund typed in before Razorpay was connected, a later missed refund is only listed in `job_runs`, with no email. Not tried against a real Razorpay account.
- **Source emails:** one when a scheme source stops working, one when it works again, instead of one per failed run. No real email has been sent.
- **Team portraits:** About and Accountability show a member's portrait once it is published with consent; Hindi pages need Hindi alt text. The team stays loaded by us: a portrait picker for staff was tried and left out, because the Agreement (3.3) does not list the team among the content staff manage.
- `0037` and `0038` are applied to the non-production database (2026-12-21); staff, visitor and background-service rights read back as expected. Live still has `0001` to `0007`.
- **Donor's choice:** for an online gift without a project, the Donations list now shows what the donor picked under "Where should it go?". It said only "General" before. Not seen with a real online gift.
- **Public sign-up is off** on the non-production Supabase project; staff are invited from the dashboard. Turning it off on live is now a launch step.
- **Speed, measured again** on the test site (simulated mid-range phone on slow 4G, three runs each, middle value of the largest paint): `/en` 2.4 s, `/hi` 2.5 s, `/en/give`, `/en/about` and `/en/knowledge` 2.0 to 2.1 s. The Hindi home page varies from 2.3 to 2.6 s, so it sits at the 2.5 s target. Loading its second picture later made no measurable difference. Not measured: a server that has to wake up first, and real phones.
- Checks: `db:test`, unit, worker, both type checks and lint pass. Not checked: a real portrait in a browser, the new outlines on the real pages, the Playwright suite (runs on GitHub).

## 2026-12-21 · Receipts keep the Foundation's details (0039)

- **Decided by the project owner:** when the person who signs receipts withdraws consent for the signature image, new receipts leave it off and receipts already issued keep it. Added so that this works: a signature prints only while consent is on file, as for every other picture; before, one without any consent record printed and its withdrawal could not be recorded.
- **Found while building it:** a receipt copied the donor's details when it was issued, but read the Foundation's (name, address, PAN, 80G and 12A numbers and dates, signatory, signature) from the organisation record at every viewing. Renewing 80G would have changed receipts already sent. `0039` copies them onto the receipt when it is issued; they cannot be edited afterwards.
- Receipts issued before `0039` get the details of the day it is applied. Form 10BD and 10BE now use the 80G number printed on each receipt; the rest of Form 10BE uses today's record. The accountant should confirm which number to report after a renewal: no official rule was found.
- The donor's copy shows no signature image, as before.
- A withdrawal report names "Receipts already issued" when they still show the picture, and such a picture cannot be deleted.
- **Analytics:** the project owner confirmed `G-H6X4MYKQBC` as the Measurement ID of property 571135059. Nothing in `docs/operations.md` had to change.
- **Pages kept by Firebase Hosting (corrects the entry of 2026-12-20):** Hosting did keep pages, for five minutes and then until the next visitor. Seen on dev after a deployment: an old Contact page asked for a script that no longer existed and its form did not load. Edits and withdrawn pictures could show late too. Pages now tell Hosting not to keep them; the server's own page cache, fonts, scripts and share images are unchanged. A browser test covers it.
- For the few seconds while a new version takes over, a page opened at that moment can still need a reload. Deploy at a quiet time.
- **Pictures uploaded twice:** unpublishing one copy no longer deletes the files the other copy shows.
- Reviewed by three independent reviewers and a second opinion on each finding. Checks: `db:test`, unit, both type checks and lint pass.

## 2026-12-21 · Page weight, and corrections from the second review

- **Page weight** (first visit, without photos; the design document asks for roughly 400 KB): Hindi pages carried 465 to 478 KB on test, now 368 to 397; English 240 to 354, now 245 to 273. An 88 KB font file was loaded only for the "₹" sign; the sign now has its own 1 KB file, cut from the same font. It draws the same at every weight in Chromium, WebKit and Firefox.
- **Forms:** Contact, call back and newsletter pages no longer send the validation library to the browser (about 25 KB less). Validation stays on the server.
- **Still over:** scripts are about 145 KB as sent; the design document asks for under 100. The framework alone takes 103, so the figure needs the Foundation's agreement to change (open decision 10), not more work on the pages.
- `tests/e2e/weight.spec.ts` fails if a page grows past 410 KB.
- **0039** is applied to the non-production database (one voided receipt there; rights and the copied details checked).
- **Second review of the receipt and media changes:** Form 10BD and 10BE use today's 80G date when the number has not changed, so a corrected date reaches both. Unpublishing asks first whether another picture shares the files; if that question fails, nothing changes. Editors are told that only administrators see receipt uses of a picture.

## 2026-12-21 · Nightly database copy

- The design document (7.6) asks for a nightly copy in storage the Foundation owns; nothing made one. `apps/worker/backup.sh` sets it up: every night at 01:00, kept 30 days (the period is our choice, the design document gives none). **Not set up anywhere yet:** the project owner has to run it, because it asks for the database's connection string.
- Tried on a throwaway PostgreSQL 18 with every migration applied and a few made-up rows: the script's own copy commands, then a restore into an empty database. All 65 tables, rules, functions and rights came back. The rules for stored files do not; the restore steps in `docs/operations.md` bring them back with `0012` and `0020`.
- Not tried: Google Cloud itself, and a restore into a real Supabase project. The script takes a first copy while someone watches and stops with an error if that fails.
- Pictures and PDFs are not copied, and nobody is emailed when a night fails.

## 2026-12-21 · Email alerts, a health address, and fonts stored as "not found"

- The design document (15.2) asks for uptime checks and alerts; there were none. `apps/web/monitor.sh` sets up four checks (`/en`, `/hi`, `/en/schemes`, `/api/health`) and four email alerts (down, errors, slow, a scheduled job failed). **Not set up anywhere yet:** the project owner has to run it with the address that should get the emails.
- New address `/api/health`: 200 when the website reaches its database, 503 when not. Tried with a stand-in database that answers, fails and hangs.
- Not built from that list: separate alerts for no successful ingest in 36 hours, harvest rotation, alert and refresh backlogs, and AI spend. A failed run is emailed; the state of each source shows in the admin.
- The script was run against a stand-in for Google's tool, not against Google Cloud. The limits (5 errors in 10 minutes, 5 seconds) are our choice.
- **Found on dev:** the new "₹" font answered "not found" after the deployment. The rule that keeps fonts and the logo for a week also covered missing files, and our own check had asked for the font just before the new version was up. The rule now names the files that exist, so a missing one is not kept. The font has a new name, because dev's Hosting may keep the old answer for a week.

## 2026-12-21 · WhatsApp replies, data-keeping job, security review, acceptance documents

- **WhatsApp** (`0041`): delivery reports mark a message delivered or failed, and a reply that is only STOP, UNSUBSCRIBE or बंद करें ends that number's alerts. Off until the Foundation's account exists. No message text is stored. Never tried with Meta.
- **Data-keeping job** (`0042`, worker command `retention`): volunteer applications not marked as placed go after a year, as the published privacy policy says. For everything else the policy gives no number, so nothing is deleted until the Foundation sets one in Settings. Gifts and receipts can no longer be deleted by anyone. The switch is off; the job then only counts.
- **Security review** (`docs/security-review.md`, `0040`): consent records cannot be erased by deleting a picture, history entries carry the signed-in person, picture removal is reported only once confirmed, the staff cookie ends with the browser, exports are complete beyond 1,000 rows.
- **Acceptance checklist and launch list** (`docs/acceptance-checklist.md`, `docs/launch.md`). They name agreed features that were still missing; those are being built.
- Each piece was built by one reviewer and attacked by a second; what the second confirmed is fixed. Checks on the combined code: types, lint, 131 unit, 101 worker and all SQL tests pass. Not checked: the admin screens on a real Supabase, and `0040` to `0042` on any hosted database.
- **Upgrading the live database:** `npm run db:upgrade-file -- 0007` writes everything after `0007` as one file that checks the database first and applies all or nothing. `db:test` now rehearses it on a database with 122 made-up rows in 47 tables: no row lost or altered. Eight kinds of row would be refused; the file names them before changing anything. Never run on a real Supabase project: a spare one at `0007` should be tried before launch.
- **Enquiry routing (Agreement 3.7):** an administrator chooses in Settings who receives each of the seven enquiry types; that person becomes the owner and gets the notice (0043). If nobody is chosen, or the email service refuses the address, the notice goes to the shared address as before.
- **Keyword rank tracking (Agreement 3.5):** admin page, weekly worker command and monthly money limit (0044), through DataForSEO. Off: it needs the Foundation's own paid account, and has never run against a real one.
- **Staff passwords (Agreement 3.3):** an invited person chooses their own password, anyone can ask for a reset link, and a signed-in person can change theirs. Minimum 12 characters. The emails need seven dashboard steps by the project owner (`operations.md`); never tried with a real email.
- Migrations 0040 to 0044 applied to non-production on 2026-12-21 and read back: row-level security on, visitors cannot read the new tables, the retention and rank switches are off.
- **Old phones and printing (Agreement 3.9):** on iOS 14.0 to 16.3 and Chrome 80 to 93 no page script ran, because a library file used newer syntax than those browsers read. Fixed, and the build now fails if it comes back (`scripts/check-browser-syntax.mjs`). Receipts and Form 10BE printed as blank pages in current browsers; they print again, and fit a phone screen. Older browsers get fixed spacing. The lowest Chrome is now 67, not 64. Tested in current engines with newer functions removed, never on a real old phone.
- **Pages without sample text:** a published project, pillar, team member or contact record shows only what staff filled in. Projects have a "What we will do" box and the Partner page links to a profile PDF of its own kind (0045). An article's **Download as PDF** opens the browser's print window. Its Hindi wording still needs approval.
- **When the database cannot be read,** a public page keeps its last good version instead of falling back to the design's sample text for up to five minutes (`lib/content/queries.ts`). A server that starts while the database is down answers 500 with the "something went wrong" page. Tried on a production build with a stand-in database taken down and brought back.
- **Accessibility audit (Agreement 3.9):** all 50 WCAG 2.1 A and AA criteria checked (`docs/accessibility-audit.md`), and the faults found were fixed: consent banner in the way of the keyboard, English text on Hindi pages not marked as English, results of unsubscribing and filtering not announced, skipped headings, made-up 38% progress bar, admin deletes without a question. Three criteria stay open because they change approved wording or looks: 1.4.1, 1.4.3, 3.3.2. No real screen reader was used.
- **Last admin and document fixes:** a refused save marks the field at fault and moves the keyboard there; sign-in says when Supabase could not be reached instead of blaming the password or the code; wide admin tables scroll inside the page on a phone; an unknown language with a dot in the address answers 404 on every page kind. All handover documents were compared with the code; the launch steps were reordered and completed.
- **Database change `0045`** is applied to non-production and read back. Live is unchanged at `0007`.
- **Review of the merged code against a stand-in database:** a record with little text leaves no empty column or paragraph; three English texts on Hindi pages are marked as English; with the database down, the preferences page (and so stopping messages) and the alert form keep working, a page with no earlier copy shows the error text in both languages (`pages/500.tsx`), and a build no longer fails. Known: such a page takes 14 to 21 seconds to answer during an outage.
- **Test site** (pull request 102): 78 answers from one build, no missing script, 242 to 393 KB per page without photos, all 29 admin pages open for a signed-in administrator, every switch off, search engines kept out.
- **Launch rehearsal on a throwaway database:** every database step of `docs/launch.md` was followed as written, twice (old and new default rights), with the usual mistakes tried; the upgrade refuses each wrong case and changes nothing. Missing commands were added, the making of a secret above all. Not rehearsed: the real SQL editor, Supabase's own backup, Storage and sign-in, and real Google Cloud. Try those on a spare Supabase project first.
- **Launch branch `feat/pre-samples` (de9775f), kept unmerged until the owner's word:** removes every sample text, name, figure and page (launch list 8.7). With nothing published, About and Projects then show little more than their heading, so the Foundation's texts come first. The Home answer box goes with it, because it had only a sample answer. Known and left: a made-up address such as `/a.b/partner` can answer with a server error once a districts figure is published.
- **Answers during a database outage:** a page with no stored copy shows the error page within 1 second (connection refused) or about 5 (no answer), instead of 14 to 22 seconds or no answer at all; a stored page waits 1 to 2 seconds at most. Cause: the library repeated every failed read three times, and a silent database had no time limit. What a visitor sends is never sent twice. Known: calls to database functions (preferences, receipt, thanks page) and form sending still have no limit.
- **Test site** (pull request 106): 78 answers from one build, no missing script, 242 to 394 KB per page without photos, all 40 admin pages opened work, search engines kept out. Redirects not tried there: none exist.
- **Decisions of the project owner, 22 December 2026:** sample content goes once the first real project, article, scheme and pillar are published; live database on the free plan with our nightly copy, paid plan before online gifts are switched on; no second round of checks after a merge into `dev`; keyword ranks off at launch; about 150 KB of scripts per page accepted; oldest Chrome 67; "Download as PDF" is the browser's own print; two administrators who help each other with a lost phone; the addresses of `dev` and `test` are disconnected when they are not needed and connected again for new work.
- **Hindi pages at phone width (360 px), read again on the test site after the review fixes:** 17 of 17 open, nothing sticks out to the side, no empty heading or paragraph, no script error. The English filter buttons on Projects are sample content; real projects get Hindi ones.
- **Ask page on wide screens, 22 December 2026:** the question cards had their style only below 1000 px, so a computer showed a loose "?" above each question. The rules now apply at every width. Tried against the test site: the cards are right at 1280 px, unchanged at 390 px, and Home and Schemes keep their height.
- **Sample records on the test site, 22 December 2026:** six articles and three projects from the design, all named SAMPLE, were published there through the admin, and four pillars were loaded as drafts. The filters on Knowledge and Projects work with them. They showed one fault: a date without its day also lost its month ("2026" on Knowledge, and "Started" on Home). Corrected in `lib/format/date.ts`, with a test.
- **Sample schemes and the Ask fix on the test site, 22 December 2026:** six schemes named SAMPLE were imported, marked checked and published through the admin; their source line says the text is not yet checked. Filters, links, search, Home and the Hindi list work with them, and editing, withdrawing and publishing one changed the public page at once. The Ask question cards fix (#108) is live on test. The green dot in the black bar on Schemes sat under the text; corrected in `globals.css`.
- **Faster browser checks, 22 December 2026:** installing WebKit on the GitHub runner took 12 to 29 minutes of each round, while its tests take 7. The browser jobs now run in the Playwright image of the same version (1.64.1), with the browsers installed. No test was removed. When `@playwright/test` is updated, change the image version in `ci.yml` too.
- **Four scheme sources until myScheme allows access, 24 December 2026:** the engine now also reads the National Commission for Women's list (77 schemes), three missions of the Ministry of Women and Child Development, two NBCFDC loan schemes and MUDRA. All were read live twice through the engine: 83 entries for review on the first run, nothing new on the second. Their wording is shown to the reviewer only and never proposed for publication; a changed page shows just the sentences that differ. No database change. The switch to myScheme is described in `apps/worker/README.md`. The Agreement names myScheme, PIB and NITI Aayog, so the Foundation should agree to these in writing.

## 2026-12-25: faults found by testing the test site in Chrome

Each kind of public page was opened in Chrome in both languages (26 pages each), the forms and filters were used by hand, and every admin screen was opened. Used for the first time: keyword ranks, scheme source details, subscriber and enquiry lists with their exports. Every internal link was followed (3,730 addresses, all open) and 74 addresses were measured at 360 pixels. Fixed on `fix/chrome-test-findings`, waiting for the next large merge:

- **Attributions on a phone:** the "Fetched" column was cut off. The table now scrolls sideways, and its columns no longer touch. The page hides anything past the screen edge, so a check of the page width alone misses this.
- **Give:** "over a year" shows only for a monthly gift. A completed project no longer asks for funds.
- **Give and Contact:** each message now stands under its own field, as on Callback.
- **Hindi address of a scheme, project or article without Hindi:** it now shows the "not in Hindi yet" notice.
- **Search:** a sentence that matches nothing word for word falls back to its longer words.
- **Admin dates:** nine screens showed the server time, so anything from before 5:30 in the morning carried the day before. They now show Indian time.
- **Buttons behind email links** (confirm, change, stop): pressed before the page had finished loading, they showed "Something went wrong on our side". They now work without scripts too; `mail-links.spec.ts` checks it.
- **Filters** keep the place on the page. Words in the privacy table no longer split. The attributions link on scheme pages looks like a link.

152 unit tests, types and lint pass. The give and contact forms were tried on a local copy. The notices, search and filters still need a look on the test site after the merge. Hindi names for scheme categories and topics are still missing: they need the Foundation.

## 2026-12-25: second round of testing, and loading time

The admin was used from start to finish on the test site (an article, a project, a scheme, a question and a redirect: made or changed, published, looked at, withdrawn), and the public pages were checked for accessibility.

- **Loading time, measured:** a server that has gone to sleep takes about 6 seconds for its first visitor; awake, a page starts to arrive in 0.35 to 0.8 seconds, of which about 0.25 is the way through Firebase Hosting (0.1 seconds when the server is asked directly). The checks of `apps/web/monitor.sh` open the site every five minutes, which also keeps the server awake. New servers now start with extra processor time (`--cpu-boost`).
- **Schemes on a phone:** every scheme was listed twice, as a card and again as a tile that skipped our own page. The tiles are gone.
- **Donations:** a gift could be recorded with a date in the future, which would put its receipt in the wrong tax year. It is refused now.
- **Hindi home page** no longer says that it is not available in Hindi when only a card on it is in English.
- **Windows contrast themes:** the field in use has a visible outline.
- **Search descriptions:** ten pages shared one description. Each now uses its own approved introduction, in both languages, until staff write another under Search and sharing.
- **Firefox and WebKit:** 272 page checks, nothing broken. The figures on the home page showed stray lines on phones and uneven text on computers, because a rule in the approved design also reached the inner boxes. Corrected.
- **Question box on the home page:** it showed one fixed sample answer to every question. It now opens the search results for what was typed, and so do the examples here and on the Ask page (the CSR example opens Partner with us). Search also understands common Hindi words such as सिलाई and लोन, because schemes are still in English. Written AI answers stay Phase 2.
- **Search order:** results came in alphabetical order, so a widow pension question listed a loan scheme first. The best match now comes first. The Hindi search page no longer says it is not available in Hindi; an English scheme still says so when opened.
- **Known:** with more than one server running, a withdrawn record can still show for up to five minutes on another one. The admin manual says so.
