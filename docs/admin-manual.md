# Tanmaysaachi admin: staff manual

**First draft, 3 December 2026.** For Foundation editors and administrators. It describes the admin as it is built today. Items marked **Not available yet** are planned but not built.

Words in **bold** are the exact labels you see on screen.

## Before you start

- The admin lives at `/admin` on the website. It is never linked from the public site.
- Everything you do runs as you. The database checks every change, not only the screen. If a button is greyed out, the reason is written next to it.
- The public pages are being connected to the database. Until that is finished, publishing here records the change in the database, but the public pages may still show their launch text.

## 1. Signing in with two-step verification

1. Go to `/admin/sign-in` (**Staff sign-in**).
2. Enter your **Email** and **Password**. Select **Sign in**.
3. The first time, you see **Two-step sign-in**. Select **Set up two-step sign-in**.
4. Open an authenticator app on your phone (for example Google Authenticator or Microsoft Authenticator). Scan the QR code, or type the **Key** shown below it.
5. Type the **Six-digit code** from the app. Select **Continue**.
6. Every later sign-in asks for the current code after your password.

If you see "That code did not work", wait for a new code. Codes change every 30 seconds.

If you see **No access**, you are signed in but you are not an active staff member, or the page needs a different role. Ask an administrator.

To leave, select **Sign out** at the top right.

**Not available yet:** resetting a forgotten password or a lost phone from inside the admin. Ask an administrator; they handle it in the Supabase dashboard.

## 2. Roles: editor and administrator

Your name and role show at the top right, for example "Asha · Editor".

| | Editor | Administrator |
|---|---|---|
| Dashboard, Schemes, Articles, Media, Site pages, Projects, Enquiries, Questions, Analytics | Yes | Yes |
| Organisation record | Read only | Read and change |
| Adjust a giving tier; see a project's raised figure | No | Yes |
| Subscribers, Donations, Redirects, Users, Settings | Not shown | Yes |

Editors do not see the administrator-only links. If an editor opens one of those addresses directly, the database refuses it.

## 3. Schemes

Open **Schemes**. The list shows each scheme's status (**Open**, **Opening soon**, **Changed**, **Shut**) and how many days since it was last verified.

Filter by **State**, **Category**, or tick **Due or stale only**, then select **Filter**.

### Create a scheme

1. Select **New scheme**.
2. Fill in the **Web address**, **Status** and **State** (a code such as IN-MH, or "central").
3. Fill in the source: **Source name**, **Official page link**, **Licence** and **Fetched on** (YYYY-MM-DD). If the official page gives a last date to apply, put it in **Closing date**.
4. Set **Women's relevance** only after a person has confirmed it on the official page. Otherwise leave **Not confirmed**.
5. In **English**, write the **Name** and the **Plain-language summary**. Hindi is optional.
6. Select **Save**. Every save is recorded in **Revisions** at the bottom of the page.

**No eligibility claims.** The summary says who a scheme is for. It never tells the reader they are eligible. The database refuses phrases such as "you are eligible", "you qualify" or "you are entitled", and their Hindi equivalents. Rewrite the sentence if you see this refusal.

**Amount bands:** add a label and a **Minimum (₹)** and/or **Maximum (₹)**. If the source gives no figure, copy its words into **Source wording if no figure**. Select **Add band**.

### Verify

1. Open the official page and check every detail against it.
2. In **Source and verification**, tick **I checked these details against the official page today**.
3. Select **Mark verified**. Your name and today's date are recorded.

**Verified figures only.** Only details a named person has checked against the official source are published.

### Publish

Select **Publish** next to **English**. The button stays greyed out until the scheme has a source, a link and a verifier. The reason shown is:

> "Publishing needs a source name, an official page link, a verified date with a named verifier."

(Only the missing items are listed.)

Hindi publishes separately. Until English is published, the screen says "Publish English first." If no Hindi has been written, it says "Write the Hindi version first."

### The 75/90-day rule

Every published scheme must be checked again regularly.

- At **75 days** since verification the list shows "check soon".
- At **90 days** it shows "stale", and the public page shows a stale notice that visitors cannot dismiss.
- A scheme with no verification shows "Never verified".

To reset the clock, check the official page again and select **Mark verified**. The Dashboard lists the schemes due.

### Review queue: approve or reject a change

Select **Review queue** on the Schemes page. It lists differences found between a source and what the site shows, oldest first. Nothing changes on the site until a person approves it.

**Not available yet:** the scheme engine that checks sources automatically. Until it runs, the queue says "Nothing waiting".

