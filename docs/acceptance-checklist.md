# Acceptance checklist

For the Foundation's testers. It follows the agreement, clause 3, one line for each thing that was promised.
Words in **bold** are the exact words on screen. Longer steps are in [admin-manual.md](admin-manual.md).

Checked against the code on 21 December 2026. The public pages were opened on the test site that day. The admin
screens were checked against the code and the development team's log, not by signing in. The test site was still on a
slightly older version, so small differences are possible until it is updated.

## How acceptance works (clauses 9 and 10)

1. The development team writes to the Foundation when final delivery is ready. That means every Phase 1 feature is on
   the live site, the three training sessions have been held, and the documents have been handed over.
2. The Foundation has **ten working days** to answer in writing: either it accepts, or it sends **one written list** of
   what does not match the agreement. Use the line numbers below, such as "4d".
3. The team corrects those items at no extra cost and sends them back. The ten days then start again, for the corrected
   items only.
4. If nobody answers, the team sends a written reminder. After that the delivery counts as accepted.
5. After final delivery, using the site in live operation also counts as acceptance (clause 9.8). So put open points in
   writing before the public launch.
6. A wish that goes beyond clause 3 is a change request. So is a change to the approved design, because the Foundation
   accepted the website in December 2026. The team first sends a written estimate of time and cost.

You can work through this list on the test site now, before the formal ten days begin.

## Before you start

- Website: **https://test.tanmaysaachi.org**. Admin: **https://test.tanmaysaachi.org/admin**. Never test on the live site.
- You need one administrator account and one editor account. Ask the development team for both, with a password that
  works. The admin has no page where an invited person can set a password.
- You need a phone with an authenticator app for two-step sign-in.
- Use made-up people only. Start every name with `TRAINING` and every web address with `training-`. Use email
  addresses that end in `.example`, unless a line asks you to receive an email.
- In **Settings**, leave the switch **WhatsApp, SMS and email alerts to subscribers** off.
- If a change does not show, wait five minutes and reload the page.
- Most records cannot be deleted. When you finish, select **Withdraw** or **Unpublish** on everything you published.

### Four practice records

Many lines below use these. Make them first. They also test the admin itself.

| Record | How to make it |
|---|---|
| **P1, an article** | **Articles**, **New article**. Web address `training-article`, Kind **Guide**, Reading time `5`. In English fill in **Title**, **Summary**, **Target keyword**, **Topic** and **Body**. Start one line of the body with `## ` to make a heading. Add one line under **Sources and further reading**. **Save**, then **Publish** beside English |
| **P2, a project** | **Projects**, **New project**. Web address `training-project`, a Pillar if the list has one, Status **Active**, **Start date** written as `2027-01-15`, a title and a summary. **Save**. Under the budget: one line, **Add line**. Under the giving tiers: **Add tier**. Under the objectives: two objectives, **Add**. **Publish** beside English |
| **P3, a scheme** | Open a real scheme on its official page. **Schemes**, **New scheme**. Web address `training-scheme`, **State** `central`, Category, **Women's relevance: Women only**, Source name, Official page link, Licence, **Fetched on** written as `2026-12-21`, Name, Plain-language summary. **Save**. Under **Amount bands**: a label, a minimum and a maximum, **Add band**. Tick **I checked these details against the official page today**, **Mark verified**, then **Publish** beside English |
| **P4, a picture** | **Media**, **Upload**. A photo of an object, with no people. Write English and Hindi **Alt text**, then **Upload**. Leave the art direction boxes empty |

### What "State today" means

| Words | Meaning |
|---|---|
| Works on test | It is on the test site. Your check confirms it |
| Works on test, sample content | The page works, but it shows sample text until the Foundation publishes real records |
| Waits for … | Built. It cannot be tried fully until the named thing arrives |
| Live only | It is switched off on the test site on purpose |
| Not built | It is in the agreement and does not exist yet |

Write **OK**, **Not OK** or **Not checked** under Result.

## 3.1 Public website

### The approved design

