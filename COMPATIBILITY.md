# Compatibility

Agreement clause 3.1: responsive from **360px**, **Android 7+**, **iOS 14+**, and the current and
previous versions of major desktop browsers.

## Targets

`apps/web/package.json` → `browserslist`:

```
Android >= 7, iOS >= 14, Chrome >= 64, Safari >= 14, Firefox >= 78, Edge >= 79,
last 2 versions, > 0.5%, not dead
```

SWC (Next.js) and Autoprefixer read this list. The build console suggested `Chrome >= 60`; the floor
is set at **Chrome 64** because that is the oldest Chromium that Next.js 15 supports. Android 7
devices with an updated Android System WebView / Chrome run far newer engines; validation task
**V2** (TDD §15.4) confirms what real Android 7 devices in the field run.

## Guards

- ESLint `no-restricted-syntax` (`apps/web/eslint.config.mjs`) blocks `structuredClone`,
  `Array/String.prototype.at`, `Object.hasOwn` and `String.prototype.replaceAll` in app code.
  Add a polyfill and record it here before lifting a rule.
- `overflow-x: clip` (with a `hidden` fallback on `<html>` for engines without `clip`) keeps
  `position: sticky` working for the headers and tab bar.
- No `:has()` or container queries are used.
- `npx eslint app components lib` in `apps/web` passes the floor rules (checked 2026-12-03).

## Polyfills

None added by us. Next.js 15 ships its own client polyfills (`next/dist/build/polyfills/polyfill-module.js`):
`Array.prototype.at`, `flat`, `flatMap`, `Object.hasOwn`, `Object.fromEntries`,
`Promise.prototype.finally`, `String.prototype.trimStart/trimEnd`, `URL.canParse`. The ESLint
rules above are stricter than these on purpose; `structuredClone` and `replaceAll` are not polyfilled.

## Known gaps below the floor (CSS, not yet fixed)

Autoprefixer adds vendor prefixes only; it does not rewrite newer CSS. `app/globals.css` uses these
above the floor (support: Chrome / Safari):

| Feature | Needs | Where | Effect on older engines |
|---|---|---|---|
| ~~`inset:0`~~ | 87 / 14.1 | `.drawer`, `.fold::after` | Fixed 2026-12-03: replaced with `top/right/bottom/left:0`, so the mobile drawer works on iOS 14.0-14.4 and Chrome/WebView below 87 |
| `gap` on flex containers | 84 / 14.1 | 33 remaining rules (`.hbar`, `.webnav`, `.cta`, `.filters`, `.amounts`, ...) and a few inline styles | items touch, no spacing. Mobile shell fixed 2026-12-05: `.mtop`, `.msearch form`, `.mstrip` and `.tab` use sibling margins instead; the drawer itself has no flex `gap` |
| `clamp()` | 79 / 13.1 | `--gut`, headings, section padding | on Chrome below 79: gutters and padding drop to 0, headings fall back to inherited size |
| `:focus-visible` | 86 / 15.4 | focus ring | browser default focus ring instead |
| `env(safe-area-inset-bottom)` | 69 / 11 | tab bar, drawer | padding rule ignored on Chrome below 69 |

iOS 14.5+ and any Android 7 phone with an updated Chrome / Android System WebView (87+) are not
affected. The real-device check (`docs/device-check.md`) records the exact iOS minor and Chrome
version so this can be decided on evidence.

## Test matrix

Playwright runs Chromium, WebKit and Firefox at 360, 375, 414 and 1280px (`npm run test:e2e`).
These approximate the floor but cannot replace real devices. **Before each delivery gate**, check on:

- a real Android 7 device (Chrome and the in-app WebView)
- a real iOS 14 device (Safari)
- current and previous Chrome, Safari, Firefox and Edge on desktop
- keyboard only, NVDA and VoiceOver, in English and Hindi

The phone checklist is `docs/device-check.md`.
