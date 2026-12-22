# Accessibility audit

- **Date:** 21 December 2026
- **Standard:** Web Content Accessibility Guidelines (WCAG) 2.1, levels A and AA
- **Result:** most criteria are met, many after a fix made in this audit. **Three are open** (1.4.1, 1.4.3 and 3.3.2), each waiting for a decision because the fix changes what visitors see. The site therefore does not yet meet level AA in full, and no person has tested it with a real screen reader.

## What was checked

| Area | How |
|---|---|
| Public pages, English and Hindi | 41 addresses in each language, 82 pages, in a local copy with made-up test records: headings, landmarks, language of every text, labels, links, hidden icons |
| Public pages of the dev and test copies | Opened and read only. No form was sent there |
| Automated checker | axe, WCAG 2.1 A and AA rules, at 1280 and 375 px, in Chromium, WebKit and Firefox (`apps/web/tests/e2e/a11y.spec.ts`) |
| Keyboard | Tab and Shift+Tab through the pages at 1280 and 375 px, the phone menu, the skip link, links, filters, the analytics question |
| Forms | Refused, failed and successful answers in Chromium, WebKit and Firefox, against a stand-in database |
| Contrast | Measured on text, fields, focus rings and pressed, chosen and error states |
| Size and spacing | 320 px wide, 320 x 256 px, 200 % zoom, larger text spacing, portrait and landscape |
| Contrast themes | Chromium's imitation of a Windows contrast theme |
| Print | The donor's receipt, in all three browsers and as a PDF |
| Admin | Read in the code. The shared forms, delete buttons and publish buttons were also tried on a temporary local page. On 22 December the tables, saving forms, sign-in and two-step pages were tried in Chromium against a local stand-in database with made-up records. Nobody signed in to a real copy |

## Result for every criterion

"Met after a fix" means the problem was found and fixed in this audit. "Does not apply" means the site has no such content.

| Criterion | Level | Result | Evidence |
|---|---|---|---|
| 1.1.1 Non-text content | A | Met after a fix | Decorative icons are hidden from screen readers; the funding bar now says its percentage. Photo slots publish only with alternative text |
| 1.2.1 Audio-only and video-only | A | Does not apply | No audio or video in the code |
| 1.2.2 Captions (prerecorded) | A | Does not apply | No video |
| 1.2.3 Audio description or alternative | A | Does not apply | No video |
| 1.2.4 Captions (live) | AA | Does not apply | No live media |
| 1.2.5 Audio description | AA | Does not apply | No video |
| 1.3.1 Info and relationships | A | Met after a fix | Section titles on Accountability, Our work and About are now headings; no page skips a level (test in `a11y.spec.ts`) |
| 1.3.2 Meaningful sequence | A | Met | Reading order follows the page; the analytics question now comes first, where it is met first |
| 1.3.3 Sensory characteristics | A | Met | No instruction depends on shape, colour or place |
| 1.3.4 Orientation | AA | Met | Works in portrait and landscape; nothing locks it |
| 1.3.5 Identify input purpose | AA | Met after a fix | Name, email, phone and address carry autofill hints; the address hint is now one that a one-line field may use |
| 1.4.1 Use of colour | A | **Open** | The current tab of the phone tab bar, and some links inside text, differ by colour alone or not at all. See "What is open" |
| 1.4.2 Audio control | A | Does not apply | No sound |
| 1.4.3 Contrast (minimum) | AA | **Open** | Text measured at 4.66:1 or more, and example text in fields is now 4.66:1 or more. The large impact figures on the home page are 1.59:1. The faint placeholders for missing content are pale on purpose and go when the content is in |
| 1.4.4 Resize text | AA | Met | 200 % zoom loses nothing |
| 1.4.5 Images of text | AA | Met | Only the logo and the share pictures contain text |
| 1.4.10 Reflow | AA | Met after a fix | At 320 px a long scheme name no longer cuts a pillar page, and receipt details stay on the screen. On a phone a wide admin table scrolls sideways under the page header |
| 1.4.11 Non-text contrast | AA | Met | Field outlines 4.66:1 or more, focus ring 5.53:1 or more |
| 1.4.12 Text spacing | AA | Met after a fix | The header wraps, so the Donate button stays on the screen from 1000 to 1280 px |
| 1.4.13 Content on hover or focus | AA | Met | Nothing appears on hover except the browser's own tooltips |
| 2.1.1 Keyboard | A | Met after a fix | Everything works by keyboard; the phone scheme tiles without an official page now lead to the scheme's own page |
| 2.1.2 No keyboard trap | A | Met | The menu closes with Escape and returns to its button; nothing else holds the focus |
| 2.1.4 Character key shortcuts | A | Does not apply | No shortcuts |
| 2.2.1 Timing adjustable | A | Met | No time limit on the public pages |
| 2.2.2 Pause, stop, hide | A | Does not apply | Nothing moves or updates by itself |
| 2.3.1 Three flashes | A | Does not apply | Nothing flashes |
| 2.4.1 Bypass blocks | A | Met after a fix | The skip link now moves the keyboard in Firefox too; the admin has one |
| 2.4.2 Page titled | A | Met | Every address has its own title in its language |
| 2.4.3 Focus order | A | Met after a fix | The phone menu keeps the focus in WebKit; a link to another page starts at that page; forms, email links, the analytics question and the admin sign-in no longer drop the focus |
| 2.4.4 Link purpose (in context) | A | Met after a fix | "Details" and "Official page" now name their scheme for screen readers. Two links that go nowhere are listed under "What is open" |
| 2.4.5 Multiple ways | AA | Met | Menu, footer, search and sitemap |
| 2.4.6 Headings and labels | AA | Met | Headings and labels describe their section or field |
| 2.4.7 Focus visible | AA | Met | A 2 px ring on every control. The analytics question no longer covers the focused control in Chromium and Firefox; in WebKit it can cover the lower edge of a field until it is answered |
| 2.5.1 Pointer gestures | A | Does not apply | No gesture beyond a tap or the browser's own scroll |
| 2.5.2 Pointer cancellation | A | Met | Actions happen on release (ordinary clicks) |
| 2.5.3 Label in name | A | Met | Spoken names contain the visible words |
| 2.5.4 Motion actuation | A | Does not apply | No motion input |
| 3.1.1 Language of page | A | Met | `lang` is `en` or `hi` on every page |
| 3.1.2 Language of parts | AA | Met after a fix | On Hindi pages every record shown in English is marked English and every Hindi label stays Hindi; names and codes such as CIN are left alone |
| 3.2.1 On focus | A | Met | Focus alone changes nothing |
| 3.2.2 On input | A | Met | Choosing a value sends nothing |
| 3.2.3 Consistent navigation | AA | Met | Same menu, footer and tab bar on every page |
| 3.2.4 Consistent identification | AA | Met | Shared components use the same names everywhere |
| 3.3.1 Error identification | A | Met | Public forms name each problem in text and mark the field; admin messages name the problem in text and, when it is about one field, mark that field and move the focus there |
| 3.3.2 Labels or instructions | A | **Open** | Every field has a label, but public forms do not mark required fields, and the contact form does not say beforehand that an email or a phone number is needed. Admin forms now say "(required)" |
| 3.3.3 Error suggestion | AA | Met | Messages say what to correct |
| 3.3.4 Error prevention (legal, financial, data) | AA | Met after a fix | The donation form checks what was typed and lets the donor correct it before payment; the live payment window was not opened. Admin deletions that happened at once now need a tick first |
| 4.1.1 Parsing | A | Met | W3C has counted this as met for all HTML since 2023 |
| 4.1.2 Name, role, value | A | Met after a fix | The language link's tooltip and the feedback buttons' question are now tied correctly; the rest had names and states |
| 4.1.3 Status messages | AA | Met after a fix | "No schemes match", the unsubscribe and confirm results and the admin's publish result are announced |

