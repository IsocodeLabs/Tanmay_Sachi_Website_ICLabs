# Compatibility

Agreement clause 3.1: responsive from **360px**, **Android 7+**, **iOS 14+**, and the current and
previous versions of major desktop browsers.

## Targets

`apps/web/package.json` → `browserslist`:

```
Android >= 7, iOS >= 14, Chrome >= 67, Safari >= 14, Firefox >= 78, Edge >= 79,
last 2 versions, > 0.5%, not dead
```

SWC (Next.js) and Autoprefixer read this list. The floor is **Chrome 67**: Next.js 15 needs
`AbortController` (Chrome 66) and zod needs `BigInt` (Chrome 67) as soon as they load. Below it
page text and links still show, but the menu, filters and Give amounts do not work. Android 7 devices
with an updated Android System WebView / Chrome run far newer engines; validation task **V2**
(TDD §15.4) confirms what real Android 7 devices in the field run.

## Guards

- `npm run build` ends with `apps/web/scripts/check-browser-syntax.mjs`: it parses every script the
  browser gets and fails if one uses syntax newer than ES2019, or a lookbehind in a regular
  expression. One such piece makes an old browser refuse the whole file. Next.js converts our own code
  only, so a library that fails this check goes into `transpilePackages` in `next.config.ts`.
- ESLint `no-restricted-syntax` (`apps/web/eslint.config.mjs`) blocks `structuredClone`,
  `Array/String.prototype.at`, `Object.hasOwn` and `String.prototype.replaceAll` in app code.
  Add a polyfill and record it here before lifting a rule. It does not look at libraries or at other
  newer functions.
- `overflow-x: clip` (with a `hidden` fallback on `<html>` for engines without `clip`) keeps
  `position: sticky` working for the headers and tab bar.
- `:has()` is used once, to print only the receipt or Form 10BE. No container queries are used.

## Polyfills

None added by us. Next.js 15 ships its own client polyfills (`next/dist/build/polyfills/polyfill-module.js`):
`Array.prototype.at`, `flat`, `flatMap`, `Object.hasOwn`, `Object.fromEntries`,
`Promise.prototype.finally`, `String.prototype.trimStart/trimEnd`, `Symbol.prototype.description`, `URL.canParse`. The ESLint
rules above are stricter than these on purpose; `structuredClone` and `replaceAll` are not polyfilled.

Two things are handled without a polyfill:

- `globalThis` (Chrome 71) is replaced by `self` in the browser scripts at build time (`next.config.ts`).
- `SubmitEvent.submitter` (Chrome 81, iOS 15.4) tells React which button sent a form. "Was this
  useful?" also keeps the answer in a hidden field. A new form that depends on the pressed button needs the same.

## Newer CSS and what older browsers get

Autoprefixer adds vendor prefixes only; it does not rewrite newer CSS. `app/globals.css` uses these
above the floor (support: Chrome / iOS):

| Feature | Needs | Where | On older engines |
|---|---|---|---|
| `gap` on flex containers | 84 / 14.5 | about 30 rules and the inline `display:flex` styles | Margins instead, from the `@supports not (inset:0)` block at the end of the file. Spacing is close to the design, not equal. A new flex rule with `gap` needs a line there; inline styles are covered |
| `clamp()` | 79 / 13.4 | `--gut`, headings, section padding, column gaps | Fixed sizes from the `@supports not (width:clamp(...))` block. Phone layouts below 1000px have their own fixed sizes. Two inline uses (article columns, receipt page padding) are lost |
| `overflow-wrap:anywhere` | 80 / 15.4 | `.ledger`, `.texttable` | `word-break:break-word` does the same |
| `:has()` | 105 / 15.4 | printing a receipt or Form 10BE | the document prints with the site's header and footer around it |
| `:focus-visible` | 86 / 15.4 | focus ring | browser default focus ring instead |
| `env(safe-area-inset-bottom)` | 69 / 11 | tab bar, drawer | padding rule ignored |

These two blocks are skipped by current browsers, so the approved look does not depend on them.

## How to repeat the check

1. Scripts: `npm run build`. The last line gives the number of scripts that passed.
2. Styles: build, then in `apps/web/.next/static/css/*.css` change `@supports not (inset:0)` to
   `@supports not (xinset:0)`, and every `clamp(` to `xclamp(`. Run `next start` and look at the
   pages at 360 and 1024px: this is what the older engines draw. Build again afterwards.
3. Printing and the answer buttons: `tests/e2e/layout.spec.ts`.

Last run 2026-12-21 (Chromium and WebKit, with newer functions removed; no real old phone). Not
checked: Razorpay's payment window and Google Analytics on old browsers, which are not our code. The
real-device check (`docs/device-check.md`) records the exact iOS minor and Chrome version.

## Test matrix

Playwright runs Chromium, WebKit and Firefox at 360, 375, 414 and 1280px (`npm run test:e2e`).
These approximate the floor but cannot replace real devices. **Before each delivery gate**, check on:

- a real Android 7 device (Chrome and the in-app WebView)
- a real iOS 14 device (Safari)
- current and previous Chrome, Safari, Firefox and Edge on desktop
- keyboard only, NVDA and VoiceOver, in English and Hindi

The phone checklist is `docs/device-check.md`.