| No. | What was agreed | How to check it | What you should see | State today | Result | Notes |
|---|---|---|---|---|---|---|
| 1a | The approved design, on computer and phone | Open the approved design file beside the site. Compare each page below, first on a computer, then on a phone | Same layout, lettering, colours and behaviour. One known change: the outlines of form boxes are darker, so that people with weak sight can see them | Works on test. The darker outlines reach the test site with its next update | | |

### The fifteen pages

Open each address after `https://test.tanmaysaachi.org`. Then change `/en` to `/hi` and look again.

| No. | What was agreed | How to check it | What you should see | State today | Result | Notes |
|---|---|---|---|---|---|---|
| 1b | Home | `/en`. Type a question under **Tell us what you need** and select **Find** | All the sections of the design. The box always shows the same sample answer, marked "Illustrative response". Real answers by computer are outside Phase 1 | Works on test, sample content. The sample answer does not go away by itself: the Foundation has to decide about it before launch | | |
| 1c | Schemes index | `/en/schemes`. Publish P3 first, then try the filter buttons | P3 in the list, with its source and the date it was checked | Works on test, sample content. With no scheme published, the page shows sample schemes and sample figures such as "142 entries live" | | |
| 1d | Scheme detail | Select the name of P3 in the list | The summary, the amounts, the source, the licence, the checked date and the link to the official page | Works on test. This page was not in the approved design file, so its look needs the Foundation's approval | | |
| 1e | Knowledge base | `/en/knowledge`. Publish P1 first. Choose a topic. Search for a word | P1 in the list. The search opens the results page | Works on test, sample content | | |
| 1f | Article | Open P1. Answer **Was this useful?** | Headings, a contents list, sources and "Thank you. Feedback decides what we write next." | Works on test, except **Download as PDF**. The approved design has it. The sample article shows a link that does nothing, and a real article has no link. Not built | | |
| 1g | Our work | `/en/work` | The pillars, each with its status | Works on test, sample content | | |
| 1h | Pillar detail | `/en/work/womens-economic-independence` | What we do, what we measure, related schemes, projects | Works on test, sample content. The development team loads pillars and links schemes to them | | |
| 1i | Projects index | `/en/projects`. Publish P2 first. Use the status buttons | P2 in the list. The buttons narrow the list | Works on test, sample content | | |
| 1j | Project detail | Open P2 | The facts, the budget, the giving amounts, the locked objectives | Works on test, except one part: under **What we will do**, every project shows the sample sentence "The intervention, stepwise, in plain language." The admin has no box for this text. Every other part that is left empty also shows sample text | | |
| 1k | Partner | `/en/partner` | The three routes, and the registrations as the Foundation holds them | Works on test, except one link: **Download the one-page organisational profile (PDF)** leads nowhere | | |
| 1l | Accountability | `/en/accountability` | Registrations, governance, reports, policies, what we haven't proven | Works on test. Four policies open. Names, reports, claims and registration numbers wait for the Foundation's text and numbers. The CIN and the NGO Darpan ID show a dash here, while the privacy notice already prints both | | |
| 1m | About | `/en/about` | The Foundation's story, values and team | Works on test. The team still shows "Name" and "Role" until the Foundation's names are loaded, and the founding photograph is still a description of the picture | | |
| 1n | Give | `/en/give` | Amounts, how often, where it should go, the details form | Works on test. See 8a for payment | | |
| 1o | Contact | `/en/contact` | Seven subjects, the form, the Foundation's contact details | Works on test. See 7a | | |
| 1p | Gallery | `/en/gallery` | Published photographs only | Works on test | | |

### Supporting and legal pages

