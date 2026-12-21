# TASK 2 lists: inputs, gaps, templates, decisions, letters

Companion to `task2.md`. Status as of 2026-12-03 (`origin/dev` `39b8094`). Update the status columns as things land.

---

## A. What the Foundation must supply (`Tanmaysaachi_Content_Request.docx`, 94 items)

| Docx § | Topic | Unblocks |
|---|---|---|
| 1 | Organisation record: legal name, registration type/number/date, registered + correspondence address, phone, email, founding year, mission/vision text | WP6, WP7 legal pages, WP3 receipts |
| 2 | Registrations and credentials: 12A/12AB, 80G (number + validity), CSR-1, FCRA (if any), NGO Darpan ID, trust PAN, audit reports | WP3, WP6 (GAP 14), Accountability page |
| 3 | People: trustees/team names, roles, photos, credential lines, declared interests, contacts with designation | About page, WP6 (GAP 17) |
| 4 | Pillars: names, summaries, "measured by" lists, photos, related schemes | Work pages, WP6 (GAP 5, 6) |
| 5 | Projects: name, state/district, community, participants, start date, delivery partner, cost lines, objectives, outcomes, utilisation | Projects pages, WP6 (GAP 3, 7) |
| 6 | Impact figures with evidence (women supported, people trained, districts, projects completed) | Home metrics, WP6 (GAP 9) |
| 7 | Partner page: track record, states of operation, partnership contacts | WP6 (GAP 13) |
| 8 | Accountability documents: audited accounts, ITR, utilisation statements, policies, unproven-claims dates | Accountability page, WP6 (GAP 15, 16) |
| 9 | Knowledge/Ask: articles, topics, curated questions and answers, sources | Knowledge, Ask, WP6 (GAP 10-12, 18) |
| 10 | Photos and brand: page-slot images with consent, logo files, attribution/licence | WP6 (GAP 1), Attributions page |
| 11 | Donations and 80G: Razorpay account, receipt format, signatory, giving tiers wording, refund/donation policy text | WP2, WP3, WP7 |
| 12 | Accounts and access: GCP project/billing, Supabase plan upgrade, domain/DNS, mail provider, GA4 property, Razorpay, Vertex | WP4, WP5, WP9, WP11 |
| 13 | Hindi: translator, approval of terms (incl. `HINDI_TERMS_FOR_FOUNDATION_REVIEW` in `apps/worker/src/classify.ts`), AI Hindi yes/no | WP8, WP5.7 |
| 14 | Scheme sources and decisions: which sources, women-only vs women-priority rule, reviewer name, alert wanted? | WP1, WP5 |

Rule: until an item arrives, the page shows the mockup placeholder; nothing is invented.

---

## B. The 18 content gaps (no home in the schema) — from `docs/tasks/task1-content-map.md`

