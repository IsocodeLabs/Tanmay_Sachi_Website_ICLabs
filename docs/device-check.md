# Real-device check (Foundation Delivery gate, Agreement cl. 3.1)

For a person holding a real **Android 7** phone and a real **iOS 14** phone. Automated tests cannot
replace this. Fill one copy per phone and browser; leave a box empty if you did not check it.
Do not tick anything you did not see yourself.

| Field | Android 7 phone | iOS 14 phone |
|---|---|---|
| Tester | | |
| Date | | |
| Device (make, model) | | |
| OS version (exact, e.g. 7.1.2 / 14.4) | | |
| Browser and version (Settings → About Chrome; iOS = Safari) | | |
| Test URL | | |

On iOS, the exact minor version matters (14.0-14.4 lack some CSS that 14.5+ has; see
`COMPATIBILITY.md`). On Android, write the Chrome version and, if checking an in-app browser, the
Android System WebView version.

## Steps

1. Open the test URL. It should land on `/en`.
2. For each page below, at normal zoom, portrait:
   - **No sideways scroll**: swipe left on the page; nothing moves sideways.
   - **Nothing cut off**: text, buttons, cards and images fit inside the screen edges.
   - **Drawer**: open the menu (top right); it covers the screen with the menu on the right; close it.
   - **Language**: switch to हिन्दी; the same page opens under `/hi`; switch back to English.
3. On `/en/contact` only: fill the form with test details (no real personal data), submit, and note
   the message shown.

Result: **P** = pass, **F** = fail (say what in Notes), **-** = not checked.

| # | Page (EN) | No sideways scroll | Nothing cut off | Drawer opens/closes | Language switch | Notes |
|---|---|---|---|---|---|---|
| 1 | `/en` | | | | | |
| 2 | `/en/work` | | | | | |
| 3 | `/en/work/womens-economic-independence` | | | | | |
| 4 | `/en/projects` | | | | | |
| 5 | `/en/projects/featured` | | | | | |
| 6 | `/en/schemes` | | | | | |
| 7 | `/en/knowledge` | | | | | |
| 8 | `/en/knowledge/writing-a-project-report-a-bank-will-accept` | | | | | |
| 9 | `/en/partner` | | | | | |
| 10 | `/en/accountability` | | | | | |
| 11 | `/en/about` | | | | | |
| 12 | `/en/give` | | | | | |
| 13 | `/en/contact` | | | | | |
| 14 | `/en/ask` | | | | | |

| Contact form | Result (P/F) | Message shown / notes |
|---|---|---|
| `/en/contact` submits | | |

## Overall

| | Android 7 | iOS 14 |
|---|---|---|
| Overall result (P/F) | | |
| Screenshots of any failure attached (yes/no) | | |
| Signed | | |

Status: **pending**, waiting on a person with these phones.