| No. | What was agreed | How to check it | What you should see | State today | Result | Notes |
|---|---|---|---|---|---|---|
| 1q | Page not found (404) | Open `/en/any-wrong-address` | "We couldn't find that page.", with links onward | Works on test. Its look needs the Foundation's approval | | |
| 1r | Server error | Ask the development team to show it on a shared screen. It cannot be caused by hand | A calm message and a way back | Built. Its look needs the Foundation's approval | | |
| 1s | Search results | `/en/search`. Search for a word that is in P1 | P1 in the results. A nonsense word gives "Nothing published matches" | Works on test | | |
| 1t | Unsubscribe | Open the stop link in a newsletter or alert email. Without an email, open `/en/unsubscribe` | With a link: the person is taken off the list. Without one: "We could not find that subscription" | The page works on test. The full path waits for the email account (7d) | | |
| 1u | Email preference centre | Open the preferences link in an email. Without an email, open `/en/preferences` | With a link: the person's choices, which they can change. Without one: a note that says to use the link in an email | The page works on test. The full path waits for the email account (7d) | | |
| 1v | Privacy notice | `/en/privacy` and `/hi/privacy` | The Foundation's text | Works on test. The Foundation should read it again against what the site really does: the text says that donors give their PAN, but the site asks for none, and it does not name Google Analytics or the email service | | |
| 1w | Terms of use | `/en/terms` | The Foundation's text | Waits for the Foundation's text. Shows "This page is awaiting the Foundation's text." | | |
| 1x | Donation policy | `/en/donation-policy` | The Foundation's text | Waits for the Foundation's text | | |
| 1y | Refund and cancellation policy | `/en/refund-policy` and `/hi/refund-policy` | The Foundation's text | Works on test. The text says that a monthly gift can be stopped with "the cancellation link in any receipt". Receipts have no such link | | |
| 1z | Grievance redressal | `/en/grievance` | The procedure and a named officer | Waits for the Foundation's text and the officer's name | | |
| 1aa | Attributions | `/en/attributions`, after P3 is published | P3 with its source, page, licence and date | Works on test | | |
| 1ab | Accessibility statement | `/en/accessibility` | What was checked, the known gaps, how to report a problem | Works on test. The wording is the development team's, and the Foundation has to approve it. After the next update of the test site its line about faint outlines of form fields is out of date (1a) and has to go | | |

### Phones and browsers

| No. | What was agreed | How to check it | What you should see | State today | Result | Notes |
|---|---|---|---|---|---|---|
| 1ac | Works from 360 pixels wide | Open the pages above on a small phone, held upright | Nothing moves sideways and nothing is cut off | Works on test. The automatic tests check four widths, from 360 pixels up | | |
| 1ad | Android 7 and iOS 14, and newer | Follow [device-check.md](device-check.md) on a real Android 7 phone and a real iOS 14 phone | Every box filled in | Waits for a person who has these two phones. On iOS 14.0 to 14.4 some items may sit too close together | | |
| 1ae | The current and previous version of the main computer browsers | Open the home page and the contact page in Chrome, Edge, Firefox and Safari | The same page in each | Works on test. The automatic tests use the engines of Chrome, Firefox and Safari, current version only | | |

## 3.2 Two languages

| No. | What was agreed | How to check it | What you should see | State today | Result | Notes |
|---|---|---|---|---|---|---|
| 2a | English and Hindi, each on its own address | Open `/en/about` and `/hi/about` | The same page, in each language | Works on test. The Foundation approved the Hindi on 21 December 2026 | | |
| 2b | Language switch | On any page select **हिंदी**. Then switch back | The same page in the other language. A search keeps its words | Works on test | | |
| 2c | Correct language information for search engines (hreflang) | After launch open `/sitemap.xml` on the live site | Each address with its English and Hindi version | Live only. The test site is closed to search engines, so its list is empty. A local copy with search switched on listed both languages for every page | | |
| 2d | Dates and rupee amounts in each language's form | Open P2 and P3 in both languages. Write a Hindi version first and publish it | Dates and amounts such as ₹1,00,000 read correctly in both languages | Works on test | | |
| 2e | Free Devanagari lettering, checked on every part | Read five Hindi pages on a phone and on a computer | No broken letters, nothing cut off, comfortable to read. The font is Noto Sans Devanagari | Works on test | | |
| 2f | Each record is published by language, and English shows where there is no Hindi | Open P1 in Hindi. Then in the admin write the Hindi title and body, **Save**, and **Publish** beside Hindi. Open it in Hindi again | First the English text. Then the Hindi text | Works on test | | |