| # | Gap | Proposed fix | Status |
|---|---|---|---|
| 1 | Page-slot images (home hero, "where we work", work tech, pillar, about) | Public view `media_slots_public` exposing `art_direction` slot → published media with consent | **done (0017)**; one image for all pillar pages |
| 2 | Scheme sync status on Home/Schemes (sources, last sync, awaiting review) | Security-definer function returning only counts + last success time | open (index shows "N entries live" only) |
| 3 | Project facts: state, district, community, participants, start date, delivery partner | Columns on `projects` + `projects_public` | **done (0016, #43)** |
| 4 | Raised figure visible to visitors | Grant `project_raised_paise` (aggregate only) to `anon` or add to `projects_public` | **done (0016, #43)** |
| 5 | "Measured by" / "What we will measure" | `jsonb` `{en,hi}[]` on pillars and projects | **done (0016, #43)** |
| 6 | Related schemes on pillar and article pages | Link tables `pillar_schemes`, `article_schemes` | **done (0017)**; pillar admin field waits for the pillar editor |
| 7 | Completed-project outcomes, utilisation, shortfall note | Add to `projects_public` | **done (0016, #43)** |
| 8 | Scheme detail page | Built (PR #32), design approval pending | **done (code)** |
| 9 | Metric keys | Agree `women_supported`, `people_trained`, `districts`, `projects_completed` | open (needs OK) |
| 10 | Article topic tag, side note, updated date, PDF download | Columns + `updated_at` in view; PDF = print stylesheet or stored file | **done (0016, #43)**, except the PDF download: **not built** |
| 11 | Article kinds "Method note", "Data note" | Extend `kind` check | **done (0016, #43)** |
| 12 | Article `toc` / `sources` shape | Decide shape, add admin editor | open |
| 13 | Partner track record, states of operation | Columns on `organisation_record` | **done (0016, #43)** |
| 14 | NGO Darpan ID | New `credential_key` value | **done (0016, #43)** |
| 15 | Document kinds: utilisation statement, income tax filing | Extend `documents.kind` | **done (0016, #43)** |
| 16 | Unproven claims "when we expect to have it" | Add `expected_by` | **done (0016, #43)** |
| 17 | Contact designation | Add `designation` to contacts items | **done (0016, #43)** |
| 18 | Curated question answer summary (counts, updated date) | Link question → schemes/articles, compute in view | open |

Also noted: `giving_tiers_public.adjustment_reason` and `projects.location` are single-language; `team_members.credential_line` / `declared_interests` have no editor.

---

## C. Templates not built (TDD v2.0 Appendix A) — all need design approval first

| # | Route | Notes |
|---|---|---|
| 16 | `/search` | Keyword search results |
| 17 | `/gallery` | From published media with consent |
| 18 | `/privacy` | Legal text from the Foundation |
| 19 | `/terms` | Legal |
| 20 | `/donation-policy` | Legal |
| 21 | `/refund-policy` | Legal, needed by Razorpay |
| 22 | `/grievance` | Legal, DPDP grievance officer |
| 24 | `/accessibility` | Statement after the WCAG audit |
| 25 | `/unsubscribe` | WP4 |
| 26 | `/preferences` | WP4 |
| 27 | `/donate/thanks` | WP2 |
| 29 | 500 error | Built (#41), design not approved |

Built but design **not approved**: #7 `/schemes/[slug]`, #23 `/attributions`, #28 404.

---

## D. Open decisions (record each answer in the progress log)

| # | Decision | Default if nobody answers |
|---|---|---|
| 1 | Public schemes list = women_only + women_priority only? (WP1) | Yes |
| 2 | Review-queue threshold: score ≥ 2? (WP1) | 2 |
| 3 | Schemes filter chips: wire or remove? | Wire to existing columns |
| 4 | Razorpay Checkout (Orders API) vs hosted Payment Page | Checkout |
| 5 | Where the payment webhook runs (security-definer function vs worker service) | Worker service |
| 6 | AI-drafted Hindi scheme summaries allowed? | No |
| 7 | Mail provider | Ask; no default |
| 8 | Enquiry delete = administrators only (built that way) — confirm | Keep |
| 9 | Contact designation column (GAP 17) | Add it |
| 10 | `ROBOTS_MODE=index` only on prod | Yes |
| 11 | "Partly" feedback stored as not-helpful + comment `partly` — OK, or a 3-value column? | Keep |
| 12 | Supporting templates (§C) as their own task or part of this one | Part of WP7 |
| 13 | Supabase plan upgrade and who pays | Ask the Foundation |

---

## E. Letters / requests to send (drafts not yet written; ask the user before sending anything)

1. **myScheme data access**: to Digital India Corporation (MeitY), via API Setu (apisetu.gov.in) partner request or a direct data-sharing request: purpose (non-profit, women-focused scheme discovery), fields needed, refresh frequency, attribution/licence terms, rate limits. Fallback: periodic export file the Foundation imports.
2. **NITI Aayog Women Entrepreneurship Platform**: request a data endpoint or permission to list WEP schemes with attribution.
3. **PIB**: confirm the official RSS feed URL and the Hindi/English language parameter; confirm reuse terms.
4. **Vertex AI**: GCP project with billing, region (asia-south1), model allow-list.

---

## F. Remaining-work checklist (one line each, mirrors `task2.md`)

- [x] WP1 Women-first scheme listing, queue threshold, prefilled label, chips (#42)
- [ ] WP2 Razorpay one-time + monthly (UPI Autopay), webhook, thanks page
- [ ] WP3 Receipts, 80G, 10BD export, 10BE certificates, KMS-encrypted PAN
- [ ] WP4 Mail provider + all outbound mail (confirm, unsubscribe, receipts, alerts, failures, reminders)
- [ ] WP5 Scheme engine live: adapters/import, failure + day-75 email, cache drain, Vertex, Scheduler
- [ ] WP6 18 content gaps: schema for 3, 4, 5, 7, 10, 11, 13-17 done (#43, 0016); open: 1, 2, 6, 9, 12, 18, editors for pillars/documents/unproven claims, real content
- [ ] WP7 12 templates + 500, design approvals incl. scheme detail, attributions, 404
- [ ] WP8 Hindi
- [ ] WP9 GA4 behind consent
- [ ] WP10 iOS 14 drawer fix done (#41); close open decisions
- [ ] WP11 dev → test, live migrations 0008+, GCP provisioning, domain — explicit OK only
- [ ] WP12 Real devices, WCAG 2.1 AA audit, security pass, load check
- [ ] WP13 Operations runbook done (#41, `docs/operations.md`); admin manual, account handover open
- [x] WP14 Shared non-production Supabase `tanmaysaachi-nonprod` (Mumbai) for dev + test: migrations 0001–0015 + seed, all 7 DB tests pass, staff admin created, contact and give forms verified saving (2026-12-05). Live untouched.
- [x] Fixes from manual testing: admin sign-in frozen at build (#36), Give monthly total, public security headers (#38); promoted to test (#37, #39)
- [x] dev/test environments on Cloud Run + dev/test.tanmaysaachi.org + auto-deploy on push (2026-12-04, PR #35)
