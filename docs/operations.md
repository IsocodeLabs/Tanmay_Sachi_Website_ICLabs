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
  explicit go-ahead (see `branches.md`). The first launch has its own list, in order: [launch.md](launch.md). In short:
  1. Apply any new migrations to the live database first ([below](#apply-database-migrations)). For the first launch,
     follow [the one-step upgrade](#bring-a-database-up-to-date-in-one-step), which says where the deploy comes in.
  2. Write `build.env` in the repository root with `NEXT_PUBLIC_SITE_URL=https://tanmaysaachi.org`: the site
     address is fixed at build time, and without this file pages say `localhost`. Add
     `NEXT_PUBLIC_GA4_MEASUREMENT_ID=G-H6X4MYKQBC` on its own line (the Foundation's web stream, made on
     2026-12-21; public, it is in every page). `ROBOTS_MODE=index` is set on the service itself, and
     `NEXT_PUBLIC_SITE_URL` there as well: the site map, `robots.txt` and the links in emails read it from the service.
     **At the first launch** leave the analytics line out and set `ROBOTS_MODE=noindex` until [launch.md](launch.md) says otherwise.
     Make the file in Cloud Shell or Git Bash, in an up-to-date copy of the live branch, not with `>` in PowerShell, whose
     file the build cannot read (the pages then say `localhost`):
     `printf '%s\n' NEXT_PUBLIC_SITE_URL=https://tanmaysaachi.org > build.env`
  3. `gcloud run deploy tanmaysaachi-web --source . --cpu-boost --region asia-south1 --project tanmaysaachi-web`
  4. Delete `build.env`. Open `/en`, `/hi`, `/admin` and `/robots.txt`.
  5. Once, on the live Supabase project: Authentication → Sign In / Providers → turn off **Allow new users to sign up**.
     Off on non-production since 2026-12-21. Staff accounts are made in the dashboard: by invitation once the
     [emails](#invitation-and-password-emails) are set up, with a password until then.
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
   | Pages show old content or "Something went wrong", admin sign-in fails | The database | Supabase dashboard: is the project paused or unhealthy? Then https://status.supabase.com |
   | Pages are fine, forms fail | `FORM_SECRET` does not match the database | [Rotate a secret](#rotate-a-secret) |
   | One page fails | That page's content or code | The logs, below |

2. **Read the logs:**
   `gcloud run services logs read <svc> --region asia-south1 --project tanmaysaachi-web --limit 100`
3. **Afterwards** write down the time, the cause and the fix, and tell the Foundation what visitors saw.

Who is called, and who answers out of hours, is for the Foundation and the development team to agree.

### Be told by email

Project owner, Cloud Shell, once per environment, with the address that should get the emails:
`rm -rf ~/site && git clone --depth 1 -b main https://github.com/acrosstekdevelopment/Tanmay_Sachi_Web_Platform.git ~/site && bash ~/site/apps/web/monitor.sh prod <email address>`.
It ends with `MONITOR_DONE`. Google then sends an email when:

- `/en`, `/hi`, `/en/schemes` or `/api/health` cannot be opened from at least two regions (looked at every 5 minutes).
  `/api/health` answers 503 when the website cannot reach the database, which the pages may hide by showing their last good version;
- more than 5 answers in 10 minutes are errors (5xx);
- one answer in 20 takes over 5 seconds, for 15 minutes;
- a scheduled job (worker or nightly copy) fails.

The limits are ours: change them in the console, Monitoring → Alerting. **Check that an email really arrives:** once
the worker's job exists, run it with a source that does not, which reads nothing and must fail:
`gcloud run jobs execute tanmaysaachi-worker-prod --region asia-south1 --args no-such-source --wait`.
A job that never starts sends nothing; nor does a source that fails on its own (see **Scheme sources** in the admin).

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
A version from before `0018` opens on a newer database, but its forms fail (see `0018` below).

## Apply database migrations

Migrations are in `supabase/migrations`, `0001` to `0045`. There is no `0027` or `0035`. Rules: `supabase/README.md`.

1. Run `npm run db:test`: it applies every migration to a throwaway database, runs the SQL tests, and rehearses the
   upgrade below on a database at `0007` that already holds made-up rows.
2. Take a backup of the target project: step 2 of the one-step upgrade below says how.
3. Apply to the **non-production** project first, check dev and test.
4. Apply to **live** only on explicit approval, and before the code that needs them is deployed.

For more than one new migration use the [one-step upgrade](#bring-a-database-up-to-date-in-one-step). For one, either
paste the file into the Supabase dashboard's SQL editor, or
with the Supabase CLI: `supabase link --project-ref <ref>` then `supabase db push`. Use one way per project: the
CLI does not know about files pasted by hand.

`0045` changes no row: it adds the "What we will do" text of a project and the document kind for the organisation's profile.
The site works before and after it; until it is applied the admin cannot save either of the two.

`0044` changes no row: it adds the keyword ranks, their switch (off) and the rule on their monthly limit. Without it the admin's
**Keyword ranks** page says that it is missing, and the `ranks` command asks for nothing.

`0043` changes no row: it adds who receives each enquiry type. The code may run before it: until then every notice goes to
`STAFF_NOTIFY_EMAIL` and that part of the admin's Settings page says it could not load.

`0042` changes no row: it adds the data-keeping job and the enquiry status **Placed as volunteer** (saving that status is refused
until it runs). From then on nobody can delete a gift, a payment event or a Form 10BD filing, not even in the SQL editor.

`0041` changes no row: it adds what WhatsApp delivery reports and STOP replies need. Nothing uses it until
[WhatsApp replies](#whatsapp-delivery-reports-and-stop-replies) are set up.

`0040` changes no row. It stops with an error if a figure or a scheme attribution has a source link that does not start
with `http://` or `https://`; correct that link and run it again. Apply it before the code that needs it, or deleting the
details of a gift whose payment failed is refused.

`0039` copies the organisation record's receipt details onto every receipt issued so far, and from then on onto each new
one. Check that record first. Apply it before the code that needs it, or the admin's receipt page fails.

`0038` changes no row: it adds the daily refund check and leaves what the payment webhook does unchanged.

`0037` changes no row: it gives the background service (every table, view and function in `public`) and staff (every
base table) the rights Supabase's old defaults gave, and sets the new defaults so later objects get nothing until their
migration grants it. Apply it in the same go as the migrations before it, or staff and the background service may be
refused on the newer tables until it runs. Before applying, note which defaults the project has: run
`select defaclrole::regrole, defaclnamespace::regnamespace, defaclobjtype, defaclacl from pg_default_acl;` in the SQL
editor and check whether the `postgres` rows for `public` still grant `authenticated` and `service_role` on tables (`r`)
and functions (`f`). Old defaults: `arwdDxtm` at `r`, and a row `f`. New defaults: only `Dxtm` at `r`, and no row `f`. The upgrade works
with both; the note is for finding a fault later.

`0036` replaces the table `media_usages`, which nothing filled, and stops with an error if it holds anything.

`0034` drops the unused PAN columns and stops with an error if they hold anything. If it stops, find out where
the data came from before going on.

`0018` makes the database accept a visitor's form only from code that sends `FORM_SECRET`. Live still runs older code:
from this migration until the new code is deployed, its Contact form answers with an error. Do both in one sitting.

### Bring a database up to date in one step

The live database holds `0001` to `0007` only. This applies everything after that in one go: all of it or nothing.
Do it only on the Foundation's explicit go-ahead. Rehearsed on a throwaway database only, never yet on a real one.

**Before the day**

1. Update your copy of the branch that will go live, run `npm ci`, then `npm run db:test`. Every line
   under a `==` heading must say `ok`; `FAIL` or an error means stop.
2. In the live project, check the dashboard says it is running, not paused, and that **Storage** opens.
3. Decide who the first administrator is, and make the website's `FORM_SECRET` for live: [Make a secret](#make-a-secret).
4. On a free plan, make the backup files of step 2 below once as a trial: Supabase's tool needs Docker on your computer and the database password.

**On the day, at a quiet hour.** From step 4 until the new website is deployed (step 9), the Contact form of the old
website is refused, so keep that gap short.

1. **Check the project.** The name at the top of the dashboard must be the live project. SQL cannot tell which project
   it runs on.
2. **Take a backup** and check it is there: Database → Backups on a paid plan. A free plan has none: make the roles,
   schema and data files as Supabase describes
   (https://supabase.com/docs/guides/platform/migrating-within-supabase/backup-restore) and open them to see that they
   are not empty. They hold personal data: keep them outside the repository's folder (a deploy uploads what is in it), where only the people
   who need them can reach them. The [nightly copy](#nightly-copy) cannot serve here: it fails on a database before `0008`.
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
7. **Let the website's forms in.** Put the SHA-256 of the live `FORM_SECRET` into `app.form_secrets`: the last command of
   [Make a secret](#make-a-secret) shows it, and `insert into app.form_secrets (secret_hash) values ('<hash>');` in the SQL editor saves it.
   Without it, or with the hash of another value, every form is refused.
8. **Add the first administrator.** Only the first needs SQL: the admin's Users page adds the rest. Make their account
   in Authentication → Users **with a password**, not by invitation: the invitation email needs the new website. Then run
   this with their address and name. It must report one row. They sign in after step 9 and change the password.

   ```sql
   insert into public.admin_users (id, email, display_name, role)
   select id, lower(email), '<their name>', 'administrator' from auth.users where lower(email) = lower('<their address>')
   returning display_name, role;
   ```

   Then load the Foundation's content with the content file, which is kept outside this repository. Its first lines
   say what it needs. Every row of its check must say **PASS**.
9. **Deploy the website:** first its settings, `FORM_SECRET` among them ([launch.md](launch.md#5-settings-and-secrets), part 5), then
   "How deploys happen", above. Load the content before that: pages already built keep the old text for a while.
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

**Check now, not on the day:** daily backups exist only on Supabase's paid plans. On the free plan there is only the
[nightly copy](#nightly-copy), once it is set up, and what you save yourself. Who pays for the live project's plan is for the Foundation to decide.

1. Tell staff to stop working in the admin. The site is without its database during the restore.
2. Take a fresh backup, then restore in the dashboard: Database → Backups. Everything entered after the chosen
   time is lost.
3. Apply any migration newer than the backup.
4. If `FORM_SECRET`, the Razorpay webhook secret or the WhatsApp app secret changed since the backup, add the new row again
   ([Rotate a secret](#rotate-a-secret)).
5. Delete again anyone who asked to be deleted after the backup was taken.
6. Compare donations and receipts with Razorpay and the bank, and enter what is missing.
7. Check the site, a visitor form and the admin sign-in.

**Files are not in the backup.** Images, PDFs and signatures live in Supabase Storage. A restore does not bring back
a deleted file. The Foundation should keep its originals.

### Nightly copy

A copy outside Supabase, in the Foundation's own Google Cloud storage: every night at 01:00, two files, deleted after
30 days (and gone for good 7 days later). It holds everything people sent us, so only the project owner should be able to open the bucket, and someone
deleted on request stays in the copies until those days have passed.

**Set up** (project owner, Cloud Shell, once per environment; it asks for the connection string and takes the first copy):
`rm -rf ~/site && git clone --depth 1 -b main https://github.com/acrosstekdevelopment/Tanmay_Sachi_Web_Platform.git ~/site && bash ~/site/apps/worker/backup.sh prod`.
It ends with `BACKUP_DONE`; anything else means there is no copy. It asks for the connection string only once. If the password in it was wrong, the
first copy fails: `gcloud secrets delete supabase-db-url-prod --project tanmaysaachi-web`, then run it again.

**Take one now:** `gcloud run jobs execute tanmaysaachi-backup-prod --region asia-south1 --wait`

**Check once a month** that last night's files are there: `gcloud storage ls -l gs://tanmaysaachi-web-backup-prod`.
A night that fails is emailed once [the alerts](#be-told-by-email) are set up. If the database password changes, add the new connection string as a new version
of the secret `supabase-db-url-prod`, then take a copy.

**Restore into a new, empty Supabase project** (for one that is lost; to undo a mistake on a working project use Supabase's own
backups, or copy single rows from here by hand). In Cloud Shell, with `$URL` the new project's Session pooler string:

1. Download both files: `gcloud storage cp "gs://tanmaysaachi-web-backup-prod/<date>-*.dump" .`
2. Staff sign-ins first: `docker run --rm -v "$PWD:/d" postgres:17-alpine pg_restore -d "$URL" /d/<date>-accounts.dump`
3. Then the site, same command with `<date>-site.dump`. One error, `schema "public" already exists`, is normal.
4. In the SQL editor run `0012_storage.sql` and `0020_document_files_storage.sql` from `supabase/migrations`. Without them
   staff cannot upload or see files: their rules are not in the copy.
5. Upload the pictures and PDFs again, give the site and the worker the new project's address and keys, delete the downloaded files, and go on
   with step 5 of the list above.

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
| `WHATSAPP_WEBHOOK_VERIFY_TOKEN` | web | Set a new value, then type the same one into Meta's dashboard, which checks it at once |
| WhatsApp app secret | the database and Meta, not a variable | See below |
| `UNSUBSCRIBE_SECRET` | web and worker | **Only if it has leaked.** Every stop and preferences link already sent stops working, and alerts to people who signed up before are refused. Plan with the development team |

**`FORM_SECRET`**, without a gap for visitors:

1. Make a new value and get its SHA-256 as hex: [Make a secret](#make-a-secret) on live, `printf %s '<value>' | sha256sum` elsewhere. Not `echo`, which
   adds a line break. The database takes small letters only.
2. At once, in the SQL editor: `insert into app.form_secrets (secret_hash) values ('<new hash>');` Old and new both work now.
3. Set `FORM_SECRET` on the service, and send a test message from the Contact page.
4. `delete from app.form_secrets where secret_hash = '<old hash>';`

**Razorpay webhook secret:**

1. In the SQL editor: `insert into app.razorpay_webhook_secrets (secret) values ('<new secret>');`
2. Change it in the Razorpay dashboard. The webhook address is `<site>/api/razorpay/webhook`.
3. After the next event is accepted, delete the old row.

**WhatsApp app secret** (the App Secret of the Foundation's Meta app, which signs every call to the website):

1. Reset it in Meta's App Dashboard, under **App settings**, **Basic**.
2. At once, in the SQL editor: `insert into app.whatsapp_webhook_secrets (secret) values ('<new secret>');` Calls refused
   in between are sent again by Meta.
3. After the next delivery report shows in `outbox`, delete the old row.

There are no Google keys to rotate: deploys use Workload Identity Federation, and the services use their own
short-lived tokens.

### Make a secret

For `FORM_SECRET`, `REVALIDATE_SECRET` and `UNSUBSCRIBE_SECRET`. In Cloud Shell, as the project owner; here for `FORM_SECRET` on live
(`NAME=revalidate-secret-prod` and `NAME=unsubscribe-secret-prod` for the other two, the names the worker looks for). The value is never shown, and has no
line break at its end, which would make it a different secret:

```sh
P=tanmaysaachi-web; NAME=form-secret-prod
openssl rand -hex 32 | tr -d '\n' | gcloud secrets create $NAME --data-file=- --project $P
gcloud secrets add-iam-policy-binding $NAME --project $P --role roles/secretmanager.secretAccessor \
  --member "serviceAccount:$(gcloud run services describe tanmaysaachi-web --region asia-south1 --project $P --format='value(spec.template.spec.serviceAccountName)')"
gcloud secrets versions access latest --secret $NAME --project $P | sha256sum | cut -d' ' -f1
```

The last line prints the SHA-256, which only `FORM_SECRET` needs, in the database. Then point the service to the secret:
`gcloud run services update tanmaysaachi-web --update-secrets FORM_SECRET=form-secret-prod:latest --region asia-south1 --project tanmaysaachi-web`.
If Google answers that the name "has already been set with a different type", the service still holds a plain value: run it
once with `--remove-env-vars FORM_SECRET` in place of the `--update-secrets` part, then again as it stands.

To change a secret kept this way, replace `create` with `versions add` in the second line, and run the command that points the service to it again: a running
service reads a secret only when it starts, so check that a new revision appeared.

## Background worker (`apps/worker`)

Reads scheme sources, finds schemes due for checking, sends alerts, scans links, records Razorpay refunds the website
missed, deletes personal details whose time is over, looks up keyword positions in Google and refreshes pages. What each command does, its variables and the set-up commands are in `apps/worker/README.md`.

**Not set up yet:** no Cloud Run job and no Cloud Scheduler entry exist. Until then it runs only by hand.

| Command | Planned time (India) | Needs |
|---|---|---|
| `npm run worker:once` (all sources) | daily 02:00 | `live_ingestion` on, a source switched on |
| `npm run worker:once -- pib` | every hour | the same |
| `npm run worker:once -- stale` | daily 06:00 | `SCHEME_REVIEWER_EMAIL` and the mail variables for its email |
| `npm run worker:once -- alerts` | hourly, 08:30 to 20:30 | `outbound_alerts` on, `SITE_URL`, `UNSUBSCRIBE_SECRET`, a channel |
| `npm run worker:once -- links` | Sunday 04:00 | `SITE_URL` of a site with `ROBOTS_MODE=index`, so not dev or test |
| `npm run worker:once -- refunds` | daily 05:00 | `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`; the mail variables for its email |
| `npm run worker:once -- retention` | daily 03:00 | `retention_job` on to delete; with it off it only counts |
| `npm run worker:once -- ranks` | Monday 03:00 | `rank_tracking` on and a monthly limit set, `DATAFORSEO_LOGIN`, `DATAFORSEO_PASSWORD`, `SITE_URL`. **Costs money** |

Every run needs `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY`, and ends by refreshing the pages waiting in
`cache_refresh_queue`, which needs `SITE_URL` and `REVALIDATE_SECRET`. Without those two the pages wait.

**If a run fails** it exits with an error. Once mail is set up, `SCHEME_REVIEWER_EMAIL` gets an email
after every failed alerts or refunds run. For ingest it gets one email when a source stops working and one when it works again;
until the second one arrives, the source is still down. The public pages keep their last checked content. Look in the
admin under **Scheme sources**, then in the `job_runs` table. Run the command again: repeats do not create duplicates. An alert that was being sent when a run
broke is not sent again, on purpose. Once the job exists, a re-run is `gcloud run jobs execute <job> --region asia-south1`.

**Before turning `retention_job` on:** what it deletes comes back only from a backup.

1. The Foundation types its periods in the admin under **Settings**, **How long details are kept**. An empty box keeps those details.
2. Staff open the volunteer applications and set **Placed as volunteer** for everyone who joined. The rest go one year after they arrived.
3. Run the command with the switch off and read what it would delete:
   `select started_at, status, detail from job_runs where job = 'retention' order by started_at desc limit 1;`
4. If the numbers look right, turn the switch on. Keep it off on dev and test.

A failed run deletes nothing. It shows in Cloud Run and in `job_runs`, and is emailed once [the alerts](#be-told-by-email) are set up.

**Before turning `outbound_alerts` on:** real people receive these messages. Check the subscriber list, and that this is
the environment you mean.

## WhatsApp delivery reports and STOP replies

**Not set up yet:** it needs the Foundation's verified WhatsApp Business account. Until then the address answers 404.
Set it up before `outbound_alerts` is turned on with WhatsApp, or a STOP reply goes unread. On the environment that sends alerts:

1. Apply migration `0041`.
2. In the SQL editor: `insert into app.whatsapp_webhook_secrets (secret) values ('<App Secret>');` The App Secret is in Meta's
   App Dashboard under **App settings**, **Basic**.
3. Set `WHATSAPP_WEBHOOK_VERIFY_TOKEN` on the service to a long random string.
4. In the App Dashboard, WhatsApp, Configuration: callback URL `<site>/api/whatsapp/webhook`, the same string as the verify
   token, then subscribe to the **messages** field. Nothing else is read.
5. Sign up with your own phone, confirm, and answer STOP. In the admin, **Subscribers** then shows **Confirmed: No**.

**Messages that did not arrive** are in the `outbox` table, the same place as messages the provider refused. The admin has no
screen for them. In the SQL editor:
`select created_at, channel, last_error from public.outbox where status = 'failed' order by created_at desc limit 50;`
`WhatsApp error 131026` is Meta's code; look it up in Meta's list of WhatsApp error codes. `accepted` means Meta took the
message and has not said more. A failed message is not sent again.

If the logs show `whatsapp webhook failed`, the database refused a call. Meta repeats it for up to seven days. An answer of
401 means the App Secret in the database is not the app's.

## Keyword ranks (DataForSEO)

Optional, and paid by the Foundation from its own account. Turning it off changes nothing else on the site. To start:

1. The Foundation opens an account at DataForSEO and adds money to it. Its dashboard, **API Access**, shows the API login and password.
2. Save the two in Secret Manager as `dataforseo-login-<environment>` and `dataforseo-password-<environment>`, then run
   `setup.sh` again and create the `ranks` schedule (`apps/worker/README.md`). Do this for live only: on test the site's own
   address is not in Google.
3. In the admin, an administrator sets the **Monthly limit** under **Keyword ranks**, then turns on `rank_tracking` in **Settings**.

To stop: turn off the switch. No further lookup is paid for from that moment, also in the middle of a run.
How the limit is kept, and what a failed run costs, is in `apps/worker/README.md`.

## Invitation and password emails

Supabase sends two emails to staff: the invitation and the reset link. Until the steps below are done, their links do not
reach the page where a password is chosen. Project owner, Supabase dashboard, once per project (non-production first,
then live, each **after** the website version with `/admin/email-link` is running there):

1. **Authentication → URL Configuration → Site URL:** `https://test.tanmaysaachi.org` for non-production,
   `https://tanmaysaachi.org` for live, without a slash at the end. Dev and test share one project, so both get links to the test
   site; the new password works on both. No redirect URL is needed.
2. **Authentication → Emails → SMTP Settings:** turn on custom SMTP with the Foundation's mail provider. Without it Supabase
   writes only to members of the Supabase organisation, a few emails an hour, and a free project made since June 2026 cannot change the
   templates. Turn off link tracking at the provider: it rewrites the links and they stop working.
3. **Authentication → Emails → Templates → Invite user.** Subject `Your Tanmaysaachi admin account`. Replace the whole body with:

   ```html
   <h2>Your Tanmaysaachi admin account</h2>
   <p>An account was made for you to work on the Tanmaysaachi website. Choose a password to start:</p>
   <p><a href="{{ .SiteURL }}/admin/email-link#token_hash={{ .TokenHash }}&type=invite">Choose a password</a></p>
   <p>The link works once, for one hour. If it has expired, ask for a new one on the page it opens.</p>
   ```

4. **Reset password** (same screen). Subject `Choose a new password`. Replace the whole body with:

   ```html
   <h2>Choose a new password</h2>
   <p>Someone asked for a new password for your Tanmaysaachi admin account. If it was you, choose one here:</p>
   <p><a href="{{ .SiteURL }}/admin/email-link#token_hash={{ .TokenHash }}&type=recovery">Choose a new password</a></p>
   <p>The link works once, for one hour. If you did not ask for this, ignore this email: your password stays the same.</p>
   ```

   Keep the `#` in both links: what follows it is never sent to a server, so the token stays out of the logs. Do not use
   `{{ .ConfirmationURL }}`: mail scanners that open links would use it up.
5. **Authentication → Sign In / Providers → Email:** set **Minimum password length** to 12, the rule shown next to the field
   (`MIN_PASSWORD_LENGTH` in `apps/web/lib/admin/password.ts`; change both together). Leave **Email OTP expiration** at 3600 seconds, the
   hour the emails promise. Leave **Secure password change** and **Require current password when updating** off: the page asks for the
   authenticator code instead, and with either on a signed-in change can be refused.
6. **Authentication → Emails → Security notifications:** turn on **Password changed**, so that the person hears of a change they did not make.
7. **Check it:** on the sign-in page select **Forgotten your password?** with your own address, open the link, choose a password
   and sign in with it and your code. Then invite a second address of yours and follow that link too.

If no email comes, look in the website's log for `password reset email failed` with Supabase's reason, and in Supabase under
Logs → Auth. The page itself never says so, because that would show which addresses have accounts. The page takes 5 requests an hour from one
connection and sends 3 an hour to one address.

**A lost phone:** in Authentication → Users open the person, remove their authenticator (MFA factor), and make sure it is really them
asking. They set up a new one at the next sign-in.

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
| Supabase plan | Monthly, on a paid plan | No daily backups by Supabase (the [nightly copy](#nightly-copy) goes on); a free project can be paused when unused |
| Postmark | Once in use | No emails |
| Razorpay, WhatsApp and SMS accounts | Once in use | No online gifts; no phone alerts |
| DataForSEO balance | Once in use | No new keyword positions; nothing else changes |
| 80G registration | Its end date is in the **Organisation record** | Receipts print an ended registration. The Foundation's accountant renews it |

HTTPS certificates for the domains are renewed by Firebase Hosting without any action.

## Not set up yet

- The worker's job and schedule (above), and the [nightly copy](#nightly-copy).
- The [invitation and password emails](#invitation-and-password-emails) in Supabase.
- The [email alerts](#be-told-by-email): the script is ready, the project owner has to run it.
- Mail, Razorpay, WhatsApp, SMS, Google figures and Vertex AI: whether each has its variables shows in the admin,
  **Settings**, **Integrations**.
- Live still deploys from `main`, not `prod`. When it moves is for the Foundation and the development team to decide.