## 3.3 Admin

| No. | What was agreed | How to check it | What you should see | State today | Result | Notes |
|---|---|---|---|---|---|---|
| 3a | Sign-in | Open `/admin`. Enter **Email** and **Password**, **Sign in**. The first time: **Set up two-step sign-in**, scan the code, type the **Six-digit code**, **Continue** | The **Dashboard**. A wrong password or an old code is refused | Works on test. An invited person cannot set their own password yet: that page is not built | | |
| 3b | Two roles | Sign in as the editor. Look at the menu | No Subscribers, Donations, Receipts, Redirects, Users, Message templates or Settings | Works on test | | |
| 3c | Access control in the database itself | As the editor, open `/admin/donations` by typing the address. For the database part, ask the team for the latest report of the database tests | "No access". The report shows every access test passed | Works on test. The tests run on every change | | |
| 3d | Manage schemes | P3. Change the summary, **Save**, look at the site, then **Withdraw** | Each change shows. After **Withdraw** the scheme is gone from the site | Works on test | | |
| 3e | Manage articles | P1. The same steps | The same | Works on test | | |
| 3f | Manage projects | P2. After publishing, try to change an objective. Then use **New dated addition** and **Add** | The objective is locked. The addition shows on the site with its date | Works on test | | |
| 3g | Manage site pages | **Site pages**. Open a page. The legal pages that are not written yet have a **Write it** link | The page opens for writing, with **Save** and **Publish**. Publish only text the Foundation has approved | Works on test | | |
| 3h | Manage the organisation record | As administrator, **Organisation record**. Change one detail, **Save**, look at `/en/contact`, then change it back | The site shows the change | Works on test. The registrations that visitors see are a separate list, which the development team loads | | |
| 3i | Media library: upload, sizes made automatically, alt text | P4. Then save the picture's page without alt text | The picture is stored and smaller copies are made. Empty English alt text is refused | Works on test | | |
| 3j | Art direction notes beside each picture place | Open P4 and look at the five **Art direction** boxes | Each box shows the design brief for that place | Works on test | | |
| 3k | Consent register, and no picture without consent | On P4, before recording consent, look at **Publish**. Then fill in **Record consent**, select **Record consent**, then **Publish** | **Publish** is greyed out, with "Publishing needs a named consent on file". After the consent it works | Works on test | | |
| 3l | Draft and published | Make a second article and only **Save** it. Look for it on the site | "English: Draft". It is not on the site | Works on test | | |
| 3m | Figures: use of the site, most viewed content, number of enquiries | **Analytics** | Enquiries by week, "Was this article helpful?", visitors, most viewed pages, Google searches | Works on test. The Google figures are 0, because nothing has been counted yet. Counting visits starts on the live site | | |

## 3.4 Government schemes

Checking schemes against the official page is the Foundation's own work (clause 7.5).