1. Open a change. The table shows **On the site now** and **Proposed**. Changed fields are highlighted.
2. Select **Check the official page** and confirm the change there.
3. To accept: edit the English summary and, if you have it, the Hindi name and summary. A Hindi draft written by AI may appear under the Hindi box: it is never saved by itself. Copy it into the box, correct it and add the Hindi name, or leave it out. Select **Approve and publish**. This applies the change, records you as the verifier with today's date, and publishes.
4. To refuse: type a **Reason** and select **Reject change**. The reason is kept in the scheme's revisions.

### Scheme sources

**Scheme sources** lists each government source the scheme engine reads: its health, its last success, and its last run with any error. Open a source to see its last 20 runs.

- **Healthy:** the last run read everything. **Degraded:** some items, or the last run, failed. **Failing:** no success for more than 36 hours.
- Only administrators can add or change a source. Tick **Switched on** to have it read on every run. Nothing is read while nightly ingestion is off in Settings.

### Import

Select **Import** to paste a list of schemes as JSON. Each entry needs at least a slug and a title. Everything is saved as a draft. Nothing is published until someone verifies it. If an entry is wrong, the message names it; entries before it are already imported, so remove them before trying again.

## 4. Articles and site pages

### Articles

1. Open **Articles** and select **New article**.
2. Fill in **Web address**, **Kind** (Guide, Research, Field note) and **Reading time (minutes)**.
3. In **English**, write the **Title**, **Summary** and **Body**. Leave a blank line between paragraphs.
4. Select **Save draft**.
5. At the top of the article, select **Publish** next to English. Your name and the time are recorded as the approver.
6. Select **Withdraw** to take a language off the site.

### Site pages

**Site pages** works the same way. **Page** is the web address, for example about, privacy or refund-policy.

Start a paragraph with `##` to make it a section heading, in articles and in site pages.

### Content check and suggested links

Both are in the article and site page editors, under the text.

1. In each language, fill in the **Target keyword**: the word or phrase people would search for. It is never shown on the site.
2. **Content check** gives a score out of 100 and updates as you type. It looks for the keyword in the title, the description, the first paragraph, a heading and the image's alt text, and for at least 300 words. Each line marked **To fix** says what to change. An item without an image is not marked down for it. You can publish with any score.
3. An article's description is its **Summary**. A site page's description is its saved search description, which is not a field in this form.
4. **Suggested links** lists up to five published items that share a keyword, category or pillar and are not linked yet. It uses the last saved text, so save to refresh it. To link a scheme from an article, add it to **Related schemes**. The body is plain text, so links cannot be placed inside it yet.

### Broken links

**Broken links** lists links on the public pages that lead nowhere, and the pages they are on. Correct the link on that page. It leaves the list after the next scan.

### Hindi

The Hindi section is optional. **Hindi is written by a person**, never machine-translated. Hindi publishes only after English is published.

**Not available yet:** draft preview, lists and links in the body, related-article links, and reader feedback on the article screen. Reader feedback is in **Analytics**.

## 5. Projects and donations

### Projects

1. Open **Projects**, then **New project**.
2. Fill in **Web address**, **Pillar**, **Status**, **Progress (%)**, **Location** and the English **Title**, **Summary**, **Body** and **What we do not know yet**.
3. Select **Save draft**.
4. **Budget (cost lines):** add each **Line** with its **Cost per unit (₹)** and **Quantity**. Select **Add line**.
5. **Giving tiers:** choose a **Cost line** and a number of **Units**. Select **Add tier**. Tier amounts are worked out from the cost lines; they cannot be typed by hand.
6. **Objectives:** add each objective with **New objective**.
7. Select **Publish** next to English.

When a project is published, **its objectives are locked**. After that you can only add a **New dated addition**. The original list and every addition stay visible with their dates.

**Completed projects** need **Outcomes**, **How the money was used** and a **Shortfall note** in English. Without them, publishing is refused with:

> "A completed project needs outcomes, utilisation and a shortfall note before it can be published."

**Administrators only:**

- **Adjust a tier:** type the new amount in **Adjust to ₹**, give a **Reason**, and select **Adjust**. The site then shows the tier as adjusted, with the original amount, the date and the reason. **Clear adjustment** undoes it.
- **Raised:** shows recorded gifts and offline entries, minus refunds.

Pillars, team members, values, documents, credentials, metrics and "What we haven't proven" are loaded by the development team on the Foundation's instruction. Open **Org content** to see them: Hindi gaps are marked **Hindi missing**, a credential with no record shows **Not held**, and a metric shows its number only once it has a source, a verified date and a verifier (otherwise "—").

**Not available yet:** editing Org content from the admin.

### Donations (administrators only)

Online gifts are made on the Foundation's Razorpay page. Refunds are made in the Razorpay dashboard. This screen only records them.

1. Open **Donations**. Under **Record a gift**, enter **Amount (₹)** and **Received on**.
2. Choose **For project**, or **General (no project)**. Each project shows its "raised so far".
3. For an online gift, enter the **Razorpay payment ID**.
4. For an offline gift, leave that empty and write an **Audit note**, for example the cheque number and bank. An offline gift without a note is refused.
5. Select **Record**.

