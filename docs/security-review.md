# Security review

**Date:** 2026-12-21. **Version:** the code after migration `0039`, plus the changes listed under
[What was strengthened](#what-was-strengthened).

## Scope

The review the Agreement asks for in clause 3.9: access control, data handling and public endpoints. It covers
the website, the admin, the background worker, the database migrations and the two GitHub workflows.

It is an internal review by the development team, not an independent penetration test. The live site was not
opened, and nothing was changed on any hosted service.

## Method

1. All migrations and the code behind sign-in, forms, payments, uploads, downloads and the worker were read.
2. The database rules were tried on a throwaway copy of the database: each kind of person attempted to read,
   add, change and delete rows in every table.
3. The website was built and run locally. Its addresses, forms and admin actions were called without a sign-in,
   from another origin and with malformed input.
4. A second reviewer tried to disprove each finding before anything was changed.
5. The changed admin screens were used in a browser against a made-up backend, including with file storage failing.

## Result by area

| Area | What was checked | Result |
|---|---|---|
| Roles | Visitor, account without a staff role, administrator without the second step, switched-off administrator, editor, administrator, on all 58 tables | The first four reach nothing. Editors do not see donors, gifts, receipts or subscribers |
| Database functions and views | Who may run or write each one | Visitors can run only the form, link, webhook and status functions. No view can be written to |
| Admin pages and actions | Every admin action and download called without a sign-in, and from another origin | All refused or sent to sign-in |
| Public forms | Spam checks, limits, calls that go around the website | Calls without the website's secret are refused. Limits per visitor and per inbox apply |
| Payments | Webhook signature, repeated and oversized messages | Unsigned messages are refused. A repeat changes nothing |
| Private links | Receipt, unsubscribe and preference links | An unknown or malformed link shows nothing |
| Uploads | Pictures and PDFs | Pictures are recognised by content, re-encoded and stripped of location data. SVG is refused |
| Output | Search terms, structured data, CSV files, email | Text from visitors is shown as text. Spreadsheet formulas are defused |
| Redirects | 15 address shapes known to cause unwanted redirects | None left the site |
| Secrets and logs | Built files, Git history, every log call | No key found. Logs hold codes, paths and counts, not names or messages |
| Libraries | `npm audit`, production dependencies | Three packages have published advisories. The conditions the reviewed ones need are not used here. The Next.js update is planned for 29 December 2026 |

## What was strengthened

**Data handling**

- Taking a picture off the site, or withdrawing consent for it, now reports the public files as deleted only after
  the file store confirms it. Otherwise the picture's page says so and offers another try.
- An administrator can delete the details of a gift that was started but not paid, as for subscribers.
- Exports and Form 10BD and 10BE include every row, however many there are.
- A donor's receipt link is shown once on the page and is no longer part of an admin address.

**Records (migration `0040`)**

- A picture cannot be deleted while its consent records exist.
- History entries, and the "checked by" name and date on schemes and figures, always carry the signed-in person and the
  database's own clock.
- Source links on figures and scheme attributions must be web addresses, as on schemes since `0034`.

**Access and public pages**

- The staff sign-in cookie ends with the browser.
- Every address under `/admin` carries the admin's security headers.
- Public pages tell the browser that the site uses no camera, microphone or location.
- The limit on mails to one inbox no longer depends on how the address is typed.

**Development**

- Dependabot proposes updates each week, and a weekly check looks for known vulnerabilities.
- The deployment's temporary sign-in file is left out of Git and of the uploaded source.

Tests for these are in `supabase/tests/0030_record_integrity.sql`, the website's unit tests and
`apps/web/tests/e2e/admin.spec.ts`.

## To do at launch

- [ ] Apply all migrations to the live database before the code, `0040` included (`operations.md`).
- [ ] On the live Supabase project: turn off public sign-up, set the minimum password length, and set how long a staff
      session may last (needs a paid plan).
- [ ] On a non-production project, try the file storage rules as a visitor, an editor and an administrator without the
      second step. The automated tests cannot run them.
- [ ] Give each Google Cloud service its own account with only the rights it needs.
- [ ] Turn on Dependabot alerts and secret scanning in the repository's settings.
- [ ] Take the planned Next.js update and run the full checks again.
- [ ] After Razorpay is set up, make one real payment and one refund, and check both in the admin.
- [ ] Decide with whoever manages the domain whether to extend the HTTPS-only rule to all its subdomains.
- [ ] Check the list of staff accounts, and switch off any that are not needed.
- [ ] Confirm backups are on, and try one restore on a non-production project.

Repeat this review after a large change to sign-in, payments, uploads or the database rules.