| No. | What was agreed | How to check it | What you should see | State today | Result | Notes |
|---|---|---|---|---|---|---|
| 4a | A framework for reading sources, with a nightly job | As administrator, **Scheme sources**, **New source** | A form with **Reader**, **Address to read** and **Licence or reuse terms**. The list shows the note "Nightly ingestion is switched off" | Built. Live only: the job is set up after launch ([launch.md](launch.md), part 11) | | |
| 4b | Reading myScheme, the Press Information Bureau (PIB) and NITI Aayog's women's platform | On live, after set-up: open **Scheme sources** the next morning | A healthy source, with the time of its last run | **PIB:** built, and read successfully by hand on 13 December 2026. **myScheme:** waits for written permission from the Digital India Corporation (MeitY). **NITI Aayog:** waits for written permission. The Foundation asks for both. Until then staff use **Schemes**, **Import** | | |
| 4c | Field by field comparison: only changes go to review | Ask the team to show it on a local copy with made-up records. On live: open an entry in the review queue | Changed fields are marked "(changed)". Nothing on the site has changed | Built. The test site has no job running, so its queue is empty | | |
| 4d | Review screen, side by side | **Schemes**, **Review queue**. Open an entry | **On the site now** beside **Proposed**, the link **Check the official page**, and the buttons **Approve and publish** and **Reject change** | Built. The queue on test is empty: "Nothing waiting." See it as in 4c | | |
| 4e | Suggests which schemes matter for women, and a person confirms | On the review screen of 4c. Also try to publish a scheme with Women's relevance "Not confirmed" and look at `/en/schemes` | A "Women-relevance suggestion" with its reasons. Different spellings of a tag, such as Woman and Women, count as the same tag. An unconfirmed scheme is not in the public list | Built. See it as in 4c. The Hindi words the check uses still need the Foundation's review | | |
| 4f | Drafted summaries and Hindi, for a person to correct | On the review screen, once the Google language model is connected | Drafts marked as drafted by AI. They are never published by themselves | Waits for access to Google's language model on the Foundation's cloud account. It has not been tried with the real service | | |
| 4g | A notice on the page when nobody has checked a scheme for 90 days | Ask the team to show it on a local copy. A date in the past cannot be typed in the admin | "Not checked by a person in over 90 days. Confirm every detail on the official page before you act on it." | Built | | |
| 4h | Health of each source, with alerts when one fails | **Dashboard** and **Scheme sources** | Healthy, Degraded, Failing or Switched off for each source. One email when a source stops, one when it works again | The screens work on test. The emails wait for the email account and the nightly job | | |
| 4i | Where each entry came from, shown on a public page | Fill in the source, address, date and licence on P3. Open `/en/attributions` | All four details | Works on test | | |

## 3.5 Search engines

To look at the hidden details of a page, right-click it, choose **View page source**, and search in that window.

| No. | What was agreed | How to check it | What you should see | State today | Result | Notes |
|---|---|---|---|---|---|---|
| 5a | Title, description, main address and sharing details for each page, with a live preview | **Search and sharing**. Choose About, English. Type a **Title** and a **Description**, **Save**. Open `/en/about` | **Search result preview** follows your typing. The browser tab shows the new title. Empty the fields and save to go back | Works on test | | |
| 5b | Hidden labels for search engines: organisation, articles, guides, questions, schemes | In the page source search for `"@type"` on the home page, on P1, on P3, and on `/en/ask` after publishing a question with an answer | `Organization`, `Article`, `GovernmentService`, `FAQPage` | Works on test | | |
| 5c | Site map, robots file, and hiding a single page | Open `/robots.txt` and `/sitemap.xml`. In **Search and sharing** open a page and tick **Hide this page from search engines** | On test: `Disallow: /` and an empty map, on purpose. On live: open to search, except the admin | Live only. A local copy with search switched on gave the right files | | |
| 5d | Redirects, with import | As administrator, **Redirects**, **New redirect**: old address `/training-old`, new address `/about`, **Save redirect**. Open `/en/training-old`. Then try **Import** | You land on About, within about a minute. Then delete the redirect | Works on test | | |
| 5e | A picture made for sharing | Open `/en/opengraph-image`. Then paste the address of P1 into a WhatsApp chat with yourself | A picture with the Foundation's logo and the page's title | Works on test. The chat preview itself was not tried | | |
| 5f | Google Analytics and Search Console figures in the admin | **Analytics** | Both parts show figures, not "Not connected" | Works on test. The figures are 0 until the live site counts visits | | |
| 5g | A score for a chosen keyword | Open P1. Fill in **Target keyword** and look at **Content check** | A score out of 100, with **Done** and **To fix**. It changes as you type | Works on test | | |
| 5h | Suggestions for links between our own pages | Open P1 and look at **Suggested links** | Related schemes, articles or projects | Works on test. It needs a few published records | | |
| 5i | A regular scan for broken links | **Broken links**, after the first Sunday scan on live | A list of broken links with the pages they are on | Built. Live only. On test the page says "No scan has run yet." | | |
| 5j | Keyword rank tracking, with a running cost, on the Foundation's own account, that can be switched off | There is nothing to check | — | **Not built.** There is no screen, no setting and no cost counter. It also needs an account with a search rank data provider, if the Foundation wants it at launch. Leaving it out needs a written agreement signed by both sides (clause 5) | | |
| 5k | Suggested alt text, and lighter pictures | Open P4 after recording its consent. Look for **Suggest alt text** | With the language model connected: a suggestion to correct. Pictures are always made smaller | Lighter pictures work on test. Suggestions wait for Google's language model, as in 4f | | |

