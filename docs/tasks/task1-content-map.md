# Task 1 A2: content map (step 1)

Where each piece of content on the 14 public pages comes from once pages read the database. Built from the `{/* cms: ... */}` comments in `apps/web/app/[locale]/(public)/` and the views in `supabase/migrations/0007_public_access.sql` and `0008_admin_support.sql`. The function column names the reader in `apps/web/lib/content/` (all read `*_public` views only).

Legend: **static** = page copy that stays in code (design copy, not CMS content); **placeholder** = keeps the mockup's `.ph` / "Illustrative" treatment (A2 rule: never fabricate); **form** = visitor write, wired in A3; **GAP** = no home in the schema (see Findings).

## 1. Home (`page.tsx`)

| Content | Source | Function |
|---|---|---|
| Hero heading, lede, three buttons | static | |
| Hero photograph (`home.hero_image`) | GAP 1 | |
| Ask preview: illustrative scheme/guide answers | placeholder ("Illustrative response") | |
| Ask preview: "Our programme" card (`project.pillar = skills`, by district) | `projects_public` by `pillar_slug`; district filter is GAP 3 | `getProjects(locale, pillarSlug)` |
| Trust strip: legal form | `organisation_record_public.legal_form` | `getOrganisation` |
| Trust strip: CIN (`org.cin`), 12AB · 80G (only if granted), CSR-1 | `credentials_public` keys `cin`, `12ab`, `80g`, `csr1` | `getCredentials` |
| "What changed this week": sources, last sync, "N reviewed · M awaiting review" (`feed.review_queue`) | GAP 2 | |
| Scheme cards: name, status, summary, amount bands, source, verified date, stale flag | `schemes_public` + `scheme_tranches_public` (+ `scheme_translations_public` for hi) | `getSchemes` |
| "Details" link per scheme | no public scheme detail page yet (GAP 8) | `getSchemeBySlug` ready |
| "Potential is everywhere" copy | static | |
| "Where we work" photograph (`home.why_image`) | GAP 1 | |
| Four pillars: name, spine, summary, status | `pillars_public` | `getPillars` |
| Four metrics (`metric.verified=false`): Women supported, People trained, Districts, Projects completed | `metrics_public`; "—" when no verified row; keys not yet named (GAP 9) | `getMetrics(locale, keys)` |
| Method (Listen, Design, Deliver, Measure, Improve) | static | |
| Featured project: name, status, district, participants, started | `projects_public` (`is_featured`, `status`, `location`); participants and start date GAP 3 | `getProjects` |
| Featured project: raised / required (`computed`) | required = sum of `project_cost_lines_public`; raised GAP 4 | `getProjectBySlug` |
| Featured project: "What your contribution funds" | `giving_tiers_public` | `getGivingTiers(locale, projectId)` |
| Knowledge: three articles (kind, title, read time, language line) | `articles_public`; "Hindi and English" = a hi row exists | `getArticles` |
| Three ways in (CSR, government, contribute) | static | |
| "Trust is something you should be able to check" tiles | static (links to Accountability) | |

## 2. Our work (`work/page.tsx`)

| Content | Source | Function |
|---|---|---|
| Heading, lede | static | |
| Pillars: name, spine, summary, status | `pillars_public` | `getPillars` |
| Pillars: "Measured by: ..." line | no column; GAP 5 (or carry in `summary`/`body`) | |
| Measurement-is-the-programme copy | static | |
| Technology photograph (`work.tech_image`) | GAP 1 | |
| Method steps | static | |

## 3. Pillar detail (`work/[slug]/page.tsx`)

| Content | Source | Function |
|---|---|---|
| Breadcrumb, title, status, spine lede | `pillars_public` (`title`, `status`, `spine`) | `getPillarBySlug` |
| "What we actually do / measure / don't claim" | `pillars_public.body` (`{text}`) | `getPillarBySlug` |
| Pillar photograph (`pillar.image`) | GAP 1 | |
| Related schemes (Mudra, PMEGP, CGTMSE, PM Vishwakarma) | GAP 6 (no pillar ↔ scheme link) | |
| Projects in this pillar (`project.pillar = women`) | `projects_public.pillar_slug` | `getProjects(locale, slug)` |

## 4. Projects (`projects/page.tsx`)

| Content | Source | Function |
|---|---|---|
| Heading, lede | static | |
| Card: name (`project.name`), "District, state", impact line, status | `projects_public` (`title`, `location`, `summary`, `status`) | `getProjects` |
| Card: "₹—— raised of ₹—— required" | required derivable from cost lines; raised GAP 4 | |
| Completed card: outcomes against objectives | GAP 7 | |

## 5. Project detail (`projects/[slug]/page.tsx`)

