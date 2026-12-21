# Legal and privacy check: Zoho ZeptoMail in the US data center

- **Date:** 2026-12-21
- **Bead:** OtherTongue-4be
- **Status:** Draft. The human approves the proposed wording in [section 7](#7-proposed-data-location-wording). A lawyer checks the open points in [section 8](#8-open-points) before gate G6.
- **Author:** legal-privacy review (an agent, not a lawyer)
- **Decision checked:** Zoho ZeptoMail is the email provider (human, 2026-12-05). The account is in the US data center (human, 2026-12-06; the first plan was EU or India). See [ADR-0004](../adr/0004-authentication-and-sessions.md) D5 and Q1, and [deploy.md, Email DNS](../deploy.md#email-dns).
- **Texts checked:** [alpha-1-privacy-note.md](alpha-1-privacy-note.md), [reviewer-notice.md](reviewer-notice.md), [deploy.md](../deploy.md#email-dns), [configuration.md](../configuration.md#mail).

> **Not legal advice.** An agent wrote this page. It is not a lawyer. It collects the public Zoho terms and the laws that apply, and it gives the smallest safe step. Items marked **Lawyer** need a qualified lawyer before gate G6. Items marked **Human** need the human to decide.

## Result

The US data center is acceptable for Alpha 1. This review found no law and no Zoho term that forbids it. The learners are mostly in India, and Indian law does not restrict a transfer to the US today. Four conditions apply:

1. **Sign the Zoho data processing addendum (DPA).** It is not automatic. The admin requests it in the Zoho account and signs it (section 1). Until then, the project has no contract with the terms that GDPR Article 28(3) asks for. This matters for learners in the EU or the UK.
2. **Keep content retention and email tracking off** in ZeptoMail (section 2). The privacy notes and the mail design depend on this.
3. **Add the provider log (60 days) and the suppression list to the privacy notes** (section 7). The notes now say what the provider sees, but not what it keeps or for how long.
4. **Remove a deleted user's address from the suppression list** when the admin deletes the account (section 2, open point H3).

The name "US data center" in the notes is correct (section 4). The product now has the name Zoho CPaaS. "ZeptoMail" is still a correct name for the email part.

## Findings

```
[MAJOR] docs/legal/alpha-1-privacy-note.md:105 — The note says what the provider sees, but not what it keeps or for how long (60-day log, suppression list). GDPR Art. 13(2)(a) asks for the period. Fix: use the wording of section 7 after the human approves it.
[MAJOR] docs/legal/reviewer-notice.md:138 — Same gap as above. Fix: the wording of section 7. Check if Part 2 is still unaccepted before the change merges (terms version rule).
[MAJOR] docs/deploy.md:631 — No signed Zoho DPA is recorded. GDPR and UK GDPR Art. 28(3) need a processor contract with set terms. DPDP Act s. 8(2) needs a "valid contract". Fix: the admin requests and signs the DPA (section 1), keeps the signed copy outside git, and records the date in a local bead.
[MINOR] docs/deploy.md:630 — The deploy steps do not say that content retention and email tracking must stay off. A tracked link would pass the one-time reset link through a Zoho redirect. Fix: add two rows to the setup table (a separate bead, operator check).
[MINOR] docs/legal/alpha-1-privacy-note.md:105 — The note does not say that Zoho staff outside the US can access the data for support. Fix: one sentence in the section 7 wording.
[NIT] docs/legal/alpha-1-privacy-note.md:105 — Zoho renamed ZeptoMail to Zoho CPaaS. Fix: optional "(now called Zoho CPaaS)" in the section 7 wording.
```

VERDICT: CHANGES REQUESTED (0 blockers, 3 majors)

The verdict is about the privacy texts and the operator steps. It is not about the choice of the US data center, which is acceptable.

## 1. The Zoho DPA and transfers for learners in the EU and the UK

**Facts.**

| Fact | Source (read 2026-12-21) |
|---|---|
| The DPA is an addendum to the Zoho terms and privacy policy, for processing under GDPR and CCPA. Only an organization admin can request it. The admin opens **Privacy**, then **Data Processing Addendum**, then **Initiate Now**, and fills in the data categories. The Zoho legal team checks the request and can reject it. After approval, Zoho Sign sends the DPA. The process ends when the document is signed. | [Zoho Accounts help: Data Processing Addendum](https://help.zoho.com/portal/en/kb/accounts/manage-your-zoho-account/articles/data-processing-addendum-17-11-2026) (fetched; no date on the page) |
| The DPA is "based on Model Contractual Clauses". For a copy, an admin writes to Zoho legal and names the data center of the account. The page does not link the DPA text. | [Zoho GDPR page](https://www.zoho.com/gdpr.html) (fetched; no date on the page) |
| Zoho uses the new Standard Contractual Clauses (SCC) as its transfer basis. Zoho will rely on SCC, not only on the EU-US Data Privacy Framework. Staff of Zoho India can access EU data for support under clauses between the Zoho entities in the Netherlands and India. Zoho does transfer impact assessments for subprocessors. Zoho notifies a customer of a breach "without undue delay", with no fixed number of hours. | [Zoho privacy FAQ](https://www.zoho.com/privacy/privacy-faq.html) (fetched; "Updated on: 12 January 2025") |
| For service data, Zoho processes on the customer's instructions. Other Zoho group entities and third parties help to give the service. Transfers between group entities use an agreement based on the EU model clauses. After an account ends, Zoho deletes the data from the active database at the next clean-up (every 6 months), and from backups 3 months after that. | [Zoho privacy policy](https://www.zoho.com/privacy.html) (fetched; "22nd Dec 2025") |
| The contracting entity depends on the region of the customer: Zoho Corporation (US), Zoho Corporation Private Limited (India), Zoho Corporation B.V. (EU/EEA), Zoho Corporation Limited (UK), or Zoho Corporation Pte. Ltd. (Singapore) for other regions. | [Zoho contracting entities](https://www.zoho.com/legal/zoho-contracting-entities.html) (fetched; no date on the page) |
| Zoho picks the data center from the region of the sign-up IP address. Zoho can move an account if the region mapping changes, or if the real region of the customer is different. | [Zoho terms of service](https://www.zoho.com/terms.html), "Hosting Location" (fetched; "2nd March 2022") |
| UK GDPR Art. 28(3): a processor contract must state the subject, duration, nature, purpose, data types and data subjects. It must bind the processor to items (a) to (h): instructions, confidentiality, security, subprocessor rules, help with rights requests, help with Art. 32 to 36, delete or return at the end, and audits. | [UK GDPR Article 28](https://www.legislation.gov.uk/eur/2016/679/article/28) (fetched; text in force up to 2026-09-30) |

**Not read.** The DPA text itself is not public. This review could not check the SCC version, the SCC module, a UK addendum or a Swiss addendum. The EU text of GDPR on EUR-Lex was not read: the site returned no readable `robots.txt` (HTTP 202 with an empty body), so the [fetch-source](../../.claude/skills/fetch-source/SKILL.md) step 0 treats it as blocking. EU GDPR Art. 28 has the same items as the UK text above (background knowledge). This review did not check if Zoho is on the EU-US Data Privacy Framework list. Zoho does not say so on its pages.

**Analysis.**

1. If a learner or reviewer is in the EU or the UK, GDPR or UK GDPR can apply to the project through Art. 3(2) (it offers a service to people there). Then Zoho is a processor of the project, and Art. 28(3) needs a contract. The Zoho terms and privacy policy say that Zoho follows the customer's instructions. They do not hold all of items (a) to (h). The signed DPA is the document that does. **Smallest fix:** the admin requests and signs the DPA.
2. Transfer. The project and Zoho Corporation (US) are both outside the EU. The European Data Protection Board says, in its guidelines 05/2021, that a controller under Art. 3(2) that gives data to a processor in a third country makes a transfer under Chapter V. This statement is from background knowledge. The guidelines were not read. If that view applies, the transfer needs an Art. 46 basis, for example SCC. Zoho says its DPA is based on such clauses. **Lawyer** (point L-Z1).
3. Access from India. Zoho staff in India or in other group entities can access the data for support. For a learner in India, this is not a transfer out of India. For a learner in the EU, it is an onward transfer. Zoho covers it with its group agreement. The privacy notes do not say it. **Smallest fix:** one sentence (section 7).
4. Data center choice. Zoho maps the data center from the sign-up region and can move the account. **Smallest fix:** the admin checks in the console that the account is still on the US domain (`cpaas.zoho.com`) once a year, and after any Zoho notice. If Zoho moves it, update the notes.

**Risk.** Low for Alpha 1, which is invite-only and has adults mostly in India. Medium for any learner in the EU or the UK until the DPA is signed.

## 2. What ZeptoMail stores

| Data | Kept | Source (read 2026-12-21) |
|---|---|---|
| Email log: from and to address, date and time, subject, status, request ID, the IP address that sent the request, method (SMTP or API), mail agent, bounce address, TLS type, receiving mail server, delivery time, and the delivery steps (queued, processed, delivered, soft or hard bounce). Opens and clicks only if tracking is on. | 60 days by default. A customer can buy longer storage. | [Processed emails](https://www.zoho.com/zeptomail/help/processed-emails.html) (fetched; "Last updated: November 3, 2026"); [How long are email logs stored](https://help.zoho.com/portal/en/kb/zeptomail/faqs/limits/articles/for-how-many-days-will-my-email-logs-be-stored-in-zeptomail-servers) (fetched; no date) |
| Message content (subject and body) | Not stored by default. If the admin turns on "Save content for all Agents", up to 60 days. | [Content setting](https://www.zoho.com/zeptomail/help/content-setting.html) (fetched; "last updated October 5, 2026"); [ZeptoMail GDPR page](https://www.zoho.com/zeptomail/gdpr.html) (fetched; no date) |
| Suppression list: addresses that the account does not send to. Hard bounces of type "domain not found", "mailbox not found" and "user not found" go on it if auto-suppression is on. The admin can add, edit and delete entries. | No retention period is stated. An entry stays until someone deletes it. An export covers the last 60 days. | [Suppression lists](https://www.zoho.com/zeptomail/help/suppression-list.html) (fetched; "Last updated November 3, 2026") |
| Activity log (actions of the account users, not of learners) | 1 year | [ZeptoMail GDPR page](https://www.zoho.com/zeptomail/gdpr.html) (fetched) |
| Log exports | The zip file stays 3 days | Search result only: ZeptoMail help "Export logs". Not fetched. |
| Whole account after deletion | 48 hours to undo. Then Zoho deletes it within 24 hours (the page also says 48 hours). Backups: see section 1 (privacy policy, 3 months after active deletion). | [ZeptoMail GDPR page](https://www.zoho.com/zeptomail/gdpr.html) (fetched) |

The bead says "log retention 60 days per the comparison". This is **verified**: the default is 60 days.

**Open and click tracking.** The admin turns tracking on for each mail agent, and the setup needs a tracking subdomain with a CNAME record. The page does not say the default state. Source: [Open and click tracking](https://zstatic.zohostatic.com/zeptomail/help/email-tracking.html) (fetched; no date). The DNS table in [deploy.md](../deploy.md#email-dns) has no tracking CNAME, so tracking is very likely off. The admin must confirm it.

**What the project sends.** The mail templates (`apps/api/src/mail/templates.rs`) hold no user name. A reset or verification mail holds a one-time link with a token in the URL fragment. The link works for 30 minutes and once only. So:

- With content retention off, Zoho does not keep the link. Keep it off. If it is on, Zoho keeps used or expired links for 60 days. The risk is low, but the notes would be wrong.
- With click tracking on, Zoho would rewrite each link through its redirect and record the click. Keep it off. It would also be "tracking" that the notes say the project does not do.
- The subject shows the event ("Reset your Other Tongue password", "Security notice: ..."). The 60-day log holds it. This is acceptable.

**Smallest fixes.**

1. Admin: confirm in ZeptoMail that **Content retention** is off and that **Email Tracking** is off for the agent `mail`. Add both to the setup table in [deploy.md](../deploy.md#email-dns) (a separate bead).
2. Admin: when you delete an account, also delete its address from the ZeptoMail suppression list, if it is there. Add this to the manual deletion steps (bead OtherTongue-uei.26 owns the deletion job). **Human** (point H3).
3. Notes: state the 60-day log (section 7).

## 3. Subprocessors

**Page:** [Service Specific Sub-processors and Third Parties](https://www.zoho.com/privacy/sub-processors.html), read 2026-12-21. The page loads its table from a data file: [privacy-subprocessors-data.json](https://www.zohowebstatic.com/sites/zweb/json/privacy-subprocessors-data.json). The agent read that file with curl. The file says "Last Updated on : 14th December, 2026" (server date of the file: 2026-12-15).

| Finding | Detail |
|---|---|
| ZeptoMail or Zoho CPaaS email | No sub-processor, third-party provider or AI provider is listed for email. |
| Zoho CPaaS | One row only: Kaleyra, a third-party provider for SMS, in India, for the IN data center only. It does not apply to email or to the US data center. |
| Zoho Accounts | SMS providers (AMD, Kaleyra, Sinch, TeleSign, Value First) for two-factor sign-in, account recovery and similar. They process the phone number of the person who signs in to Zoho. This is the admin's own data, not learner data. |
| Zoho group entities | The privacy policy and the privacy FAQ say that group entities (for example in India) can access service data for support and disaster recovery. The list of group entities is on `/privacy/zoho-group.html`. That path is disallowed for all agents in `www.zoho.com/robots.txt`, so this review did not read it. |
| Change notices | An admin can subscribe to notices of new or changed subprocessors on the page. |

**Smallest fix.** The admin subscribes to the change notices. If Zoho adds a subprocessor for email in the US data center, a legal-privacy check reads it before the notes change.

## 4. India: the DPDP Act 2023 and the DPDP Rules 2025

Most learners are in India. The native speaker reviewer is in India.

| Fact | Source (read 2026-12-21) |
|---|---|
| Section 8(1): the Data Fiduciary is responsible for processing that a Data Processor does for it. Section 8(2): a Data Fiduciary can use a Data Processor "only under a valid contract". Section 8(5): it must take reasonable security safeguards, also for its processor. Section 8(7)(b): it must make its processor erase data when the purpose ends or consent is withdrawn. | [DPDP Act 2023, Gazette text (TRAI copy)](https://www.trai.gov.in/sites/default/files/2024-09/DPDT_11082024.pdf) (fetched with curl) |
| Section 16(1): the Central Government may, by notification, restrict a transfer to a country outside India that it names. Section 16(2): a stricter Indian law still applies. | Same source (fetched) |
| Rule 15: personal data may go outside India. The Data Fiduciary must meet the requirements that the Central Government sets by order about making data available to a foreign State or its agencies. | [DPDP Rules 2025, G.S.R. 846(E), 13 November 2025 (dpdpa.com copy of the Gazette)](https://dpdpa.com/DPDP_Rules_2025_English_only.pdf) (fetched with curl; a private copy, not the MeitY host) |
| Rule 1(4): Rules 3, 5 to 16, 22 and 23 come into force eighteen months after publication. That is May 2027. Rule 7(2): breach report to the Board within 72 hours. | Same source (fetched) |
| Sections 3 to 17 of the Act (so also sections 8 and 16) come into force eighteen months after 13 November 2025. Sources give 12, 13 or 14 May 2027. | **Search result only:** [Taxmann](https://www.taxmann.com/post/blog/govt-notifies-commencement-dates-for-dpdp-act/), [TeamLease RegTech](https://www.teamleaseregtech.com/updates/article/49364/meity-issued-a-notification-regarding-the-commencement-of-the-dpdp-act/), [Hogan Lovells](https://www.hoganlovells.com/en/publications/indias-digital-personal-data-protection-act-2023-brought-into-force-). The Hogan Lovells site blocks AI crawlers in `robots.txt`, so it was not fetched. The commencement notification itself was not read. |
| No country is on a section 16 restriction list. | **Search result only:** articles from 2026, for example [Mondaq](https://www.mondaq.com/india/data-protection/1764976/from-localisation-debates-to-a-negative-list-making-cross-border-data-transfers-work-under-indias-dpdp-act) and [Bar & Bench](https://www.barandbench.com/columns/the-dpdp-cross-border-transfer-rules-arent-live-yet-so-why-are-contracts-being-redrafted-as-if-they-are). The Gazette was not checked. |

**Analysis.**

1. The US is not on a restriction list, and section 16 is not in force yet. A transfer to Zoho in the US is allowed. The project sends no data to a foreign State, so Rule 15 adds no step now.
2. From May 2027, section 8(2) needs a valid contract with Zoho. The Zoho terms with the privacy policy are a contract. A signed DPA makes the processor terms clear. **Lawyer** (point L-Z2): is the Zoho contract, with or without the DPA, a "valid contract" under section 8(2)? The Zoho DPA names GDPR and CCPA, not the DPDP Act.
3. Section 8(7)(b): when a learner asks for deletion, the processor must erase too. The 60-day log ends by itself. The suppression list does not (section 2, fix 2).
4. The notes already say "The data can be stored and processed outside India." This stays true.

**Risk.** Low now. Low after May 2027 if the DPA is signed and the deletion step covers the suppression list.

## 5. Other laws

- **CCPA/CPRA (California).** The Zoho DPA covers CCPA. The project sells no data and shows no advertisements. Alpha 1 is invite-only and small, so the CCPA thresholds very likely do not apply. **Lawyer** only if the project grows (not checked).
- **Children.** Alpha 1 is for adults (18+). The US email provider does not change this.

## 6. The current wording

| File and line | Text now | Check |
|---|---|---|
| [alpha-1-privacy-note.md](alpha-1-privacy-note.md), "Where it goes" | "Zoho ZeptoMail, US data center ... sees your email address and the text of the message. It does not see your progress." | **True.** Missing: the 60-day log, the suppression list, support access from other countries. |
| [alpha-1-privacy-note.md](alpha-1-privacy-note.md), "How long it is kept" | No row for the email provider. | **Gap** (GDPR Art. 13(2)(a)). |
| [reviewer-notice.md](reviewer-notice.md), Part 2, "Where it goes" | Same as the learner note, with "your answers". | **True.** Same gaps. |
| [reviewer-notice.md](reviewer-notice.md), Part 2, "How long it is kept" | No row for the email provider. | **Gap.** |
| [deploy.md](../deploy.md#email-dns), "Data center" | "US. The owner accepted it on 2026-12-06." | **True.** The SMTP host `cpaas.zoho.com` is the US domain on the [ZeptoMail GDPR page](https://www.zoho.com/zeptomail/gdpr.html), so it agrees with the US data center. |
| [configuration.md](../configuration.md#mail) | "Data center: US" (added by this bead). | **True.** |
| [ADR-0004](../adr/0004-authentication-and-sessions.md) D5 and Q1 | "Data center: US (human, 2026-12-06)". | **True.** This bead did not change the ADR. |

This bead changed only the spelling "data centre" to "data center" in the two notes (and in `apps/web/src/lib/review/notice.ts`, which a test keeps equal to the reviewer notice). The meaning did not change, so the terms version stays.

## 7. Proposed data-location wording

**The human must approve this text.** This bead does not put it in the notes. The approved text goes into the notes in a later change. Two parts depend on operator steps: "It does not keep a copy of the text" is true only while content retention is off (section 2, fix 1). The suppression-list sentence is true only after the deletion step exists (section 2, fix 2, and point H3).

### Learner note ([alpha-1-privacy-note.md](alpha-1-privacy-note.md))

Replace the first bullet of "Where it goes" with:

> - Account emails (address confirmation, password reset, security notices and warnings) go through the email provider of the project, Zoho ZeptoMail (now called Zoho CPaaS). Our account with the provider is in its data center in the United States. The provider sees your email address and the text of each message. It does not see your progress. It keeps a log of each message: your address, the subject, the time and whether the message arrived. It does not keep a copy of the text. Zoho staff in other countries, for example India, can see this data for technical support.

Add to "How long it is kept", after "Email links":

> - **Email provider log:** 60 days. If an email to you cannot be delivered, the provider can keep your address on a list of addresses that it does not send to. The admin removes your address from that list when the admin deletes your account.

### Reviewer notice ([reviewer-notice.md](reviewer-notice.md), Part 2)

Replace the email bullet of "Where it goes" with the same text, with "It does not see your answers." in place of "It does not see your progress." Keep the existing ADR link out of the screen text.

Add a row to the table in "How long it is kept":

> | Email provider log | 60 days. If an email to you cannot be delivered, the provider can keep your address on a list of addresses that it does not send to. The admin removes your address from that list when the admin deletes your account. |

Part 2 is part of the reviewer terms. Before this change merges, check that no reviewer has accepted the terms. If a reviewer has, the change needs a new terms version ([reviewer-notice.md](reviewer-notice.md), "Terms version").

### General privacy policy (gate G6)

The policy includes both points above. It also names the processor entity (Zoho Corporation, US, or the entity for the project's region) and the transfer basis (the Zoho DPA with SCC), after the lawyer check.

## 8. Open points

### For the human

| # | Point |
|---|---|
| H1 | Approve, change or reject the wording of section 7. |
| H2 | Request and sign the Zoho DPA (Zoho account, **Privacy**, **Data Processing Addendum**). Keep the signed copy outside git. Record the date in a local bead. |
| H3 | Decide the suppression-list rule: the admin deletes a deleted user's address from the list (recommended), or the notes state that it stays. Then add the step to the manual deletion steps (bead OtherTongue-uei.26). |
| H4 | Confirm in ZeptoMail that content retention is off and email tracking is off for the agent `mail`. Subscribe to the subprocessor change notices. Add both settings to [deploy.md](../deploy.md#email-dns) (a separate bead). |
| H5 | Use "Zoho CPaaS" in the docs, or keep "ZeptoMail"? Both names are correct today. |

### For a lawyer (before gate G6)

| # | Question | Why it matters |
|---|---|---|
| L-Z1 | Does the project make a Chapter V transfer when it uses Zoho US for learners in the EU or the UK? Does the Zoho DPA give an Art. 46 basis, with the right SCC module and a UK addendum? | The DPA text was not read. Its SCC version and module are unknown. |
| L-Z2 | Under the DPDP Act section 8(2), is the Zoho contract a "valid contract"? Does it need DPDP terms (erasure under section 8(7)(b), breach help for Rule 7)? | The Zoho DPA names GDPR and CCPA only. Section 8 applies from May 2027. |
| L-Z3 | Who is the contracting party on the project side, and so which Zoho entity? | The responsible entity is "The Other Tongue project", which is not a legal person (alpha note, point A1). The Zoho entity depends on the customer's region. |
| L-Z4 | Is a 60-day provider log with subject lines acceptable as "security of the service"? | The subject shows the type of account event. |

The points L3, L4 and L6 of the reviewer notice and A1 of the alpha note also apply.

## 9. Sources read and not read

All on 2026-12-21. "Fetched" means the agent read the page text. Robots files were read first ([fetch-source](../../.claude/skills/fetch-source/SKILL.md) step 0).

| Source | Status |
|---|---|
| `www.zoho.com/robots.txt` | Read. No AI-agent group. `*` disallows `/eu/`, `/privacy/zoho-group.html` and the archived privacy pages. |
| `help.zoho.com`, `zstatic.zohostatic.com`, `www.zohowebstatic.com` robots files | Read. The cited paths are allowed. |
| [Zoho DPA help article](https://help.zoho.com/portal/en/kb/accounts/manage-your-zoho-account/articles/data-processing-addendum-17-11-2026) | Fetched. No date. |
| [Zoho GDPR page](https://www.zoho.com/gdpr.html) | Fetched. No date. |
| [Zoho privacy FAQ](https://www.zoho.com/privacy/privacy-faq.html) | Fetched. Updated 12 January 2025. |
| [Zoho privacy policy](https://www.zoho.com/privacy.html) | Fetched. Updated 22 December 2025. |
| [Zoho terms of service](https://www.zoho.com/terms.html) | Fetched. Updated 2 March 2022. |
| [Zoho contracting entities](https://www.zoho.com/legal/zoho-contracting-entities.html) | Fetched. No date. |
| [Zoho subprocessor page](https://www.zoho.com/privacy/sub-processors.html) and [its data file](https://www.zohowebstatic.com/sites/zweb/json/privacy-subprocessors-data.json) | Fetched (curl). List dated 14 December 2026. |
| Zoho group entities (`/privacy/zoho-group.html`) | **Not read.** Disallowed in robots.txt. |
| Zoho DPA text | **Not read.** Not public. Zoho sends it on request. |
| [ZeptoMail GDPR page](https://www.zoho.com/zeptomail/gdpr.html) | Fetched. No date. |
| [Content setting](https://www.zoho.com/zeptomail/help/content-setting.html) | Fetched. Updated 5 October 2026. |
| [Processed emails](https://www.zoho.com/zeptomail/help/processed-emails.html) | Fetched. Updated 3 November 2026. |
| [Email log retention FAQ](https://help.zoho.com/portal/en/kb/zeptomail/faqs/limits/articles/for-how-many-days-will-my-email-logs-be-stored-in-zeptomail-servers) | Fetched. No date. |
| [Suppression lists](https://www.zoho.com/zeptomail/help/suppression-list.html) | Fetched. Updated 3 November 2026. |
| [Open and click tracking](https://zstatic.zohostatic.com/zeptomail/help/email-tracking.html) | Fetched. No date. |
| [ZeptoMail is now Zoho CPaaS](https://help.zoho.com/portal/en/community/topic/zeptomail-is-now-zoho-cpaas) | Fetched. No date. |
| ZeptoMail "Export logs" help (3-day export file) | **Search result only.** |
| [DPDP Act 2023 (TRAI copy of the Gazette)](https://www.trai.gov.in/sites/default/files/2024-09/DPDT_11082024.pdf) | Fetched (curl). Sections 8 and 16 read. The India Code link returned an HTML page, not the PDF. MeitY returned HTTP 403. |
| [DPDP Rules 2025 (dpdpa.com copy of the Gazette)](https://dpdpa.com/DPDP_Rules_2025_English_only.pdf) | Fetched (curl). Rules 1, 7 and 15 read. Not the official host. |
| Commencement notification of the Act (sections 3 to 17) | **Search result only.** Not read. |
| Section 16 restriction list | **Search result only.** None found. The Gazette was not checked. |
| Hogan Lovells article | **Not fetched.** Its site blocks AI crawlers. Search result only. |
| [UK GDPR Article 28](https://www.legislation.gov.uk/eur/2016/679/article/28) | Fetched. |
| EU GDPR on EUR-Lex | **Not read.** No readable robots.txt (HTTP 202, empty). Treated as blocking. |
| EDPB guidelines 05/2021 (Art. 3 and Chapter V) | **Not read.** Background knowledge. **Lawyer.** |
| EU-US Data Privacy Framework list | **Not read.** Zoho's status is unknown. |

## Revisit when

- Zoho changes its DPA, its subprocessor list for email, or the data center of the account.
- The Central Government names a country under DPDP Act section 16, or sets requirements under Rule 15.
- Section 8 of the DPDP Act comes into force (May 2027).
- The project invites learners in the EU or the UK in larger numbers.
