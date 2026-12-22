# Launch list

Everything needed to put the site live, in order. Written on 21 December 2026 from the documents, the code and the
log. The commands themselves stay in [operations.md](operations.md) and [the worker's README](../apps/worker/README.md);
this page says when, who, how to check and how to undo. Names only: never paste a key or a password here.

**Who**

| Word | Meaning |
|---|---|
| Owner | The person who decides for the Foundation |
| Launcher | The developer who carries out the launch |
| Administrator | Foundation staff with the administrator role in the admin |

**[OWNER]** marks a step that starts only after the owner has said yes **in words, for that step**. An earlier yes for
something else does not count. Write each yes, with its date, in the log.

**Where live stands today:** the live site runs an early build from `main` (23 October 2026). The live database has
migrations `0001` to `0007` and no content. **It may hold real enquiries:** the Contact form of the live site saves them.
Never delete those to tidy up. Nothing below has been done on live, unless a line says so.

## What cannot be done yet, and why

| Part | Why | Who can unblock it |
|---|---|---|
| Final legal pages: terms, donation policy, grievance procedure and officer | No text yet. The admin marks the officer "Required before launch (IT Rules 2021)" | Owner |
| Registration numbers, team, reports, projects, articles, figures | Not supplied, or not loaded | Owner, then launcher |
| Approval of our own wording: accessibility statement, analytics question, scheme alerts and newsletter notices | The code marks them as waiting for the Foundation | Owner |
| Email | No email account and no records for the sending domain | Owner |
| Online gifts | No activated payment gateway account. Never tried with a real one | Owner |
| WhatsApp and SMS alerts | No accounts, no approved wordings, no SMS provider | Owner |
| Reading myScheme and NITI Aayog automatically | No written permission | Owner asks the two bodies |
| Drafted summaries and alt text | Google's language model is not set up | Owner, then launcher |
| Final delivery under the agreement | Not built: keyword rank tracking (3.5). Not held: three training sessions (3.9). See [acceptance-checklist.md](acceptance-checklist.md) | Both sides |

The site can open without email, online gifts, alerts and the language model. Those parts then say so, or stay hidden.
It should not open without the legal pages, real content and step 8.7.

## 1. Decisions first

| Step | Who | How to check it | How to undo it |
|---|---|---|---|
| 1.1 **[OWNER]** Written go-ahead for the launch, with a date and a quiet hour. A page opened while the new version takes over may need a reload. After final delivery, using the site in live operation counts as acceptance (agreement, clause 9.8), so agree in writing first what is still open | Owner | It is in the log | Say no before part 4 |
| 1.2 **[OWNER]** Agree beforehand that the launcher may roll back the code at once if something breaks, and report afterwards | Owner | It is in the log | — |
| 1.3 Approve the wordings and page designs listed as waiting: the four texts above, and the scheme, 404, error, search and gallery pages | Owner | It is in the log | Change the text, deploy again |
| 1.4 Read the privacy and refund policies against what the site does. The site asks for no PAN. Receipts have no cancellation link. The privacy text does not name Google Analytics or the email service. Nothing deletes old enquiries by itself. The privacy text prints the CIN and the NGO Darpan ID, while Accountability shows a dash until they are loaded (8.2) | Owner | A corrected text, or a written "keep it" | Publish another text |
| 1.5 Decide the sample content that publishing does not remove (step 8.7) | Owner and launcher | It is in the log | — |
| 1.6 Confirm the four figures on the home page: women supported, people trained, districts, projects completed | Owner | It is in the log | — |

## 2. Accounts and bills

| Step | Who | How to check it | How to undo it |
|---|---|---|---|
| 2.1 **Turn the Google Cloud trial into a paid account. It ends about 20 January 2027.** After that all three sites stop | Owner | The billing page of the Google Cloud console no longer speaks of a trial | Close the billing account. That stops all three sites |
| 2.2 Choose the plan of the live database. The free plan has no daily backups, and an unused project can be paused | Owner | The Supabase dashboard shows the plan | Change the plan |
| 2.3 Check that the domain is paid for and renews by itself | Owner | The end date at the registrar | — |
| 2.4 Put every account in the Foundation's name, with two people who can open each one | Owner | Each one signs in once | — |
| 2.5 Decide who watches the site. No alarm for a stopped site exists today | Owner and launcher | A name and a phone number in the Foundation's own records | — |

## 3. The code

| Step | Who | How to check it | How to undo it |
|---|---|---|---|
| 3.1 Everything for the launch is on `test`, and the Foundation has tried it there | Launcher | [acceptance-checklist.md](acceptance-checklist.md) | — |
| 3.2 Take `next` 15.5.31 into `dev` and `test`, from 29 December 2026. It closes three known security notices | Launcher | All checks are green, and the test site works | Revert that change |
| 3.3 All checks green on the exact version that will go live | Launcher | The checks on GitHub | — |
| 3.4 **[OWNER]** Merge `test` into the branch live is deployed from (`main` today, `prod` later). `main` has no protection rules, so nothing stops a wrong merge: check twice | Launcher | `main` and `test` hold the same files | Revert the merge |

## 4. The live database

Do parts 4, 5 and 6 **in one sitting**. From migration `0018` on, the database accepts a visitor's form only from the new
code. Until part 6 is done, the Contact form of the old live site answers with an error. This was tried on a throwaway
database on 21 December 2026.

| Step | Who | How to check it | How to undo it |
|---|---|---|---|
| 4.1 Run `npm run db:test` on the version that goes live | Launcher | Every line says ok | — |
| 4.2 Back up the live database: dashboard, Database, Backups. On the free plan: `supabase db dump`, kept outside the repository | Launcher | The file exists and is not empty | — |
| 4.3 Check that Storage is switched on. Migrations `0012` and `0020` need it | Launcher | The dashboard opens Storage | — |
| 4.4 Note the present default rights: the query is in [operations.md](operations.md), under "Apply database migrations" | Launcher | The answer is saved with the launch notes | — |
| 4.5 **[OWNER]** Apply everything after `0007` with one file, **before** the new code: follow [Bring a database up to date in one step](operations.md#bring-a-database-up-to-date-in-one-step), its steps 1 to 6. It checks the database first and applies all of it or nothing | Launcher | Six rows, all **PASS** | Nothing to undo if it stops. Afterwards: a new migration, or the backup of 4.2. Never edit an applied migration |
| 4.6 If it says "Repair these rows first": it names each row and its repair. A stored PAN should not be there at all: find out where it came from before going on | Launcher | — | — |
| 4.7 Run `supabase/seed.sql` again. It was run once with `0007`, and a later version adds the NGO Darpan line. It is safe to repeat | Launcher | Eight registrations, all "not held". Four switches, all off | — |

Notes on single files: `0037` must be in the same go, or staff may be refused on the new tables. `0039` copies the
organisation record onto every receipt already issued. Live has no receipts, so nothing changes there.

## 5. Settings and secrets

Set them on the live web service `tanmaysaachi-web`. Each change makes a new revision of the old site, so do 5.1 first. Make **new** values for live; never reuse the test values. What each
name does is in [environments.md](environments.md).

| Step | Who | How to check it | How to undo it |
|---|---|---|---|
| 5.1 Note the revision that is live now, and the present value of every setting | Launcher | `gcloud run revisions list` (operations.md, "Roll back a bad deploy") | — |
| 5.2 `ROBOTS_MODE=noindex` for now. It becomes `index` in part 10 | Launcher | After part 6, `/robots.txt` says `Disallow: /` | Set the old value |
| 5.3 `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` point to the live database, not to the test one | Launcher | After part 6, a test enquiry shows in the live admin and not on test | Set the old value |
| 5.4 `FORM_SECRET`: a new long random value on the service, and its SHA-256 in the live table `app.form_secrets` (steps in operations.md, "Rotate a secret") | Launcher | After part 6, the Contact form is accepted | Put the old pair back |
| 5.5 `REVALIDATE_SECRET` and `UNSUBSCRIBE_SECRET`: new long random values. The worker gets the same two later. **Do not change `UNSUBSCRIBE_SECRET` after the first email has gone out:** every stop link already sent would break | Launcher | **Settings**, **Integrations**: "Unsubscribe links" is Configured. `REVALIDATE_SECRET` is not listed there; part 11 checks it | Before the first email: set another value |
| 5.6 Move `FORM_SECRET` from a plain setting into Secret Manager. Migration `0018` asks for it before launch. It has not been done on any service yet | Launcher | The service page shows a reference and not a value | Go back to the plain setting |
| 5.7 `GA4_PROPERTY_ID` and `SEARCH_CONSOLE_SITE` (values in operations.md) | Launcher | After part 7, **Analytics** shows figures and not "Not connected" | Remove both |
| 5.8 Leave the mail, payment, WhatsApp, SMS and language model names unset until part 9 | Launcher | They read "Not configured" in **Settings** | — |

Not used by any code today: `NEXT_PUBLIC_ADMIN_URL`, `DATABASE_URL`, `DATABASE_URL_DIRECT`. Never put
`SUPABASE_SERVICE_ROLE_KEY` on the web service. It belongs to the worker only.

## 6. First deploy, closed to search engines

| Step | Who | How to check it | How to undo it |
|---|---|---|---|
| 6.1 **[OWNER]** Deploy by hand, as in operations.md, "How deploys happen". `build.env` needs `NEXT_PUBLIC_SITE_URL`. Add `NEXT_PUBLIC_GA4_MEASUREMENT_ID` only once 1.3 and 1.4 are settled, because it switches on the question to visitors. Delete `build.env` afterwards | Launcher | `/en`, `/hi`, `/admin` and `/robots.txt` open. The page source of `/en/about` names `https://tanmaysaachi.org`, not `localhost` | Part 13 |
| 6.2 Send one made-up enquiry from the Contact page | Launcher | "Thank you. Your enquiry has reached us." | Delete it in the admin once 7.3 is done |

The address is public from this moment, with sample text until part 8 is finished. Keep the time between them short.

## 7. Sign-in and staff

| Step | Who | How to check it | How to undo it |
|---|---|---|---|
| 7.1 On the live database project: Authentication, Sign In / Providers, turn off **Allow new users to sign up**. This can be done today | Launcher | The switch is off | Turn it on again |
| 7.2 Create the first administrator's account in the dashboard, under Authentication, Users: by invitation if the [invitation emails](operations.md#invitation-and-password-emails) are set up, otherwise **with a password**, which they then change with **Change password** in the side menu | Launcher and administrator | The account is in the list | Delete the account |
| 7.3 Put that first person on the staff list in the SQL editor (statement below). After that the admin does it | Launcher | They sign in at `/admin`, select **Set up two-step sign-in**, and see the Dashboard | Set `is_active` to false |
| 7.4 Add the others: an account in the dashboard, then **Users**, **Add to the staff list**. At least two administrators | Administrator | Each person signs in once with a code | Untick **Active** |
| 7.5 Write down who can help with a lost phone. A forgotten password they reset themselves, once the emails are set up. For the phone, only someone with access to the dashboard can | Owner | A name in the Foundation's own records | — |

```sql
insert into public.admin_users (id, email, display_name, role)
select id, email, '<name shown to colleagues>', 'administrator' from auth.users where email = '<their email>';
```

## 8. Content, pictures and consent

Live starts empty. What is on the test site does not move by itself.

| Step | Who | How to check it | How to undo it |
|---|---|---|---|
| 8.1 **Organisation record**: name, address, contacts, grievance officer. Receipt details only after the accountant has checked them | Administrator | The Contact page and the footer | Edit it again |
| 8.2 Registrations, team, values and pillars, and the schemes linked to each pillar. The admin cannot add these; once a pillar is loaded, staff can change its text there. Copy numbers from the certificates | Launcher | **All content (read-only)**, then Accountability, About, Partner and Our work | Correct the row |
| 8.3 **Site pages**: About, privacy, refund, terms, donation policy, grievance, in both languages, with the approved text only | Administrator | No page says "This page is awaiting the Foundation's text." | **Withdraw** |
| 8.4 **Documents**: the four policies and the reports. Look for personal details in each PDF first. A PDF can be opened by anyone who has its address, even before you publish it | Administrator | Every link on Accountability opens | Untick **Show on the Accountability page**. The file itself stays until someone deletes it in Storage |
| 8.5 **Media**: each picture with a real consent record: who, how, when, for what, which form. The five fixed places also need an **Art direction** note (second table below). For a child, the parent or guardian. A signature picture needs the signatory's consent too | Administrator | The picture shows on its page, and **Consent** says "Held" | **Unpublish**, or **Withdraw consent** |
| 8.6 At least one real, checked **scheme** with Women's relevance "Women only" or "Women given priority", one **article**, one **project** with every box filled in, a budget and a giving tier, one **question** with an answer | Administrator | The sample lists are gone (below) | **Withdraw** |
| 8.7 **Remove the sample content that publishing does not remove** (third table below). It needs a change to the code, and so a new deploy | Launcher, after 1.5 | The check below finds nothing | Revert the change |
| 8.8 Delete the test enquiry of 6.2, and only that one. Never copy test records to live | Administrator | **Enquiries** holds real people only | — |

**Goes away once something real is published**

| Sample | Replaced by |
|---|---|
| Schemes and home: "142 entries live", "Last sync: today, 06:00 IST", schemes "verified 28 Aug 2026" | One scheme as in 8.6 |
| Knowledge base articles | One article |
| "Project name" on Projects and home, and the sample giving amounts | One project with a giving tier |
| "Name" and "Role" on About and Accountability | The team |
| Lines with "awaiting upload" and "Claim · what evidence…" on Accountability | Documents and **Unproven claims** |
| The questions on the Ask page | One published question |

**Goes away place by place**

| Sample | Replaced by |
|---|---|
| On each project: every part left empty, such as the budget ("Trainer fees"), the giving amounts, the problem, and the list under "What we will measure" | That project's own text. For the list, the box **What we will measure** |
| A description where a picture belongs, such as "Hero photograph — one participant at her work". Five places: Home at the top, Home "where we work", Our work, pillar pages, About | A published picture with an **Art direction** note for that place |

**Stays, whatever is published**

| Sample | Where it is in the code |
|---|---|
| Home, "Tell us what you need": every question gets the same sample answer, with schemes "Verified 28 Aug 2026" | `components/ask/ask-panel.tsx` and the home page |
| Every project: "The intervention, stepwise, in plain language." under "What we will do" | `projects/[slug]/page.tsx` |
| `/projects/featured` and `/knowledge/writing-a-project-report-a-bank-will-accept` stay open as sample pages, and search engines may list them | the two `[slug]` pages |
| `/work/womens-economic-independence`, unless a pillar has exactly that address. Its four scheme names stay until schemes are linked to the pillar | `work/[slug]/page.tsx` |
| Partner: "Download the one-page organisational profile (PDF)" leads nowhere | `partner/page.tsx` |
| Schemes, "How this page stays current": says that a nightly job reads myScheme, MSME, Startup India, NITI Aayog and state portals. Only PIB can be read today | `messages/en.json` and `hi.json`, `SchemesPage` |

**Check:** on each public page, in both languages, search the page source for `28 Aug`, `Project name`, `——`, `awaiting`,
`class="ph"` and ` ph"` (the mark of most sample text in the code), and for the samples without that mark: `hotograph —`,
`a bank will accept` and `Enrolment, attendance, completion`. Anything found is either sample text or a gap to explain.

## 9. Email, gifts, messages and analytics

Each line can be done before or after the opening. Each one starts with the owner's account.

| Step | Who | How to check it | How to undo it |
|---|---|---|---|
| 9.1 Email: add the provider's records for the sending domain at the domain's DNS. Then set `POSTMARK_SERVER_TOKEN`, `MAIL_FROM` and `STAFF_NOTIFY_EMAIL`. The provider needs two streams, named `outbound` and `broadcast` | Owner, then launcher | Send an enquiry and sign up for the newsletter with your own address: both emails arrive, not in spam. The confirm and stop links work | Unset the token. Nothing is sent, and the forms say so |
| 9.2 Gifts, the agreed way: set `RAZORPAY_PAGE_URL` to the hosted payment page of the Foundation's own gateway. Record these gifts by hand | Owner, then launcher | **Continue to payment** opens that page | Unset it: "Online giving opens soon." |
| 9.3 Gifts on the site itself (more than the agreement asks): set `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET` and `NEXT_PUBLIC_RAZORPAY_KEY_ID`. Insert a webhook secret into `app.razorpay_webhook_secrets`. In the gateway set the webhook address `https://tanmaysaachi.org/api/razorpay/webhook`, with the events `payment.captured`, `payment.failed`, `refund.processed`, `subscription.charged` and `subscription.cancelled` | Owner, then launcher | Try all of it on the test site with the gateway's test keys first. Then one real gift of ₹1: it appears in **Donations** by itself. Refund it in the gateway: the refund appears too | Unset the three names |
| 9.4 In the gateway account, allow Indian payment methods only. The Foundation is not registered to take foreign money | Owner | The gateway's settings, confirmed in writing | — |
| 9.5 The webhook secret sits in a database table. Migration `0022` asks to move it to Supabase Vault before launch. That is a change to the code, not a setting | Launcher | Done, or accepted in the log | — |
| 9.6 Counting visits: approve the question and name Google Analytics in the privacy notice. Then deploy with `NEXT_PUBLIC_GA4_MEASUREMENT_ID` in `build.env`. Setting it on the service alone does nothing | Owner, then launcher | A new visitor sees "May we count your visit?". Nothing is counted before **Accept analytics** | Deploy without the line |
| 9.7 WhatsApp and SMS: accounts, approved wordings in **Message templates**, then the `WHATSAPP_PROVIDER_*` and `SMS_PROVIDER_*` names. The SMS code has to be fitted to the provider that is chosen. Replies such as STOP are not read yet | Owner, then launcher | A confirmation reaches your own phone | Unset the names: the choice disappears from the form |
| 9.8 Language model: turn on its API, give the service account the role, set the three `VERTEX_*` names | Owner, then launcher | **Suggest alt text** shows on a picture with consent | Unset any of the three |
| 9.9 Receipts: the accountant checks the organisation record, one sample receipt and the Form 10BD file against the tax portal, before the first real receipt | Owner | A written yes from the accountant | A receipt can only be voided |

## 10. Open the site

| Step | Who | How to check it | How to undo it |
|---|---|---|---|
| 10.1 Domains: `tanmaysaachi.org` already points to the live service through Firebase Hosting. Decide whether `www` should work too. That configuration is not in this repository, so write it down | Launcher | The address opens with a valid certificate, on a phone without Wi-Fi as well | The old setting |
| 10.2 Go through [acceptance-checklist.md](acceptance-checklist.md), 3.1 and 3.2, on live. Do not make practice records there | Launcher and administrator | Every line is OK, or accepted | — |
| 10.3 **[OWNER]** Set `ROBOTS_MODE=index` on the live service | Launcher | `/robots.txt` allows everything except the admin. `/sitemap.xml` lists the pages in both languages. The test site still says `Disallow: /` | Set `noindex`. Search engines may show the pages for a while |
| 10.4 Give Search Console the address of the site map | Launcher | Search Console reads it without an error | Remove it there |
| 10.5 Tell the public | Owner | — | — |

The switch "search indexing" in **Settings** does nothing. Only `ROBOTS_MODE` counts.

## 11. The worker and its schedules

It reads the sources, checks dates, sends alerts, looks for broken links and missed refunds, and refreshes pages. No job
exists today: the trial on test was removed on 21 December 2026. All commands are in the worker's README, under "Turning
it on in Google Cloud".

| Step | Who | How to check it | How to undo it |
|---|---|---|---|
| 11.1 **[OWNER]** Create a secret key in the live Supabase project. Save it in Secret Manager as `supabase-service-role-prod`, and nowhere else. Save `revalidate-secret-prod` and `unsubscribe-secret-prod` with the same values as the web service. With gifts on the site: also `razorpay-key-id-prod` and `razorpay-key-secret-prod` | Launcher | The names are in Secret Manager | Delete the key in Supabase. That makes it useless |
| 11.2 Run `setup.sh prod` in Cloud Shell, from a fresh copy of the live branch. Run it again after every change to the worker: a merge does not update the job | Launcher | It ends with `WORKER_DONE prod` | Delete the job |
| 11.3 Give the job `MAIL_FROM`, `SCHEME_REVIEWER_EMAIL` and the mail token before the schedules. Without them no warning reaches anybody | Launcher | A test run ends without an error | Remove them |
| 11.4 Create the schedules of `apps/worker/README.md`, the deletion of old details included. Then set up the [nightly copy](operations.md#nightly-copy) and the [email alerts](operations.md#be-told-by-email) | Launcher | They are in Cloud Scheduler. Next morning the runs show in `job_runs` | Pause or delete the schedule |
| 11.5 In the admin: **Scheme sources**, **New source** for PIB, with the address from the worker's README, read as a feed. Not myScheme, not NITI Aayog | Administrator | The source is in the list | Untick **Switched on** |
| 11.6 **[OWNER]** Turn on **Nightly ingestion from government scheme sources**, with a reason | Administrator | Next day the source is Healthy. New entries wait in the **Review queue**. Nothing is published by itself | **Turn off** |
| 11.7 **[OWNER]** Only when email works and the owner has seen the subscriber list: turn on **WhatsApp, SMS and email alerts to subscribers**. Real people get these messages. Wait seven days after the first big load of schemes: news from the last seven days goes out as soon as the switch is on | Administrator | Sign up yourself, then change the status of a published scheme: one alert arrives, and its stop link works | **Turn off**. A message already sent cannot be taken back |
| 11.8 After the first Sunday: read **Broken links** and correct them | Administrator | The list gets shorter after the next scan | — |

## 12. After the launch

| When | Step | Who |
|---|---|---|
| Same day | Open every page once in each language on a phone. Send one enquiry. Sign in to the admin. Read the service's log for errors | Launcher |
| First week | Look at the log and the **Dashboard** every day. Watch the bill | Launcher |
| First week | Measure the speed of the home page and the schemes page on live. Compare with the target, once the Foundation has agreed one | Launcher |
| First month | Try a restore from a backup on another project. No trial is recorded | Launcher |
| Every month | Close enquiries that are finished, and mark placed volunteers. Old details are deleted by the worker once the switch "data retention" is on and the periods are set (operations.md). Check that last night's database copy exists | Administrator and launcher |
| Every week | Go through the review queue and the schemes due for checking (75 days) | Administrator |
| By the end of May each year | Form 10BD, with the accountant | Administrator |
| At handover | Hold and record the three training sessions, move the repository, hand over the accounts, change every secret the team has seen, take away access that is no longer needed | Launcher and owner |

Then write to the Foundation that final delivery is ready. The ten working days start with that letter.

## 13. If something goes wrong

| Problem | What to do | Who |
|---|---|---|
| The new version is broken | Send the visitors back to the last good revision (operations.md, "Roll back a bad deploy"). This changes the code only, never the database | Launcher, at once if 1.2 was agreed |
| You go back to the version from **before** the launch | The pages work, but its Contact form does not, because the database now asks for `FORM_SECRET`. Put a corrected new version live soon. Do not undo migrations to save the old form | Launcher |
| After a rollback a new deploy changes nothing | The service is still held on the old revision. Release it with `--to-latest` (operations.md) | Launcher |
| The database is damaged | **[OWNER]** Restore the backup (operations.md, "Restore from a backup"). Everything entered since is lost. Pictures and PDFs are not in the backup | Launcher |
| A key was seen by someone else | operations.md, "Rotate a secret" | Launcher |
| A wrong text or picture is public | **Withdraw** or **Unpublish** in the admin | Administrator |
| Alerts go to the wrong people | Turn the switch off in **Settings** first, then look for the cause | Administrator |
| Search engines must forget the site | `ROBOTS_MODE=noindex`, then the removal tool in Search Console | Launcher |
