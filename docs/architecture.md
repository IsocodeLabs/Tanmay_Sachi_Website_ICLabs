# Architecture

How the platform fits together, as built on 22 December 2026. Written from the code; when the two
disagree, the code is right and this page needs an edit. "Not running yet" at the end lists what the
code has but no environment uses.

## The parts

| Part | Where | What it does |
|---|---|---|
| Website and admin | `apps/web` (Next.js 15, one Cloud Run service per environment) | Public pages at `/en/…` and `/hi/…`, staff admin at `/admin`, five API routes: Razorpay webhook, WhatsApp webhook, one-click unsubscribe, page refresh for the worker, `/api/health` for the uptime check |
| Worker | `apps/worker` (plain Node, its own container, made to run as a Cloud Run job) | Reads government scheme sources, queues changes for review, finds schemes due for re-checking, sends scheme alerts, scans for broken links, records missed Razorpay refunds, deletes personal details whose time is over, looks up keyword positions in Google |
| Database, sign-in, files | Supabase: Postgres, Auth, Storage | Holds all content, visitor forms, donations and images, and enforces who may see or change what |

The website and the worker share no code, except that `messaging.ts` is copied in both and a test compares the two. They meet in the database, and the worker also calls one
website route, `/api/revalidate`, to refresh pages.
The schema is `supabase/migrations` (forward-only, numbered); the rules that must not break have SQL
tests in `supabase/tests`, run in CI.

## How data moves

**Reading a public page.** `lib/content` reads the `*_public` database views with the public key and
caches each read, except search, for up to five minutes. A view lists only published rows and only the columns a
visitor may see. Publishing in the admin refreshes the pages it affects. Pages under
`/en` and `/hi` tell Firebase Hosting not to keep them (`next.config.ts`), so none outlives a deployment. An edit shows
at once on the server that took it, and within five minutes on any other running at that moment. Where the database has
nothing to show, pages fall back to the approved launch text or an honest empty state.
Not everywhere yet: several pages show the design's sample figures and names until something real is published, and a few
samples stay after that. [launch.md](launch.md), part 8, lists them.

**A visitor form** (contact, callback, donation intent, newsletter, article feedback). A server action
drops spam (hidden field, minimum fill time), validates with Zod, applies a per-visitor hourly limit,
and inserts with the public key. The database accepts
the insert only with the website's secret header, so posting straight to the database fails.
Visitors can add rows and never read them back, and nobody can write through the public views (migration 0034). Staff get an email holding the enquiry's topic and an
admin link, not the person's details. A callback is an enquiry (`leads`) with a preferred time.
An administrator chooses who receives each enquiry type (`enquiry_routes`, migration 0043). A database trigger makes that person
the new row's owner, and the website, with its secret header, asks the database for their address. With nobody active chosen
the row has no owner and the email goes to `STAFF_NOTIFY_EMAIL`, as it does when that lookup fails or the email to the chosen person is refused. The enquiry is saved either way.

**How the hourly limit knows a visitor** (`clientIp` in `apps/web/lib/forms/guard.ts`). Firebase Hosting writes the
visitor's address into `X-Forwarded-For` and Cloud Run adds Hosting's own after it, so the code takes the second
from last. IPv6 addresses count by network (the first four groups), because one device can use many. The database
gets only a hash made with the website's secret, never the address.
**Putting another proxy or load balancer in front changes the position: change `clientIp` with it.**

**A donation.** The Give form saves an intent. With the Razorpay keys set, the server creates an order (or a
subscription for monthly gifts) and the browser opens Razorpay Checkout. Without them the visitor goes to the hosted
page in `RAZORPAY_PAGE_URL`, or, with that unset too, is told online giving is not open yet. Card and bank details never
reach this system. Razorpay calls the webhook; a database function checks the signature, ignores
repeats, writes one donation per payment and records refunds. An administrator can also record a gift by hand.
An administrator issues each receipt; the database numbers them without gaps, and the donor gets a link to theirs.
Donor PAN is not collected, and migration 0034 removed the unused columns for it.

