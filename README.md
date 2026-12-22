# Tanmay Sachi Web Platform

Web platform for the Tanmaysaachi Mahila Empower Foundation (Agreement AM/TMS/2026/01, Phase 1).
Bilingual public website (English and Hindi), staff admin, government scheme engine, SEO tools,
scheme alerts and donation records, on Next.js 15 + Supabase.

## Layout

One repository, npm workspaces (TDD §4):

```
apps/web          Next.js 15 (App Router, TypeScript strict, Tailwind 3): public site and staff admin
apps/worker       background worker: scheme sources, alerts, link scan, missed refunds, data keeping, page refresh
supabase/         database migrations, seed data and SQL tests
docs/             see Documents below
```

Inside `apps/web`:

```
app/globals.css               Approved Design styles, ported mechanically from the mockup (do not restyle)
app/[locale]/(public)/        public pages, served at /en/... and /hi/...
app/admin/                    staff admin at /admin
i18n/ + middleware.ts         next-intl routing: "/" → "/en", locale-aware Link/router
messages/en.json, hi.json     interface strings; Hindi falls back to English per key (see messages/README.md)
components/ui/                primitives: Button, TextLink, Chip, Badge, Source, Led, Plane, Sheet, Shot
components/shell/             web header, mobile header + drawer, footer, tab bar, language switch
components/{ask,give}/        the few interactive pieces
tests/e2e/                    Playwright: no horizontal scroll, one h1, interactions, bilingual, axe
```

## Languages

English and Hindi are full locales on their own paths (Agreement cl. 3.2). The Foundation approved the
Hindi on 21 December 2026 (`HINDI_APPROVED` in `apps/web/lib/i18n/content.ts`). A record without a published
Hindi version shows its English text. `npm run i18n:check` lists the interface strings still missing in Hindi.
Never machine-translate or invent Hindi copy.

## Commands

Run from the repository root (Node 22.18+, which the worker and the tests need; developed on Node 24):

```bash
npm install
npm run dev          # http://localhost:3000
npm run build
npm run lint
npm run typecheck
npm run test:e2e     # Chromium, WebKit and Firefox; first run: npx playwright install
npm run i18n:check   # Hindi strings still missing (add -- --strict to fail on gaps)
npm run db:test      # every migration and the SQL tests, on a throwaway database
npm run test:unit
npm run test:worker
```

## Documents

| For | Read |
|---|---|
| Foundation staff | `docs/admin-manual.md`, `docs/training.md` |
| Checking the delivery against the agreement | `docs/acceptance-checklist.md` |
| How the system fits together | `docs/architecture.md` |
| Putting the site live, step by step | `docs/launch.md` |
| Deploy, roll back, restore, rotate keys, renewals | `docs/operations.md` |
| Security review and launch checks | `docs/security-review.md` |
| Variables and environments | `docs/environments.md` |
| Branches and the merge gate | `docs/branches.md` |
| Testing on real phones | `docs/device-check.md` |
| Accessibility: what was checked, fixed and is open | `docs/accessibility-audit.md` |
| The worker and the scheme sources | `apps/worker/README.md` |
| The database | `supabase/README.md` |

## Rules that apply to every change

- **The design is fixed.** Pages reproduce `tanmaysaachi-full-site-mockup.html` (the Approved Design)
  exactly. Port markup first, then data, then interactions (BUILD_GUIDE §0). Read grid ratios
  from `app/globals.css`, never eyeball them.
- **Never invent legal or credential values** (CIN, PAN, 12AB, 80G, CSR-1, FCRA, addresses).
  Placeholders stay as honest empty states until the Foundation supplies the record.
- **No horizontal scroll from 360px; WCAG 2.1 AA; Android 7+ and iOS 14+** (see `COMPATIBILITY.md`).
- **Never commit secrets.** `.env*` and service-account files are git-ignored; `.env.example` holds names only.
- Work on feature branches into `dev`; `test` is staging; `prod` releases only on the Foundation's written approval.

## Status

The public site, admin, database and worker code are built. What is written but not connected or running yet is
listed at the end of `docs/architecture.md`; the dated log is `docs/tasks/task1-progress.md`.
