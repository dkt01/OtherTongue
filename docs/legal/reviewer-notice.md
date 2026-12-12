# Reviewer notice, contribution terms and privacy note

- **Bead:** OtherTongue-fx8t.11 (epic OtherTongue-fx8t, native speaker review portal)
- **Author:** legal-privacy agent
- **Status:** Draft. The human approves it in bead OtherTongue-fx8t.12. A lawyer checks the grant before gate G6 (see [Lawyer check](#lawyer-check-before-g6)).
- **Policy:** [ADR-0007](../adr/0007-content-licence-and-source-use.md) (licence, anonymous credit), [ADR-0004](../adr/0004-authentication-and-sessions.md) (accounts, 18-month deletion), [ADR-0013](../adr/0013-tls-at-the-front-reverse-proxy.md) (proxy log, 14 days)

> **Not legal advice.** The legal-privacy agent wrote this text. It is not a lawyer. A lawyer must check it before gate G6.

## How the web bead uses this file

The web bead (OtherTongue-fx8t.22) shows the text in [Part 1](#part-1-first-sign-in-screen). The API stores the terms version and the time of acceptance for each reviewer.

- **Terms version:** `reviewer-terms-2026-12-11-1`. Change this string whenever the text of Part 1 or Part 2 changes in meaning. A new version makes each reviewer accept again.
- The screen shows Part 1 in full. The link "How we keep your data" opens Part 2.
- The agree button is not ticked before the reviewer taps it.
- Each text block below is one paragraph or one list item on the screen. Keep the order.
- The strings are English. A Telugu version needs a native speaker check and a new terms version. Do not machine-translate it.

## Part 1: first-sign-in screen

### Title

Before you start

### Body

Thank you for helping with Other Tongue. You check Telugu words and phrases. Your answers make the app better.

**What we keep**

- Your account: your user name, and your email address if you gave one.
- Your answers and the free text that you write.
- The time of each answer.
- Which export (download) your answers went into.

**Why**

- We keep them to put your answers into the Telugu content of the app.
- We do not use them for anything else. We do not sell them. We do not show advertisements.

**Who sees it**

- Only the admin of the project sees your answers while they are in the portal.
- Your name is never published. The content uses the code "ns-1" (or "ns-2"), not your name. The code stays the same for you.

**What you agree to**

- You wrote your answers and free text yourself.
- You license your answers and free text under CC BY-SA 4.0. This licence lets other people copy and change them, also for money, if they give credit and use the same licence.
- You agree that we give credit without your name. Credit reads "a native Telugu speaker, who asked not to be named".

**Keep in mind**

- Do not write personal data in free text (for example your address, a phone number, or another person's name). The free text can become part of the public content.
- After an answer goes into an export, it goes into the public project. You cannot take the licence back after that. You can still ask us to stop using your answers in the future.

**Your rights**

- You can see your answers in "My answers".
- You can ask the admin for a copy of your data.
- You can ask the admin to delete your account and your answers that are not yet public.

[How we keep your data]

[ ] I read this and I agree.

[Agree and start]

### Messages

| Where | Text |
|---|---|
| Agree button, not ticked | Tick the box to continue. |
| Save of the agreement fails | We could not save your answer. Check your connection and try again. |
| New terms version | We changed our terms. Read them and agree again to continue. |

## Part 2: privacy note

This is the "How we keep your data" page. It is the first privacy text of the project. The general privacy policy for all users comes later (bead OtherTongue-uei.25 and gate G6). It must include the points of this note.

### Who is responsible

The project owner runs the portal. The owner is the admin. The contact is the address on the sign-in screen. A reviewer asks for a copy or a deletion at that address.

### What the portal keeps

| Data | Detail |
|---|---|
| Account | User name, password hash (never the password), email address (optional), recovery code hashes, time of creation ([ADR-0004](../adr/0004-authentication-and-sessions.md)). |
| Reviewer link | An internal link from your account to your code (for example "ns-1"). |
| Answers | The item, the choice you made, and the free text that you write. |
| Times | The time of each answer, and each change. |
| Export id | The id of the export (download) that holds your answer. |
| Terms | The terms version that you accepted, and the time. |
| Sessions | A sign-in session in a cookie. The cookie has no tracking use. |
| Proxy log | The front server keeps a log of requests. It holds the IP address, the time and the page. It holds no request body and no cookie. It keeps the log for at most 14 days ([ADR-0013](../adr/0013-tls-at-the-front-reverse-proxy.md)). |

The portal keeps no analytics and no advertising data. It does not use the answers to learn anything about you.

### Why, and on what basis

| Purpose | Data | Basis |
|---|---|---|
| Let you sign in and keep your answers safe | Account, sessions, proxy log | Needed to give the service you asked for. Security of the service. |
| Record your answers as evidence for the Telugu content | Answers, free text, times, export id | Your agreement (the terms above). |
| Prove that you agreed | Terms version and time | Our need to show the licence is valid. |

### Where it goes

- While the answers are in the portal, only the admin sees them.
- In an export, the answers carry your code (for example "ns-1"). They never carry your user name or email. The admin puts the answers into the public repository of the project. The repository shows the code and the credit line only.
- Sign-in emails go through the email provider of the project (Zoho ZeptoMail, US data centre, [ADR-0004](../adr/0004-authentication-and-sessions.md) D5). The provider sees your email address and the text of the message. It does not see your answers.
- The data can be stored and processed outside India. A reviewer who is in India agrees to that by creating the account.

### How long it is kept

| Data | Time |
|---|---|
| Answers in the portal | Until the admin exports them. |
| Archived answers, after the export | 90 days after the pull request that holds the answers merges. Then the admin purge command deletes them (human decision, OtherTongue-fx8t.4). |
| Answers inside the public repository | For ever. These are public content. See the licence note below. |
| Account | Until you ask to delete it, or 18 months after your last sign-in ([ADR-0004](../adr/0004-authentication-and-sessions.md) D8). The system sends warning emails first if you gave a verified email address. |
| Proxy log | At most 14 days. |

### Your rights

| Right | How |
|---|---|
| See | "My answers" in the portal shows your answers that are not yet archived. |
| Copy | Ask the admin. The admin sends your account data and your answers in a JSON file. |
| Correct | Change an answer in the portal until it is exported. After that, tell the admin. The linguist then asks the question again. |
| Delete | Ask the admin. The admin deletes your account and your answers that are not yet public. The admin does not delete text that is already in the public repository, because the licence below covers it. |
| Stop future use | Ask the admin. We then stop using your answers for new content. |

The admin answers within 30 days.

### The licence cannot be taken back

CC BY-SA 4.0 is a licence for everyone and for ever. You cannot take it back for an answer that went into an export and into the public repository. Other people may then have copied it. We can remove it from future versions of the content, but we cannot remove the copies that other people hold.

### Children

The portal is for adults. Do not create an account if you are under 18.

### Changes

A change in meaning gets a new terms version. You must agree again to continue.

## Lawyer check before G6

These points are open. The legal-privacy agent is not a lawyer. A lawyer must answer them before gate G6. None of them blocks the portal pilot, because the pilot has one known reviewer.

| # | Question | Why it matters |
|---|---|---|
| L1 | Does the grant "You license your answers and free text under CC BY-SA 4.0, you wrote them yourself, and you agree to credit without your name" hold in India? | A short answer or a choice may have no copyright. A longer free-text answer may. The Indian Copyright Act 1957 has a rule for licences (section 19): the licence must be in writing and signed, and it must say its duration, its area and the rights. Section 19(5) and (6) say five years and India as the default if the text says nothing. The text says "for ever" and "everyone" in the CC licence, but a lawyer must confirm that a tick-box on a screen is a signed writing (see the Information Technology Act 2000 section 10A). |
| L2 | Does the moral right of the author (section 57) clash with credit without a name? | The author has the right to be named or to ask not to be. CC 4.0 section 3(a)(3) allows a pseudonym or no name. A lawyer should confirm this works in India. |
| L3 | Is a reviewer in India covered by the Digital Personal Data Protection Act 2023? Is the owner a "data fiduciary" with a duty of notice and consent? | The notice of Part 1 and Part 2 is written to be close to the notice and consent duties. Rules under the Act may add exact wording, a consent manager and a breach duty. |
| L4 | Does GDPR or UK GDPR apply if a reviewer lives in the EU or the UK? | The right to erase would then be stronger. The 90-day archive rule and the "public content" exception need a check. |
| L5 | Is the deletion right (Part 2) compatible with the public repository? | The text says the admin does not delete text that is already public. A lawyer should confirm the text is enough. |
| L6 | The text allows data to leave India (US email provider). Is a notice enough? | See L3. |
| L7 | Do we need a minimum age of 18? | The invite process already limits who signs up. |

The same lawyer check covers the contributor clause for the repository (`CONTRIBUTING.md`, [ADR-0007](../adr/0007-content-licence-and-source-use.md) section 3) because the grant is the same.

## Open points for the human (bead OtherTongue-fx8t.12)

1. **Contact address.** The screen needs one address for requests. Choose it. Do not put a home address or personal phone number in a committed file.
2. **Reviewer rights wording.** Part 2 promises an answer within 30 days. Confirm that the owner can keep this promise.
3. **Age limit.** Confirm "under 18" or choose another.
4. **Telugu text.** The reviewers are native speakers. A Telugu version of the notice may be easier for some. Decide if you want one for the pilot.
