# Alpha 1 privacy note for learners

- **Bead:** OtherTongue-6l7.162.2 (milestone OtherTongue-6l7.162, Alpha 1)
- **Author:** legal-privacy agent
- **Status:** Draft. The human approves the text when the human merges it. A lawyer checks it before gate G6 (see [Lawyer check](#lawyer-check-before-g6)).
- **Decision:** human, 2026-12-13, bead OtherTongue-6l7.162.1: "Short note, 18+ (Recommended)". A short note for Alpha 1 learners, linked at sign-up. Alpha 1 invites go only to adults (18 or older).
- **Decision, use without an account:** human, 2026-12-25, bead OtherTongue-oacy.1: "Anyone, state 18+". Bead OtherTongue-oacy.3 added the text for a guest. The rules are in the [guest mode spec](../specs/guest-mode.md). The app does not have guest mode yet: see [Not built yet](#not-built-yet), item 9.
- **Policy:** [ADR-0004](../adr/0004-authentication-and-sessions.md) (accounts, D5 email provider, D8 18-month deletion), [ADR-0002](../adr/0002-offline-storage-and-sync.md) (event log, device storage, sign-out, account deletion), [ADR-0013](../adr/0013-tls-at-the-front-reverse-proxy.md) (proxy log, 14 days), [ADR-0005](../adr/0005-hosting-deployment-and-tls.md) section 5 (backups). Details: [auth spec](../specs/auth.md), [sync spec](../specs/sync.md), [progress spec](../specs/progress.md).
- **Sibling text:** [reviewer notice](reviewer-notice.md). A reviewer who also learns reads both. The two texts use the same retention times, provider, complaint routes and "Who is responsible" wording. This note calls the reviewer notice's "Proxy log" the "Request log".

> **Not legal advice.** The legal-privacy agent wrote this text. It is not a lawyer. A lawyer must check it before gate G6.

## How the app uses this file

Bead OtherTongue-6l7.162.3 links this note from the sign-up screen and shows it in the app. Bead OtherTongue-oacy.9 links it from the first page, before a person starts as a guest.

- **Screen text** is everything between the comment `screen-text:start` and the comment `screen-text:end`. Nothing else in this file is screen text. The screen text has no bead ids, no ADR links and no file paths.
- **Stable path:** `docs/legal/alpha-1-privacy-note.md`. Do not move or rename this file. The sign-up link bead uses this path.
- Keep the Markdown structure. Show each list as a list and each item as a list item, also in nested lists. The title "Your data in Alpha 1" is the page heading (h1). Each `###` heading is one level below it (h2). Keep the order of the sections.
- The note is a notice only. It has no tick box and no terms version. The user does not accept it.
- **Placeholder.** Fill the placeholder in square brackets before Alpha 1 opens:
  - `[contact address]`: the server reads it from configuration. It is not in this file or in the release. The page is readable before sign-in, so the address must be available without a session. The setting is `OT_CONTACT_EMAIL`, and the public route `GET /api/v1/contact` gives it. The app reads the route and shows the address as a mail link. If the request fails, or the server has no address, the app shows this text in its place: "The contact address is not available now. If you are offline, connect to the internet. Then open this page again. If a person sent you an invite, you can ask that person." Alpha 1 must not open while the server has no address.
- The strings are English. A Telugu version needs a native speaker check. Do not machine-translate it.
- The general privacy policy for all users (gate G6) must include each point of this note.

<!-- screen-text:start -->

## Your data in Alpha 1

Alpha 1 is a small test of the Other Tongue app. You need an invite to create an account. You can also use the app without an account, and then you need no invite. This note tells you what data we keep about you and why. It also says how long we keep it and what you can ask us to do.

### In short

- Alpha 1 is only for people who are 18 or older, with or without an account.
- If you have an account, we keep your account, your study progress and records that keep the service safe.
- If you use the app without an account, your progress stays on your device. We get it only if someone adds it to an account. Our web server still logs your requests.
- We do not sell your data, and we show no advertisements.
- Problem reports are public. Do not write personal data in them.
- You can ask for a copy or a deletion. Some logs and backups stay for a time.

### Who is responsible

The Other Tongue project runs the app. The admin of the project handles your requests. Write to the contact address shown on this page to ask for a copy or a deletion.

Contact address: [contact address]

### Adults only

Alpha 1 is for adults. Use the app only if you are 18 years old or older. This is also the rule if you have no account. We send invites only to people who are 18 years old or older. Do not use the app or create an account if you are under 18.

### If you use the app without an account

Any adult (18 or older) can use the app without an account. You need no invite, and you give us no name and no email address. If you do this, this note calls you a guest.

- **On your device:** the app keeps your progress, your settings, a random code for the guest and a random code for your device. The progress is a list of small events. "What our server keeps" tells you what an event can hold.
- **No time limit:** this data stays until you delete it, discard it or add it to an account. If a person signs in on this device and the guest has no lesson progress, the app deletes this data.
- **Progress from Alpha 0:** Alpha 0 was the earlier test that had no accounts. If you used it on this device, its progress can still be there. It is not part of your guest progress, and "Delete my progress" does not delete it. The app deletes it when a person signs in. You can also clear the data of the app in your browser. This deletes all the progress on this device.
- **Your browser can delete it:** the browser can delete the data and not ask you first. For example, Safari can do this after 7 days of Safari use without a visit to the app. We have no copy.
- **What the app sends:** while you are a guest, the app does not send your progress, your settings or the random codes to our server. It asks our server for the app, the lessons, the audio and the contact address on this page.
- **Request log:** our web server logs your requests, as for each visitor. The log holds details such as the IP address, the time, the page requested and your browser.
- **Cookies of an earlier user:** if another person used an account on this device before, your browser can send the cookies of that person with your requests. The request log does not hold them. If our server did not get the sign-out of that person, the app sends the sign-out again.
- **Account forms:** if you send a form, for example to sign in or to create an account, our server gets what you typed in it. The parts of this note about accounts then apply to that data.
- **Shared device:** the next person who opens the app on this device continues as the same guest. That person can see your progress, delete it or add it to their own account. If you do not want this, delete your progress before another person uses the device.

### If a guest signs in or creates an account

The app asks if you want to add the guest progress to the account or discard it. If the guest has no lesson progress, the app does not ask. It deletes the guest data. The question also has "Sign out". If you select it before you answer, you are a guest again, and nothing of the guest goes to our server.

- **Add:** the app copies all events of the guest into your account and sends them to our server.
  - The progress can be from another person who used this device. Add it only if it is yours.
  - The events keep their original times, up to 365 days before you created the account. Our server moves the time of an older event to that limit.
  - Our server also gets the random code for your device that is in the guest data. It does not get the random code for the guest.
  - If the guest and your account have different choices for a setting, the latest choice counts. So "Add" can change a setting of your account, for example your daily goal.
  - After the copy, the app deletes the guest data from the device. The progress is then part of your account, and we keep it as long as the account.
  - If the copy is not complete, the guest data waits on the device. The app tries again each time it starts while you are signed in to the same account, and each time you sign in to that account. After 18 months, the app deletes the data the next time it opens.
  - If the copy fails, the app shows the question again, with an error. The question still has "Sign out".
  - If this device has no newer guest, "Sign out" there cancels "Add". You are a guest again, with the same progress. The progress no longer waits for that account.
  - If this device has a newer guest, "Sign out" there does not cancel "Add". You continue as the newer guest, and the older progress still waits.
  - In rare cases, the account already has the progress when the question shows the error. Our server can have it too. "Sign out" does not remove it from them.
  - A sign-out in Settings does not cancel "Add".
- **Discard:** the app deletes the progress, the settings and the random codes of the guest from the device. It sends none of them to our server. You cannot undo this.

### What our server keeps

Most of this list is about people with an account. If you are a guest, our server does not keep your progress, but the request log is also about you.

- **Account:**
  - your user name
  - a scrambled form of your password (never the password itself)
  - your email address, if you gave one
  - a new email address that waits for your confirmation
  - scrambled forms of your recovery codes
  - the time you made the account, and the time of your last sign-in
- **Invite:** which invite you used, and when.
- **Progress:** the app records your study as small events.
  - An event can say that you started, finished or reset a lesson.
  - It can say how you answered a quiz question: right, with a hint, or wrong.
  - It can say that you answered a question with letter names instead of Telugu letters, which can suggest that you use a screen reader.
  - It can say that you are done with the first tour, or that a new feature opened for you.
  - It can hold settings that follow your account to your other devices. These settings are your daily goal and whether the app shows your day count. They also include that you saw the note about days practiced.
  - It can hold the version number of a "What's new" note that you closed. The app then does not show that note again. A new account gets such a record without seeing the note. So does an account with no first tour, no lesson and no such record yet.
  - An event can name the lesson or the word, and the type of question.
  - Each event holds the time on your device, a random code for your device and the time our server got it.
  - Events hold no text that you type.
- **Sessions:** a sign-in session in a cookie. The server keeps when the session started, when you last used it, and how you signed in. The cookie has no tracking use.
- **Device cookie:** a cookie that marks a device where you signed in. It helps us protect your account from attacks on sign-in. It lasts 30 days.
- **Email links:** one-time links in the emails that we send you. The server keeps a scrambled form of each link. It also keeps the address that each link went to.
- **Security log:** a list in our database of sign-in and account events, for the safety of the service. For example: a failed sign-in or a password reset. Each entry holds your user ID (a random code, not your name), the event and the time. It holds no IP address.
- **Program log:** the technical log of our app. It records the same events, and a line when we send you an email. A line holds your user ID, the event and the time. It holds no user name, email address or password.
- **Database log:** the technical log of errors in our database. Some error lines hold a user name, an email address or your user ID. For example, someone signs up with a user name that is already in use. The log can then hold that name.
- **Problem reports:** if you send a problem report, it holds the text that you write and the type of problem. It also holds the app version and the screen or lesson that you were on. We do not add your user name or email address to it.
- **Problem report receipts:** if you try to send a problem report, we temporarily link your account ID to the submission ID, the time you tried to send it, and the result. If GitHub creates the report and tells us its issue number, we keep that number in the receipt. The receipt stays on our server and in its backups. GitHub does not receive it.
- **Request log:** a log of the requests to our web server. It holds details such as the IP address, the time, the page requested and your browser. It holds no request body and no cookie.
- **Backups:** we make an encrypted copy of the database each day.

We keep no analytics and no advertising data. We do not sell your data. We do not show advertisements.

### What the app keeps on your device

This list is for people with an account. For a guest, read "If you use the app without an account". The shared settings, lessons, audio and fonts in this list are also on the device of a guest.

- Your progress, your user name, your personal settings and a random code for your device.
- Changes that the app has not sent to our server yet.
- Settings that every user of the device shares: the keyboard choices and the color choice.
- Lessons, audio and fonts that the app downloaded. They hold no personal data.
- The two cookies above.

When you sign out, the app deletes your progress, your settings and your user name from the device. The shared settings, lessons, audio and fonts stay.

**Changes that are not sent to our server yet are lost when you sign out.** The app asks you first. You can cancel and sign out later, after the app sends them.

Your session can also end when you did not sign out. Then your data stays on the device. If another person signs in on it, the app keeps only your unsent changes and your device code. The app sends those changes when you sign in again.

Progress from Alpha 0, the earlier test that had no accounts, does not move to your account. The app deletes it when you sign in. Your progress can also reset during the alpha, while we build the app.

### Why, and on what basis

- **To give you the app that you asked for.** Account, invite, progress, sessions, device cookie and emails. Basis: needed to give the service you asked for.
- **To let you use the app without an account.** The guest data on your device, and the progress that you choose to add to an account. Basis: needed to give the service you asked for.
- **To keep the service safe.** Device cookie, security log, program log, database log, request log and backups. Basis: security of the service.
- **To fix problems in the app.** Problem reports. Basis: you choose to send a report.
- **To prevent duplicate reports and limit how many reports the service sends.** Problem report receipts. Basis: security and operation of the service.

### Where it goes

- Account emails (address confirmation, password reset, security notices and warnings) go through the email provider of the project (Zoho ZeptoMail, US data center). The provider sees your email address and the text of the message. It does not see your progress.
- Problem reports go to GitHub, a website where the project keeps its code and its list of problems. The list is public, so anyone can read your report. Other people can copy it, and we cannot delete their copies. Do not write personal data in a report. For example, do not write your name, your address, a phone number or another person's name.
- We keep an encrypted copy of our backups at a cloud storage service. This copy may be stored in the United States or in other countries.
- The data can be stored and processed outside India.
- Do you also check Telugu content for us in the review portal? Then read the page "How we keep your data" in the portal. It covers your answers there.

### How long it is kept

- **Account and progress:** until you ask us to delete them, or 18 months after your last sign-in. Each sign-in starts the 18 months again. If you gave a verified email address, we send warning emails first: 30 days before, 7 days before and on the day.
- **Invite use:** as long as the account.
- **Sessions:** a session ends after 30 days with no use. It always ends 90 days after you sign in.
- **Device cookie:** 30 days.
- **Email links:** the link works for 30 minutes. If you use it, the system immediately deletes the link and the address. If you do not use it, an hourly cleanup deletes them after the link stops working, normally within an hour.
- **Security log:** 90 days. If the admin deletes your account, each entry still stays for its 90 days. It then has no link to you.
- **Program log and database log:** there is no fixed time. The oldest lines are deleted when a log reaches its size limit. A line can stay after the admin deletes your account.
- **Public problem reports:** we have no fixed time for keeping reports. The admin removes personal data found during triage. You can ask the admin to delete a report. Copies that other people made can stay.
- **Private problem report receipts:** we normally delete them from our server within 25 hours and 5 minutes. If we delete your account earlier, we delete its receipts from the server at that time. Copies can stay in backups for the period below.
- **Request log:** at most 14 days, with or without an account.
- **Backups:** at most 183 days. If the daily backup job stops or fails, copies can stay longer than 183 days until the admin checks the backups and acts. Deleted data stays in backups until the system or the admin deletes the copies that hold it.
- **Data on your device:** until you sign out, or until you or your browser clear the data of the app. Unsent changes that stay after another person signs in wait for you.
- **Guest data on your device:** no time limit. It stays until you delete it, discard it or add it to an account, or until your browser deletes it. The app also deletes it if a person signs in and the guest has no lesson progress.
- **Guest data that waits because "Add" is not complete:** 18 months. After that, the app deletes it the next time it opens. If we delete the account first, the app can delete the data earlier. "Sign out" on the question can end the wait sooner (see "If a guest signs in or creates an account"). If you are then a guest again with the same progress, that progress has no time limit. Other progress that still waits keeps the 18-month limit.

### Your rights

You have rights with or without an account. To use a right, write to the contact address. It is on this page, in the section "Who is responsible". The admin does the work by hand and answers within 30 days.

If you have an account:

- **See:** the app shows your progress. Ask the admin for the rest of your data.
- **Copy:** ask the admin. The admin sends your account data, your progress, the security log entries with your user ID, and any problem report receipts still on the server in one file.
- **Correct:** ask the admin to correct your data.
- **Delete:** ask the admin. The admin deletes your account and your progress on our server. To delete the copy on a device, sign out on that device. Backups and logs keep some data for the times above.

If you are a guest:

- **See:** the app shows your progress. We cannot send you a copy of it, because the app does not send us the progress of a guest. If another person added your progress to their account, we have it as part of that account. We cannot tell whether that progress is yours.
- **Delete:** select "Delete my progress" in Settings. Then confirm. The app then deletes the progress, the settings and the random codes of the guest from this device. The color choice, the keyboard choices and the downloaded lessons and audio stay. You can also clear the data of the app in your browser. You do not have to ask the admin.
- **Request log:** ask the admin about the lines of your visits. The log does not hold your name. The admin needs your IP address and the time of the visit to find them. Ask within 14 days of the visit. We keep the log for 14 days at most, and some lines can be gone sooner. Other people can use the same IP address, so the admin cannot always know which lines are yours.

**Complain, with or without an account:** you can tell the admin, and you can complain to a data protection authority. In India this is the Data Protection Board of India. Indian law asks you to tell the admin first. In the EU or the UK, use the authority of your country.

### Changes

If we change this note, this page shows the new text. Read it again from time to time.

<!-- screen-text:end -->

## Sources of each fact

Each fact of the screen text was checked against `origin/main` at `de15bed` (2026-12-13). "Built" means that code at that commit does it. The rows that start with "Guest" were checked against the [guest mode spec](../specs/guest-mode.md) at `998bc806` (2026-12-30). "Spec" in those rows means that file.

| Screen fact | Source | Built |
|---|---|---|
| Account fields | `apps/api/migrations/20261211134103_users_and_invites.up.sql`, `..._recovery_codes.up.sql`; [auth spec](../specs/auth.md) sections 4.1, 4.3 | Yes |
| Invite use | `invites.used_at`, `invites.used_by` (same migration) | Yes |
| Progress event fields | `..._user_events.up.sql`; [sync spec](../specs/sync.md) section 2; [progress spec](../specs/progress.md) section 1 (rule 2, no free text) and section 2 (also `onboarding.done` and `feature.unlocked`) | Device log: yes. Server: yes, checked 2026-12-16 with bead OtherTongue-m2z (see "Not built yet", items 1 and 2) |
| Progress: an answer with letter names | `apps/api/src/sync/mod.rs` (`EVENT_TYPES`); [progress spec](../specs/progress.md) section 2, `srs.reviewed` v2 | Yes (checked 2026-12-16 with bead OtherTongue-6rtk): `apps/web/src/lib/player/record.ts` writes it when "Quiz letters as names" is on, except for a recall step |
| Synced settings: daily goal, day count switch, note about days practiced | `apps/api/src/sync/mod.rs` (`EVENT_TYPES`); [progress spec](../specs/progress.md) section 2.2, `setting.changed` | Server: yes (checked 2026-12-26 with bead OtherTongue-cdta.74.14). App: writer only (checked 2026-12-27 with bead OtherTongue-cdta.74.16): `saveSetting` in `apps/web/src/lib/events/learner-settings.ts` writes it. Nothing in the app calls it yet (beads OtherTongue-cdta.74.7, cdta.74.8 and cdta.74.11) |
| "What's new" records: version only, one each time the user closes the popup (the newest version), or written unseen for a new or unused account, to show a note once | `apps/api/src/sync/mod.rs` (`EVENT_TYPES`); [progress spec](../specs/progress.md) section 2.1, `release.seen`; `apps/web/src/lib/whats-new/visit.svelte.ts` (`store`); [whats-new spec](../specs/whats-new.md) | Yes (checked 2026-12-27 with bead OtherTongue-6l7.271.15). No record is written until `apps/web/src/lib/whats-new/releases.json` has an entry (bead OtherTongue-6l7.271.9); it is `[]` now |
| Session fields; no browser summary | `..._sessions.up.sql`; [auth spec](../specs/auth.md) section 4.2 and question S3 | Yes |
| Device cookie, 30 days, sign-in protection | [auth spec](../specs/auth.md) sections 4.2, 7.1; `apps/api/src/auth/rate_limits.rs` (known-device cap) | Yes |
| Email links, 30 minutes, address kept; a used link deleted at once, an unused one by the hourly cleanup | `..._email_tokens.up.sql`; `apps/api/src/auth/email_token.rs` (`take`); `apps/api/src/auth/session.rs` (`cleanup`, `CLEANUP_EVERY`); [auth spec](../specs/auth.md) sections 4.4, 4.5 | Yes |
| Security log fields, no IP, 90 days, link removed on deletion | `..._security_events.up.sql`; `apps/api/src/auth/session.rs` (cleanup); [auth spec](../specs/auth.md) sections 4.5, 4.6, 9 | Yes |
| Program log: user ID, event, mail lines, size limit | `apps/api/src/auth/security_log.rs`, `apps/api/src/mail/mod.rs`; `infra/compose.yaml` (`json-file`, 10 MB x 5) | Yes |
| Database log: user name or email in error lines, size limit | `apps/api/src/auth/users.rs` (unique constraints `users_username_canonical_key`, `users_username_skeleton_key`, `users_email_key`; PostgreSQL default error logging writes the key value); `infra/compose.yaml` (postgres, `json-file`, 10 MB x 5). Bead OtherTongue-0jgz | Yes |
| Problem reports are public | [plan.md](../plan.md), stack table, row "Error reports" (GitHub Issues); the repository is public. The API is not built (see "Not built yet", item 6) | No |
| Request log (proxy log), 14 days | [ADR-0013](../adr/0013-tls-at-the-front-reverse-proxy.md), row "Access log" | Front proxy; outside this repository |
| Backups: daily, encrypted, 183 days, newest kept; copies can stay longer if the job fails | `infra/backup/backup.sh`; [deploy.md](../deploy.md), "Set up the off-site copy" | Yes (the off-site copy needs an operator setup) |
| Off-site backup copy at a cloud storage service, in the United States or other countries | Human, 2026-12-22, bead OtherTongue-97b3; [deploy.md](../deploy.md), "Set up the off-site copy" | No. See "Not built yet", item 8 |
| No analytics, no advertising | `apps/web/src` has no analytics or advertising code. Later telemetry is anonymous ([plan.md](../plan.md), stack table, row "Telemetry") | Yes |
| Device storage and sign-out | [ADR-0002](../adr/0002-offline-storage-and-sync.md) "Local databases" and "Shared devices and sign-out"; `apps/web/src/lib/auth/user-data.ts` (`keepOnlyUnsent`, `removeUser`) | Yes |
| Alpha 0 progress does not move, and a sign-in deletes it; progress can reset | [progress spec](../specs/progress.md) section 10 (human, 2026-12-09) | No move code exists, so true. The app deletes `ot-user-local` (`apps/web/src/lib/auth/user-data.ts`, `removeAlpha0`) |
| Guest: Alpha 0 progress stays until a sign-in, and "Delete my progress" does not delete it | Spec section 2, rule 4, and section 4, rule 1; [progress spec](../specs/progress.md) section 10, rules 3 and 6 | Delete at sign-in: yes. Guest: no, beads OtherTongue-oacy.7 and oacy.15 |
| Zoho ZeptoMail, US data center | [ADR-0004](../adr/0004-authentication-and-sessions.md) D5; check of the provider terms: [zeptomail-us-check.md](zeptomail-us-check.md) | Yes |
| 18 months; each sign-in restarts it; warnings 30 days, 7 days, on the day | [ADR-0004](../adr/0004-authentication-and-sessions.md) D8 and section 9 (sign-in is the only activity); `apps/web/src/lib/path/Home.svelte` shows the same rule | No. See "Not built yet", item 3 |
| 18+ invites only | Human, 2026-12-13, bead OtherTongue-6l7.162.1. The operator rule is in [deploy.md](../deploy.md) | Process, not code |
| An account needs an invite | [auth spec](../specs/auth.md); `apps/web/src/lib/auth/SignUp.svelte` | Yes |
| Guest: any adult, no invite, no account | Human, 2026-12-25, bead OtherTongue-oacy.1 ("Anyone, state 18+"); Spec section 1 (row "Signed out") | No, bead OtherTongue-oacy.9 |
| Guest: progress, settings, guest code and device code on the device | Spec section 2 (table, rules 1 and 2). `apps/web/src/lib/events/db.ts` has the tables | No, bead OtherTongue-oacy.7 |
| Guest: no time limit; the browser can delete the data; Safari, 7 days | Spec section 1, rule 2, and section 4, rule 5 | No, bead OtherTongue-oacy.7 |
| Guest: the app sends no progress, setting or code; what it requests; the request log | Spec section 5, "Requests", and section 2, rules 1 and 2. For the log, see the row "Request log" | No, beads OtherTongue-oacy.7 and oacy.9 |
| Guest: cookies of an earlier user; the sign-out that the app sends again | Spec section 5, "Requests"; [auth spec](../specs/auth.md#71-cookies) section 7.1. The log holds no cookie: [ADR-0013](../adr/0013-tls-at-the-front-reverse-proxy.md), row "Access log" | Cookies and repeated sign-out: yes (`apps/web/src/lib/auth/auth.svelte.ts`, `flushLogout`). Guest: no |
| Guest: a form sends what the person typed | Spec section 5, "Requests" | Forms: yes. Guest: no |
| Guest: shared device; the next person can also delete the progress | Spec section 4, rules 1 and 4; [ADR-0002](../adr/0002-offline-storage-and-sync.md) "Shared devices and sign-out", rule 7 | No, bead OtherTongue-oacy.7 |
| Guest: the question, or a delete with no question | Spec section 3, first part and "No question" | No, beads OtherTongue-oacy.8 and oacy.10 |
| Guest: "Add" sends all events with the device code, and then deletes the guest data | Spec section 3, "Add", section 2, rule 1, and section 5, "Requests" | No, beads OtherTongue-oacy.8 and oacy.10 |
| Guest: for a setting, the latest choice counts | Spec section 3, "Result" | No, bead OtherTongue-oacy.8 |
| Guest: original times, up to 365 days before the account creation | Spec section 7 | Yes (`apps/api/src/sync/store.rs`, `insert`), checked 2027-01-01 with bead OtherTongue-oacy.14 |
| Guest: a copy that is not complete: the app tries again at each start and each sign-in; after 18 months, it deletes the data the next time it opens, or earlier after `410` | Spec section 3, "Add", and section 4, rule 3 | No, bead OtherTongue-oacy.8 |
| Guest: what "Discard" deletes | Spec section 3, "Discard", and section 4, rule 1 | No, beads OtherTongue-oacy.8 and oacy.10 |
| Guest: "Sign out" on the question, before an answer and after a failed copy; a newer guest; the account that already has the progress; a sign-out in Settings | Spec section 3, "Sign out" (rules 2, 5 and 6, the text after rule 8, and "Known limit"), and section 4, rule 3. Checked 2027-01-01 against the spec at `9e368d9c` | No, beads OtherTongue-oacy.8 and oacy.10 |
| Guest: "Delete my progress", and what stays | Spec section 4, rule 1 | No, beads OtherTongue-oacy.7 and oacy.15 |
| Guest: rights and contact address | `GET /api/v1/contact` needs no session. The admin has no data of a guest but the request log (Spec section 5). The search by IP address and time follows from the fields of that log | Contact address: yes. Answer: process |
| In India, tell the admin first | Digital Personal Data Protection Act 2023, section 13(3); [commentary on section 13](https://www.dpdpa.com/dpdpa2023/chapter-3/section13.html) (read as a search result, 2026-12-13, not the Gazette text). The lawyer check covers it (point L3) | Law, not code |
| 30-day answer time | Reviewer notice, open point 2 (reviewers). For learners: open point H2 | Process |

## Not built yet

These facts are true at Alpha 1 only when the named bead is done. The milestone bead OtherTongue-6l7.162 lists which beads must close before Alpha 1 opens. The text is worded so that it is not false before then. This does not apply to item 9: the text about a guest is false until its beads are done.

1. **Progress sync to the server.** Built (bead OtherTongue-m2z added the last server checks; bead OtherTongue-1k8 added the check of `srs.reviewed`). The app has a sync loop (`apps/web/src/lib/sync`). The server accepts each event type of [progress spec](../specs/progress.md) section 1: see `EVENT_TYPES` in `apps/api/src/sync/mod.rs`. Events of a type or version that the server does not know stay on the device.
2. **Server rejects free text in events.** The progress spec forbids it (section 1, rule 2, and the schemas of section 2). Built: the server checks came with beads OtherTongue-6l7.65, OtherTongue-1k8 and OtherTongue-m2z.
3. **18-month deletion and the warning emails.** No job deletes inactive accounts, and no warning email exists (bead OtherTongue-uei.26, not in the milestone). The first Alpha 1 account reaches 17 months (the first warning) in about mid-2028. Bead uei.26 must ship before then. Until then the text states a rule, which is true as long as no account reaches the limit.
4. **Account deletion on request.** No route and no admin command deletes an account. The admin deletes it by hand in the database (`DELETE FROM users`, which cascades to sessions, devices, tokens, recovery codes, roles and events, and sets `security_events.user_id` and `invites.used_by` to null). The tombstone and the `410 account_deleted` answer of ADR-0002 are not built (bead OtherTongue-uei.26). So a device of a deleted user keeps its copy until sign-out. The text says "sign out on that device" for this reason.
5. **Copy of your data.** No export exists (bead OtherTongue-0qc, not in the milestone). The admin makes the file by hand from `users`, `invites`, `user_events` and `security_events`. Include any problem report receipts still in the live database for that account. Bead OtherTongue-0qc records the requirements for security log entries and receipts.
6. **Problem reports.** The [spec](../specs/problem-report.md) gives the public fields, private receipts, and deletion at triage. The API is bead OtherTongue-6l7.79. The form is bead OtherTongue-6l7.80. The learner text says "if you send" or "if you try to send", so it also applies before the feature exists.
7. **Program log and database log retention.** Both logs rotate by size, not by age (bead OtherTongue-uei.77 for the program log). The text states this. If a bead sets a fixed period, it updates this note and the reviewer notice.
8. **Off-site backup copy.** `infra/backup/offsite.sh` makes the copy. The operator sets it up with a Dropbox account ([deploy.md](../deploy.md), "Set up the off-site copy"; bead OtherTongue-9w8y, in the milestone). The screen text about the backup copy is true only after that bead is done. So Alpha 1 does not open before it.
9. **Guest mode.** Partly built. Bead OtherTongue-oacy.7 built the guest state and database, with no UI. Bead OtherTongue-oacy.14 built the 365-day limit. No person can be a guest yet: the app now needs an account. Bead OtherTongue-oacy.3 added the guest text, and bead OtherTongue-oacy.18 added the text about "Sign out". The guest text is false on a live app until all of these beads are in the release:
   - OtherTongue-oacy.7 (state and database)
   - OtherTongue-oacy.8 (move)
   - OtherTongue-oacy.9 (first page and pages)
   - OtherTongue-oacy.10 (question)
   - OtherTongue-oacy.14 (365 days)
   - OtherTongue-oacy.15 ("Delete my progress")

   Do not publish a release that has the guest text but not all of these beads. If you must publish earlier, first remove the guest text from the note. The check before step 1 of [Make a release, Steps](../deploy.md#steps) tells the person who makes the release to do this. Two more points:
   - The words "Add", "Discard", "Sign out" and "Delete my progress" are the names in the spec. If the design (beads OtherTongue-oacy.4 to oacy.6) gives other names, the bead that builds the screen changes this note too.
   - The sign-up screen says "Other Tongue is invite-only for now." That is false when guest mode is live. Bead OtherTongue-oacy.9 or oacy.10 must change it.

## Open points for the human

1. **H1, contact address for learners.** Answered: one public contact setting for all users (bead OtherTongue-5nhv). Bead OtherTongue-6l7.211 adds the route, and bead OtherTongue-6l7.210 shows the address on the page.
2. **H2, answer time.** The reviewer notice says the admin answers within 30 days (reviewer notice, open point 2). This note uses the same 30 days for learners. Confirm it.
3. **H3, problem report retention.** Decided (human, 2026-12-14, bead OtherTongue-5nhv). Alpha 1 has no fixed retention period for public reports. The admin removes personal data at triage and deletes reports on request.
4. **H4, off-site backup location and region.** Decided (human, 2026-12-22, bead OtherTongue-97b3): for now, the owner's personal Dropbox account. This note and the reviewer notice say that the copy may be stored in the United States or in other countries. This replaces the US-only choice of 2026-12-14 (bead OtherTongue-fx8t.41). The account has no data processing agreement.
5. **H5, log retention.** The program log and the database log have no fixed time. Decide with bead OtherTongue-uei.77. Bead OtherTongue-0jgz removes user names and email addresses from the database log. When it is done, it makes the "Database log" text simpler.
6. **H6, security log of 90 days for all users.** Bead OtherTongue-e6ej asks the human to confirm 90 days for all users. This note states 90 days, as the code does.
7. **H7, when a lawyer checks the start of a guest.** Decided (human, 2026-12-30, bead OtherTongue-oacy.3): "At G6 (Recommended)". The option says: "Fine while Alpha 1 has about 5 users, guest progress stays on the device and the address is not promoted. Revisit if the address becomes public sooner." The question is point A8 below.

## Lawyer check before G6

The legal-privacy agent is not a lawyer. These points are open. The reviewer notice has points L1 to L7. Points L3 (DPDP Act), L4 (GDPR and UK GDPR), L6 (data leaves India) and L7 (age 18) also apply to this note. New points:

| # | Question | Why it matters |
|---|---|---|
| A1 | "The Other Tongue project" is not a legal person. Who is the data fiduciary (DPDP Act) or controller (GDPR)? | A notice must name who is responsible. The reviewer notice uses the same words (its open point 1). |
| A2 | Is "needed to give the service you asked for" a valid basis under the DPDP Act section 7 ("certain legitimate uses"), or is consent with a notice needed? | The DPDP Act has fewer bases than GDPR. Under the DPDP Rules 2025, Rule 3 (notice) applies from 13 May 2027. |
| A3 | Problem reports go to GitHub (US) and are public. Is a notice enough for the transfer and for publication? | Free text can hold personal data even with the warning. Other people can keep copies. |
| A4 | Is "no fixed time" for the program log and the database log acceptable? | GDPR Article 13(2)(a) asks for the period, or the criteria for it. |
| A5 | Does the progress log (study history) count as profiling? | We use it only to schedule reviews and show progress on the device. No automated decision affects the user. |
| A6 | Is a new text on the page enough notice of a change? | The app has no way to tell every user. Once a release has a note, the "What's new" popup reaches many users, but not all. An email address is optional. A change of purpose can need new notice or consent. |
| A7 | Is a review event that shows a non-visual answer health data under GDPR and UK GDPR Article 9? If so, which Article 9(2) condition applies? | The event can suggest that the person uses a screen reader. One possible condition is explicit consent when the user turns the setting on. |
| A8 | A guest starts with only a statement that the app is for adults (18 or older). There is no invite, no tick box and no age check. Is that enough? | An invite limits who gets an account. Nothing limits who starts as a guest. Under the DPDP Act, a person under 18 is a child, and section 9 asks for the consent of a parent. COPPA (US, under 13), GDPR Article 8 and the UK Children's Code can also apply. Check it before G6 if the address becomes public or is promoted sooner (H7). |
| A9 | Is the project responsible for the guest data that is only on the device? Does the storage need consent under the ePrivacy rules (EU) or PECR (UK)? | The project cannot read the data, but its app stores it. The note says that the storage is needed for the service that the person asked for. |
| A10 | On a shared device, one person can add the progress of another person to their own account. Is a notice, and the text of the question, enough? | The server then holds study history of a person who did not choose this. That person has no account, and the project cannot know who it is. |
| A11 | Is the request log text enough for a guest? Can the admin ask for the IP address and the time to find the lines? Can the admin give a person these lines if other people use the same IP address? | An IP address can be personal data. GDPR Article 11 has rules for data with no known person. People in one home or on one mobile network can share an address, so the lines can be about another person. The browser can also send the cookies of an earlier user. |

## Gate G6

The general privacy policy for all users comes later. No open bead owns it yet (bead OtherTongue-e6ej covers its security log section). [plan.md](../plan.md) puts "privacy policy & terms final" in Phase 5, before gate G5; the reviewer notice says gate G6. That policy must include every point of this note and of the reviewer notice. Then this note can point to it, or be removed.
