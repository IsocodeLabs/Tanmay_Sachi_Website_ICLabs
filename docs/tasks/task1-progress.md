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
