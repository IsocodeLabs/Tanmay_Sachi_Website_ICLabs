# Operations runbook

What to do when something has to change or break on a running environment. Names only: never paste
keys, passwords or connection strings into this file, a commit, a ticket or a chat.

**In a hurry:** [the site is down](#the-site-is-down) · [roll back](#roll-back-a-bad-deploy) ·
[restore the database](#restore-from-a-backup) · [a key has leaked](#rotate-a-secret)

## Environments

| Branch | Cloud Run service | Address | Database |
|---|---|---|---|
| `dev` | `tanmaysaachi-web-dev` | https://dev.tanmaysaachi.org | non-production Supabase project (shared with test) |
| `test` | `tanmaysaachi-web-test` | https://test.tanmaysaachi.org | non-production Supabase project (shared with dev) |
| `main` (live; `prod` later) | `tanmaysaachi-web` | https://tanmaysaachi.org | live Supabase project, its own |

All three run in Google Cloud project `tanmaysaachi-web`, region `asia-south1` (Mumbai). The
domains point at the services through Firebase Hosting rewrites (that configuration is not in this
repository). Variable names are in `environments.md`; values live only on each Cloud Run service.

In the commands below `<svc>` is one of the three service names.

## How deploys happen

- **dev and test:** merging a pull request into `dev` or `test` runs `.github/workflows/deploy.yml`.
  It signs in to Google Cloud through Workload Identity Federation (no stored keys), writes
  `build.env` with the site address, runs `gcloud run deploy tanmaysaachi-web-<branch> --source .` and
  then a smoke test: `/en` answers, and `/en/ask` carries the right address. Environment variables
  stay as already set on the service.
- **Live (`main`):** never deployed by the workflow. Deployed by hand, and only on the Foundation's
  explicit go-ahead (see `branches.md`):
  1. Apply any new migrations to the live database first ([below](#apply-database-migrations)). For the first launch,
     follow [the one-step upgrade](#bring-a-database-up-to-date-in-one-step), which says where the deploy comes in.
  2. Write `build.env` in the repository root with `NEXT_PUBLIC_SITE_URL=https://tanmaysaachi.org`: the site
     address is fixed at build time, and without this file pages say `localhost`. Add
     `NEXT_PUBLIC_GA4_MEASUREMENT_ID=G-H6X4MYKQBC` on its own line (the Foundation's web stream, made on
     2026-12-21; public, it is in every page). `ROBOTS_MODE=index` is set on
     the service itself.
  3. `gcloud run deploy tanmaysaachi-web --source . --region asia-south1 --project tanmaysaachi-web`
  4. Delete `build.env`. Open `/en`, `/hi`, `/admin` and `/robots.txt`.
  5. Once, on the live Supabase project: Authentication → Sign In / Providers → turn off **Allow new users to sign up**.
     Staff are still invited from the dashboard. Off on non-production since 2026-12-21.
- CI (`.github/workflows/ci.yml`) must be green before any merge.

**Values fixed at build time.** Anything the browser itself reads must be in `build.env` when the image is
built. Today that is `NEXT_PUBLIC_GA4_MEASUREMENT_ID` (the analytics banner and page counting), and
`deploy.yml` does not write it yet: setting it only on the service has no effect in the browser.

## The site is down

1. **Which part?** Open the site's address, then the service's own address:
   `gcloud run services describe <svc> --region asia-south1 --project tanmaysaachi-web --format='value(status.url)'`

   | You see | Likely cause | Go to |
   |---|---|---|
   | Service address works, domain does not | DNS, the domain's registration or Firebase Hosting | Check the domain has not expired, then Firebase Hosting |
   | Both fail, right after a deploy | The new revision | [Roll back](#roll-back-a-bad-deploy) |
   | Both fail, no deploy | Google Cloud billing is off, or an outage | [Renewals](#renewals), then https://status.cloud.google.com |
   | Pages open with placeholder text, admin sign-in fails | The database | Supabase dashboard: is the project paused or unhealthy? Then https://status.supabase.com |
   | Pages are fine, forms fail | `FORM_SECRET` does not match the database | [Rotate a secret](#rotate-a-secret) |
   | One page fails | That page's content or code | The logs, below |

2. **Read the logs:**
   `gcloud run services logs read <svc> --region asia-south1 --project tanmaysaachi-web --limit 100`
3. **Afterwards** write down the time, the cause and the fix, and tell the Foundation what visitors saw.

Nothing watches the site yet, so a person has to notice. Who is called, and who answers out of hours, is for
the Foundation and the development team to agree.

## Roll back a bad deploy

Every deploy creates a new Cloud Run revision; the old ones stay. Find the last good one and send
all traffic to it:

```
gcloud run revisions list --service <svc> --region asia-south1 --project tanmaysaachi-web
gcloud run services update-traffic <svc> --to-revisions=<rev>=100 --region asia-south1 --project tanmaysaachi-web
```

Then revert the change on the branch, so the next deploy does not bring it back.

**The service now stays on that revision.** Later deploys and variable changes get no traffic, and the
deploy's smoke test still passes because the old revision answers. Once the fix is deployed, release it:

```
gcloud run services update-traffic <svc> --to-latest --region asia-south1 --project tanmaysaachi-web
```

A rollback changes the code only, never the database. Migrations are forward-only: undo one with a new migration.

## Apply database migrations

Migrations are in `supabase/migrations`, `0001` to `0039`. There is no `0027` or `0035`. Rules: `supabase/README.md`.

1. Run `npm run db:test`: it applies every migration to a throwaway database, runs the SQL tests, and rehearses the
   upgrade below on a database at `0007` that already holds made-up rows.
2. Take a backup of the target project (Supabase dashboard, Database → Backups).
3. Apply to the **non-production** project first, check dev and test.
4. Apply to **live** only on explicit approval, and before the code that needs them is deployed.

For more than one new migration use the [one-step upgrade](#bring-a-database-up-to-date-in-one-step). For one, either
paste the file into the Supabase dashboard's SQL editor, or
with the Supabase CLI: `supabase link --project-ref <ref>` then `supabase db push`. Use one way per project: the
CLI does not know about files pasted by hand.

`0039` copies the organisation record's receipt details onto every receipt issued so far, and from then on onto each new
one. Check that record first. Apply it before the code that needs it, or the admin's receipt page fails.

`0038` changes no row: it adds the daily refund check and leaves what the payment webhook does unchanged.

`0037` changes no row: it gives the background service (every table, view and function in `public`) and staff (every
base table) the rights Supabase's old defaults gave, and sets the new defaults so later objects get nothing until their
migration grants it. Apply it in the same go as the migrations before it, or staff and the background service may be
refused on the newer tables until it runs. Before applying, note which defaults the project has: run
`select defaclrole::regrole, defaclnamespace::regnamespace, defaclobjtype, defaclacl from pg_default_acl;` in the SQL
editor and check whether the `postgres` rows for `public` still grant `authenticated` and `service_role` on tables (`r`)
and functions (`f`).

`0036` replaces the table `media_usages`, which nothing filled, and stops with an error if it holds anything.

`0034` drops the unused PAN columns and stops with an error if they hold anything. If it stops, find out where
the data came from before going on.

### Bring a database up to date in one step

The live database holds `0001` to `0007` only. This applies everything after that in one go: all of it or nothing.
Do it only on the Foundation's explicit go-ahead. Rehearsed on a throwaway database only, never yet on a real one.

**Before the day**

1. Update your copy of the branch that will go live, run `npm ci`, then `npm run db:test`. Every line must say `ok`.
2. In the live project, check the dashboard says it is running, not paused, and that **Storage** opens.
3. Decide who the first administrator is, and have the website's `FORM_SECRET` for live ready.

**On the day, at a quiet hour.** From step 4 until the new website is deployed (step 9), the Contact form of the old
website is refused, so keep that gap short.

1. **Check the project.** The name at the top of the dashboard must be the live project. SQL cannot tell which project
   it runs on.
2. **Take a backup** and check it is there: Database → Backups on a paid plan. A free plan has none: make the roles,
   schema and data files as Supabase describes
   (https://supabase.com/docs/guides/platform/migrating-within-supabase/backup-restore) and open them to see that they
   are not empty. They hold personal data: keep them where only the people who need them can reach them.
3. **Make the file:** `npm run db:upgrade-file -- 0007` writes `supabase/upgrade-from-0007.sql` and lists the
   migrations in it. The last one must be the newest in `supabase/migrations`. The file is not committed: make it
   again whenever a migration is added.
4. **Run it.** Open the file in a code editor, copy all of it into a new query in the SQL editor and run it once. If the
   dashboard warns that the query deletes things or makes tables without row-level security, run it as it is: the
   migrations turn that on themselves, and the check at the end reads it back.
5. **Read the answer.**

   | You see | Do this |
   |---|---|
   | Six rows, all **PASS** | Go on |
   | "This database is not exactly at migration 0007", with a list | Nothing was changed. The list names what is missing or unexpected. Do not edit the file to get past it: send the list to the development team |
   | "Repair these rows first", with a list | Nothing was changed. Each line names the rows and the repair. Repair them, then run the file again |
   | Any other error | Nothing was changed. Keep the message for the development team |
   | A row says **FAIL** | The upgrade is in, but something differs. Do not deploy. Send the row's detail to the development team, and see "The way back" below |
   | No answer, or a time-out | Run the file again. If it went in the first time, it stops with "not exactly at migration 0007" and changes nothing |

6. **Run `supabase/seed.sql`.** It adds what is missing (NGO Darpan as "not held") and changes nothing that is there.
7. **Let the website's forms in.** Put the SHA-256 of the live `FORM_SECRET` into `app.form_secrets`, as in
   [Rotate a secret](#rotate-a-secret). Without it every form is refused.
8. **Add the first administrator.** Only the first needs SQL: the admin's Users page adds the rest. Invite them in
   Authentication → Users, then run this with their address and name. It must report one row. Ask them to leave the
   invitation email alone until step 9 is done: the old website has no staff pages.

   ```sql
   insert into public.admin_users (id, email, display_name, role)
   select id, lower(email), '<their name>', 'administrator' from auth.users where lower(email) = lower('<their address>')
   returning display_name, role;
   ```

   Then load the Foundation's content with the content file, which is kept outside this repository. Its first lines
   say what it needs. Every row of its check must say **PASS**.
9. **Deploy the website** ("How deploys happen", above). Load the content first: pages already built keep the old text
   for a while.
10. **Look at the site:** `/en`, `/hi`, the policies, a test message from Contact, and the admin sign-in with two steps.
    Then add in the admin what SQL cannot: pictures with their consent, and the policy PDFs.
11. **Look for rows that need a person.** The upgrade alters no row, but newer rules read some differently. This lists them:

    ```sql
    select 'Picture: add its consent record, or it cannot be edited or used as a share image' as to_do, m.alt_text ->> 'en' as which
      from public.media m where m.consent_status = 'held'
       and not exists (select 1 from public.media_consents c where c.media_id = m.id and c.withdrawn_at is null)
    union all
    select 'Article: enter its sources again, they are now one list for both languages', a.slug from public.articles a
     where a.sources = '[]' and exists (select 1 from public.article_translations t where t.article_id = a.id and t.sources <> '[]')
    union all
    select 'Document: upload its PDF, a picture no longer counts', d.title ->> 'en' from public.documents d
     where d.media_id is not null and d.file_path is null
    union all
    select 'Gift marked refunded: record the amount, or it still counts as raised', d.id::text from public.donations d
     where d.payment_status = 'refunded' and d.refunded_amount_paise = 0
    union all
    select 'Scheme: reword it, it tells visitors they are eligible and cannot be saved', s.slug from public.schemes s
     where app.has_eligibility_language(s.title || ' ' || coalesce(s.summary, ''));
    ```

    Staff who signed in with a password only are asked to set up two-step sign-in.

**The way back**

- **It stopped with an error:** there is nothing to undo.
- **It went in and something is wrong:** deploy nothing. The old website keeps showing its pages; only its Contact form
  is refused. A small fault is mended with a new migration.
- **It must be undone:** restore the backup from step 2 ([below](#restore-from-a-backup)). Everything entered since is lost.
  The files from a free plan are restored into a new, empty project, whose address and keys the website then needs.

## Restore from a backup

Follow Supabase's documentation (https://supabase.com/docs/guides/platform/backups). On live, only with explicit approval.

**Check now, not on the day:** daily backups exist only on Supabase's paid plans. On the free plan take your own with
`supabase db dump`. Who pays for the live project's plan is for the Foundation to decide.

1. Tell staff to stop working in the admin. The site is without its database during the restore.
2. Take a fresh backup, then restore in the dashboard: Database → Backups. Everything entered after the chosen
   time is lost.
3. Apply any migration newer than the backup.
4. If `FORM_SECRET` or the Razorpay webhook secret changed since the backup, add the new row again
   ([Rotate a secret](#rotate-a-secret)).
5. Delete again anyone who asked to be deleted after the backup was taken.
6. Compare donations and receipts with Razorpay and the bank, and enter what is missing.
7. Check the site, a visitor form and the admin sign-in.

**Files are not in the backup.** Images, PDFs and signatures live in Supabase Storage. A restore does not bring back
a deleted file. The Foundation should keep its originals.

## Rotate a secret

Do this when a key may have been seen by someone else, or when a person with access leaves. Then check the
part that uses it, and only then revoke the old one.

Set a variable on a service (type the value in your own terminal, never into a file here):

`gcloud run services update <svc> --update-env-vars <NAME>=<new value> --region asia-south1 --project tanmaysaachi-web`

Dev and test share one database, so change both together when the secret belongs to the database. "Worker" below
applies once its job exists; its secrets are in Secret Manager (`apps/worker/README.md`).

| Secret | Set it on | How |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | web | Create the new key in Supabase (Settings → API Keys), set it, check the site and a form, revoke the old key |
| `SUPABASE_SERVICE_ROLE_KEY` | worker only | Create it in Supabase, add it as a new version in Secret Manager, run the worker once, revoke the old key |
| `FORM_SECRET` | web, and its SHA-256 in the database | See below |
| Razorpay webhook secret | the database and Razorpay, not a variable | See below |
| `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `NEXT_PUBLIC_RAZORPAY_KEY_ID` | web; the first two also on the worker | Make a new key pair in Razorpay. Change all three together: the third is the same id as the first |
| `REVALIDATE_SECRET` | web and worker | Same new value on both, then run the worker once. Pages waiting to refresh are kept |
| `POSTMARK_SERVER_TOKEN` | web and worker | New server token in Postmark, set on both, then revoke the old one |
| `WHATSAPP_PROVIDER_TOKEN`, `SMS_PROVIDER_TOKEN` | web and worker | From the provider, set on both |
| `UNSUBSCRIBE_SECRET` | web and worker | **Only if it has leaked.** Every stop and preferences link already sent stops working, and alerts to people who signed up before are refused. Plan with the development team |

**`FORM_SECRET`**, without a gap for visitors:

1. Make a long random value. Get its SHA-256 as hex in your terminal.
2. In the SQL editor: `insert into app.form_secrets (secret_hash) values ('<new hash>');` Old and new both work now.
3. Set `FORM_SECRET` on the service, and send a test message from the Contact page.
4. `delete from app.form_secrets where secret_hash = '<old hash>';`

**Razorpay webhook secret:**

1. In the SQL editor: `insert into app.razorpay_webhook_secrets (secret) values ('<new secret>');`
2. Change it in the Razorpay dashboard. The webhook address is `<site>/api/razorpay/webhook`.
3. After the next event is accepted, delete the old row.

There are no Google keys to rotate: deploys use Workload Identity Federation, and the services use their own
short-lived tokens.

## Background worker (`apps/worker`)

Reads scheme sources, finds schemes due for checking, sends alerts, scans links, records Razorpay refunds the website
missed and refreshes pages. What each command does, its variables and the set-up commands are in `apps/worker/README.md`.

**Not set up yet:** no Cloud Run job and no Cloud Scheduler entry exist. Until then it runs only by hand.

| Command | Planned time (India) | Needs |
|---|---|---|
| `npm run worker:once` (all sources) | daily 02:00 | `live_ingestion` on, a source switched on |
| `npm run worker:once -- pib` | every hour | the same |
| `npm run worker:once -- stale` | daily 06:00 | `SCHEME_REVIEWER_EMAIL` and the mail variables for its email |
| `npm run worker:once -- alerts` | hourly, 08:30 to 20:30 | `outbound_alerts` on, `SITE_URL`, `UNSUBSCRIBE_SECRET`, a channel |
| `npm run worker:once -- links` | Sunday 04:00 | `SITE_URL` of a site with `ROBOTS_MODE=index`, so not dev or test |
| `npm run worker:once -- refunds` | daily 05:00 | `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`; the mail variables for its email |

Every run needs `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY`, and ends by refreshing the pages waiting in
`cache_refresh_queue`, which needs `SITE_URL` and `REVALIDATE_SECRET`. Without those two the pages wait.

**If a run fails** it exits with an error. Once mail is set up, `SCHEME_REVIEWER_EMAIL` gets an email
after every failed alerts or refunds run. For ingest it gets one email when a source stops working and one when it works again;
until the second one arrives, the source is still down. The public pages keep their last checked content. Look in the
admin under **Scheme sources**, then in the `job_runs` table. Run the command again: repeats do not create duplicates. An alert that was being sent when a run
broke is not sent again, on purpose. Once the job exists, a re-run is `gcloud run jobs execute <job> --region asia-south1`.

**Before turning `outbound_alerts` on:** real people receive these messages. Check the subscriber list, and that this is
the environment you mean.

## Google Analytics and Search Console figures

`/admin/analytics` reads both as the website's own service account, through the Cloud Run metadata
server. There is no key or OAuth client to create. Works on the test site since 2026-12-21. Once per environment:

1. Turn on the APIs: `gcloud services enable analyticsdata.googleapis.com searchconsole.googleapis.com --project tanmaysaachi-web`
2. Find the service account's email:
   `gcloud run services describe <svc> --region asia-south1 --project tanmaysaachi-web --format='value(spec.template.spec.serviceAccountName)'`
3. Google Analytics: Admin → Property access management → add that email as **Viewer**.
4. Search Console: Settings → Users and permissions → Add user → that email, **Restricted**. Only an owner of the property sees this page.
5. Set `GA4_PROPERTY_ID` (the number, not the `G-…` ID) and `SEARCH_CONSOLE_SITE` (`sc-domain:<domain>` for a
   domain property, or the exact `https://…/` address) on the service.
   The Foundation's: `GA4_PROPERTY_ID=571135059` and `SEARCH_CONSOLE_SITE=sc-domain:tanmaysaachi.org`. All three
   services run as `728575488107-compute@developer.gserviceaccount.com`, which has Viewer and Restricted access
   (granted 2026-12-21), and the two APIs are on.

Google IAM roles are not needed: access comes from steps 3 and 4. The website asks for the two read-only scopes
(`analytics.readonly`, `webmasters.readonly`), which the metadata server issues on Cloud Run through `?scopes=`.
Figures are kept for an hour. If Google refuses, the page shows the reason and the rest still works.

## Alt text suggestions (Vertex AI)

Set `VERTEX_PROJECT`, `VERTEX_LOCATION` and `VERTEX_MODEL` on the service, turn on `aiplatform.googleapis.com` in
that project, and give the website's service account `roles/aiplatform.user` there. Unset any of the three to turn
the button off. Only images with consent on file are sent.

## Renewals

Each of these takes the site, or part of it, down if it lapses. The owner of each account is agreed at handover
by the Foundation and the development team; write the name and date in the Foundation's own records, not here.

| What | When | If it lapses |
|---|---|---|
| **Google Cloud free trial** | Ends around **20 January 2027** | All three sites stop. Google deletes the stopped resources for good after a 30-day grace period. A billing account administrator must activate the paid account **before** that date (Google Cloud console, **Activate**). See https://docs.cloud.google.com/free/docs/free-cloud-features |
| Domain `tanmaysaachi.org` | Yearly; check the date at the registrar | Site and email addresses on the domain stop |
| Supabase plan | Monthly, on a paid plan | No daily backups; a free project can be paused when unused |
| Postmark | Once in use | No emails |
| Razorpay, WhatsApp and SMS accounts | Once in use | No online gifts; no phone alerts |
| 80G registration | Its end date is in the **Organisation record** | Receipts print an ended registration. The Foundation's accountant renews it |

HTTPS certificates for the domains are renewed by Firebase Hosting without any action.

## Not set up yet

- The worker's job and schedule (above).
- Uptime and error alerts: nothing in this repository configures them.
- Mail, Razorpay, WhatsApp, SMS, Google figures and Vertex AI: whether each has its variables shows in the admin,
  **Settings**, **Integrations**.
- Live still deploys from `main`, not `prod`. When it moves is for the Foundation and the development team to decide.