To record a refund, enter the amount and a note on the donation's row and select **Refund**. A refund cannot be more than the gift.

**Not available yet:** a preview of the new raised figure before you save, and recording a donor's PAN.

## 6. Media library

**Consent before publishing images.** An image is private until a named consent is recorded and the image is published.

### Upload

1. Open **Media** and select **Upload**.
2. Choose the **Image** (JPEG, PNG, WebP or AVIF, up to 10 MB). Location data is removed automatically.
3. Write the English **Alt text**: what the image shows, for people who cannot see it. The upload is refused without it.
4. Add an **Album** and **Caption** if useful. Select **Upload**.

**Suggest alt text** appears on an image's page once Google's Vertex AI is set up and a consent is on file. It sends the image to Google and puts an English suggestion in the **Alt text** field. Check it against the image, correct it, then select **Save**. Nothing is saved until you do. Without a consent on file the button is replaced by a note, because the image may show a person.

On the image's page you can also add Hindi alt text and caption, and an **Art direction** note for each design slot. Each slot shows its design brief. Leave a slot empty if the image is not for it.

### Record consent

Under **Consent register**, fill in **Who gave consent**, **How**, **Date**, **Scope** and **Reference** (form number or file name). If the person is under 18, tick **The person is under 18** and name the **Parent or guardian**. Select **Record consent**.

### Publish

Select **Publish**. Without consent the button is greyed out with:

> "Publishing needs a named consent on file (commitment 7)."

The image publishes in Hindi only if it has Hindi alt text. If you add Hindi alt text after publishing, select **Unpublish** and then **Publish** again.

**Unpublish** deletes the public copies. The private original stays.

### Withdrawing consent

When the person (or their guardian) withdraws consent:

1. Open the image. Tick **The person (or their guardian) has withdrawn consent**.
2. Select **Withdraw consent**.

The image is unpublished at once and its public files are deleted. The report then shows:

- **Pages affected:** each page recorded as using the image, now refreshed. Today this usually says "No page records using this image", because page editors cannot yet attach images to pages.
- **Public files:** each deleted file and its CDN status. "CDN purge not configured yet" means copies may stay in a cache until they expire. The admin never claims a purge that did not happen.

Withdrawn consent cannot be restored. To use the image again, record a new consent.

## 7. Enquiries and subscribers

### Enquiries (all staff)

1. Open **Enquiries**. Filter by **Status** and **About**, then select **Filter**.
2. Open an enquiry to see the contact details.
3. Choose an **Owner** and a **Status** (New, In progress, Closed). Select **Save**.
4. **Export CSV** downloads the list as filtered.

**Callbacks.** Requests from the **Request a callback** page arrive here too, marked **Callback:** under About. To see only those, choose **Callbacks** under **Show**. A callback has a phone number and a good time to call, and no message. Ring the person, then set the status to Closed.

**Not available yet:** deleting an enquiry on request. Ask the development team.

### Subscribers (administrators only)

**Subscribers** shows the **Newsletter** and **Scheme alerts** lists, with how many are confirmed. Addresses are partly hidden on screen.

**Deletion on request.** When a person asks to be deleted:

1. Find their row.
2. Tick **They asked to be deleted**.
3. Select **Delete**. This cannot be undone.

**Newsletter segments.** A subscriber may say what interests them, in the same words as the Contact form. Choose a **Newsletter segment** and select **Filter** to see only those people. **Export CSV** then downloads the same people, with full addresses.

### Scheme alerts and message templates (administrators only)

Visitors sign up for alerts on the scheme pages and confirm from their own inbox or phone. They change or stop alerts with the link in every message.

People who chose that state and category are told when a published women-only or women-priority scheme opens, changes, has 7 days or less to its **Closing date**, or shuts. Correcting a name, a summary or the source sends nothing. Alerts go out only while the switch for alerts to subscribers is on (**Settings**).

**Message templates** holds the WhatsApp and SMS wordings. Meta and the DLT registry approve the wording first; then copy it here with the provider's name or ID and set **Approved**. Only approved messages are sent.

## 8. Curated questions

Open **Questions**. These are the suggested questions on the Ask page, in the order shown. Only published ones appear.

1. Under **Add a question**, write the **English** text (up to 300 characters). Hindi is optional and written by a person.
2. Select **Add as draft**.
3. Under a question you can write a **short answer**, checked by a person. It shows on the Ask page and is the only text search engines get as an answer.
4. Use the ↑ and ↓ arrows to reorder. Select **Publish** or **Withdraw**. **Delete** removes a question.

## 9. Organisation record

