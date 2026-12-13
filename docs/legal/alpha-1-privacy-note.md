# Alpha 1 privacy note for learners

- **Bead:** OtherTongue-6l7.162.2 (milestone OtherTongue-6l7.162, Alpha 1)
- **Author:** legal-privacy agent
- **Status:** Draft. The human approves the text when the human merges it. A lawyer checks it before gate G6 (see [Lawyer check](#lawyer-check-before-g6)).
- **Decision:** human, 2026-12-13, bead OtherTongue-6l7.162.1: "Short note, 18+ (Recommended)". A short note for Alpha 1 learners, linked at sign-up. Alpha 1 invites go only to adults (18 or older).
- **Policy:** [ADR-0004](../adr/0004-authentication-and-sessions.md) (accounts, D5 email provider, D8 18-month deletion), [ADR-0002](../adr/0002-offline-storage-and-sync.md) (event log, device storage, sign-out, account deletion), [ADR-0013](../adr/0013-tls-at-the-front-reverse-proxy.md) (proxy log, 14 days), [ADR-0005](../adr/0005-hosting-deployment-and-tls.md) section 5 (backups). Details: [auth spec](../specs/auth.md), [sync spec](../specs/sync.md), [progress spec](../specs/progress.md).
- **Sibling text:** [reviewer notice](reviewer-notice.md). A reviewer who also learns reads both. The two texts use the same retention times, provider, complaint routes and "Who is responsible" wording.

> **Not legal advice.** The legal-privacy agent wrote this text. It is not a lawyer. A lawyer must check it before gate G6.

## How the app uses this file

Bead OtherTongue-6l7.162.3 links this note from the sign-up screen and shows it in the app.

- **Screen text** is everything between the comment `screen-text:start` and the comment `screen-text:end`. Nothing else in this file is screen text. The screen text has no bead ids, no ADR links and no file paths.
- **Stable path:** `docs/legal/alpha-1-privacy-note.md`. Do not move or rename this file. The sign-up link bead uses this path.
- Each list item is one paragraph on the screen. Keep the order of the sections.
- The note is a notice only. It has no tick box and no terms version. The user does not accept it.
- **Placeholders.** Fill each placeholder in square brackets before Alpha 1 opens:
  - `[contact address]`: the server reads it from configuration. It is not in this file or in the release. The page is readable before sign-in, so the address must be available without a session. Today only `OT_REVIEWER_CONTACT_EMAIL` exists, for the review portal. Bead OtherTongue-6l7.162.3 must choose how the page gets the address (see open point H1).
  - `[off-site backup location and region]`: the human has not decided it yet (bead OtherTongue-fx8t.41, item 3). The reviewer notice has the same placeholder. Fill both with the same words. Do not put home-network detail in a committed file.
- The strings are English. A Telugu version needs a native speaker check. Do not machine-translate it.
- The general privacy policy for all users (gate G6) must include each point of this note.

<!-- screen-text:start -->

## Your data in Alpha 1

Alpha 1 is a small test of the Other Tongue app. It is by invitation only. This note tells you what data we keep about you, why we keep it, how long we keep it, and what you can ask us to do.

### Who is responsible

The Other Tongue project runs the app. The admin of the project handles your requests. Write to the contact address shown on this page to ask for a copy or a deletion.

Contact address: [contact address]

### Adults only

Alpha 1 is for adults. We send invites only to people who are 18 years old or older. Do not create an account if you are under 18.

### What our server keeps

- **Account:** your user name, a scrambled form of your password (never the password itself), your email address if you gave one, a new email address that waits for your confirmation, scrambled forms of your recovery codes, the time you made the account and the time of your last sign-in.
- **Invite:** which invite you used, and when.
- **Progress:** the app records your study as small events. An event says that you started, finished or reset a lesson, or how you answered a quiz question: right, with a hint, or wrong. It names the lesson or the word, the type of question, and the time on your device. It also holds a random code for your device and the time that our server got it. Events hold no text that you type.
- **Sessions:** a sign-in session in a cookie. The server keeps when the session started, when you last used it, and how you signed in. The cookie has no tracking use.
- **Device cookie:** a cookie that marks a device where you signed in. It helps us protect your account from attacks on sign-in. It lasts 30 days.
- **Email links:** one-time links in the emails that we send you. The server keeps a scrambled form of each link and the address it went to.
- **Security log:** a record of sign-in and account events, for the safety of the service. For example: a sign-in, a failed sign-in, a password reset, or too many requests. Each entry holds your user ID (a random code, not your name), the event and the time. It holds no IP address.
- **Server log:** the server also writes these events to its technical log. It also writes a line when it sends you an email. A line holds your user ID, the event and the time. It holds no user name, email address or password.
- **Problem reports:** if you send a problem report, it holds the text that you write, the type of problem, the app version and the screen or lesson that you were on. We do not add your user name or email address to it.
- **Proxy log:** the server that receives your requests keeps a log of requests. The log holds details such as the IP address, the time, the page requested and your browser. It holds no request body and no cookie.
- **Backups:** the service that runs the app makes an encrypted copy of the database each day.

We keep no analytics and no advertising data. We do not sell your data. We do not show advertisements.

### What the app keeps on your device

- Your progress, the changes that the app has not sent to our server yet, your user name, the random code for your device, and your personal settings.
- Settings that every user of the device shares: the keyboard choices and the color choice.
- Lessons, audio and fonts that the app downloaded. They hold no personal data.
- The two cookies above.

When you sign out, the app deletes your progress, your settings and your user name from the device. If some changes are not sent yet, the app asks you first. If another person signs in on the device before your changes are sent, the app keeps only your unsent changes. They go to our server when you sign in again. The shared settings, lessons, audio and fonts stay on the device.

Progress from before you had an account does not move to your account. Your progress can also reset during the alpha, while we build the app.

### Why, and on what basis

- **To give you the app that you asked for.** Account, invite, progress, sessions, device cookie and emails. Basis: needed to give the service you asked for.
- **To keep the service safe.** Device cookie, security log, server log, proxy log and backups. Basis: security of the service.
- **To fix problems in the app.** Problem reports. Basis: you choose to send a report.

### Where it goes

- Account emails (address confirmation, password reset, security notices and warnings) go through the email provider of the project (Zoho ZeptoMail, US data centre). The provider sees your email address and the text of the message. It does not see your progress.
- Problem reports go to GitHub. A report can be public. Do not write personal data in a report. For example, do not write your name, your address, a phone number or another person's name.
- The service that runs the app keeps its encrypted backups at [off-site backup location and region].
- The data can be stored and processed outside India.
- If you also check Telugu content for us in the review portal, the reviewer notice covers your answers there.

### How long it is kept

- **Account and progress:** until you ask us to delete them, or 18 months after your last sign-in. Each sign-in starts the 18 months again. If you gave a verified email address, we send warning emails first: 30 days before, 7 days before and on the day.
- **Invite use:** as long as the account.
- **Sessions:** 30 days with no use, and 90 days at most.
- **Device cookie:** 30 days.
- **Email links:** 30 minutes.
- **Security log:** 90 days. If you delete your account, each entry still stays for its 90 days. It then has no link to you.
- **Server log:** the server deletes the oldest lines when the log reaches its size limit. So there is no fixed time. A line can stay for many months, also after you delete your account.
- **Problem reports:** until the project deletes them. Ask the admin to delete a report.
- **Proxy log:** at most 14 days.
- **Backups:** at most 183 days. If the daily copy stops, the newest copy stays until a newer one exists. Deleted data stays in the backups until the system deletes the copies that hold it.
- **Data on your device:** until you sign out, or until you or your browser clear the data of the app.

### Your rights

The admin does each of these by hand. The admin answers within 30 days.

- **See:** the app shows your progress. Ask the admin for the rest of your data.
- **Copy:** ask the admin. The admin sends your account data, your progress and the security log entries with your user ID in one file.
- **Correct:** ask the admin to correct your data.
- **Delete:** ask the admin. The admin deletes your account and your progress on our server. To delete the copy on a device, sign out on that device. Backups keep a copy until the system deletes the copies that hold it (at most 183 days). The security log and the server log keep their entries for the times above.
- **Complain:** ask the admin first. You can also complain to a data protection authority. In India this is the Data Protection Board of India. In the EU or the UK, use the authority of your country.

### Changes

If we change this note in meaning, we tell you before the change applies.

<!-- screen-text:end -->

## Sources of each fact

Each fact of the screen text was checked against `origin/main` at `de15bed` (2026-12-13). "Built" means that code at that commit does it.

| Screen fact | Source | Built |
|---|---|---|
| Account fields | `apps/api/migrations/20261211134103_users_and_invites.up.sql`, `..._recovery_codes.up.sql`; [auth spec](../specs/auth.md) sections 4.1, 4.3 | Yes |
| Invite use | `invites.used_at`, `invites.used_by` (same migration) | Yes |
| Progress event fields | `..._user_events.up.sql`; [sync spec](../specs/sync.md) section 2; [progress spec](../specs/progress.md) section 1 (rule 2, no free text) and section 2 | Device log: yes. Server: see "Not built yet", items 1 and 2 |
| Session fields; no browser summary | `..._sessions.up.sql`; [auth spec](../specs/auth.md) section 4.2 and question S3 | Yes |
| Device cookie, 30 days, sign-in protection | [auth spec](../specs/auth.md) sections 4.2, 7.1; `apps/api/src/auth/rate_limits.rs` (known-device cap) | Yes |
| Email links, 30 minutes, address kept | `..._email_tokens.up.sql`; [auth spec](../specs/auth.md) sections 4.4, 4.5 | Yes |
| Security log fields, no IP, 90 days, link removed on deletion | `..._security_events.up.sql`; `apps/api/src/auth/session.rs` (cleanup); [auth spec](../specs/auth.md) sections 4.5, 4.6, 9 | Yes |
| Server log: user ID, event, mail lines, size limit | `apps/api/src/auth/security_log.rs`, `apps/api/src/mail/mod.rs`; `infra/compose.yaml` (`json-file`, 10 MB x 5) | Yes |
| Proxy log, 14 days | [ADR-0013](../adr/0013-tls-at-the-front-reverse-proxy.md), row "Access log" | Front proxy; outside this repository |
| Backups: daily, encrypted, 183 days, newest kept | `infra/backup/backup.sh`; [deploy.md](../deploy.md), "Choose the off-site copy" | Yes (the off-site copy is an operator step) |
| No analytics, no advertising | `apps/web/src` has no analytics or advertising code. Later telemetry is anonymous ([plan.md](../plan.md), stack table, row "Telemetry") | Yes |
| Device storage and sign-out | [ADR-0002](../adr/0002-offline-storage-and-sync.md) "Local databases" and "Shared devices and sign-out"; `apps/web/src/lib/auth/user-data.ts` (`keepOnlyUnsent`, `removeUser`) | Yes |
| Alpha 0 progress does not move; progress can reset | [progress spec](../specs/progress.md) section 10 (human, 2026-12-09) | No move code exists, so true. The delete of `ot-user-local` is not built (bead OtherTongue-uei.47) |
| Zoho ZeptoMail, US data centre | [ADR-0004](../adr/0004-authentication-and-sessions.md) D5 | Yes |
| 18 months; each sign-in restarts it; warnings 30 days, 7 days, on the day | [ADR-0004](../adr/0004-authentication-and-sessions.md) D8 and section 9 (sign-in is the only activity); `apps/web/src/lib/path/Home.svelte` shows the same rule | No. See "Not built yet", item 3 |
| 18+ invites only | Human, 2026-12-13, bead OtherTongue-6l7.162.1. The operator rule goes in [deploy.md](../deploy.md) with bead OtherTongue-uei.59 | Process, not code |
| 30-day answer time | Reviewer notice, open point 2 (reviewers). For learners: open point H2 | Process |

## Not built yet

These facts are true at Alpha 1 only when the named bead is done. The milestone bead OtherTongue-6l7.162 lists which beads must close before Alpha 1 opens. The text is worded so that it is not false before then.

1. **Progress sync to the server.** The app has no sync loop (bead OtherTongue-uei.47). The server accepts no event type: `EVENT_TYPES` in `apps/api/src/sync/mod.rs` is empty (bead OtherTongue-6l7.65 for `lesson.*`, bead OtherTongue-1k8 for `srs.reviewed`, bead OtherTongue-m2z for `onboarding.done` and `feature.unlocked`). Both beads uei.47 and 6l7.65 block the milestone. Until then, progress stays on the device.
2. **Server rejects free text in events.** The progress spec forbids it (section 1, rule 2, and the schemas of section 2). The server checks come with beads OtherTongue-6l7.65 and OtherTongue-1k8.
3. **18-month deletion and the warning emails.** No job deletes inactive accounts, and no warning email exists (bead OtherTongue-uei.26, not in the milestone). The first Alpha 1 account reaches 17 months (the first warning) in about mid-2028. Bead uei.26 must ship before then. Until then the text states a rule, which is true as long as no account reaches the limit.
4. **Account deletion on request.** No route and no admin command deletes an account. The admin deletes it by hand in the database (`DELETE FROM users`, which cascades to sessions, devices, tokens, recovery codes, roles and events, and sets `security_events.user_id` and `invites.used_by` to null). The tombstone and the `410 account_deleted` answer of ADR-0002 are not built (bead OtherTongue-uei.26). So a device of a deleted user keeps its copy until sign-out. The text says "sign out on that device" for this reason.
5. **Copy of your data.** No export exists (bead OtherTongue-0qc, not in the milestone). The admin makes the file by hand from `users`, `invites`, `user_events` and `security_events`. Bead OtherTongue-0qc must include the security log entries (its notes say so).
6. **Problem reports.** Not built and not specified. The spec is bead OtherTongue-6l7.28, the API is bead OtherTongue-6l7.79, the form is bead OtherTongue-6l7.80 (in the milestone). The screen text uses the fields of bead 6l7.28 (a text, a category, the app version, the screen or lesson ID). The report has free text. The text says "if you send", so it is not false before the feature exists. The spec must keep the promises of this note: no user name or email address in the report, and a warning not to write personal data. If the spec adds a field, it updates this note in the same PR.
7. **Server log retention.** The log rotates by size, not by age (bead OtherTongue-uei.77). The text states this. If bead uei.77 sets a fixed period, it updates this note and the reviewer notice.
8. **Contact address on this page.** No learner route gives the contact address (open point H1).

## Open points for the human

1. **H1, contact address for learners.** The page is readable before sign-in. Choose one: reuse the reviewer contact address with a public route, or add a learner contact setting. Bead OtherTongue-6l7.162.3 builds the chosen way.
2. **H2, answer time.** The reviewer notice says the admin answers within 30 days (reviewer notice, open point 2). This note uses the same 30 days for learners. Confirm it.
3. **H3, problem report retention.** The text says "until the project deletes them". A fixed period (for example: delete or edit the report text when the issue closes) is a policy choice. Decide it with bead OtherTongue-6l7.28.
4. **H4, off-site backup location and region.** Still open (bead OtherTongue-fx8t.41, item 3). This note keeps the same placeholder as the reviewer notice. Fill both before Alpha 1 opens.
5. **H5, server log retention.** Decide with bead OtherTongue-uei.77. The text is honest now, but "many months" is weak for a privacy notice.
6. **H6, security log of 90 days for all users.** Bead OtherTongue-e6ej asks the human to confirm 90 days for all users. This note states 90 days, as the code does.

## Lawyer check before G6

The legal-privacy agent is not a lawyer. These points are open. The reviewer notice has points L1 to L7. Points L3 (DPDP Act), L4 (GDPR and UK GDPR), L6 (data leaves India) and L7 (age 18) also apply to this note. New points:

| # | Question | Why it matters |
|---|---|---|
| A1 | "The Other Tongue project" is not a legal person. Who is the data fiduciary (DPDP Act) or controller (GDPR)? | A notice must name who is responsible. The reviewer notice uses the same words (its open point 1). |
| A2 | Is "needed to give the service you asked for" a valid basis under the DPDP Act section 7 ("certain legitimate uses"), or is consent with a notice needed? | The DPDP Act has fewer bases than GDPR. Under the DPDP Rules 2025, Rule 3 (notice) applies from 13 May 2027. |
| A3 | Problem reports go to GitHub (US). Is a notice enough for the transfer and for a report that can be public? | Free text can hold personal data even with the warning. |
| A4 | Is "no fixed time" for the server log acceptable? | GDPR Article 13(2)(a) asks for the period, or the criteria for it. |
| A5 | Does the progress log (study history) count as profiling? | We use it only to schedule reviews on the device. No automated decision affects the user. |

## Gate G6

The general privacy policy for all users comes later. No open bead owns it yet (bead OtherTongue-e6ej covers its security log section). [plan.md](../plan.md) puts "privacy policy & terms final" in Phase 5, before gate G5; the reviewer notice says gate G6. That policy must include every point of this note and of the reviewer notice. Then this note can point to it, or be removed.