## What was fixed besides the table

- The donor's receipt printed as two blank pages. It now prints on one page, and its signature block no longer takes the footer's dark background.
- The folded corner no longer covers words on narrow screens.
- A project with no progress figure showed a bar 38 % full. It now shows no bar until staff enter a figure.
- In Windows contrast themes the menu icon, the chosen options and the progress bar stay visible.
- The analytics question stays on the screen on very small screens and scrolls inside itself.
- The fallback "Page not found" page has a main area and Hindi beside the English. Addresses such as `/ads.txt` answered with a server error; they now say "not found", and so do deeper ones such as `/a.b/projects/test-one`.
- Admin: the language of labels, buttons that say what they act on, and the focus after a refused save. The two-step page says when a code could not be checked instead of calling it wrong, and sign-in does the same for a password.

## What is open, and why

These change what visitors see or need words that the Foundation approves:

1. **Impact figures on the home page** (1.4.3): darken the large numbers from 1.59:1 to at least 3:1.
2. **Phone tab bar** (1.4.1): mark the current tab with more than colour, such as a line or heavier text.
3. **Links that look like the text around them** (1.4.1), and the faint underline of the coral links: underline them clearly.
4. **Contact and other public forms** (3.3.2): say which fields are required, and that the contact form needs an email or a phone number.
5. **Links that go nowhere:** the organisational profile PDF on the Partner page, and "Download as PDF" and "Official page" in the sample texts. They need a file, or should go.
6. **The number of results after filtering** projects and articles is not announced. It needs approved wording. Those filters never leave an empty list.
7. **The public accessibility statement** still says that field outlines are too faint, which is no longer true, and gives 20 December as the date of the last check. It leaves out the open points above. The Foundation approves that text.
8. **Share pictures** carry the organisation's name as their description, not the title drawn in them. This matters only on sites that show the picture.

## What still needs a person

None of this has been done:

- a real screen reader: NVDA with Firefox or Chrome, VoiceOver on an iPhone, TalkBack on an Android phone, in English and in Hindi
- real phones and Safari on a Mac (`docs/device-check.md`)
- voice control, switch control and a screen magnifier
- a real Windows contrast theme
- the admin while signed in, and the live payment window
- the published PDF files

## How to repeat the automated part

`npm run test:e2e --workspace @tanmaysaachi/web` runs axe on every public page, and checks heading levels, the skip link and page changes. Automated checks find only some problems: repeat the keyboard walk after any change to the menu, the forms or the analytics question.