**Organisation** holds the Foundation's **Legal name**, **Registered address**, **Legal form**, **Grievance officer** and **Contact points**. Editors can read it. Only an administrator can change it.

The grievance officer is chosen from the team and is required before launch. To add a contact point, give a role and an email or phone, then select **Add contact**. Until contact points exist, the Contact page keeps its placeholders.

## 10. Users (administrators only)

### Add a colleague

1. In the Supabase dashboard, open **Authentication**, then **Users**, and choose **Invite user**. Enter their work email.
2. In the admin, open **Users**. Under **Add to the staff list**, enter the **Email they were invited with**, the **Name shown to colleagues** and a **Role**. Select **Add**.
3. They accept the invite, set a password and set up two-step sign-in on first visit.

If you see "No invited account has that email", invite them from the Supabase dashboard first.

### Change a role or remove access

Change **Role** or untick **Active**, then select **Save**. Deactivating someone stops their access at once. Their name stays on what they made.

**Rules:**

- You cannot change your own role or deactivate yourself. Ask another administrator.
- There must always be at least one active administrator. The last one cannot be demoted or deactivated.

## 11. Settings (administrators only)

### Feature switches

Each switch turns a feature on or off: alerts to subscribers, nightly scheme ingestion, search-engine indexing, and the data-retention job.

1. Type a one-line **Reason** (up to 200 characters).
2. Select **Turn on** or **Turn off**.

The reason, your name and the time are shown under **Last change**. A change without a reason is refused.

### Integrations

Cards for Postmark, WhatsApp, Razorpay, Google Analytics, Search Console and Vertex AI show **Configured** or **Not configured**. They never show keys or passwords. The development team sets these up.

### Featured project

Under **Site settings**, **Featured project on the home page** takes the web address of a published project. Leave it empty for none. An unknown or unpublished project is refused.

### Redirects

**Redirects** sends visitors of an old address to a new one. A change reaches the site within a minute.

- **New redirect:** type the **Old address** without the language (`/old-page` covers English and Hindi), the **New address** and the **Type**. Browsers remember a move for good (308, 301) even after you switch it off; use 307 if you are not sure.
- The new address must be on this site. For another website, use its full `https://` address and tick **Outside address**.
- **Switch off** keeps a redirect without using it. **Delete** removes it.
- **Import:** paste rows with the column names **from**, **to** and **status code** in the first row, at most 500 at a time. If any entry is wrong, every wrong entry is listed with its reason and nothing is imported. Fix them and import the whole list again.

**Refused:** a second redirect from the same address, a redirect back to itself, loops, chains (an old address that leads to another old address), the home page, anything under `/admin`, `/api` or `/_next`, and old addresses with a dot in them, such as `/about.html`.

## 12. Dashboard and analytics

**Dashboard** opens after sign-in. It shows:

- scheme changes waiting for review;
- published schemes due for checking (75 days) or stale (90);
- new enquiries;
- **Schemes to check**, oldest first, and **Recent enquiries**;
- **Scheme sources** and their health. It stays empty until a source is added.

**Analytics** shows enquiries and callbacks per week for the last 12 weeks and answers to "Was this article helpful?" per article. These come from the site's own database.

**Visitors** shows users, page views and the most viewed pages over the last 28 days, from Google Analytics. It counts only people who accepted analytics cookies, so real numbers are higher. **Google Search** shows clicks, how often the site was shown, and the top searches, from Search Console; these run a few days behind. Both refresh about once an hour. Until they are set up, or if Google does not answer, a note says so. Nothing is estimated.

## 13. Search and sharing

Open **Search and sharing**. It lists every public page, including each published pillar, project, article and scheme, with a link for English and for Hindi. **Default** means the page uses its own title and text.

1. Choose the page and language.
2. Fill in only what you want to change: **Title** (up to 70 characters), **Description** (up to 170) and **Share image**. The preview follows your typing.
3. Select **Save**. To go back to the default, empty the field and save again.

- The share image list holds only images published in that language with consent on file. If consent is withdrawn, the page goes back to the default image.
- **Hide this page from search engines** also takes the page out of the sitemap. Visitors can still open it.
- **Main version of this page** is only for a page that repeats another page of this site. Leave it empty otherwise.

Articles, projects and schemes get a share image with their title drawn on it. A Hindi title cannot be drawn correctly yet, so that page shows the Foundation's general image.

## The Foundation's commitments behind these rules

- **No eligibility claims.** Schemes say who they are for, never "you are eligible".
- **Verified figures only.** A scheme publishes only with a source and a named verifier, and is checked again every 90 days.
- **Consent before publishing images.** No image of a person goes public without a recorded consent. Withdrawal removes it.
- **Hindi written by a person.** Hindi text is never machine-translated.
- **Honest records.** Project objectives lock on publish; tier adjustments are labelled; offline gifts and refunds carry notes.
