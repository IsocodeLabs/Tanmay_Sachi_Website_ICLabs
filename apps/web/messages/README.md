# Interface strings

`en.json` holds every interface string (navigation, menu, footer, tab bar, labels, notices).
`hi.json` holds the Hindi for the same keys. It began as an AI draft, and the Foundation
approved it on 21 December 2026 (`HINDI_APPROVED` in `lib/i18n/content.ts`). Consent wording is left out on purpose until
the Foundation approves its Hindi, so it stays English.

- A key missing from `hi.json` falls back to the English string (`i18n/request.ts`).
- `npm run i18n:check` lists every key still missing in Hindi. `npm run i18n:check -- --sheet > hindi.csv`
  writes every string as a sheet (key, english, hindi) for the Foundation's checker; `npm run i18n:check -- --import hindi.csv`
  puts the filled hindi column into `hi.json` as given. Add `--strict` (used once the Hindi copy arrives) to fail on any gap.
- Page headings, labels and intros are here too. Records (schemes, articles, projects, site pages) are not: staff write
  their Hindi in the admin.
- Only the namespaces listed in `app/[locale]/layout.tsx` are sent to the browser; add one there when a client component needs it.
- Language names in the switch (हिंदी, हिं, English, EN) are each language's own name, not
  translations, and live in `components/shell/lang-switch.tsx`.
