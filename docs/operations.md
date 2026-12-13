# Operations runbook

What to do when something has to change or break on a running environment. Names only: never paste
keys, passwords or connection strings into this file, a commit, a ticket or a chat.

## Environments

| Branch | Cloud Run service | Address | Database |
|---|---|---|---|
| `dev` | `tanmaysaachi-web-dev` | https://dev.tanmaysaachi.org | non-production Supabase project (shared with test) |
| `test` | `tanmaysaachi-web-test` | https://test.tanmaysaachi.org | non-production Supabase project (shared with dev) |
| `main` (live; `prod` later) | `tanmaysaachi-web` | https://tanmaysaachi.org | live Supabase project, its own |

All three run in Google Cloud project `tanmaysaachi-web`, region `asia-south1` (Mumbai). The
domains point at the services through Firebase Hosting rewrites (that configuration is not in this
repository). Variable names are in `environments.md`; values live only on each Cloud Run service.

## How deploys happen

- **dev and test:** merging a pull request into `dev` or `test` runs `.github/workflows/deploy.yml`.
  It signs in to Google Cloud through Workload Identity Federation (no stored keys), runs
  `gcloud run deploy tanmaysaachi-web-<branch> --source .` and then a smoke test on `/en`.
  Environment variables stay as already set on the service.
- **Live (`main`):** never deployed by the workflow. Deployed by hand, and only on the Foundation's
  explicit go-ahead (see `branches.md`). Before `gcloud run deploy --source .`, write `build.env` in the
  repository root with `NEXT_PUBLIC_SITE_URL=https://tanmaysaachi.org` and `ROBOTS_MODE=index`, and delete
  it afterwards. Prerendered pages keep the values they were built with; without it they say `localhost`
  and stay hidden from search engines.
- CI (`.github/workflows/ci.yml`) must be green before any merge.

## Roll back a bad deploy

Every deploy creates a new Cloud Run revision; the old ones stay. Find the last good one and send
all traffic to it:

```
gcloud run revisions list --service <svc> --region asia-south1 --project tanmaysaachi-web
gcloud run services update-traffic <svc> --to-revisions=<rev>=100 --region asia-south1 --project tanmaysaachi-web
```

`<svc>` is one of the three service names above. Then revert the change on the branch, so the next
deploy does not bring it back. A later deploy sends traffic to the new revision again.

## Apply database migrations

Migrations are in `supabase/migrations`, forward-only (`supabase/README.md`).

1. Take a backup of the target project first (Supabase dashboard, Database → Backups).
2. Apply to the **non-production** project first, check dev and test.
3. Apply to **live** only on explicit approval.

Either paste each new migration file, in number order, into the Supabase dashboard's SQL editor, or
with the Supabase CLI: `supabase link --project-ref <ref>` then `supabase db push`.

## Google Analytics and Search Console figures

`/admin/analytics` reads both as the website's own service account, through the Cloud Run metadata
server. There is no key or OAuth client to create. **Not yet tried on a real service.** Once per environment:

1. Turn on the APIs: `gcloud services enable analyticsdata.googleapis.com searchconsole.googleapis.com --project tanmaysaachi-web`
2. Find the service account's email:
   `gcloud run services describe <svc> --region asia-south1 --project tanmaysaachi-web --format='value(spec.template.spec.serviceAccountName)'`
3. Google Analytics: Admin → Property access management → add that email as **Viewer**.
4. Search Console: Settings → Users and permissions → Add user → that email, **Restricted**. Only an owner of the property sees this page.
5. Set `GA4_PROPERTY_ID` (the number, not the `G-…` ID) and `SEARCH_CONSOLE_SITE` (`sc-domain:<domain>` for a
   domain property, or the exact `https://…/` address) on the service.

Google IAM roles are not needed: access comes from steps 3 and 4. The website asks for the two read-only scopes
(`analytics.readonly`, `webmasters.readonly`), which the metadata server issues on Cloud Run through `?scopes=`.
Figures are kept for an hour. If Google refuses, the page shows the reason and the rest still works.

## Alt text suggestions (Vertex AI)

Set `VERTEX_PROJECT`, `VERTEX_LOCATION` and `VERTEX_MODEL` on the service, turn on `aiplatform.googleapis.com` in
that project, and give the website's service account `roles/aiplatform.user` there. Unset any of the three to turn
the button off. Only images with consent on file are sent.

## Rotate the Supabase anon (publishable) key

1. Create the new key in the Supabase dashboard (Project settings → API).
2. Set it on each service that uses that project:
   `gcloud run services update <svc> --update-env-vars NEXT_PUBLIC_SUPABASE_ANON_KEY=<new key> --region asia-south1 --project tanmaysaachi-web`
   (type the value in your terminal; never into a file in this repository).
3. Check the site loads and a visitor form submits, then revoke the old key in Supabase.

Dev and test share one project, so rotate both services together.

## Restore from a backup

In the Supabase dashboard, Database → Backups, following Supabase's own documentation
(https://supabase.com/docs/guides/platform/backups). A restore overwrites the project's current
data: take a fresh backup first, and on live only with explicit approval.

## Background worker (`apps/worker`)

What exists: the code, its container (`apps/worker/Dockerfile`) and `npm run worker:once`
(optional arguments: adapter keys such as `pib`, `stale` for the staleness sweep, or `links` for the
broken-link scan). It needs `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY`; a failed run exits non-zero.
Details in `apps/worker/README.md`.

Every run ends by asking the website to refresh the pages waiting in `cache_refresh_queue`. That needs
`SITE_URL` and `REVALIDATE_SECRET` on the worker and the same `REVALIDATE_SECRET` on the web service;
without them the rows wait. To change the secret, set the new value on both, then run the worker once.

A failed source run and the day-75 list are emailed to `SCHEME_REVIEWER_EMAIL` once
`POSTMARK_SERVER_TOKEN` and `MAIL_FROM` are set. Source health is in the admin under **Scheme sources**,
broken links under **Broken links**.

- Cloud Run job for the worker: **not set up yet**.
- Cloud Scheduler (nightly ingestion, hourly PIB, daily staleness, weekly `links`): **not set up yet**.
- Failure alert email: the code is there; the mail variables are **not set yet**.

Until then the worker only runs by hand, against a local or non-production project, as described in
`apps/worker/README.md`. Once the job exists, a re-run is `gcloud run jobs execute <job> --region asia-south1`.

## Not set up yet

Worker job and schedule (above), uptime and error alerting (nothing in this repository configures
them), and the `prod` branch (live still deploys from `main`).