## 3.6 WhatsApp and SMS

| No. | What was agreed | How to check it | What you should see | State today | Result | Notes |
|---|---|---|---|---|---|---|
| 6a | WhatsApp Business through an approved provider, with message templates | As administrator, **Message templates**. After the account is connected: ask for alerts by WhatsApp on `/en/schemes` | A list of messages, with channel, language and status. Later: a message on your phone | The template screen works on test. Sending waits for the Foundation's verified WhatsApp Business account, its sender number, and wordings approved by the provider | | |
| 6b | SMS through the Foundation's own account | After the account is connected: ask for alerts by SMS | A message on your phone | Waits for the Foundation's SMS account and its registration for SMS in India (DLT). No provider is chosen, so the connection has to be fitted to the provider's rules | | |
| 6c | Alerts about deadlines and changes, by state and category | On `/en/schemes` go to **Scheme alerts**. Look at the choices | A choice of states, and of categories once schemes with a category are published | The form is on test. Sending waits for the email account and the hourly job on live | | |
| 6d | Sign-up by phone or email, without an account | Fill in an email address you can read and select **Send me alerts** | "Check your email.", and an email with a link to confirm | Waits for the email account. Until then the form answers "We could not set up alerts just now." Phone numbers can be used once 6a or 6b is ready | | |

## 3.7 Forms and email

| No. | What was agreed | How to check it | What you should see | State today | Result | Notes |
|---|---|---|---|---|---|---|
| 7a | Contact form, with routing across seven subjects | Send made-up enquiries from `/en/contact` for different subjects, not more than five in an hour. Then open **Enquiries** and filter by **About** | "Thank you. Your enquiry has reached us." Each enquiry has its subject. You choose its **Owner** by hand | The form and the filter work on test. **Automatic routing is not built:** every notice goes to one email address, and nobody is chosen automatically. The Foundation should say whether that is enough | | |
| 7b | The version of the consent notice is kept | Open one of these enquiries | "notice version", with a code | Works on test | | |
| 7c | Newsletter with confirmation by email, and groups of interest | `/en/newsletter`: your email, one interest, **Sign up**. Open the link in the email. Then **Subscribers** in the admin | "Check your email." After the link, the person counts as confirmed, with the interest | Waits for the email account. Until then the form answers "We could not sign you up just now." The site collects addresses. Nobody has decided yet how newsletters are written and sent | | |
| 7d | Email set-up and templates | After the email account is connected: repeat 7a, 7c and 6d with your own address | A notice to staff, a confirmation, an alert sign-up | Waits for the Foundation's email account and the records that let it send from its own domain. No real email has been sent yet. The emails are written in English only | | |
| 7e | Callback form | `/en/callback`: fill it in, **Request a callback**. Then **Enquiries**, **Show: Callbacks** | "Thank you. We have your number." The request is in the list | Works on test | | |

## 3.8 Donations

| No. | What was agreed | How to check it | What you should see | State today | Result | Notes |
|---|---|---|---|---|---|---|
| 8a | The Give button leads to the payment page of the Foundation's own gateway | `/en/give`, made-up details, **Continue to payment** | Today: "Thank you. Online giving opens soon." and nothing is charged. Later: the gateway's payment page | Waits for the Foundation's payment gateway account to be activated. It has never been tried with a real account | | |
| 8b | Record a gift by hand | As administrator, **Donations**, **Record a gift**: ₹1, a date, an **Audit note** that says TRAINING, **Record** | The gift is in the list. A recorded gift cannot be deleted, so one is enough | Works on test | | |

