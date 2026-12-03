# Task 1 · A6 Template coverage audit (2026-12-03)

Source: TDD v2.0 (`TDD.pdf`) Appendix A, "Public page inventory": 29 templates, each under `/en` and
`/hi` (58 routes). Checked against `apps/web/app/` on `dev` at `cddbd09`. Nothing was built for this
audit.

Design status is copied from the Appendix. "Approved design" rows must match the mockup
(`tanmaysaachi-full-site-mockup.html`); the rest are TDD additions that need a design approved first.

| # | Route | Template | Design status (Appendix A) | Built? | Where / note |
|---|---|---|---|---|---|
| 1 | `/` | Home | Approved design | Built | `app/[locale]/(public)/page.tsx` |
| 2 | `/work` | Our work | Approved design | Built | `work/page.tsx` |
| 3 | `/work/[slug]` | Pillar detail | Approved design | Built | `work/[slug]/page.tsx` (one static slug) |
| 4 | `/projects` | Projects index | Approved design | Built | `projects/page.tsx` |
| 5 | `/projects/[slug]` | Project detail + dated objective history | Approved design | Built | `projects/[slug]/page.tsx` (one static slug) |
| 6 | `/schemes` | Schemes index | Approved design | Built | `schemes/page.tsx` |
| 7 | `/schemes/[slug]` | Scheme detail + amount-band table | To be designed and approved | **Not built** | not in the mockup either |
| 8 | `/knowledge` | Knowledge base | Approved design | Built | `knowledge/page.tsx` |
| 9 | `/knowledge/[slug]` | Article + feedback + PDF download | Approved design | Built | `knowledge/[slug]/page.tsx` (one static slug) |
| 10 | `/partner` | Partner | Approved design | Built | `partner/page.tsx` |
| 11 | `/accountability` | Accountability | Approved design | Built | `accountability/page.tsx` |
| 12 | `/about` | About | Approved design | Built | `about/page.tsx` |
| 13 | `/give` | Give | Approved design | Built | `give/page.tsx` |
| 14 | `/contact` | Contact | Approved design | Built | `contact/page.tsx` |
| 15 | `/ask` | Ask (guided entry, Phase 1) | Approved design | Built | `ask/page.tsx` (mockup screen `p-search`) |
| 16 | `/search` | Keyword search results | To be designed and approved | **Not built** | TDD addition |
| 17 | `/gallery` | Gallery | To be designed and approved | **Not built** | TDD addition |
| 18 | `/privacy` | Privacy notice | To be designed and approved | **Not built** | legal; text must come from the client |
| 19 | `/terms` | Terms of use | To be designed and approved | **Not built** | legal |
| 20 | `/donation-policy` | Donation policy | To be designed and approved | **Not built** | legal |
| 21 | `/refund-policy` | Refund and cancellation | To be designed and approved | **Not built** | legal |
| 22 | `/grievance` | Grievance redressal | To be designed and approved | **Not built** | legal |
| 23 | `/attributions` | Attributions (generated) | To be designed and approved | **Not built** | generated from media records |
| 24 | `/accessibility` | Accessibility statement | To be designed and approved | **Not built** | support |
| 25 | `/unsubscribe` | Unsubscribe | To be designed and approved | **Not built** | support (alerts) |
| 26 | `/preferences` | Email preference centre | To be designed and approved | **Not built** | support (alerts) |
| 27 | `/donate/thanks` | Donation acknowledgement (payment return) | To be designed and approved | **Not built** | needs the hosted payment flow |
| 28 | not-found | 404 | To be designed and approved | Built (sample) | `(public)/not-found.tsx` + `[...rest]` catch-all, in the site shell; design not yet approved |
| 29 | error | 500 | To be designed and approved | **Not built** | no `error.tsx` / `global-error.tsx`; Next.js default shows |

## Count

- **Built: 15 of 29** (all 14 "Approved design" rows + the 404 as an unapproved sample).
- **Not built: 14** (scheme detail, search, gallery, 7 legal pages, accessibility, unsubscribe,
  preferences, donation return, 500).
- Of the 14 not built, **none** is an "Approved design" row; all need a design approved first.

Note: the Appendix's closing sentence says "fifteen pages present in the Approved Design", but its
table marks 14 rows "Approved design" and the mockup has 14 screens. Scheme detail (#7) is the
difference; its row says "to be designed", and it is not in the mockup. Treat it as a TDD addition.

## Recommendation

Do not add these to Part A. Part A is the foundation of the 14 approved pages, and none of the gaps
is an approved design. Open a new task ("supporting templates") with three groups, in this order:

1. **Can start once a design is approved, no client content needed:** 500 error page (pair with the
   404 so both are approved together), `/search`, `/schemes/[slug]` (data already exists: `schemes_public`,
   `scheme_tranches_public`), `/accessibility`, `/attributions`.
2. **Need client-supplied text (no invented legal wording, ground rule 4):** `/privacy`, `/terms`,
   `/donation-policy`, `/refund-policy`, `/grievance`. Build one shared legal-page template; the
   content comes from the client.
3. **Tied to integrations not live yet:** `/donate/thanks` (payment gateway), `/unsubscribe` and
   `/preferences` (alerts / Brevo), `/gallery` (media library publishing).

Decision needed from the user: Part A, or a new task (recommended).