| Content | Source | Function |
|---|---|---|
| Name, status, impact line | `projects_public` | `getProjectBySlug` |
| Facts: state, district | `projects_public.location` is one free text (`{text}`); split is GAP 3 | |
| Facts: community, participants, started, delivery partner | GAP 3 | |
| The problem (`project.problem_statement`), What we will do | `projects_public.body` (one `{text}`; no separate fields) | `getProjectBySlug` |
| Objectives (`🔒 locked_at_publish`) and dated additions | `project_objectives_public`, `project_objective_additions_public` | `getProjectBySlug` (`objectives`, `additions`) |
| What we will measure | GAP 5 | |
| Funding: raised, gap | GAP 4 | |
| Funding: required, cost lines and total | `project_cost_lines_public` (`unit_cost_paise × quantity`) | `getProjectBySlug` (`cost_lines`) |
| Giving tiers (`giving_tiers ← cost_breakdown`), "adjusted" label | `giving_tiers_public` (`is_adjusted`, `adjustment_reason`) | `getProjectBySlug` (`giving_tiers`) |
| What we don't know yet | `projects_public.unknowns` | `getProjectBySlug` |
| Fund / CSR buttons | static links | |

## 6. Schemes (`schemes/page.tsx`)

| Content | Source | Function |
|---|---|---|
| Heading, lede | static | |
| Sync bar: sources, last sync, "N entries live · M awaiting review" (`feed.review_queue`) | live count = number of `schemes_public` rows; the rest GAP 2 | `getSchemes` |
| Scheme entries: name, status, summary, bands, how-to-apply paragraph, source + verified date, official link | `schemes_public` (+ `fields` / translation `body` for the second paragraph), `scheme_tranches_public` | `getSchemes` |
| 90-day stale banner | `schemes_public.is_stale` (server-rendered, no dismiss) | `getSchemes` |
| Attribution ("via myScheme") | `attributions_public` | `getSchemeBySlug` |
| Compact list (icons) | same rows as above | `getSchemes` |
| "Automatic where it's safe" pipeline copy and five steps | static | |
| Alerts sign-up | form (`alert_subscriptions`, A3) | |

## 7. Knowledge base (`knowledge/page.tsx`)

| Content | Source | Function |
|---|---|---|
| Heading, lede, search | static (search is not in scope of A2) | |
| Article cards: kind, title, summary, read time, updated date, language line | `articles_public` (`kind`, `title`, `summary`, `read_minutes`, `published_at`) | `getArticles` |
| Card topic tag ("Credit and finance", "Digital skills", ...) | GAP 10 | |
| Card kinds "Method note", "Data note" | GAP 11 (`kind` allows guide / research / field_note only) | |
| Card side note ("With sources", "From the field", "Small sample") | GAP 10 | |
| "Nothing here answers your question?" | static | |

## 8. Article (`knowledge/[slug]/page.tsx`)

| Content | Source | Function |
|---|---|---|
| Kind, title, summary, read time | `articles_public` | `getArticleBySlug` |
| "Updated 14 August 2026" | `published_at` only; no updated date in the view (GAP 10) | |
| Topic tag | GAP 10 | |
| "Available in हिंदी" | a published hi row exists (`fellBack` false on /hi) | `getArticleBySlug` |
| Download as PDF | Built 2026-12-21 (browser print) | |
| Body sections | `articles_public.body` (`{text}`) | `getArticleBySlug` |
| On this page | `articles_public.toc` (shape not settled, GAP 12) | |
| Sources and further reading | `articles_public.sources` (shape not settled, GAP 12) | |
| Related schemes | GAP 6 | |
| Disclaimer | static | |
| Was this useful? | form (`article_feedback`, A3) | |

## 9. Partner (`partner/page.tsx`)

| Content | Source | Function |
|---|---|---|
| Heading, lede, CSR eligibility copy | static | |
| 12A (`credential[12ab].status`), 80G, CSR-1 | `credentials_public` | `getCredentials` |
| Track record "year — of 3" | GAP 13 | |
| Corporate services list, partnership models, volunteer roles | static | |
| Institutional facts: legal status | `organisation_record_public.legal_form` | `getOrganisation` |
| CIN | `credentials_public` key `cin` | `getCredentials` |
| NGO Darpan ID | GAP 14 | |
| States of operation | GAP 13 | |
| Districts | `metrics_public` (districts key) | `getMetrics` |
| Named contact | `organisation_record_public.contacts` | `getOrganisation` |
| One-page organisational profile (PDF) | `documents_public` (kind `other`) | `getDocuments` |
| Enquiry buttons | static links to Contact (form A3) | |

## 10. Accountability (`accountability/page.tsx`)

| Content | Source | Function |
|---|---|---|
| Registered name, legal form, registered office | `organisation_record_public` | `getOrganisation` |
| CIN (`org.cin`), PAN, 12AB (only if granted), 80G, CSR-1, FCRA | `credentials_public` (every key returned; missing = not held) | `getCredentials` |
| NGO Darpan ID | GAP 14 | |
| Board: photo (`person.photo`), name, designation, credential line, declared interests | `team_members_public` | `getTeam` |
| Annual report (`report[annual]`), audited statements | `documents_public` kinds `annual_report`, `audited_accounts` | `getDocuments` |
| Project utilisation statements, income tax filings | `documents_public` kind `other` (no specific kind, GAP 15) | `getDocuments` |
| Policies (safeguarding, POSH, finance, conflict of interest, whistleblower, privacy) | `documents_public` kind `policy` | `getDocuments` |
| Unproven claims (`unproven[]`): claim, what would settle it | `unproven_claims_public` (`claim`, `why`) | `getUnproven` |
| Unproven claims: when we expect to have it | GAP 16 | |

