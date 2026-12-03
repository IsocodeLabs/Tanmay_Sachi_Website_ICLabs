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
