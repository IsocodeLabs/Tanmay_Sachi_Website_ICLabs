# Environments

Names only. Never put values in this repository; secrets live in the host's secret store (Cloud Run / Secret Manager). `.env.example` in the repository root is the template for local development.

| Environment | Branch | Database | Notes |
|---|---|---|---|
| Local | `dev/<name>` | a development Supabase project, or none (the site renders without one) | `apps/web/.env.local`, gitignored |
| Development | `dev` | shared non-production Supabase project (with `test`) | integration |
| Staging | `test` | shared non-production Supabase project (with `dev`) | public pages open without a password, `noindex`; outbound alerts, live ingestion and search indexing **off** |
| Production | `main` today, `prod` later | production Supabase project | the only place the privileged database key exists |

Rules (TDD v2.0 §12, §15.1):

- Production has its own Supabase project and secrets; `dev` and `test` share one non-production project (migrations land there first).
- The privileged (service-role) key exists only in production and only in the background service, never in the web application.
- Production data is never copied down un-anonymised.
- In every non-production environment: `ROBOTS_MODE=noindex`, and the feature flags `outbound_alerts`, `live_ingestion`, `search_indexing`, `retention_job` and `rank_tracking` stay off.

## Variables the web application reads

| Name | Public to the browser | Purpose |
|---|---|---|
| `NEXT_PUBLIC_SITE_URL` | yes | the site's address. Needed twice, with the same value: in `build.env` for the address in each page, and on the service for the site map, `robots.txt` and links in emails (`operations.md`) |
| `ROBOTS_MODE` | no | `index` only on production |
| `NEXT_PUBLIC_SUPABASE_URL` | yes | Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | yes | the publishable key; safe in a browser because the database refuses everything except the published views and the visitor forms |
| `FORM_SECRET` | no | visitor forms are refused without it; its SHA-256 is stored in the database |
| `UNSUBSCRIBE_SECRET` | no | makes the stop and preferences links; the same value on the worker. Alert sign-up is refused without it |
| `POSTMARK_SERVER_TOKEN`, `MAIL_FROM` | no | all outgoing email; unset means nothing is sent |
| `STAFF_NOTIFY_EMAIL` | no | who is told about a new enquiry when no active person is chosen for its type in **Settings**, or the email to them is refused |
| `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET` | no | online gifts; the same values on the worker, for its daily refund check. The webhook secret is in the database, not here |
| `NEXT_PUBLIC_RAZORPAY_KEY_ID` | yes | the same key id, for Razorpay Checkout |
| `RAZORPAY_PAGE_URL` | no | hosted payment page used when the three keys are unset |
| `WHATSAPP_PROVIDER_PHONE_NUMBER_ID`, `WHATSAPP_PROVIDER_TOKEN` | no | alerts by WhatsApp; unset means the channel is not offered |
| `WHATSAPP_WEBHOOK_VERIFY_TOKEN` | no | Meta shows it when it checks `/api/whatsapp/webhook` (delivery reports, STOP replies); unset means the address answers 404. The app secret that signs each call is in the database, not here |
| `SMS_PROVIDER_URL`, `SMS_PROVIDER_TOKEN`, `SMS_PROVIDER_SENDER_ID`, `SMS_PROVIDER_ENTITY_ID` | no | alerts by SMS; the same |
| `NEXT_PUBLIC_GA4_MEASUREMENT_ID` | yes | the analytics banner and page counting. Fixed at build time: see `operations.md` |
| `GA4_PROPERTY_ID` | no | numeric GA4 property whose figures show in `/admin/analytics` |
| `SEARCH_CONSOLE_SITE` | no | Search Console property (`sc-domain:…` or `https://…/`) whose figures show there |
| `VERTEX_PROJECT`, `VERTEX_LOCATION`, `VERTEX_MODEL` | no | alt text suggestions in the media library; unset hides the button |
| `REVALIDATE_SECRET` | no | the background worker sends the same value to `POST /api/revalidate` to refresh pages; unset means every call is refused |

The background worker's variables, among them the DataForSEO login that only the worker may have, are in `apps/worker/README.md`. How to change a secret is in `operations.md`.
`NEXT_PUBLIC_ADMIN_URL`, `DATABASE_URL` and `DATABASE_URL_DIRECT` are in `.env.example`, but no code reads them today.
