# Architecture

How the platform fits together, as built on 13 December 2026. Written from the code; when the two
disagree, the code is right and this page needs an edit. "Not running yet" at the end lists what the
code has but no environment uses.

## The parts

| Part | Where | What it does |
|---|---|---|
| Website and admin | `apps/web` (Next.js 15, one Cloud Run service per environment) | Public pages at `/en/…` and `/hi/…`, staff admin at `/admin`, three API routes: Razorpay webhook, one-click unsubscribe, page refresh for the worker |
| Worker | `apps/worker` (plain Node, its own container, made to run as a Cloud Run job) | Reads government scheme sources, queues changes for review, finds schemes due for re-checking, sends scheme alerts, scans for broken links |
| Database, sign-in, files | Supabase: Postgres, Auth, Storage | Holds all content, visitor forms, donations and images, and enforces who may see or change what |

The website and the worker share no code. They meet in the database, and the worker also calls one
website route, `/api/revalidate`, to refresh pages.
The schema is `supabase/migrations` (forward-only, numbered); the rules that must not break have SQL
tests in `supabase/tests`, run in CI.

## How data moves

**Reading a public page.** `lib/content` reads the `*_public` database views with the public key and
caches each read, except search, for up to five minutes. A view lists only published rows and only the columns a
visitor may see. Publishing in the admin refreshes the pages it affects. Where the database has
nothing to show, pages fall back to the approved launch text or an honest empty state.

**A visitor form** (contact, callback, donation intent, newsletter, article feedback). A server action
drops spam (hidden field, minimum fill time), validates with Zod, applies a per-visitor hourly limit,
and inserts with the public key. The limit stores a hash, never the address. The database accepts
the insert only with the website's secret header, so posting straight to the database fails.
Visitors can add rows and never read them back. Staff get an email holding the enquiry's topic and an
admin link, not the person's details. A callback is an enquiry (`leads`) with a preferred time.

**A donation.** The Give form saves an intent, then the server creates a Razorpay order (or a
subscription for monthly gifts) and the browser opens Razorpay Checkout. Card and bank details never
reach this system. Razorpay calls the webhook; a database function checks the signature, ignores
repeats and writes one donation per payment. Receipts are numbered without gaps in the database, and
the donor gets a link to theirs. Donor PAN is not collected.

**An image.** Uploads are re-encoded to WebP, which drops location data, and stored in a private
bucket. Copies reach the public bucket only when a consent is on file; the storage policy checks that
too. Withdrawing consent unpublishes the image and deletes the public copies.

## Scheme engine

1. The worker runs each enabled source through its adapter: `myscheme`, `pib` (an RSS feed) or
   `nitiwep`. It obeys `robots.txt`, spaces its requests and has a request budget per run.
2. Each record is put into one common shape and compared with the stored scheme. Differences become
   `change_signals`: new, changed, conflict or disappeared. A record seen before with the same content
   raises nothing.
3. Keyword rules suggest how relevant a scheme is to women. If Vertex AI is configured, Gemini drafts
   an English and a Hindi summary, and a draft holding a figure or date that is not in the source is rejected.
   Both are suggestions shown to the reviewer.
4. A person approves or rejects in `/admin/schemes/review`. Approval applies the change, records the
   verifier and date, keeps a revision and publishes, in one transaction. **The worker never publishes.**
5. Staleness is worked out from the verified date, never stored. At 75 days the sweep emails a
   reminder; at 90 days the public page shows a notice that cannot be dismissed.

The database itself refuses to publish a scheme without a source, a verified date and a verifier, and
refuses text telling a reader they are eligible.

## Sign-in and access

- **Visitors** use the public key. The `anon` role has no right to read any table, only the public
  views, plus insert rights on named columns of the form tables.
- **Staff** sign in with a password and an authenticator code. Accounts are by invitation. The admin
  runs as the signed-in person, not with a privileged key. `app.staff_role()` returns a role only for
  an active staff member in a two-step session, and row-level security on every table uses it.
- **Two roles.** Editors work on content and enquiries. Administrators also handle donations,
  receipts, subscribers, users, settings and consent withdrawal. Pages check the role
  (`requireStaff`), and the database checks it again.
- **The service-role key** bypasses row-level security. Only the worker uses it.
- A few database functions run with raised rights for one narrow job each: confirming or ending a
  subscription, the rate limit, the Razorpay webhook, a donation's status, opening a receipt by its link.
- Admin pages carry a strict content security policy and are never cached or indexed.

## Environments

| Branch | Runs as | Database |
|---|---|---|
| `dev` | Cloud Run service, deployed on merge | Non-production project, shared with `test` |
| `test` | Cloud Run service, deployed on merge | Non-production project, shared with `dev` |
| `main` (later `prod`) | Cloud Run service, deployed by hand | Its own production project |

Services run in Mumbai (`asia-south1`) behind Firebase Hosting, which forwards only the cookie named
`__session`; that is why staff sessions use that name. Settings are environment variables on each
service, never in the repository: see `environments.md`. Deploys, rollback and migrations are in
`operations.md`, branch rules in `branches.md`. Every integration is optional: with its variables
unset the feature is off and the site still works.

## Third parties

| Service | Used for | What it receives |
|---|---|---|
| Supabase | Database, staff sign-in, files | Everything stored |
| Google Cloud Run, Firebase Hosting | Running and serving the site | All web traffic |
| Razorpay | Online donations | Amount, our intent id, and what the donor types into Checkout |
| Postmark | Email | The recipient's address and the message |
| Google Analytics 4 | Page views | Visits, only from people who accept the analytics banner |
| GA4 Data API, Search Console API | Figures in `/admin/analytics` | Read-only requests; no visitor data is sent |
| Vertex AI (Gemini) | Draft scheme summaries; alt-text suggestions | Public scheme text; images with consent on file, when a staff member asks |
| Government sources | Scheme data | Read-only requests |

Calls to Google APIs use the service account's short-lived token from the Cloud Run metadata server.
No Google key is stored.

## Not running yet

- The worker has no Cloud Run job or schedule, so ingestion, alerts, page refresh and link scans run only by hand.
- PIB has been read live by hand. myScheme and NITI WEP wait for written permission.
- WhatsApp and SMS alerts are written but have no provider account, and no delivery reports or STOP replies are read.
- The `search_indexing` and `retention_job` switches can be changed in Settings but
  no code acts on them. Indexing is controlled by `ROBOTS_MODE`.
- Purging images from a CDN is not set up; the admin says so when consent is withdrawn.
