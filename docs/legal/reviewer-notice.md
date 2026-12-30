# Reviewer notice, contribution terms and privacy note

- **Bead:** OtherTongue-fx8t.11 (epic OtherTongue-fx8t, native speaker review portal)
- **Author:** legal-privacy agent
- **Status:** Draft. The human approved the text at commit `27f5c3a` (bead OtherTongue-fx8t.12, 2026-12-12). The human approves later changes when the human merges them. A lawyer checks the grant before gate G6 (see [Lawyer check](#lawyer-check-before-g6)).
- **Policy:** [ADR-0007](../adr/0007-content-licence-and-source-use.md) (licence, anonymous credit), [ADR-0004](../adr/0004-authentication-and-sessions.md) (accounts, 18-month deletion), [ADR-0013](../adr/0013-tls-at-the-front-reverse-proxy.md) (proxy log, 14 days)

> **Not legal advice.** The legal-privacy agent wrote this text. It is not a lawyer. A lawyer must check it before gate G6.

## How the web bead uses this file

The web bead (OtherTongue-fx8t.22) shows the text in [Part 1](#part-1-first-sign-in-screen). It already points to this file as the source of the strings. The API stores the terms version and the time of each acceptance for each reviewer. It keeps every acceptance. It does not overwrite an earlier one.

- **Terms version:** `reviewer-terms-2026-12-11-1`. Change this string when Part 1 or Part 2 changes in meaning. A new version makes each reviewer accept again. Nobody has accepted this text yet, so keep the string for release. Before a change to Part 1 or Part 2 merges, check that this is still true. If a reviewer accepted first, the change needs a new version (bead OtherTongue-fx8t.46, question 4). The reviewer reads the deployed text, so deploy a change before a reviewer opens the portal.
- The screen shows Part 1 in full. The link "How we keep your data" opens Part 2.
- The tick box is empty at first. The reviewer must tick it. The button does not work until then.
- Each text block below is one paragraph or one list item on the screen. Keep the order.
- Screen text is Part 1 and the Part 2 words from "Who is responsible" to "Changes". Do not show bead ids or ADR links on the screen. Nothing else in this file is screen text.
- **Contact address:** it is not in this file or in the release. The server reads it from configuration. The API bead (OtherTongue-fx8t.8) provides the value. The web bead (OtherTongue-fx8t.22) shows it on the Part 2 page.
- **Reviewers in v1:** more than one reviewer, each with a code of their own (open point 9). The admin keeps the map from person to code in a private document, outside git and beads. A reviewer reads only their own question groups, answers and comments ([ADR-0016](../adr/0016-native-speaker-review-portal.md) section 3, rule 5). So Part 1 says that other reviewers do not see your answers in the portal. After publication on GitHub, the answers are public, with the code of each reviewer.
- Do not change the button labels in Part 1. The open points at the end say who decides.
- **Public** means: the admin publishes the answers on GitHub. Use it only for the licence and for the rule that public text is not deleted.
- **Export** means: the admin collects your answers and comments from the portal into one file. From then on you cannot change them. The screen says "until the admin collects your answers".
- **Archived answers** means: your answers in the portal after the export. The admin deletes them 90 days after the admin adds your answers to the content on GitHub. The exact trigger for the 90 days is the merge of the answers into main on GitHub (human decision in bead OtherTongue-fx8t.4). Keep this trigger in notes only. Do not put it in screen text.
- **Marks of final items** means: the marks of [ADR-0016](../adr/0016-native-speaker-review-portal.md) section 4, rule 7 (the spec calls them exported marks). The screen says "Final" for an item that has a mark (human, 2026-12-14, bead OtherTongue-fx8t.59). **Question groups** given to a reviewer are the assignments. The security log row also covers the audit events of the admin commands (section 8, rule 1, and [review portal spec](../specs/review-portal.md#91-common-rules-and-audit-events) section 9.1). The **Copy** right in Part 2 also includes the list of question groups. It includes the security log entries with the user ID, as the [Alpha 1 privacy note](alpha-1-privacy-note.md) does (bead OtherTongue-143h). It includes the audit events that hold the code. ADR-0016 section 10, rule 7 does not name the list or the log entries. [Review portal spec](../specs/review-portal.md#106-copy-for-the-reviewer) section 10.6 has the queries. Progress and problem report receipts are data of the app, and the Alpha 1 privacy note describes them.
- **Delete an export:** Part 2 promises that the admin removes your answers from an export before publication. The API bead (OtherTongue-fx8t.8) must provide a way to cancel an export, delete answers and export again.
- **Delete older versions:** Part 2 promises that the admin deletes older versions of an answer at the same time as the archived answer. The API bead (OtherTongue-fx8t.8) must provide this. It must also provide the 90-day deletion of replaced versions while a question group is open and not collected.
- **Daily run** means: the [recurring review purge](../deploy.md#recurring-review-purge). The first paragraph of "How long it is kept" states the window after the 90-day mark. The human allowed a short window, subject to privacy review. The wording of that paragraph needs that review (lawyer check L8). The window does not apply to export files on the admin's computer.
- The strings are English. A Telugu version needs a native speaker check and a new terms version. Do not machine-translate it.

## Part 1: first-sign-in screen

### Title

Before you start

### Body

Thank you for helping with Other Tongue. You check Telugu words and phrases. Your answers make the app better.

**What we keep**

- Your account: your user name, and your email address if you gave one.
- Your answers, the free text and the comments that you write.
- The time of each answer and of each change.
- The export: the file in which the admin collects your answers.

**Why**

- We keep them to put your answers into the Telugu content of the app.
- We do not use them for anything else. We do not sell them. We do not show advertisements.
- You agree to this. You can take back your agreement for the future. Ask the admin.

**Who sees it**

- Only the admin of the project sees your answers while they are in the portal.
- Other reviewers do not see your answers in the portal.
- Your name is never published. The content uses a code, such as "ns-1", not your name. The code stays the same for you.

**What you agree to**

- You are 18 years old or older.
- You wrote your answers, free text and comments yourself.
- You license your answers, free text and comments under CC BY-SA 4.0. The licence starts when the admin publishes them on GitHub. It lets other people copy and change them, also for money. They must give credit and use the same licence.
- You agree that we give credit without your name. The credit reads "Seed vocabulary by a native Telugu speaker. Review by native Telugu speakers, who are not named."

**Keep in mind**

- Do not write personal data in free text or comments. For example, do not write your address, a phone number, or another person's name. The free text and comments can become public.
- Your answers are public when the admin publishes them on GitHub. You cannot take the licence back after that. You can ask us to stop future use of your answers. Then the project does not use them in new content or to check new content.

**Your rights**

- You can see your answers in "My answers".
- You can change an answer until the admin collects your answers.
- You can ask the admin for a copy of your data.
- You can ask the admin to delete your account and your answers in the portal.
- You can complain to a data protection authority. In India this is the Data Protection Board of India.

[How we keep your data]

[ ] I am 18 or older. I read this and I agree.

[Agree and start]

### Messages

| Where | Text |
|---|---|
| Button, before the box is ticked | Tick the box to continue. |
| Save of the agreement fails | We could not save your agreement. Check your connection and try again. |
| New terms version | We changed our terms. Read them and agree again to continue. |

## Part 2: privacy note

This is the "How we keep your data" page. It is the first privacy text of the project. The general privacy policy for all users comes later (bead OtherTongue-uei.25 and gate G6). It must include the points of this note.

### Who is responsible

The Other Tongue project runs the portal. The admin of the project handles your requests. Write to the contact address shown in the portal to ask for a copy or a deletion.

### What the portal keeps

| Data | Detail |
|---|---|
| Account | User name, a scrambled form of your password (never the password itself), email address (optional), a new email address that waits for your confirmation, scrambled forms of your recovery codes, time of creation, time of last sign-in ([ADR-0004](../adr/0004-authentication-and-sessions.md)). |
| Invite | Which invite you used, and when. |
| Reviewer link | An internal link from your account to your code (for example "ns-1"). |
| Answers | The item, the choice you made, the free text that you write, and your comments on items. |
| Times | The time of each answer, and of each change. |
| Export | A record in the portal, and a file on the admin's computer. The admin collects your answers and comments in this file. |
| Question groups | A question group is a set of questions. We keep a list of the groups that the admin gave to you. |
| Marks of final items | For each item that the admin collected from you, the portal keeps a mark. The portal shows "Final" on such an item. The mark names the question group, the item and the export. It holds no answer text. With this mark, the portal does not accept a new answer for that item in that question group. |
| Terms | Each terms version that you accepted, and the time of each acceptance. We keep all of them. |
| Sessions | A sign-in session in a cookie. The server keeps when the session started, when you last used it, and how you signed in. The cookie has no tracking use. |
| Device cookie | A cookie that marks your device. It lasts 30 days. |
| Security log | A log of sign-in and account events, for the safety of the service. It also records the admin's work in the review portal. For example, the admin adds a question group, collects answers or deletes old answers. An entry can hold your code (for example "ns-1"). It holds no answer text and no comment text. |
| Program log | The technical log of the app. It records sign-in and account events and the admin's work on question groups. It also records each answer or comment that you save, and a line when we send you an email. A line can hold your user ID (random letters and numbers, not your name) or your code (for example "ns-1"). It holds no user name, email address or password. It holds no answer text and no comment text. |
| Database log | The technical log of errors in the database. Some error lines can hold a user name, an email address or your user ID. For example, someone signs up with a user name that is already in use. The log can then hold that name. |
| Email links | One-time links in the emails that we send you. The server keeps a scrambled form of each link. It also keeps the address that each link went to. |
| Proxy log | The server that receives your requests keeps a log of requests. The log holds details such as the IP address, the time, the page requested and your browser. It holds no request body and no cookie. It keeps the log for at most 14 days ([ADR-0013](../adr/0013-tls-at-the-front-reverse-proxy.md)). |
| Backups | The service that runs the portal makes an encrypted copy of the database each day. It keeps each copy for at most 183 days. If the daily backup job stops or fails, copies can stay longer than 183 days until the admin checks the backups and acts. |

The portal keeps no analytics and no advertising data. It does not use the answers to learn anything about you.

### Why, and on what basis

| Purpose | Data | Basis |
|---|---|---|
| Let you sign in and keep your answers safe | Account, invite, sessions, device cookie, email links, security log, program log, database log, proxy log, backups | Needed to give the service you asked for. Security of the service. |
| Record your answers to check the Telugu content | Answers, free text, comments, times, export, question groups, marks of final items | Your consent (the terms above). You can take it back for the future. Ask the admin. |
| Prove that you agreed | Terms versions and times | Our need to show that the licence is valid. |

### Where it goes

- While the answers are in the portal, only the admin sees them.
- When the admin publishes answers on GitHub, they carry your code (for example "ns-1"). They never carry your user name or email. GitHub shows the code and the credit line only.
- Account emails (sign-in, reset, notices and warnings) go through the email provider of the project (Zoho ZeptoMail, US data center, [ADR-0004](../adr/0004-authentication-and-sessions.md) D5). The provider sees your email address and the text of the message. It does not see your answers.
- The service that runs the portal keeps an encrypted copy of its backups at a cloud storage service. This copy may be stored in the United States or in other countries.
- The data can be stored and processed outside India.

### How long it is kept

The admin deletes old data from the portal in one run each day. Some rows in the table below say that the admin deletes data from the portal after 90 days. That data can stay for up to two more days. If the daily run is missed or fails, the data can stay longer, until the next successful run.

| Data | Time |
|---|---|
| Answers in the portal | You can change them until the admin collects them in the export. After that we call them archived answers. The admin deletes older versions of an answer at the same time as the archived answer, or earlier (see the next row). |
| Older versions of an answer, in a question group that is open and that the admin has not collected | 90 days after a newer answer replaces the older version. Then the admin deletes the older version. |
| Archived answers | 90 days after the admin adds your answers to the content on GitHub. Then the admin deletes them. |
| Archived answers, if the admin never adds them to the content | 90 days after the admin collects your answers. Then the admin deletes them. |
| Answers that the admin never collects, in a question group that the project cancels or closes | 90 days after the project cancels or closes the question group. Then the admin deletes them. |
| Answers on GitHub | For ever. These are public content. See "The licence cannot be taken back". |
| Account | Until you ask to delete it, or 18 months after your last sign-in ([ADR-0004](../adr/0004-authentication-and-sessions.md) D8). The system sends warning emails first if you gave a verified email address. |
| Invite use and terms acceptances | As long as the account. The admin deletes them with the account. |
| Reviewer link | As long as the account. The admin deletes it with the account. Your code stays reserved, with no link to an account, so no other person gets it. |
| Question groups | As long as the account. The admin deletes them with the account. |
| Marks of final items | As long as the account. They stay after the admin deletes your archived answers. The admin deletes them with the account. If the admin cancels an export, the admin deletes its marks. |
| Sessions | 30 days with no use, and 90 days at most ([ADR-0004](../adr/0004-authentication-and-sessions.md)). |
| Device cookie | 30 days. |
| Export record in the portal | The admin deletes it with the archived answers. |
| Export files on the admin's computer | The admin deletes them when the admin adds your answers to the content on GitHub. If the admin never adds your answers, the admin deletes the files 90 days after the admin collects your answers. |
| Email links | The link works for 30 minutes ([ADR-0004](../adr/0004-authentication-and-sessions.md)). If you use it, the system immediately deletes the link and the address. If you do not use it, an hourly cleanup deletes them after the link stops working, normally within an hour. |
| Security log | 90 days. The system deletes entries about sign-in, your account and your reviewer role after 90 days. The admin deletes entries about question groups and answers after 90 days. If you delete your account, each entry still stays for its 90 days. An entry about your account then has no link to you. An entry about question groups or answers can still hold your code. |
| Program log and database log | There is no fixed time. The oldest lines are deleted when a log reaches its size limit. A line can stay after the admin deletes your account. |
| Proxy log | At most 14 days. |
| Backups | At most 183 days. If the daily backup job stops or fails, copies can stay longer than 183 days until the admin checks the backups and acts. A deleted answer stays in the backups until the system or the admin deletes the copies that hold it. |

### Your rights

The admin does each of these by hand.

| Right | How |
|---|---|
| See | "My answers" in the portal shows your answers in the portal. |
| Copy | Ask the admin. The admin sends you one file. It holds your account data, your answers and your comments. It also holds the terms versions that you accepted, your list of question groups and your marks of final items. It also holds the security log entries that hold your user ID or your reviewer code. If you also use the app to learn, the file also holds your progress and any problem report receipts that are still on the server. |
| Correct | Change an answer in the portal until the admin collects your answers. After that, write a comment on the item in the portal, or tell the admin. The project then asks the question again. |
| Delete | Ask the admin. The admin deletes your account, your answers and comments in the portal, and your archived answers. The admin also deletes your list of question groups and your marks of final items. Before the admin publishes your answers, the admin also removes them from the export and from the export files. The admin does not delete text that is already on GitHub, because the licence below covers it. Backups keep a copy until the system or the admin deletes the copies that hold it (at most 183 days). There is one exception. If the daily backup job stops or fails, copies can stay longer than 183 days until the admin checks the backups and acts. The admin does not delete security log entries when you delete your account. They stay for the time in "How long it is kept". The program log and the database log also keep lines after the deletion. |
| Stop future use | Ask the admin. Then the project does not use your answers in new content or to check new content. |
| Take back your agreement | Ask the admin. This works for the future only. |
| Complain | Ask the admin first. You can also complain to a data protection authority. In India this is the Data Protection Board of India. In the EU or the UK, use the authority of your country. |

The admin answers within 30 days.

### The licence cannot be taken back

CC BY-SA 4.0 is a licence for everyone and for ever. The licence starts when the admin publishes your answers on GitHub. You cannot take it back for an answer that is public. Other people may have copied it by then. We can remove it from future versions of the content. We cannot remove the copies that other people hold.

### Children

The portal is for adults. Do not create an account if you are under 18.

### Changes

A change in meaning gets a new terms version. You must agree again to continue.

## Lawyer check before G6

These points are open. The legal-privacy agent is not a lawyer. A lawyer must answer them before gate G6. None of them blocks the portal pilot, because the pilot (bead OtherTongue-fx8t.30) runs with the reviewer `ns-1`. For L1, the human accepted the tick box as the grant of a new reviewer for alpha (ADR-0007 Q12), and L1 stays open before G6 (bead OtherTongue-fx8t.46, 2026-12-13).

| # | Question | Why it matters |
|---|---|---|
| L1 | Does the grant "You license your answers, free text and comments under CC BY-SA 4.0, you wrote them yourself, and you agree to credit without your name" hold in India? Does the licence start at the right moment (the moment of publication on GitHub)? | A short answer or a choice may have no copyright. A longer free-text answer may. The Indian Copyright Act 1957 has rules for licences. Section 30 covers a licence by the owner. It must be in writing and signed. Section 30A applies section 19 (duration, area and rights) to it. Section 19(5) and (6) say five years and India if the text says nothing. The CC licence says "for ever" and "everyone". A lawyer must confirm that a tick-box on a screen is a signed writing (Information Technology Act 2000 section 10A). |
| L2 | Does the moral right of the author (section 57) clash with credit without a name? | The author has the right to be named or to ask not to be. CC 4.0 section 3(a)(3) allows a pseudonym or no name. A lawyer should confirm this works in India. |
| L3 | Is a reviewer in India covered by the Digital Personal Data Protection Act 2023? Is the owner a "data fiduciary" with a duty of notice and consent? Is the complaint line (Data Protection Board of India) right? | The notice of Part 1 and Part 2 is written to be close to the notice and consent duties. The DPDP Rules 2025 (Rule 3, notice) apply from 13 May 2027. They may add exact wording, a consent manager and a breach duty. |
| L4 | Does GDPR or UK GDPR apply if a reviewer lives in the EU or the UK? | The right to erase would then be stronger. The 90-day rule for archived answers and the "public content" exception need a check. |
| L5 | Is the deletion right (Part 2) compatible with GitHub? | The text says the admin does not delete text that is already public. A lawyer should confirm the text is enough. Backups keep deleted data for at most 183 days. If the daily backup job stops or fails, copies can stay longer than 183 days until the admin checks the backups and acts. Confirm that this is acceptable. Also say whether this case needs a fixed upper limit or an alert. |
| L6 | The text allows data to leave India (US email provider, and backup storage in the US or other countries). Is a notice enough? The backup storage is the owner's personal Dropbox account, with no data processing agreement. Is that acceptable for encrypted backups? | See L3, and the temporary exception in [deploy.md](../deploy.md#4-set-up-the-off-site-copy). |
| L7 | Is a minimum age of 18 right? Under the DPDP Act a child is a person under 18. Consent of a parent is then needed. | The tick box in Part 1 states the age. The invite process also limits who signs up. |
| L8 | **Privacy review of the daily window.** Part 2 says that data can stay up to two days after a 90-day time, and longer if a run is missed or fails. Is this wording clear and acceptable? Does the second case need a fixed upper limit? | The admin runs the deletion by hand once a day, so deletion at the exact 90-day mark is not practical. A statement with no upper limit for a failed run may be too open. |

The same lawyer check covers the contributor clause for the repository ([ADR-0007](../adr/0007-content-licence-and-source-use.md) section 1) because the grant is the same. `CONTRIBUTING.md` has no such clause yet.

## Open points for the human (bead OtherTongue-fx8t.12)

1. **Responsible entity and contact address.** Decided: the responsible entity is "The Other Tongue project", with no personal name. The contact address is a server configuration value. It is not in the release or in this file. Do not put a home address or personal phone number in a committed file.
2. **Reviewer rights wording.** Decided: the admin answers reviewer requests within 30 days. The admin does copy, delete and stop future use by hand. The retention of archived answers (90 days after the admin adds your answers to the content on GitHub) is decided in bead OtherTongue-fx8t.4.
3. **Age limit.** Decided: 18. The DPDP Act sets 18 as the age of a child.
4. **Telugu text.** Decided: English only for the pilot. A Telugu version comes later, after a native speaker check.
5. **Answers that are never exported or never added to the content.** Decided: for an export that the admin never adds to the content, 90 days after the admin collects the answers. Decided: for cancelled or closed question groups, 90 days after the cancel or close. Decided (2026-12-12): in a question group that stays open and is never collected, the admin deletes an older version of an answer 90 days after a newer answer replaces it.
6. **Security log.** Decided: 90 days.
7. **Export files.** Decided: the admin deletes export files on the admin's computer when the content update with the answers merges. If it never merges, the admin deletes them 90 days after collection. The export record in the portal is deleted with the archived answers.
8. **Off-site backup.** Decided (human, 2026-12-22, bead OtherTongue-97b3): for now, the copy goes to the owner's personal Dropbox account, and it may be stored in the United States or in other countries. This replaces the US-only choice of 2026-12-14 (bead OtherTongue-fx8t.41). The account has no data processing agreement ([deploy.md](../deploy.md#4-set-up-the-off-site-copy)). The [Alpha 1 privacy note](alpha-1-privacy-note.md) uses the same meaning. The sentence is true only after the operator sets up the copy (bead OtherTongue-9w8y, which blocks the pilot).
9. **More than one reviewer.** Decided (human, 2026-12-13, bead OtherTongue-fx8t.46): more reviewers can start after bead OtherTongue-fx8t.53 merges. The credit line is the one in Part 1, for any number of reviewers. The tick box of Part 1 is enough as the grant of a new reviewer for alpha. Lawyer check L1 stays open before gate G6. Bead OtherTongue-fx8t.53 changed Part 1 before anybody accepted it, so the terms version stays `reviewer-terms-2026-12-11-1`. A change after the first acceptance needs a new terms version.

No point in this list is open.
