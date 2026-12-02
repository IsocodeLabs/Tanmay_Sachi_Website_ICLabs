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