The admin also issues receipts and prepares Form 10BD and 10BE. The agreement does not ask for these (clause 4), so
they are not part of this list. The accountant must check them before they are used.

## 3.9 Quality and handover

| No. | What was agreed | How to check it | What you should see | State today | Result | Notes |
|---|---|---|---|---|---|---|
| 9a | Work towards WCAG 2.1 AA, with one audit and its corrections | Read `/en/accessibility`. Use three pages with the Tab key only. Ask the team for the audit notes | Everything can be reached and the marked item is easy to see | The audit and its corrections are in the log (20 and 21 December 2026). There is no separate audit report yet. No test with a real screen reader yet | | |
| 9b | Speed and page weight, against an agreed target | Ask the team for the latest measurements | Each page within the target | **The target itself waits for the Foundation's agreement.** The design document proposes 2.5 seconds, about 400 KB without photographs, and under 100 KB of scripts. Measured on 21 December 2026, in the log: 2.0 to 2.6 seconds on a simulated slow phone; 245 to 273 KB in English and 368 to 397 KB in Hindi, on the version that reaches the test site next; about 145 KB of scripts, which is over the proposal | | |
| 9c | Tests on browsers and devices | Ask for the latest automatic test report. See 1ad for real phones | All tests passed | The automatic tests run on every change. Real phones: waiting (1ad) | | |
| 9d | Security review | Ask the team to go through the results with you | Each point closed, or listed as open | Done on 20 December 2026. The results are in the log | | |
| 9e | Written documents | Open [architecture.md](architecture.md), [operations.md](operations.md) and [admin-manual.md](admin-manual.md) | How it is built, how it is run, how staff use it | Written. Some lines need an update before handover | | |
| 9f | Three training sessions, recorded | [training.md](training.md) is the plan | Three sessions held, and three recordings | Waits for dates and people | | |
| 9g | Help during acceptance testing | Send your questions and your written list to the development team | An answer to each point | This list is part of it | | |

## What is missing, and from whom

| Missing | From whom | Lines |
|---|---|---|
| Payment gateway account, activated | The Foundation, from its gateway | 8a |
| Email account, and the domain records that go with it | The Foundation, from the email provider | 1t, 1u, 4h, 6c, 6d, 7c, 7d |
| WhatsApp Business account, sender number, approved wordings | The Foundation, from the WhatsApp provider | 6a |
| SMS account and registration of sender and wordings (DLT) | The Foundation, from an SMS provider of its choice | 6b |
| Written permission to read myScheme | The Digital India Corporation (MeitY), asked by the Foundation | 4b |
| Written permission to read the women's platform | NITI Aayog, asked by the Foundation | 4b |
| Search rank data account, only if wanted at launch | The Foundation | 5j |
| Access to Google's language model | The Foundation's cloud account | 4f, 5k |
| Terms, donation policy, grievance procedure and officer | The Foundation | 1w, 1x, 1z |
| Team names, registration numbers, reports, projects, articles, pillars | The Foundation | 1b, 1e to 1m |
| Agreement on the speed and page weight target | The Foundation | 9b |
| An Android 7 phone and an iOS 14 phone, and someone to use them | The Foundation and the development team | 1ad |
| Not built: rank tracking, choosing a password, PDF of an article, profile PDF, "What we will do" on a project, automatic routing | The development team, unless both sides agree otherwise in writing | 5j, 3a, 1f, 1k, 1j, 7a |

## Not part of Phase 1 (clause 4)

Please do not list these as missing:

- answers by artificial intelligence, and voice;
- visitor accounts, saved items, and pages of their own for participants, donors or partners;
- our own checkout page, automatic receipts, monthly mandates and tax certificates;
- reading state government portals; entering or checking scheme records for the Foundation;
- approval steps, a log of who changed what, and tracking of answer times for enquiries;
- fundraising pages, mobile apps, and automatic chat on WhatsApp or other messaging services;
- courses, event registration, volunteer planning, and a link to accounting software;
- other languages, writing or translating text, photography, print and social media design, and legal drafting;
- advice on search engines, content plans, link building and advertising;
- the cost of outside services.