## 11. About (`about/page.tsx`)

| Content | Source | Function |
|---|---|---|
| Name-origin heading and line (cms: confirm origin) | `pages_public` key `about` (`title`) once confirmed | `getPage("about")` |
| Story (`about.story`) | `pages_public` key `about` (`body`) | `getPage("about")` |
| Founding photograph (`about.image`) | GAP 1 | |
| Values | `values_public` | `getValues` |
| Team portraits, names, roles | `team_members_public` | `getTeam` |

## 12. Give (`give/page.tsx`)

| Content | Source | Function |
|---|---|---|
| Heading, lede | static | |
| Where should it go? (projects) | `projects_public` | `getProjects` |
| How much? (amount chips) | `giving_tiers_public` (`amount_paise`, "adjusted" when `is_adjusted`) | `getGivingTiers` |
| How often?, your details, payment | form (`donation_intents`, A3) | |
| Registered name, legal form | `organisation_record_public` | `getOrganisation` |
| CIN, PAN | `credentials_public` | `getCredentials` |
| 80G status (`credential[80g].public_note`) | `credentials_public` key `80g` | `getCredentials` |
| FCRA | `credentials_public` key `fcra` | `getCredentials` |
| Tax deduction note | static | |
| Refund policy, privacy notice | `documents_public` kind `policy` | `getDocuments` |

## 13. Contact (`contact/page.tsx`)

| Content | Source | Function |
|---|---|---|
| Heading, lede, form | static + form (`leads`, already wired) | |
| Direct contacts: partnerships, programmes | `organisation_record_public.contacts` (`role`, `name`, `email`, `phone`); designation GAP 17 | `getOrganisation` |
| Grievance redressal | `team_members_public.is_grievance_officer` + contacts | `getTeam`, `getOrganisation` |
| Registered office | `organisation_record_public.registered_address` | `getOrganisation` |

## 14. Ask (`ask/page.tsx`)

| Content | Source | Function |
|---|---|---|
| Heading, lede, input | static | |
| People near you are asking: questions | `curated_questions_public` | `getCuratedQuestions` |
| Per-question line ("3 schemes · 1 guide", "Updated 28 August") | GAP 18 | |
| Callback | form (A3) | |

## Views not read by a page function

- `media_public`: published images exist, but nothing public says which image fills which page slot (GAP 1). Document files arrive through their own view's join; a team photo's path does too, and `getTeam` reads its sizes from `media_public`.
- `redirects_public`, `seo_fields_public`: routing and metadata, not page content; for the middleware / `generateMetadata` wiring.

## Findings: content with no home in the schema

1. **Page-slot images** (home hero, home "where we work", work technology, pillar, about): `media.art_direction` names the slot, but neither it nor `media_usages` is in a public view.
2. **Scheme sync status** (sources list, last sync time, awaiting-review count): lives in `source_runs` / `change_signals`, staff-only.
3. **Project facts**: only one free-text `location`; no state/district split, community, participant count, start date or delivery partner. The home "by district" match needs a district field.
4. **Raised figure**: `project_raised_paise` is granted to `authenticated` only (0009); visitors cannot read raised or gap.
5. **"Measured by" / "What we will measure"** lists for pillars and projects: no column or table.
6. **Related schemes** on pillar and article pages: no pillar ↔ scheme or article ↔ scheme link.
7. **Completed-project outcomes**: `projects.outcomes`, `utilisation`, `shortfall_note` (0008) are not in `projects_public`.
8. **Scheme detail page**: cards link to "Details" but no public route exists; `getSchemeBySlug` is ready for it.
9. **Metric keys**: no agreed keys. Proposed: `women_supported`, `people_trained`, `districts`, `projects_completed`.
10. **Article metadata**: topic tag, side note, updated date (only `published_at` is exposed), PDF download.
11. **Article kinds** "Method note" and "Data note" are not in the `kind` check (guide, research, field_note).
12. **Article `toc` and `sources`**: exposed but no editor writes them, so their shape is undecided (read as `unknown`).
13. **Track record ("year — of 3") and states of operation** on Partner.
14. **NGO Darpan ID**: not a `credential_key` and not on `organisation_record`.
15. **Document kinds** for project utilisation statements and income tax filings (only `other` fits).
16. **Unproven claims "when we expect to have it"**: the view has `claim` and `why` only.
17. **Contact designation**: `contacts` items are `{role, name, email, phone}`.
18. **Curated question answer summary** (counts of schemes/guides, updated date): no link from a question to its answers.

Also noted (not gaps): `giving_tiers_public.adjustment_reason` and `projects.location` are single-language text; `team_members.credential_line` / `declared_interests` have no editor yet and are read as `{en, hi}` like `role`.