**An image.** Uploads are re-encoded to WebP, which drops location data, and stored in a private
bucket. Copies reach the public bucket only when a consent is on file; the storage policy checks that
too. Withdrawing consent unpublishes the image and deletes the public copies.
A published image with an art-direction note for a slot fills that slot on the site; the newest one wins.

**An alert.** A database trigger records an event when a published women-only or women-priority scheme opens, changes
or shuts. The worker's `alerts` command adds schemes about to close, matches events to confirmed subscribers and sends
each message at most once. Rules and limits: `apps/worker/README.md`.
Meta reports what became of each WhatsApp message to `/api/whatsapp/webhook`. A database function checks the signature
and marks the `outbox` row `delivered` or `failed`, never back again. The same call brings people's replies: a message
that is only STOP, UNSUBSCRIBE or बंद करें ends that number's WhatsApp and SMS alerts, as the stop link does. Every
other reply is dropped unread, and no message text is stored.

**Deleting old details.** The worker's `retention` command calls one database function, `run_retention` (migration 0042), which
decides what is due and deletes it in one transaction. Volunteer applications not marked as placed go after a year, as the
privacy policy says. For every other kind the Foundation sets a number of days in Settings, kept in `site_settings`; without
one, nothing of that kind is deleted. Triggers refuse to delete gifts, receipts, payment events and the details of someone
who paid, whoever asks. With the `retention_job` switch off the command only counts.

## Scheme engine

1. The worker runs each enabled source through its adapter: `pib` (an RSS feed), `ncw`,
   `wcd`, `nbcfdc` and `mudra` (web pages); `myscheme` and `nitiwep` wait for permission. It obeys `robots.txt`, spaces its requests and has a request budget per run.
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
- **Staff** sign in with a password and an authenticator code. Accounts are by invitation. Invitation and
  reset emails open `/admin/email-link`: the token is after the `#`, so it reaches no server log, and is used
  only when the person presses Continue. A new password never skips the authenticator code. The admin
  runs as the signed-in person, not with a privileged key. `app.staff_role()` returns a role only for
  an active staff member in a two-step session, and row-level security on every table uses it.
- **Two roles.** Editors work on content and enquiries. Administrators also handle donations,
  receipts, subscribers, users, settings, redirects, message templates, scheme sources, the organisation record,
  tier adjustments, consent withdrawal and deleting enquiries. Pages check the role
  (`requireStaff`), and the database checks it again.
- **The service-role key** bypasses row-level security. Only the worker uses it.
- A few database functions run with raised rights for one narrow job each: confirming or ending a
  subscription, the rate limit, an enquiry's owner and notice address, the Razorpay and WhatsApp webhooks, a donation's status, opening a receipt by its link.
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
| DataForSEO | Weekly keyword positions in Google, when switched on; on the Foundation's own account | The keywords staff list; no visitor data |
| WhatsApp (Meta Cloud API), an SMS provider (not chosen) | Scheme alerts to phones, when connected; from Meta, delivery reports and STOP replies | The phone number and the approved message |
| Vertex AI (Gemini) | Draft scheme summaries; alt-text suggestions | Public scheme text; images with consent on file, when a staff member asks |
| Government sources | Scheme data | Read-only requests |

Calls to Google APIs use the service account's short-lived token from the Cloud Run metadata server.
No Google key is stored.

## Not running yet

- The worker has no Cloud Run job or schedule, so ingestion, alerts, page refresh, link scans, keyword ranks and the deletion of old details run only by hand.
- Keyword ranks are written but have no DataForSEO account.
- PIB, NCW, WCD, NBCFDC and MUDRA have been read live by hand. myScheme and NITI WEP wait for written permission.
- WhatsApp and SMS alerts are written but have no provider account, so no WhatsApp delivery report or STOP reply arrives yet.
  SMS has neither: that needs a provider first.
- The `search_indexing` switch can be changed in Settings but no code acts on it. Indexing is controlled by `ROBOTS_MODE`.
- The `retention_job` switch is off, and the Foundation has set no period yet.
- Purging images from a CDN is not set up; the admin says so when consent is withdrawn.
