# Tanmaysaachi admin: staff manual

For Foundation editors and administrators. It describes the admin as built on 22 December 2026.
Words in **bold** are the exact labels on screen. To practise with made-up records, see `training.md`.

**Find your task**

| I want to | Section |
|---|---|
| Sign in, or fix a sign-in problem | [1](#1-sign-in) |
| Know what editors and administrators can do | [2](#2-the-menu-and-the-two-roles) |
| Save, publish or take something off the site | [3](#3-how-saving-and-publishing-work) |
| Write an article, a legal page or a pillar | [4](#4-articles-site-pages-and-pillars) |
| Add or complete a project | [5](#5-projects) |
| Add, check or approve a scheme | [6](#6-schemes) |
| Upload a picture or record consent | [7](#7-media-library) |
| Change search titles, find broken links, redirect an old address | [8](#8-search-sharing-links-and-redirects) |
| Change the Foundation's details, documents or figures | [9](#9-organisation-record-documents-metrics-and-unproven-claims) |
| Write the questions on the Ask page | [10](#10-questions) |
| Answer an enquiry, delete someone's details | [11](#11-enquiries-and-subscribers) |
| Record a gift, issue a receipt, prepare Form 10BD | [12](#12-donations-and-receipts) |
| Add a colleague, change a switch, choose who receives enquiries | [13](#13-users-message-templates-and-settings) |
| Understand a refusal message | [14](#14-messages-you-may-see-anywhere) |

**Not connected yet.** These screens exist, but the outside service behind them is not set up:

| Part | What that means today |
|---|---|
| WhatsApp and SMS alerts | Nothing is sent on either channel |
| Razorpay (online gifts) | The Give page saves what a visitor wanted to give but takes no money. Record gifts by hand |
| Google Analytics and Search Console | The test site shows Google's figures. They are 0 until the live site counts visits. The live site is not connected yet |
| Keyword ranks | You can list keywords, but no position is looked up |
| Vertex AI drafts | No drafted scheme summaries and no suggested alt text. Write them yourself |
| Nightly scheme reading, alert sending and the deletion of old details | Run only by hand, by the development team |
| The **Search indexing** switch in **Settings** | It says "Not connected yet". Changing it does nothing |

To see what is set up on the site you are using, an administrator opens **Settings** and reads **Integrations**.
**Configured** means the details are present. It does not mean someone has tested the connection.

## 1. Sign in

The admin is at `/admin` on the website. No public page links to it.

### First time

1. Open the link in the invitation email and select **Continue**. The link works once, for one hour.
2. Type a **New password** of at least 12 characters and select **Save password**, then **Continue**.
3. Select **Set up two-step sign-in**.
4. Open an authenticator app on your phone, such as Google Authenticator or Microsoft Authenticator. Scan the QR code, or type in the **Key**.
5. Type the **Six-digit code** from the app and select **Continue**.

After that, go to `/admin`: every sign-in asks for your password and the current code. Closing the browser normally ends your sign-in, but some browsers restore it. To leave, always select **Sign out** in the side menu (on a phone, select **Menu** first).

### If it does not work

| You see | Do this |
|---|---|
| "That email and password do not match a staff account." | Check both. Use the email you were invited with |
| "This link has expired or was already used. Ask for a new one below." | Select **Ask for a new link**. This also works for an invitation |
| "This address is not complete. Open the link from the email again." | Select the link in the email itself; a copied address may be cut off |
| "That code did not work. Codes change every 30 seconds; try the current one." | Wait for a new code. If it keeps failing, set your phone's clock to automatic |
| "Sign-in could not be checked…" or "The code could not be checked…" | The site got no answer about your password or code. Check your internet connection and try again. If it keeps happening, tell the development team |
| "Could not start two-step set-up. Try again." | Try again. If it keeps happening, tell the development team |
| **No access** | Your account is switched off, or the page is for administrators. Ask an administrator |
| "Sign-in is not available in this environment." | The site is not connected to its database. Tell the development team |

### Change or reset your password

- **Signed in:** select **Change password** in the side menu, above **Sign out** (on a phone, select **Menu** first). Type the new password and the current **Six-digit code**, then select **Save password**.
- **Forgotten:** on **Staff sign-in** select **Forgotten your password?**, enter your email and select **Email me a link**. Open the link within one hour, select **Continue**, and choose a new password as above. The page gives the same answer for every address, so check that you typed yours correctly.

A new password signs the account out on every other device. If you get "Too many requests", wait an hour.

**Not connected yet:** the invitation and reset emails lead to these pages only after the project owner has set them up in Supabase (`operations.md`, "Invitation and password emails").

**Lost phone:** a new password does not replace the code. Someone with access to the Supabase dashboard must remove the old authenticator; you then set up a new one at the next sign-in. The Foundation and the development team still have to decide who that is after handover.

## 2. The menu and the two roles

Your name and role are in the side menu. Items marked * show only to administrators.

| Group | Items |
|---|---|
| Overview | Dashboard, Analytics |
| Content | Site pages, Pillars, Projects, Articles, Schemes, Scheme sources, Questions, Media, Search and sharing, Broken links, Keyword ranks |
| Organisation | Organisation record, Documents, Metrics, Unproven claims, All content (read-only) |
| Inbox | Enquiries, Subscribers*, Donations*, Receipts* |
| Administration* | Redirects*, Users*, Message templates*, Settings* |

Editors can open everything without a star. Inside those pages, only an administrator can:

- change the **Organisation record** or a scheme source;
- adjust a giving tier, or see what a project has raised;
- withdraw consent for an image;
- set the monthly limit for keyword ranks;
- delete an enquiry.

**Dashboard** opens after sign-in. It shows scheme changes waiting for review, published schemes due for checking, new enquiries and the health of the scheme sources. Start your day there.

**Analytics** shows enquiries and callbacks for the last 12 weeks, and the answers to "Was this article helpful?". Google's visitor and search figures show there too, once Google is connected. The visitor figures count only people who accepted analytics cookies, so real numbers are higher.

## 3. How saving and publishing work

Articles, site pages, pillars, projects and schemes all work this way.

1. **Save first.** Saving a new record makes a draft that only staff can see.
2. **Publish English**, with the **Publish** button beside it.
3. **Publish Hindi** separately, if it is written. Hindi is always written or corrected by a person.

Good to know:

- **Saving a published record changes the site.** There is no separate draft of a published text, and no preview. Write long changes elsewhere, then paste them in.
- **Withdraw** takes a language off the site and keeps your text. At busy times an old copy can show for up to five minutes.
- **Most records cannot be deleted**, only withdrawn. This covers articles, site pages, pillars, projects, schemes, images, documents, metrics and unproven claims.
- Hindi is saved only when it has a title. Emptying the Hindi title does not remove saved Hindi: use **Withdraw**.
- If a save is refused, your text stays in the form. A chosen file does not: choose it again.
- **Web address** is the last part of the page's link, for example `stitching-centre`. Changing it on a published record breaks old links, so ask an administrator to add a redirect ([section 8](#8-search-sharing-links-and-redirects)).

| You see | Why |
|---|---|
| "Publish English first." | Hindi cannot go out alone |
| "Write the Hindi version first." | No Hindi is saved yet |
| "The web address may use only lower-case letters, numbers and single hyphens." | Remove spaces, capitals and other signs |
| "An English title is required." | Every record needs one |

## 4. Articles, site pages and pillars

### How to lay out the text

In a **Body** field, leave a blank line between paragraphs. Start the lines like this:

| To get | Type |
|---|---|
| A heading | `## Who can apply` |
| A bullet list | `- ` before each line |
| Numbered steps | `1. `, `2. ` before each line |
| A table | a vertical bar with a space on each side between the columns, one row per line |

You cannot put a link inside the text. Use **Related schemes** and **Sources and further reading**.

### How to publish an article

1. Open **Articles** and select **New article**.
2. Fill in **Web address**, **Kind** and **Reading time (minutes)**.
3. If it helps the reader, list **Related schemes** by web address, with commas between them.
4. Under **Sources and further reading**, write one source per line: title, web address and date, with a vertical bar between them. The date is optional.
5. In **English**, write the **Title**, **Summary** and **Body**. **Topic** and **Side note** are optional.
6. Select **Save**, then **Publish** beside English.

| You see | Do this |
|---|---|
| "Reading time must be a whole number of minutes." | Type `5`, not `5 min` |
| "No scheme has the web address …" | Check the spelling against the **Schemes** list |
| A message starting "Source line 2:" | Correct the line it names. Addresses start with `https://` and dates look like `2026-12-20` |

**Content check**, under the text, scores it out of 100 for search. Fill in **Target keyword** (the words people would type into Google, never shown on the site) and correct the lines marked **To fix**. You can publish with any score. **Suggested links** names related items; it reads the last saved text.

Every article has a **Download as PDF** link. It opens the reader's own print window, where they choose to save as PDF or print. The copy carries the article's web address, dates and sources; you prepare nothing for it.

### How to publish a legal or About page

1. Open **Site pages**. Missing legal pages are listed first. Select **Write it** beside one, or open an existing page.
2. Write the **Title** and **Body**, then save and publish.

For a new page, choose in **Page** which page of the site the text is for. Until a legal page is published, the site says "This page is awaiting the Foundation's text." The accessibility page shows a built-in statement instead.

### How to change a pillar

The development team creates pillars. You change them.

1. Open **Pillars** and choose one.
2. Change the **Status** (Active, In design, Planned), the **Order** or the text. Under **What we will measure**, write one item per line, in the same order in both languages.
3. Select **Save**, then publish if it is not yet public.

The **Hero image** shows on this pillar's page once the picture is published in [Media](#7-media-library); in Hindi it also needs Hindi alt text. Without one, the page shows the picture chosen in Media for pillar pages, or no picture if none is chosen. Projects and related schemes appear on the page only when the pillar has some.

## 5. Projects

### How to publish a project

1. Open **Projects** and select **New project**. Fill in **Web address**, **Pillar** and **Status**, the facts you know (**Location**, **State**, **District**, **Participants**, **Start date**, **Delivery partner**, **Progress (%)**) and the English text.
2. In **The problem**, describe the need in this place. In **What we will do**, give the steps. Use **What we do not know yet** for exactly that. All three show on the site.
3. Select **Save**. More sections now appear.
4. **Budget (cost lines):** enter **Line**, **Cost per unit (₹)** and **Quantity**, then select **Add line**.
5. **Giving tiers:** choose a **Cost line** and **Units**, then select **Add tier**. The amount is worked out from the cost line.
6. **Objectives:** add each one under **New objective**. **Finish these before step 7. They lock when you publish.**
7. Select **Publish** beside English.

Cost lines, objectives and additions are in English only.

The project's page shows only what you filled in. A part you leave empty, such as the district, the budget or **What we will measure**, does not appear on it.

Two ticks change what visitors see. **Featured** puts the project first on the Projects page and on the home page; if several are ticked, the newest shows. **Show the amount raised to visitors** is off unless you tick it. The Foundation chose not to show amounts raised, so agree it before you tick it.

### Why published objectives are locked

Donors must be able to compare what was promised with what happened. Once a project is published, nobody can edit or remove an objective, administrators included. This is by design, not a fault.

If the plan changes, write a **New dated addition** and select **Add**. The site shows the first list and each addition with its date. An addition cannot be edited or removed either, so read it twice before you add it. Do not withdraw a project to change its objectives. If one is wrong, add a dated correction.

### How to complete a project

1. Write **Outcomes**, **How the money was used** and **Shortfall note** in English. If nothing fell short, say so.
2. Set **Status** to **Completed** and save.

### Administrators: adjust a giving tier

Type the amount in **Adjust to ₹**, give a **Reason** and select **Adjust**. The site shows the tier as adjusted, with the first amount, the date and your reason. **Clear adjustment** undoes it. **Raised** on this page shows recorded gifts less refunds.

### Refusals

| You see | Do this |
|---|---|
| "A completed project needs outcomes, utilisation and a shortfall note before it can be published." | Fill in all three in English |
| "Progress must be a whole number from 0 to 100." | Type `40`, not `40%` |
| "Participants must be a whole number." | Digits only |
| "Write the start date as YYYY-MM-DD." | For example `2026-12-20` |
| "A cost line needs a label, a cost per unit above zero and a whole quantity." | Fill in all three |
| "Remove the giving tiers made from this cost line first." | Remove those tiers, then the line |
| "Units must be a whole number of at least 1." | Type 1 or more |
| "An adjustment needs an amount above zero and a reason." | Fill in both |

## 6. Schemes

**Two rules the database enforces.** Nothing is published without a source and a named person who checked it. No text may tell a reader they are eligible: say who the scheme is for.

### How to add a scheme

1. Open **Schemes** and select **New scheme**.
2. Fill in **Web address**, **Status** and **State** (a code such as `IN-MH`, or `central`).
3. Copy the source: **Source name**, **Official page link**, **Licence**, **Fetched on**. Add the **Closing date** if the official page gives one. Leave **Other details (JSON)** as `{}`.
4. Set **Women's relevance** after checking the official page. **Only "Women only" and "Women given priority" appear in the public lists and send alerts.** A "General" scheme can be opened only by its own link.
5. Write the **Name** and **Plain-language summary** in English, then save.
6. Add **Amount bands** if there are any. If the source gives no figure, copy its words into **Source wording if no figure**.

### How to verify and publish

1. Open the official page and compare every detail.
2. Tick **I checked these details against the official page today** and select **Mark verified**. Your name and the date are recorded.
3. Select **Publish** beside English.

**Check again at 75 days.** The list and the Dashboard then say "check soon". At 90 days they say "stale", and the public page shows a notice visitors cannot close. To clear it, compare with the official page and select **Mark verified** again.

### How to review a proposed change

When sources are being read, differences wait in **Review queue**. Nothing changes on the site until you decide.

1. Open a change. Compare **On the site now** with **Proposed**.
2. Select **Check the official page** and confirm it there.
3. Choose **Women's relevance** and correct the English summary. A drafted summary is only a starting point: check every word.
4. Add the Hindi name and summary if you have them. A Hindi draft shows beside the box and is never saved by itself. Hindi publishes only with a Hindi name.
5. Select **Approve and publish**. You become the verifier, with today's date.

To refuse it, write a **Reason** and select **Reject change**.

### How to import many schemes

1. Open **Schemes** and select **Import**. Paste up to 200 rows from a spreadsheet, or CSV or JSON. The first row holds the column names. `slug` and `title` are required; the page lists the others.
2. Select **Import as drafts**. Each one must then be verified and published.

If an entry is missing something, the message names it and nothing is imported. If the database refuses an entry later on, **the ones before it are already in**. Take those rows out of your list before trying again, because schemes cannot be deleted.

### Scheme sources

**Scheme sources** shows each source and its health. **Healthy:** the last run read everything. **Degraded:** a run or some items failed. **Failing:** no success for more than 36 hours. Tell the development team if a source stays Failing.

Administrators can add or change a source. Nothing is read while nightly ingestion is off in **Settings**. NITI Aayog WEP and myScheme need their written permission first, so use **Import** for those.

Until myScheme says yes, four official sources are read instead: the National Commission for Women, the Ministry of Women and Child Development, NBCFDC and MUDRA. What they find waits in the **Review queue**. The box **What the source says** is for you to read and is never published. Before you approve one:

1. Find the scheme's own official page and check that the scheme still runs. The Commission's list is old in places.
2. Write the summary in your own words.
3. Choose **Women only** or **Women given priority**. A scheme marked **General** does not appear in the public list.
4. After approving, open the scheme and change its official page link if you found a better one.

### Refusals

| You see | Do this |
|---|---|
| "Publishing needs a source name, an official page link, a verified date with a named verifier." | It lists only what is missing. Fill that in, or verify |
| "Scheme text must not tell a visitor they are eligible or qualify. Describe who the scheme is for instead." | Write "For women farmers in Bihar", not "You are eligible if" |
| "State must be a code such as IN-MH, or central." | Use the code, not the name |
| "The official page link must be a full web address (https://…)." | Copy the whole address |
| "Tick the box to confirm you checked the official page." | Check, tick, then **Mark verified** |
| "Amounts must be rupees, e.g. 50,000 or 2,500.50." | Remove words such as "lakh" |
| "Give a minimum, a maximum, or the wording from the source." | Fill in at least one |
| "Choose the women's relevance before approving." | Choose one of the three |
| "Give a reason for rejecting this change." | Write one line |
| "This change has already been reviewed." | A colleague was first. Nothing to do |

## 7. Media library

An image stays private until someone's consent is recorded **and** you publish it.

### How to put a picture on the site

1. Open **Media** and select **Upload**. Choose a JPEG, PNG, WebP or AVIF of up to 10 MB. Location data is removed.
2. Write the English **Alt text**: what the picture shows, for people who cannot see it. Select **Upload**.
3. Under **Consent register**, fill in **Who gave consent**, **How**, **Date**, **Scope** and **Reference** (the form number). For someone under 18, tick the box and name the **Parent or guardian**. Select **Record consent**.
4. To give the picture a fixed place on the site, write an **Art direction** note in that slot and save. The slots are Home: hero; Home: where we work; Work: technology in the field; Pillar pages without a hero image of their own; About: founding photograph.
5. Select **Publish**.

**A note in a slot puts the picture there.** If several published pictures have a note in the same slot, the one published last shows. Leave the other slots empty. Published pictures can also appear in the photo gallery.

For the Hindi pages, add Hindi alt text. If the picture is already public, select **Unpublish**, then **Publish** again.

### When someone withdraws consent (administrators)

1. Open the picture. Tick **The person (or their guardian) has withdrawn consent**.
2. Select **Withdraw consent**.

It leaves the site and its public copies are deleted. Copies may stay in a cache for a while; the report says so. If the report says the public files could not be deleted, select **Delete public files** near the top of the page until it says they are deleted. The report lists every place that used the picture. Withdrawn consent cannot be restored: record a new one to use the picture again. If it was the receipt signature, new receipts leave it off; receipts already issued keep it, and the report says so.

Editors: tell an administrator the same day.

### Refusals

| You see | Do this |
|---|---|
| "Publishing needs a named consent on file (commitment 7)." | Record consent first |
| "Fill in who, how, the date, the scope and the reference." | All five are needed |
| "A minor's consent needs the parent or guardian's name." | Add the name |
| A message starting "Write the English alt text first" | Describe the picture |
| "The image must be 10 MB or smaller." | Save a smaller copy |
| "That file is not an image we can read." or "Upload a JPEG, PNG, WebP or AVIF image." | Save it as a JPEG and try again |
| A message ending "Nothing was published." | The picture is still private. Try again |
| A message ending "Select Delete public files to try again." | The picture is off the site, but its files are still public. Select **Delete public files**. If it keeps failing, tell the development team |

## 8. Search, sharing, links and redirects

### How to change the title and text a page shows in search and when shared

1. Open **Search and sharing** and choose the page and language. **Default** means it uses its own title and text.
2. Fill in only what you want to change: **Title** (up to 70 characters), **Description** (up to 170), **Share image**. The preview follows your typing.
3. Select **Save**. To go back to the default, empty the field and save.

**Hide this page from search engines** keeps a page open to visitors and asks search engines to leave it out. Leave **Main version** empty unless the page repeats another page of this site. The test site is closed to search engines whatever you set here; the page says so.

If you see "That image is no longer published in this language. Choose another.", it was unpublished or it has no Hindi alt text.

### Broken links

**Broken links** lists links that lead nowhere and the pages they are on. Correct the link on that page. It leaves the list after the next scan. The development team runs the scan by hand today, so the list may be old or say "No scan has run yet."

### Keyword ranks

**Keyword ranks** shows where this site stands in Google in India, on a phone, for the words you list. It is looked up once a week, and the Foundation pays for each lookup from its own DataForSEO account. It starts switched off.

1. Under **Add a keyword**, type what someone would type into Google, choose **English** or **Hindi**, and select **Add keyword**. Leave out the colon (:).
2. After the next weekly run the list shows the **Position**, the **Change** since the time before, and the **Page found**. Position 1 is the top. "Not in the first 30" means Google did not show this site that high.
3. Select **Stop** when you no longer need a keyword. Its history stays, and **Follow again** brings it back.

**Cost** shows what was spent this month and what the next run will cost at the last price, in US dollars. Before anything is looked up, an administrator must:

1. type an amount under **Monthly limit** and select **Save limit**. When it is used up, lookups stop until the next month. 0 stops them all;
2. turn on the `rank_tracking` switch in **Settings**.

If nothing is being looked up, the page says why.

| You see | Do this |
|---|---|
| "The background worker has no DATAFORSEO_LOGIN, DATAFORSEO_PASSWORD." | The account is not connected. Tell the development team |
| "DataForSEO refused the account: …" | Often the balance is empty. Whoever looks after the account checks it |
| "… counts as spent and is not asked again this week." | DataForSEO did not answer clearly, so the run stopped. The keywords it had not reached wait for the next weekly run; to have them sooner, ask the development team to run it again |

### How to redirect an old address (administrators)

1. Open **Redirects** and select **New redirect**.
2. Type the **Old address** without `/en` or `/hi`, for example `/old-page`. It covers both languages.
3. Type the **New address**. For another website, use its full `https://` address and tick **Outside address**.
4. Choose the **Type**. Use 307 if you are not sure; browsers remember 308 and 301 even after you switch the redirect off.
5. Select **Save redirect**. It works within about a minute.

**Switch off** keeps it unused; to remove it, tick **Sure?** and select **Delete**. **Import** takes up to 500 rows with the columns **from**, **to** and **status code**. If one row is wrong, nothing is imported and every wrong row is listed.

The site refuses: a second redirect from the same address, a redirect to itself, loops and chains, the home page, anything under `/admin`, `/api` or `/_next`, and old addresses with a dot, such as `/about.html`.

## 9. Organisation record, documents, metrics and unproven claims

### Organisation record

Everyone can read it. Administrators change it. It feeds the Contact page, the footer and every donation receipt.

**Check these with the Foundation's accountant before the first receipt**, because they print on it: **Legal name**, **Registered address**, **80G registration number (URN)** and its dates, **12A / 12AB registration number**, **Foundation PAN**, **Receipt signatory**, **Signatory designation**, **Signature image** and **Receipt number prefix**. A missing name, address or number prints as "(not set)". Copy numbers from the certificate. Never type one from memory.

Each receipt keeps these details as they were when it was issued. After a later change, such as a renewed 80G registration or a new signatory, receipts already issued stay as they are.

For the **Signature image**, open the picture in **Media** and record the signatory's consent first. Without consent on file the signature does not print.

The registrations visitors see on the site are a separate list that the development team loads. If a number changes, change it here **and** tell them.

To add a contact, give a **Role** and an **Email** or **Phone**, then select **Add contact**. The **Grievance officer** is chosen from the team.

| You see | Do this |
|---|---|
| "Enter 80G validity dates as YYYY-MM-DD." | For example `2026-04-01` |
| "A contact needs a role and an email or phone." | Fill in the role and one of the two |
| "That is longer than allowed." | Shorten the field |

### How to publish a document

1. Open **Documents** and select **New document**. Choose the **Kind**, write the **Period** (such as FY 2025-26) and **Title**, and choose the PDF (up to 10 MB).
2. Tick **Show on the site** and save. Reports, filings and policies are listed on the Accountability page.

For the one-page profile that partners download, choose the kind **Organisation profile**. The Partner page links to it once it is published, and shows no link until then. To change it, open the same document and replace the PDF, so that only one profile is published.

Saving with that tick makes it public. Check the PDF for personal details such as PAN, home addresses and bank numbers first. "A published document needs a PDF." means no file is attached.

### How to show a figure on the home page

**Metrics** holds four figures: women supported, people trained, districts and projects completed. The Foundation still has to confirm these four. Until a figure is checked, the site shows "—".

1. Open the figure, or add it. Enter the **Value**, the **Source** and the **Source web address**.
2. Tick **I have checked this figure against its source**, then **Show on the site**. Save.

| You see | Do this |
|---|---|
| "A value needs its source, the source's web address and the checked box." | Fill in the one that is missing |
| "The value must be a number, for example 1200 or 12.5." | Digits only. Put `%` in **Unit** |
| "That figure already has a record; edit it from the list." | Open the existing one |

### Unproven claims

**Unproven claims** is the "What we haven't proven" list on the Accountability page. Write the claim and **Why not yet**, give an **Expected by** date if there is one, and tick **Show on the Accountability page**. Lower **Order** numbers come first.

### All content (read-only)

This shows the organisation's content in one place, with gaps marked. Team members, values and credentials can be changed only by the development team: send them the text. The **File** column may say "None" for a document that has a PDF. Open the document to be sure.

## 10. Questions

These are the suggested questions on the Ask page.

1. Under **Add a question**, write it in English (up to 300 characters) and select **Add as draft**.
2. Write the **Short answer** (up to 1,000 characters). List the schemes and articles that answer it by web address, with commas. Select **Save**.
3. Select **Publish**. Use ↑ and ↓ to change the order. To remove the question for good, tick **Sure?** and select **Delete**.

The Ask page does not write answers itself. Visitors see only what staff have written and published.

## 11. Enquiries and subscribers

### How to handle an enquiry

1. Open **Enquiries**. Filter by **Status** or **About**, or choose **Callbacks** under **Show** for people who asked to be rung.
2. Open one, check the **Owner** or choose one, set **Status** to **In progress** and select **Save**.
3. Reply from your own email or phone. The admin sends no replies. Then set it to **Closed**.
4. If a volunteer joins you, set **Placed as volunteer** instead, and leave it there. It keeps their application when old ones are deleted ([Settings](#settings)).

The list shows the newest 1,000. **Export CSV** downloads what you have filtered.

An administrator can choose who receives each kind of enquiry ([Settings](#settings)). That person is then the owner from the start and gets the email saying it arrived. Otherwise it has no owner and the email goes to the shared address.

### When someone asks to be deleted (administrators)

- **Enquiry:** open it, tick **They asked for their details to be deleted (DPDP Act)** and select **Delete enquiry**.
- **Newsletter or alerts:** open **Subscribers**, find the row, tick **They asked to be deleted** and select **Delete**.
- **A gift they started but did not pay:** the same, under **Gifts started but not paid** on **Subscribers**. A paid gift is not listed there: the Foundation keeps its record.

Check every place, including your own exports and emails. Deleting cannot be undone.
Old details can also be deleted by themselves: see [How long details are kept](#how-long-details-are-kept-administrators).

### Subscribers (administrators)

Addresses are partly hidden on screen and complete in **Export CSV**. Treat that file as private: do not forward it, and delete it when you are done. **Newsletter segment** narrows the list to one interest.

**The site does not send newsletters.** It collects and confirms the addresses. The Foundation still has to decide who sends them and with which tool. Whoever does must use a fresh export each time, write only to people who confirmed and have not stopped, and give every reader a way to stop.

**Scheme alerts** are different: the system is built to send them when a published women-only or women-priority scheme opens, changes, shuts or has 7 days or less left. Correcting a name, summary or source sends nothing. They need the alerts switch in **Settings** and the background worker, which is not running yet.

Once WhatsApp is connected, a person can also stop by answering an alert with only **STOP**, **UNSUBSCRIBE** or **बंद करें**. Their alerts end on WhatsApp and SMS, and **Confirmed** changes to **No**. START does not bring them back: they sign up again on the website and confirm. **Nobody sees any other reply.** It is not stored or passed on, so do not invite questions in a WhatsApp wording.

## 12. Donations and receipts

Administrators only.

### How to record a gift

1. Open **Donations**. Under **Record a gift**, enter **Amount (₹)** and **Received on**.
2. Choose the project under **For project**, or **General (no project)**. A line shows how that project's raised figure will change.
3. For a Razorpay gift, enter the **Razorpay payment ID**. For any other gift, leave it empty and write an **Audit note**, such as the cheque number and bank.
4. Select **Record**.

**Read it again before you select Record:** a recorded gift cannot be edited or deleted here. The page shows the latest 500.

**Refund:** refund the money first, in Razorpay or at the bank. Then enter the amount and a note on the gift's row and select **Refund**.

**Once Razorpay is connected**, online gifts and their refunds arrive by themselves. Refund an online gift in the Razorpay dashboard only; its row here then has no refund form. If a refund does not arrive, the background worker's daily check records it and emails the scheme reviewer. The worker is not running yet.

| You see | Do this |
|---|---|
| "Enter the amount received, above zero." or "Enter the date the money was received." | Fill in the field |
| A message starting "An offline gift needs an audit note" | Say how the money came |
| "That Razorpay payment is already recorded." | It is there already. Do not add it again |
| "A refund needs an amount above zero and a note." | Fill in both |
| "Refunds cannot exceed the amount given." | Check the amount and earlier refunds |

### How to issue a receipt

1. Complete the **Organisation record** first ([section 9](#9-organisation-record-documents-metrics-and-unproven-claims)). The system does not stop you if 80G details are missing.
2. Open **Receipts**, choose the **Financial year** and select **Show**.
3. Under **Gifts without a receipt**, enter the **Donor name**, address and email, the **Mode** and the **Donation type**. Select **Issue receipt**.
4. The donor's link appears at the top of the list. If the page says it was not emailed, **copy the donor's link now and send it yourself. It is shown only once.**

Receipts are numbered in order each financial year, like `TMEF/2026-27/0001`. They are never issued by themselves: someone issues each one here.

**A receipt cannot be edited.** If it is wrong, open it, write a **Reason** and select **Void receipt**. The number stays used. Then issue a new one, after correcting the **Organisation record** if the mistake is there. Do the same if you refund part of a gift after its receipt went out, because the old receipt still shows the full amount.

| You see | Do this |
|---|---|
| "A receipt needs the donor's name." | Fill it in as the donor wants it printed |
| "Choose the mode of receipt and donation type." | Choose both. Ask the accountant if unsure |
| "This donation already has a receipt. Void it first to reissue." | Void the old one first |
| "Give a reason for voiding (up to 500 characters)." | Write one line |

### How to prepare Form 10BD and 10BE

1. On **Receipts**, choose the year and select **Form 10BD (CSV)**.
2. Give the file to the Foundation's accountant. **Donor PAN is not collected, so the ID columns are empty.** The accountant completes them and checks the columns against the income tax portal's current template. Both forms use the 80G number printed on each receipt; the Foundation's name, address and signatory on Form 10BE are today's. If the registration changed during or after the year, ask the accountant which number to report.
3. After filing, enter the **Acknowledgement number** and **Filed on** date under **Form 10BD filing** and select **Save**.
4. Open **Form 10BE certificates**, print them and send each donor theirs. The site does not email them.

## 13. Users, message templates and settings

Administrators only.

### How to add a colleague

1. In the Supabase dashboard, open **Authentication**, then **Users**. Select **Invite user** and enter their work email. This needs the email set-up in [operations.md](operations.md#invitation-and-password-emails); until it is done, create the account with a password instead and give it to them in person or by phone. They can then change it with **Change password** in the side menu.
2. In the admin, open **Users**. Under **Add to the staff list**, enter the same email, their name and a **Role**. Select **Add**.
3. They open the link in the invitation email, choose a password and set up two-step sign-in ([section 1](#1-sign-in)). If the link has expired, they select **Forgotten your password?** on the sign-in page.

### How to change a role or remove access

Change the **Role** or untick **Active**, then select **Save**. Do this the day someone leaves. Their name stays on their past work.

| You see | Why |
|---|---|
| "No invited account has that email. Invite them from the Supabase dashboard first." | Step 1 is missing, or the email differs |
| "They are already on the staff list." | Change their row instead |
| "You cannot deactivate yourself or change your own role. Ask another administrator." | Another administrator must do it |
| "There must always be at least one active administrator." | Make someone else an administrator first |

Keep at least two administrators, so that one can always help the other.

### Message templates

These are the WhatsApp and SMS wordings. The provider approves a wording first. Then add it here with the **Provider's name or ID**, the exact **Wording**, and **Status** set to **Approved**. Only approved wordings are sent. The only variables are `{{title}}`, `{{closes_on}}`, `{{link}}` and `{{stop_link}}`.

| You see | Do this |
|---|---|
| "There is already a message for that channel and language. Edit that one." | Change the existing one |
| "Check the variables: only the four listed are allowed, and the required link must be there." | Check the spelling and the curly brackets |

### Settings

Under **Feature switches**, type a one-line **Reason** and select **Turn on** or **Turn off**. Your name and the reason are kept.

| Switch | What it does |
|---|---|
| Alerts to subscribers | Lets scheme alerts go out. **Real people receive them**, so agree it first |
| Nightly ingestion | Lets the worker read the switched-on scheme sources |
| Keyword ranks | Lets the worker look up the listed keywords every week. **It costs money**; set the monthly limit first |
| Deletion of old details | Lets the worker delete what is over its time every day. **It cannot be undone**, so read the next part first |
| Search indexing | Not connected yet |

Under **Who receives enquiries**, choose a colleague for each of the seven kinds and select **Save receivers**. New enquiries and callbacks of that kind get that person as their owner, and the email goes to them only. If their mailbox is refused, it goes to the shared address. Earlier ones keep the owner they have. If you leave **Nobody chosen**, or the person is no longer active, new ones have no owner and the email goes to the shared address. When someone leaves, choose another person here. If the section says it could not load, open the page again. If it still does, the site's database may need an update: tell the development team.

**Integrations** shows what is set up. Keys are never shown. The development team sets them.

### How long details are kept (administrators)

While the deletion switch is on and the worker runs, it deletes every day:

| What | When |
|---|---|
| Volunteer applications that are not **Placed as volunteer** | One year after they arrive, as the privacy policy says. A callback about volunteering counts as a callback |
| Other enquiries, and callbacks | The days you set, counted from the last change after you set them to **Closed**. Open ones are kept, so close what is finished |
| Give forms without a recorded gift | The days you set, counted from the day the form was sent |
| Newsletter and alert sign-ups never confirmed | The days you set, counted from the day their last link ran out |
| Answers to "Was this useful?" | The days you set |

**An empty box means the details are kept.** The Foundation decides the numbers; type them under **Settings**, **How long details are kept**, from 7 to 3650 days. **Analytics** counts only what is kept.

Gifts, receipts and the details of someone who paid are never deleted. A gift you typed in by hand is not linked to the donor's Give form. Issue its receipt before the form's days are over, or their name and address are gone.

Addresses that confirmed and later stopped the newsletter or alerts are not covered. Delete them under **Subscribers** when asked.

## 14. Messages you may see anywhere

| You see | What it means |
|---|---|
| "That web address (slug) is already used by another record." | Choose another web address |
| "Some details break a publishing rule. Check required fields and try again." | Something a published record needs is missing |
| "One of the dates is not a real date." | For example 31 February |
| "Your role is not allowed to make this change." | Ask an administrator |
| "Check the form." | A field is too long or badly formed |
| "Could not save. Try again; if it keeps happening, tell the development team." | Try once more, then report it |
| "Something went wrong" | Select **Try again**, or **Admin home** |

When you report a problem, say which page, what you selected, the exact message and the time. Never send your password, a sign-in code or a donor's details.

## The Foundation's commitments behind these rules

- **No eligibility claims.** A scheme page says who it is for, never "you are eligible".
- **Verified figures only.** Schemes and metrics need a source and a named checker.
- **Consent before pictures.** Withdrawing consent removes the picture.
- **Hindi by a person.** A draft is never published uncorrected.
- **Honest records.** Objectives lock, adjustments are labelled, receipts are voided and not erased.
