# Legal and privacy check: festival date sources and questions for the readers

- **Date:** 2026-12-24. Changed on 2026-12-26 with the answers of the human (beads OtherTongue-cdta.77 and OtherTongue-3vg9). C2, C8 and the use of row P9 changed on 2026-12-28 (bead OtherTongue-cdta.33)
- **Bead:** OtherTongue-cdta.30 (bead F2 of the festival spec)
- **Status:** The human answered H1 to H9 ([section 7](#7-open-points), bead OtherTongue-cdta.70). A lawyer checks the lawyer items of section 7 before gate G6.
- **Author:** legal-privacy review (an agent, not a lawyer)
- **Texts checked:** [the plan](../../content/plans/2026-12-23-festivals.md), sections 3, 4, 7 and 8. [The spec](../specs/festivals.md): section 2, rules 3, 4, 6 and 7, and sections 3 to 5 and 15. Also [ADR-0007](../adr/0007-content-licence-and-source-use.md) (sections 2 to 5), [ADR-0008](../adr/0008-content-schema.md) (sections 8 to 11, amendments 2 to 4) and the [reviewer notice](reviewer-notice.md).
- **Not in this check:** the terms of a source of computed dates. They belong to bead OtherTongue-cdta.41 (the spec, section 4, rules 9 and 12).

> **Not legal advice.** An agent wrote this page. It is not a lawyer. It collects the public terms and the laws that apply, and it gives the smallest safe step. Items marked **Lawyer** need a qualified lawyer before gate G6. Items marked **Human** need the human to decide.

In this file, "the plan" and "the spec" are the 2 files above. "The standard" is the [design standard](../design-standard/festivals.md). A "reader" is a native speaker who confirms content (the spec, section 1). This file names no reader. It gives no fact about the faith, the home region or the community of a reader.

## Result

1. **A date with a source line can ship.** A festival date is a fact. A date row holds the date and a citation, and no text of the source. The risk is Low. Conditions C1 to C9 apply ([section 1](#1-can-a-date-with-a-source-line-ship)). The human accepted them (H3).
2. **The 3 government sources allow it.** The terms of the 2 state order sites and of the central department site do not forbid a date with a citation ([section 2](#2-result-for-each-date-source)). The pages of the 2 state order sites were read only as archive copies of 2022 to 2025. Thus the person who reads an order also reads the copyright page of that day (C3).
3. **The questions of part 1 stay rows of a batch file.** The human decided this (H1). There is no private question and no private list of festivals. Each answer is public beside the role ID of the reader. This includes each "no". This check recommended another way. [Section 3.3](#the-risk-that-remains-after-h1) gives the risk that remains.
4. **The reader agrees first.** Before the reader gets a festival batch, the reader gets the note of [section 3.5](#35-note-for-the-reader) and agrees (R2). The human approved the note (H2).
5. **Rows F-07, F-13, F-15 and F-40 change.** Each row asks about the language or about what people do. No row asks what the reader says or does (R8).
6. **The role ID stays.** The `**Reviewer:**` line, the `reviewer` of an evidence item and `verification.reviewer` keep the role ID of the reader, as ADR-0008 has it. A shared role ID or a second role ID hides nothing while 1 reader does festival work, and each has a cost ([section 4](#4-how-festival-content-names-a-reader)).
7. **ADR-0008 needs no amendment. ADR-0007 section 5 records the accepted risk (H9). The reviewer notice needs a change** ([section 5](#5-does-h1-need-a-change-of-adr-0008-adr-0007-or-the-reviewer-notice)). The human decided when (H4).
8. **The limit of the human stays.** No festival batch goes to a reader before release 0.1.0-alpha.3 is out. The human decided this on 2026-12-23 (Q9; the spec, section 15, rule 4).
9. **Bead OtherTongue-cdta.32 delivers the complete batch 1 before that release,** with the rows about festivals (H8, [section 3.6](#36-from-the-draft-rows-to-the-batch-file-of-a-reader)).
10. **The first reader needs more care.** ADR-0007 section 5 has the item "Existing exposure". The first reader does festival work under the same role ID, and the human tells that reader the fact before the agreement (H6).

## Findings

These are the findings of 2026-12-24. A line that starts with "State:" gives the state on 2026-12-26. The line numbers are those of 2026-12-24.

```
[MAJOR] content/plans/2026-12-23-festivals.md:464 — Part 1 puts 16 "yes; no" answers of one reader into a public batch file beside the role ID, and section 1 of the same file names the faith or the state of each festival, so the answers can point to the faith or the home region of the reader (ADR-0007 section 5; DPDP Act section 6(1); UK GDPR Article 9(1)). Fix: rules R1 to R4, not accepted.
State: the human accepted the risk (H1: "Keep 16 rows in batch", 2026-12-25). See section 3.3.
[MAJOR] content/plans/2026-12-23-festivals.md:539 — F-40 is an open question about what families do on a day, and a reader answers such a question with the customs of the family of the reader, which can state a faith in a public file. Fix: "yes; no" rows about the statements of the draft note (R8), and the line of section 3.5 in the intro of each festival batch file (R7).
[MAJOR] docs/design-standard/festivals.md:99 — "a second reader from that tradition" gives the tradition of a reader, and public evidence then shows which role ID that reader has (also add-a-festival.md, lines 13 and 71). Fix: bead OtherTongue-cdta.38 applies row S8 of the spec before a festival record gets evidence.
[MAJOR] docs/specs/festivals.md:370 — Rule 4 lets bead F4 write the batch file before release 0.1.0-alpha.3, but a row about a festival cannot be in content/review/ before the reader has a list (R4), and the list comes after that release, so the bead cannot complete the file for the release. Fix: row P11 of section 6, and the answer of the human to H5.
State: closed. R4 is not in force (H1), and bead F4 writes the complete batch 1 before the release (H8).
[MINOR] content/plans/2026-12-23-festivals.md:452 — "When the batch is sent" has the same sentence as rule 4 of the spec, section 15. Fix: row P12 of section 6.
[MINOR] content/plans/2026-12-23-festivals.md:490 — F-07 asks which word the reader says "at home", so the answer is a fact about the home of the reader. Fix: ask which word people say in everyday talk (R8).
[MINOR] content/plans/2026-12-23-festivals.md:500 — F-13 asks which of 2 words the reader says, and section 6 of the plan (row 6.4) gives a region for each word. Fix: one "yes; no" row for each word (R8).
[MINOR] content/plans/2026-12-23-festivals.md:525 — F-15 has the same form as F-13, with 4 words, and section 2.6 of the plan gives a region for 2 of them. Fix: one "yes; no" row for each word (R8).
[MINOR] docs/legal/reviewer-notice.md:39 — The notice names words and phrases only, and it does not say that a set of public answers can point to something about the reader. Fix: the note of section 3.5 before the first festival question (R2); the human decides when the notice changes (H4).
State: decided (H4). Row P10 of section 6.
[MINOR] docs/specs/festivals.md:124 — A pack row ships no `sources`, so a shipped date has no visible name of the order, and the policy of the central department asks for the name of the source. Fix: condition C4 and row P9 of section 6 (bead OtherTongue-cdta.33 owns the condition; beads OtherTongue-vjtr.7 and OtherTongue-cdta.31 build the credits list).
[MINOR] docs/specs/festivals.md:111 — An `expected` row holds 3 days and cites an order that gives 1 day, so the record can look as if the order gives the 3 days (the copyright pages forbid a misleading context). Fix: condition C5 (the `note` of the citation gives the day of the order).
[MINOR] content/plans/2026-12-23-festivals.md:398 — The terms of the 2 state order sites are now read, but only as archive copies of 2022 to 2025. Fix: condition C3 (the person who reads the order reads the copyright page on that day).
[NIT] content/plans/2026-12-23-festivals.md:403 — "Probably free to use. Confirm" is now confirmed for the United States: 17 U.S.C. 105(a). Fix: none.
```

VERDICT: CHANGES REQUESTED (0 blockers, 4 majors)

This was the verdict of 2026-12-24. It was about the questions for the readers, the words of the standard and the time of the batch file. It is not about the date sources: a date with a source line can ship.

## 1. Can a date with a source line ship?

**Question.** The spec, section 4, rule 4: an `official` row holds a date and cites a government order. The repository is public, and a pack ships the date. Is that lawful, and do the terms of the sites allow it?

**Facts.** All read on 2026-12-24. [Section 8](#8-sources-read-and-not-read) has the addresses.

| Fact | Source |
|---|---|
| Copyright is in "original" literary works. A "literary work" includes tables and compilations. | Copyright Act 1957 (India), sections 13(1)(a) and 2(o) |
| A work that a department of a government makes or publishes is a "Government work". The Government is the first owner. The term is 60 years from the year after the first publication. | The same act, sections 2(k), 17(d) and 28 |
| It is not an infringement to reproduce or publish matter that an Official Gazette published. An Act of a Legislature is the exception. | The same act, section 52(1)(q)(i) |
| Copyright does not protect an idea, a procedure, a process, a system, a method, a concept, a principle or a discovery. | 17 U.S.C. 102(b) (United States) |
| A work of the Government of the United States has no copyright protection under that title. | 17 U.S.C. 105(a) |
| The database right of the United Kingdom is only for some makers. The maker must be a person or a body of the United Kingdom or of the Isle of Man. A person infringes it with all or a substantial part of the contents. | Copyright and Rights in Databases Regulations 1997 (UK), regulations 13, 16 and 18 |

**Analysis.**

1. **A date is a fact.** "Ugadi is on 7 April 2027" is not the expression of an author. A date row copies no sentence, no table and no layout. This is the pattern of ADR-0007: a citation as evidence, and no text of the source (ADR-0007 section 2). The statement that Indian law gives no copyright in a fact is from background knowledge. This review did not read a court decision on it. **Lawyer** (L-F1).
2. **A holiday list as a whole can be a work.** A table is a literary work if it is original, and a government owns the lists that it makes. Thus the project does not copy a list or a large part of it. For 2027, 17 festival rows at most take a date from the state orders, and 2 of those festivals have a second holiday day (the plan, section 3.1). One row is not verified: the first day of Bathukamma.
3. **The Gazette rule can help, but the result does not depend on it.** An older Telangana order of the same kind says that its notification goes into the state Gazette (section 2.1). If the order of a year is Gazette matter, section 52(1)(q)(i) allows more than the project does. This review read no order of 2026 and no Andhra Pradesh order. **Lawyer** (L-F2).
4. **Terms of a site.** The pages that were read are notices. None has a step in which a visitor agrees. Each link policy that was read allows a direct link. The strictest text is that of the central department. It forbids reproduction of its content, in part or in full, without permission. It also asks for the name of the source where another site refers to the content. A date with a citation reproduces no content, and it names the source. If such a notice can bind a visitor who takes one fact is a question for a lawyer (L-F1).
5. **Database right.** The project takes no list as a whole. The UK right needs a maker of the United Kingdom, so it does not apply to a list of an Indian government. The EU directive (96/9/EC, article 11) has the same kind of rule, and India has no such right. These 2 statements are from background knowledge. **Lawyer** (L-F4).
6. **Forks.** The content licence is CC BY-SA 4.0, and a fork can be commercial. No term that was read limits the use of a fact to a non-commercial use. A date carries no right of the source, so the licence of the project covers only the form of the record.

**Risk.** Low.

**Conditions.** A PR that adds a date row with a source obeys each of these. The spec already has C1, the first sentence of C2, and C8. This file adds the others.

| # | Condition | Why |
|---|---|---|
| C1 | The row holds the date and a citation. The repository holds no text, no table and no file of an order (the spec, section 4, rule 4). | ADR-0007 section 2. The policy of the central department forbids reproduction. |
| C2 | The `title` of the source record names the body, the number and the date of the order. The `url` is the address where the person read the order: the official site, or a mirror copy that the human accepts. It is not the address of a news site or of a site that compiles lists. The `licence` is `all-rights-reserved`. | A reference must let a person find the order. The credits list then shows the order under "Works consulted as evidence" (ADR-0007 section 3). |
| C3 | A person reads the order (the spec, section 4, rule 10). On the same day, that person does the steps of C3 below this table. | This review read the state pages only as archive copies (section 2). The Gazette fact is for the lawyer (L-F2). |
| C4 | A release that ships a date row of an order also shows the name of the order to the learner. The credits list of ADR-0007 section 3 is the place. It counts a citation in a date row of a shipped festival. | The policy of the central department asks for the name of the source. The copyright pages of the Andhra Pradesh order site and of the Telangana portal ask for it where material is published. |
| C5 | If a row holds a day that the order does not give, the `note` of the citation says which day the order gives. Examples: an `expected` row with 1 day on each side, and a row of 3 days for an order with 1 day. | The copyright pages of the central department, of the Telangana portal and of the Andhra Pradesh order site forbid a misleading context. The last 2 also ask for accurate use. |
| C6 | Take only the dates of the festivals of the list. Do not copy the other rows of a holiday list, also not into a plan or a bead. | Analysis, items 2 and 5. |
| C7 | No text of the app, the site or a doc says that a government approves the app or its dates. The project uses no emblem of a government. If a page shows the `url` of an order, it is a plain link. It is not a frame, and it does not show the page of the government inside the app. | Each link policy that was read forbids frames. The 3 copyright pages of C5 forbid a misleading context. |
| C8 | A news report and a compilation site are never the source of a row. A mirror copy of the order is a source only if the human accepts that copy (the spec, section 4, rule 10). | The date in the row must be the date of the order. The terms of those sites were not read. |
| C9 | An agent does not fetch an order from a host in the table "Hosts that an agent does not fetch" (section 8). A person reads the order in a browser. | ADR-0007 section 4, item 5. |

**Copies of the 2027 orders.** On 2026-12-28 the human accepted copies of 2 state orders on hosts that are not official: the Telangana order on `talenttraverse.com` and the Andhra Pradesh order on `simpliance.in`. Exact words: "These are mirrors of the official documents". The rows of 2027 also cite a copy of the central memorandum (DoPT) on `cdnbbsr.s3waas.gov.in`. That is a government host, and which office the site belongs to was not checked. The human gave the address. No record shows that the human accepted this copy. For the rows of 2027:

- No copy was compared with the official site.
- The terms of the 2 mirror hosts were not read.
- An agent read the 3 copies, on 2026-12-28. C3 and the spec, section 4, rule 10, say that a person reads the order. These rows depart from them. No record shows that the human accepted this.
- Step 1 of C3 was not done: nobody read the copyright page of a site of an order on that day. The note of each source record says so.

**The steps of C3:**

1. Read the copyright page of the site of the order. If the page now forbids a reference to an order, stop. Tell the human.
2. Look in the order for a sentence that puts its notification into the Gazette.
3. Write the 2 results and the date of the day into the `note` of the source record.

A `fixed` row has no source (the spec, section 4, rule 3). These conditions do not apply to it.

**Who applies each condition.** Rows P8 and P9 of section 6 name these beads also. Row P13 puts conditions C2 to C5 into the spec.

| Condition | Bead | When |
|---|---|---|
| C2, C3, C5 | OtherTongue-cdta.33 for the rows of the first year. OtherTongue-cdta.37 for the rows of each later year | In the PR that adds the row |
| C4 | OtherTongue-cdta.33 owns the condition, because its PR adds the first row of an order. The bead is not done until 1 of the 2 ways of row P9 is in `main`. OtherTongue-vjtr.7 and OtherTongue-cdta.31 build the first way | Before the release that ships the first row of an order |
| C1, C6, C7, C8, C9 | Each bead that adds a date row, a plan or a page with the `url` of an order | In each such PR |

## 2. Result for each date source

The sources are those of the plan, section 4.1, in its order. "Fetched" means that the agent read the text of the page. Each page was read on 2026-12-24. A statement of what a page says is in the words of this review. It is not a quotation.

### 2.1 Government of Telangana: the yearly holiday order

The order for 2027 is G.O.Rt.No.1743 of 28 November 2026 (the plan, section 3.1). **This review did not read it.** The site of the orders (`goir.telangana.gov.in`) did not answer.

| Page | How it was read | What it says |
|---|---|---|
| Copyright Policy of the order site, `https://goir.telangana.gov.in/Copyright.aspx` | Fetched (Wayback snapshot 20250430195900). The page says: site last updated 01/01/2023 | One sentence: the Government of Telangana keeps all rights. |
| Terms and Conditions of the order site, `http://goir.telangana.gov.in/Terms.aspx` | Fetched (Wayback snapshot 20250419045408) | The content is not a statement of law. The department has no liability. Indian law and the courts of India apply. No rule about reuse, and no rule about automated reading. |
| Hyperlinking Policy of the order site | **Not read.** The archive did not answer for this page | Not known |
| Terms of Use of the state portal, `https://www.telangana.gov.in/terms-and-conditions/` | Fetched (live). No date on the page | As the terms of the order site. The portal cannot permit the use of material of a linked site. |
| Copyright Policy of the state portal, `https://www.telangana.gov.in/website-policies/copyright-policy/` | Fetched (live). No date on the page | The page holds 3 texts that disagree. 2 of them ("Moderate", "Liberal") allow reproduction free of charge, with 3 conditions. It is accurate. It is not in a derogatory or misleading context. It names the source. 1 of them ("Conservative") forbids all reproduction. The page does not say which text applies. |
| Hyperlinking Policy of the state portal, `https://www.telangana.gov.in/website-policies/hyperlinking-policy/` | Fetched (live) | A direct link needs no permission. The portal would like a message about the link. Its pages must not load in a frame, and they must load in a new window. |
| An older order of the same kind: G.O.Rt.No.2493 of 16 November 2018, for 2019, a copy at `https://jntuh.ac.in/uploads/bulletins/2018GAD_RT2493.PDF` | Fetched (live). Not an official host of the order | The order says that its notification goes into the next extraordinary issue of the state Gazette. It also says that a change of a date after the sighting of the moon is announced in the media. |

**Result: a date row can cite this order,** with conditions C1 to C9. The strictest reading of the 3 pages is "all rights reserved, no reproduction". A date with a citation is inside that reading. The 3 texts of the portal page are a point for the lawyer (L-F3). The Gazette site of the state (`tggazette.cgg.gov.in`) was not read: see section 8.

### 2.2 Government of Andhra Pradesh: the yearly holiday order

The order for 2027 is G.O.Rt.No.2231 of 30 November 2026 (the plan, section 3.1). **This review did not read it.** The name of the order site (`goir.ap.gov.in`) did not resolve, and the state portal (`ap.gov.in`) did not answer.

| Page | How it was read | What it says |
|---|---|---|
| Copyright page of the order site, `https://goir.ap.gov.in/copyright.aspx` | Fetched (Wayback snapshot 20220617022453). The page has the year 2007 | Material of the site can be reproduced free of charge, in each format, with no specific permission. It must be accurate, and not in a derogatory or misleading context. Where it is published, the source must be named in a prominent place. Material of a third party is not included. |
| Terms and Conditions of the order site, `https://goir.ap.gov.in/terms-and-conditions.aspx` | Fetched (Wayback snapshot 20220818041507) | The content is not a statement of law. The department has no liability. Indian law and the courts of India apply. |
| Hyperlinking page of the order site, `https://goir.ap.gov.in/hyperlinking.aspx` | Fetched (Wayback snapshot 20220818041533) | As the policy of the Telangana portal: a direct link needs no permission, a message is welcome, no frames, a new window. |
| `robots.txt` of the order site | Fetched (Wayback snapshot 20230413001607) | It disallows each path for each agent. The exceptions are a small set of pages, with the copyright, terms, hyperlinking and privacy pages. |
| Copyright Policy of the state portal, `http://www.ap.gov.in:80/copyright-policy/` | Fetched (Wayback snapshot 20180609020428). 1 archived page | In 2018: a person can view, copy or distribute the content for a personal or an information purpose, if it is accurate and not changed. The copy is 8 years old. It is not a base for a result. |

**Result: a date row can cite this order,** with conditions C1 to C9. The newest copy of the copyright page is from 2022, so C3 is necessary before the first row. The `robots.txt` of the order site disallows the paths of the orders, so an agent does not fetch an order from it (C9). A search summary says that the order is in the state Gazette. No page was read for this, so it is not confirmed. The Gazette site of the state (`apegazette.cgg.gov.in`) was not read.

### 2.3 Government of India, DoPT: the yearly memorandum on holidays

The memorandum for 2027 is F.No.12/2/2023-JCA of 16 July 2026 (the plan, section 3.1). **This review did not read it.** A row can cite it only for a day that no state order has (the spec, section 4, rule 2). In the plan, that is Easter Sunday.

The pages of `dopt.gov.in` for a person are drawn by a script. The standard fetch of the `fetch-source` skill gets a page with no policy text. The agent read the 3 texts from the content address of the same site. That address gives the text and the date of the last change. It could not confirm the address of the page for a person.

| Page | Address that was read | What it says |
|---|---|---|
| Copyright Policy (last change 2026-02-03) | `https://dopt.gov.in/cms/wp-json/wp/v2/pages?slug=copyright-policy` (fetched, live) | The department made the content. Nobody can reproduce the content, in part or in full, without permission of the department. If another site refers to the content, or has it as a part, that site must name the source. No use in a misleading or objectionable context. |
| Terms of use (last change 2025-08-28) | `https://dopt.gov.in/cms/wp-json/wp/v2/pages?slug=terms-of-use` (fetched, live) | The content is for information. The department has no liability for accuracy. No rule about reuse. |
| Hyper Link Policy (last change 2026-02-03) | `https://dopt.gov.in/cms/wp-json/wp/v2/pages?slug=hyper-link-policy` (fetched, live) | A direct link needs no permission. A message is welcome. No frames, and a new window. The text names another department as the owner of the page. |

**Result: a date row can cite the memorandum for a day that no state order has,** with conditions C1 to C9. This is the one source whose page forbids reproduction "in part". A date with the name of the source is a reference to a fact. The policy itself has a rule for a site that refers to the content: name the source (C4). The dates of the last change of the first 2 texts agree with the plan, section 4.2. **Lawyer** (L-F1). The use of the list as a cross-check is reading, and it needs no permission.

### 2.4 Positional Astronomy Centre, Kolkata

**Terms not read.** The site (`packolkata.gov.in`) answers with a certificate for another name. Thus no tool read its `robots.txt`. The archive has no copy of that file. The agent read 1 archived page: the home page (Wayback snapshot 20260819084754). It links a disclaimer page and no copyright page. The agent did not read the disclaimer page.

**Result: no date row cites this source.** A person can use it as a cross-check. Before a row cites it, `legal-privacy` reads its terms (the spec, section 4, rule 12).

### 2.5 The announcement after the sighting of the moon, and the changed state order

The announcement has no terms page. A row does not cite an announcement or a news report of it (C8). A changed state order is an order of section 2.1 or 2.2, and the same result applies. Until a person reads the changed order, the row stays `expected` with the day of the first order.

### 2.6 US Census Bureau: the table of Easter dates

| Page | How it was read | What it says |
|---|---|---|
| The table, `https://www.census.gov/data/software/x13as/genhol/easter-dates.html` | Fetched (live) | Easter dates for 1600 to 2099. No licence line on the page, as the plan says. |
| The list of policies, `https://www.census.gov/about/policies.html` | Fetched (live) | The list has no copyright page and no terms of use. |
| The citation page, `https://www.census.gov/about/policies/citation.html` | Fetched (live) | A user of the data names the Census Bureau as the source. |

**Result: free to use as a cross-check. No date row cites it.** In the United States, a work of the federal government has no copyright (17 U.S.C. 105(a)). In another country such a work can have copyright (background knowledge), but a date is a fact. The spec has the central list as the source of a row for Easter Sunday, not this table. Before a row cites the table, `legal-privacy` gives the `licence` value of its source record.

### 2.7 A printed Telugu almanac

A book has no terms page. Its publisher has the copyright of the book. **Result: no date row cites it.** A person can check a date against it. That person copies no table and no text from it (ADR-0007 section 4, item 6).

### 2.8 Sources that this check does not cover

| Source | State |
|---|---|
| `vacanza/holidays`, drikpanchang.com, timeanddate.com, and English Wikipedia as a source of future dates | **Not checked here.** They are sources of computed dates, and bead OtherTongue-cdta.41 checks their terms. Version 1 has no row that cites them (the spec, section 4, rule 9). The notes of the plan, section 4.2, about them are not confirmed by this review. |
| The reports that the plan used for section 3.1: a newspaper article, a compilation site, and a mirror copy of the scan of the memorandum | **Terms not read.** None of them can be the source of a row (C8). The dates of the plan, section 3.1, are notes. A person reads the order before a date goes into a record. |
| A Gazette site of a state | **Not read.** A person can read an order there and want its address in the `url`. Then `legal-privacy` reads the terms of that host first (the spec, section 4, rule 12). |

## 3. The questions for the readers

### 3.1 What a pattern shows

The plan, section 1, has a table with the faith or the state of each festival of the list. The plan, section 7, part 1, asks one reader 16 questions. Each has the form "Are you confident to check a short note about …?", with the choices "yes" and "no". As the plan has it, the answers go into a batch file of the public repository. They are below the line `**Reviewer:**`, which has the role ID of that reader.

No row asks about a faith or a region. But a person can read the 16 answers with the table of section 1. "Yes" only for the festivals of one faith, or only for those of one state, points to that faith or that state. A "no" for a festival that most Telugu speakers know points more strongly. The answer stays public for ever (reviewer notice, "Answers on GitHub").

A role ID is a pseudonym. It is not anonymous. `content/reviewers.json` shows how many native speaker roles exist. ADR-0007 section 5 forbids each detail that can identify a reader together with other public facts.

**The first reader.** ADR-0007 section 5 has the item "Existing exposure". It records a fact that is already public, and it says that the human accepted that exposure. This file does not repeat the fact. In this file, "the first reader" is the reader that the item is about. If that reader does festival work, the item changes this analysis in 3 ways:

1. The role ID of the first reader hides less than a role ID with no other public fact. Thus a person can more easily connect a pattern below that role ID to one person.
2. The human accepted that exposure for the data of that time. The answer did not include a pattern across festivals. Thus festival work under the same role ID was a new decision for the human. The human decided it (H6).
3. A consent is informed only if the person knows the facts that matter (DPDP Act, section 6(1)). Thus the first reader must have that item in view before the agreement of R2 ([section 3.5](#35-note-for-the-reader)).

For a later reader, no such item exists today. If one appears, this check weighs that reader again ("Revisit when").

### 3.2 Laws and project rules

| Rule | What it says | Source |
|---|---|---|
| ADR-0007 section 5 | Do not publish a detail that can identify the speaker together with other public facts. A region label never comes from what the reader speaks. | [ADR-0007](../adr/0007-content-licence-and-source-use.md) |
| The spec, section 2, rule 4 | No file records the faith, the home region or the community of a reader, and no question asks for it. | [The spec](../specs/festivals.md) |
| DPDP Act 2023 (India), section 2(t) | Personal data is each piece of data about a person who can be identified by it or in relation to it. | Read 2026-12-24 |
| DPDP Act 2023, section 6(1) | Consent is free, specific, informed, unconditional and unambiguous. It is limited to the personal data that the stated purpose needs. | Read 2026-12-24 |
| DPDP Act 2023, section 3(c)(ii) | The act does not apply to personal data that the person made public or caused to be made public. | Read 2026-12-24 |
| UK GDPR, Article 9(1) and 9(2)(a) | It is forbidden to process personal data that reveals racial or ethnic origin or religious beliefs. One exception is the explicit consent of the person for a specified purpose. | Read 2026-12-24 |
| Reviewer notice, Part 2 | The portal does not use the answers to learn anything about the reader. | [Reviewer notice](reviewer-notice.md) |

Notes on the table:

- The DPDP Act has no special class for data about a faith. Its notice and consent duties start in May 2027 (reviewer notice, point L3). This review did not read the notification of that date.
- GDPR or UK GDPR applies only if it applies to a reader or to the project at all (reviewer notice, point L4). This file does not say where a reader lives. The EU text was not read. The courts of the EU read "reveals" widely. It then includes data from which a person can work out a faith. This is background knowledge: case C-184/20 was not read. **Lawyer** (L-F5).
- With the item "Existing exposure" (section 3.1), the answers below the role ID of the first reader are more clearly "personal data" under section 2(t). **Lawyer** (L-F5, L-F6).
- A question of part 1 is a question about the reader, not about the content. Its answer is not necessary in public to check a note. This is the point of section 6(1) and of the same principle in GDPR (data minimization). See "The risk that remains after H1".
- The sentence of the reviewer notice in the table is not correct for an answer to part 1. Row P10 of section 6 changes it.

### 3.3 Result: rules R1 to R8

These rules apply to each festival question, each festival batch file and each record with festival evidence. The human did not accept R1, R3 and R4 (H1). Their numbers stay, because other files name a rule by its number. "The private document" is the document of ADR-0007 section 5. In it, the admin keeps the map from each role ID to the person. It is outside git and beads. [Section 3.6](#36-from-the-draft-rows-to-the-batch-file-of-a-reader) says what a "general row" and a "row about a festival" are. A "festival batch" is a batch file with a row about a festival.

| # | Rule |
|---|---|
| R1 | **Not in force (H1).** There is no private question. The question of the spec, section 2, rule 3, is one row for each festival in a batch file (the plan, section 7, part 1). The answer is public. |
| R2 | **The reader agrees first.** Before the reader gets a festival batch, in the portal or by email, the human gives the reader the note of section 3.5. The human sends the batch only after the reader agrees. The human writes the date of the agreement into the private document. The private document keeps this date and each request to stop (R5) as long as the public answers of the reader are in use (H2). If the reader does not agree, the human sends that reader no festival batch. The open rows stay, and no text gives the reason. |
| R3 | **Not in force (H1).** No private list of festivals exists. The answer cells of the batch files are the record. |
| R4 | **Not in force (H1).** A batch file can hold rows about a festival before the reader answers part 1. Section 3.6 says which rows a later batch can hold. |
| R5 | **Evidence follows the answers.** A PR adds an evidence item for a festival only if the reader of that batch answered "yes" to the confirm row of that festival (part 1 of batch 1, or a confirm row of a later batch) (the spec, section 2, rule 3). A "no", "not sure", "skipped", "-" or an empty cell gives no evidence. This applies to the festival record, its note, its `name` lexeme and each greeting. The reader can ask the admin to stop festival work for a festival. The admin records the request in the private document. After that, no PR adds new evidence of that reader for it. No tool can check this rule. The human checks it at merge, with the batch file. |
| R6 | **No words about a reader.** No text says something about the faith, the home region, the community, the family or the tradition of a reader. No text gives a reason why a festival has no reader. The answer cells of a batch file show which festivals a reader can confirm. No other text repeats or sums up these answers. The exceptions are the texts that ADR-0008 requires: the evidence items and the verification report. Here, "text" is each file, PR text, commit message, bead and report, and each message to an agent. The one description is "a reader who says they can confirm this festival" (the spec, section 2, rule 3). The name and the title of a batch file name no faith, no region and no community. |
| R7 | **Free text.** The intro of each festival batch file has the batch line of section 3.5. Before the human commits answers, the human reads each free text (ADR-0008, rule P7), also the reason after a "no". A text can say something about the faith, the community, the family or the home place of the reader. Then the human does not write that answer into the batch file, and does not edit it. The cell stays empty, and the row stays open. The list below this table says how the human asks again. |
| R8 | **A row asks about the language or about what people do.** It does not ask what the reader says, does or keeps. It does not have the words "at home", "your family" or "in your town". A row that asks "which word" about words that differ by region becomes one "yes; no" row for each word. An open question about a custom becomes "yes; no" rows about the statements of the draft. |

**How the human asks again (R7):**

- **An email reply.** The human asks the reader for a new answer to that row.
- **A portal export.** An answer cannot change after the export (ADR-0016 section 4, rule 6). The command `npm run review:apply` with `--write` fills each open row that has an answer in the export. Thus the human makes the cell of that row empty again before the commit. A new row of a later batch file then asks the question again.
- If the reader gives no new answer, the row stays open.
- The first text does not go into git. It stays in the mail account of the human, or in the portal and the export file. The reviewer notice ("How long it is kept") gives the times for the portal.

The spec, section 2, rule 4, makes this check the decision before a question of rule 3 is sent. Thus R2 and R5 to R8 apply to the first question, also before bead OtherTongue-cdta.71 changes the spec.

R8 is a rule for festival batches. Other batches also have rows that ask which word the reader uses (the category `alt-word`). This check does not cover them.

#### The risk that remains after H1

This check recommended a private question and a private "yes" list. The human decided to keep the rows in the batch file (H1). This part gives the risk of that decision once. This check does not ask the question again.

- Each answer to part 1 is public beside the role ID for good: "yes", "no", "not sure" and "skipped". With the table of the plan, section 1, a person can try to work out the faith or the home region of the reader. A "no" for a festival that most Telugu speakers know points more strongly. A reason after a "no" says more (R7).
- A reader who skips a row about a festival in batch 1 also puts "skipped" beside the name of that festival.
- Batch 1 is in `main` with the role ID before the reader agrees (section 3.6). If the reader does not agree, the open rows stay, and a person can guess that the reader refused.
- For the first reader, the pattern is easier to connect to one person (section 3.1).
- The reader cannot take a public answer back (the reviewer notice, "The licence cannot be taken back").
- A public answer is not necessary to check a note. **Lawyer** (L-F5, L-F6).

The controls are R2 with the note of section 3.5, the talk with the first reader (H6), R6 and R7.

### 3.4 Result for each row of the plan, section 7

| Rows | Result |
|---|---|
| Part 1: F-01a to F-01e, F-02a to F-02e, F-36a to F-36e and F-37a (16 rows) | **Rows of batch 1** (H1). The words of the question are good: they ask about confidence, and they name no faith. The order of the English alphabet stays, so the order shows no axis of the list. F-37a (New Year's Day) has the same result as the other 15 rows. A "no" needs no reason (R7 applies to a reason). |
| F-38 (the name of New Year's Day) | Good. It asks which name people use. The answer is free text, so R7 applies. |
| F-03 to F-06, F-08 | Good. Each asks what the reader sees most often, or what people use. |
| **F-07** ("festival", the word "at home") | **Change** (R8). Proposed: "Which word do people say for "festival" in everyday talk?", with the same 2 choices. |
| F-09a, F-09b, F-10 | Good. An answer about a region is not a citation for a region (the spec, section 2, rule 5). |
| **F-13** ("kite", 2 words) | **Change** (R8). Proposed: 2 rows of one group, each with the choices "yes; no": "Do people say గాలిపటం for "kite"?" and "Do people say పతంగి for "kite"?". Reason: the plan, section 6 (row 6.4), gives a region for each word, so one choice between them is a public pointer to a region. |
| F-14, F-16 to F-22 | Good. F-20 asks what the reader hears from Telugu speakers. That is a question about the language. |
| F-11, F-12, F-23 to F-28, F-32, F-33, F-35 (deferred rows) | Good. A later batch holds a row about a festival only after a "yes" (section 3.6). |
| F-29 (Atla Taddi, a candidate of group C) | Good. The candidate is not in the list, so part 1 has no row for it. A later batch holds this row only after a "yes" to a confirm row for the candidate. |
| F-30 (a festival of one region) | Good. It names no festival, so it is a general row (section 3.6). The answer is free text, so R7 applies. |
| F-34 (2 festivals) | Good. In a later batch, it needs a "yes" for the 2 festivals. |
| **F-15** ("firecrackers", 4 words) | **Change** (R8), as F-13: one "yes; no" row for each of the 4 words. |
| F-39 (the greeting of New Year's Day), F-42 ("Happy New Year" in chat) | Good. |
| **F-40** (what families do on New Year's Day) | **Change** (R8). The content bead writes the draft of the note first (the plan, section 2.9). The batch then has one "yes; no" row for each statement of that draft. An example: "Do many Telugu families do this on New Year's Day, 1 January? (the statement)". Reason: a reader answers an open question about a custom with the customs of the family of the reader. |
| F-41 (the drawing for New Year's Day) | Good. How a row shows a drawing is open (the spec, section 3, rule 10). R7 applies to the solution of bead OtherTongue-cdta.34. |

The rows F-07, F-13, F-15, F-18, F-22 and F-30 are general rows. The choice "no" lets the reader write a reason (the `content-batch` skill). Thus R7 also applies to each "yes; no" row.

The plan asks if "a possible change is to ask which word people use" (section 7, "Privacy"). The answer is yes for F-07. For F-13 and F-15 it is not sufficient, because the reader still selects one word of a region. One row for each word asks a fact about the language, and a reader can say "yes" to each word.

### 3.5 Note for the reader

**The note.** The human gives it to the reader before the reader gets the first festival batch, in a talk or in a message (R2). The human approved it and the batch line below (H2). A lawyer has not checked it (L-F5, L-F6). It is English. A written Telugu text needs a check by a native speaker.

> Before the festival questions
>
> - We want to add short notes about Telugu festivals to the app. We ask you to check some of them: the names, the greetings, the notes and the small drawings.
> - For each festival, one question asks if you are happy to check a short note about it. Say yes if you know the festival well enough. You can say yes for many festivals, for a few, or for none.
> - A yes does not mean that you keep the festival. We do not ask about your faith, your family, your community or your home place. Please do not write about them in your answers.
> - **Each answer becomes public on GitHub, beside your reader code (for example "ns-1").** This is true for each yes and each no. It is also true for "not sure" and for a question that you skip.
> - So people can see which festivals your code said yes to and which it said no to. A person can try to guess something about you from that, for example your faith or where you are from. We do not publish your name, but a code does not hide everything.
> - A public answer stays public for good. You cannot take it back.
> - A "no" needs no reason. Please do not write one. Leave the text box empty, or in an email write only "no".
> - The first set of questions also has other rows about festivals. You can skip a row about a festival that you say no to.
> - You can ask us to stop using your answers about a festival. Then we send you no more questions about it. We do not use your answers about it in new content or to check new content. A note or a drawing that you already checked can stay. Public answers stay public.
> - If you do not want your answers to be public in this way, tell us. Then we send you no festival questions. The questions can already be public beside your code. If you do not answer them, people can see that there is no answer.
> - The admin writes down, in a private document, the date on which you agreed. The admin also writes down a request to stop. The admin keeps both as long as your public answers are in use.

**For the first reader.** Before the agreement of R2, the human also tells the first reader what the item "Existing exposure" of ADR-0007 section 5 records. The human also says that each yes and each no is public for good (H6). The human says both in the talk. The note does not hold the fact of the item, and no file gets a new text about it. Reason: the reader then decides with that fact in view (section 3.1).

**The batch line.** The intro of each festival batch file has this line (R7):

> Tell us what people say and do. Do not write about your own family, your faith, your community or your home place. Each answer becomes public, also a "no". A "no" needs no reason: leave the text box empty, or in an email write only "no". If you say "no" for a festival, you can skip the other rows about it.

### 3.6 From the draft rows to the batch file of a reader

This section says which rows a batch file can hold, and in which sequence the work goes.

**The 2 kinds of rows.**

- A **row about a festival** has a question that asks about one festival of the list, or about one candidate. A row is also about a festival if its answer can be evidence for that festival. Such evidence is for the festival record, the note, the `name` lexeme or a greeting (the spec, section 2, rule 3). A row that asks about 2 festivals is about each of them (F-34).
- Each other row is a **general row**. One example is a row about a word that is not the name of a festival (F-07, F-13, F-15, F-18). A row about the list as a whole is also a general row, although it can name festivals of the list (F-22, F-30). Its answer is not evidence for a festival record.

If the kind is not clear, the row is a row about a festival.

**Which rows a batch holds.**

| Batch | Rows that it can hold |
|---|---|
| The first festival batch of a reader, written before any answer (for the first reader: batch 1, H8) | Part 1, general rows and rows about festivals. The reader can skip a row about a festival that the reader said "no" to. If the reader answers it, the answer is not evidence for that festival (R5) |
| A later batch of a reader | General rows, and rows about a festival with the answer "yes". No row about a festival with "no", "not sure", "skipped" or no answer, unless the reader asks for it. A row about 2 festivals needs a "yes" for the 2. No row about a festival that the reader asked to stop: the human removes such a row before the file merges. A new festival or a candidate gets its confirm row first |

**The steps.**

| Step | Who | What | When |
|---|---|---|---|
| 1 | The linguist (bead OtherTongue-cdta.32) | Writes the drafts of the name records and of the greeting records. Writes the complete batch 1, with the rows about festivals and the batch line of section 3.5, in `content/review/`. The file passes the batch checks (the `content-batch` skill, steps 4 and 5) | Before release 0.1.0-alpha.3 (H8). The file merges only after the answer to H2 (given 2026-12-26), because a row in `main` cannot be removed (ADR-0008, batch file rule 5) |
| 2 | An agent, then the human | Changes the reviewer notice (row P10). The human merges and deploys it | Before the first festival question, if no reader accepted the notice yet (H4). If a reader accepted it, the agent stops and asks the human |
| 3 | The human | Gives the note to the reader and gets the agreement (R2). Tells the first reader also the fact of H6 | After the release |
| 4 | The human | Sends the batch, or puts it into the portal for the reader | After step 3 |
| 5 | The human | Applies the answers (R7) | After the reader answers |
| 6 | The linguist (bead OtherTongue-cdta.39) | Writes each later batch with the rows of the table above | After step 5 |

**The 3 ways of H5.** The human selected way A on 2026-12-25, before the answer to H1. H8 replaces it.

| Way | What bead OtherTongue-cdta.32 delivers before the release | State |
|---|---|---|
| A | A batch file with the general rows only | Selected (H5), then replaced by H8. Its reason was the private list, which does not exist |
| B | The draft rows only | Not selected |
| C | The complete file, after a private question before the release | Gone: there is no private question (H1) |

## 4. How festival content names a reader

The spec, section 2, rule 4, names the parts that put a role ID beside a festival. This table has the result for each part. It also has the 3 parts that the notes of the bead add. They are the festival report, the state of the festival records and the set of decorated festivals.

| Part | Today (ADR-0008) | Result |
|---|---|---|
| An answer to a question of the spec, section 2, rule 3 | The plan: a row of a batch file | **A row of the batch file of the reader** (H1). It is public beside the role ID of the `**Reviewer:**` line. R2, R6 and R7 apply. |
| The `**Reviewer:**` line of a festival batch file | The role ID of the one reader of the file (section 10, batch file rule 1; rule P9) | **No change.** R6 and R7 apply to the file. |
| The `reviewer` of an evidence item | The role ID of the `**Reviewer:**` line | **No change.** R5 applies. |
| `verification.reviewer` and `promoted_by` | One native speaker role, and one maintainer role (section 10; Amendment 3) | **No change.** |
| The verification report | It prints each answer that a PR fills, and each evidence item, with the batch row | **No change.** It prints nothing that the diff of the PR does not have. R7 comes before the PR, so a free text that R7 stops does not get into the report. R6 applies to the text that an agent adds to a Review Packet. |
| The festival report | It prints no reader role and no count of readers (the spec, section 2, rule 6) | **Confirmed.** It also gives no reason that names a reader. It names the record that blocks a decoration, as the spec says. |
| The state of the festival records | Section 4.2 | **Cannot be removed.** R2 and R6 are the controls. |
| The set of decorated festivals | Section 4.2 | **Cannot be removed.** R2 and R6 are the controls. |

### 4.1 Other ways to name a reader, and why they are not the result

| Way | What it hides | Why not |
|---|---|---|
| One shared role ID for the festival work of all readers | Which reader confirmed which festival | Each reader still has a batch file of their own (rule P9: one answer cell for each row). The file shows the set of one person, with no name. With 1 reader, it hides nothing. It needs changes of ADR-0008 (section 11, rule 5; rule P9; Amendment 3) and of ADR-0007 section 5. It also needs changes of the reviewer notice ("The code stays the same for you") and of the portal (one account, one role). It also removes the credit of each answer. |
| A second role ID for the festival work of each reader | The link between the festival answers and the other answers of a reader | With 1 reader, it hides nothing: the rule is public, so a person can see that the 2 role IDs belong to 1 person. With more readers, it hides the link only in part. The text below this table has the reasons and the costs. |
| No evidence for a festival until 2 readers confirmed it | The set of the first reader | It changes the answer of the human to Q3 ("Start, seek more readers (Recommended)"). With 2 readers, the 2 batch files still show 2 sets. |

**The second role ID, weighed again with ADR-0007 section 5, "Existing exposure".** That item is about the first reader, and thus about the role ID of that reader (section 3.1). With a second role ID, the festival set of that reader is not beside that role ID. Thus this way has more value for the first reader than for a later reader, and this check weighs it again. It is still not the result, for 3 reasons:

1. **The rule is public.** A second role ID needs an amendment of ADR-0008 (section 11) and a change of the reviewer notice ("The code stays the same for you"). The amendment and the notice are in the public repository. `content/reviewers.json` shows the number of roles. Thus, while 1 reader does festival work, each person can see that the 2 role IDs are 1 person.
2. **The git history links the IDs.** The day on which a role comes into `content/reviewers.json` is in the history. With few readers, that day and the days of the batch files show which 2 IDs go together.
3. **The cost.** Each reader needs a second portal account, or the portal changes. The credit of an answer then has 2 codes for 1 person.

With 2 or more readers in festival work, a second role ID can hide the link in part. Then its value for the first reader is real. Thus the result today is one role ID, and the human decides with the item in view (H6). This check comes back to the point when a second reader starts festival work ("Revisit when").

### 4.2 The state of the festival records and the set of decorated festivals

A festival gets a decoration only when its record, its note, its `name` lexeme and each greeting are `native-verified` (the spec, section 5, rule 2). Each of these states needs evidence of a reader. The answers to part 1 show directly what each reader said (section 3.3). Also, 3 other public facts show which festivals the readers confirmed, with no role ID in view:

1. Which festival records have evidence, in the repository.
2. Which culture notes have the tag "Unverified", in the app.
3. Which festivals decorate the app.

`content/reviewers.json` shows the number of native speaker roles. With 1 role, the 3 facts show the "yes" answers of 1 person. With more roles, they show the union of the lists, and the batch files show the list of each role.

No rule about a role ID removes this. The human decided that the decorations start with the confirmed set (Q3), and this check does not change that answer. The controls are:

- **R2:** each reader knows this before the first festival question, and selects the festivals.
- **R6:** no text gives a reader as the reason for a state. The app shows "Unverified" and no reason. The festival report names the record that blocks a decoration, not a reader.
- **The standard:** it has the words "outside the tradition or the region of the first reader" and "a second reader from that tradition". These words give the tradition of a reader. With them, the public state of a festival is a statement about a reader. Row S8 of the spec replaces them. Bead OtherTongue-cdta.38 applies row S8 before a festival record gets evidence.

## 5. Does H1 need a change of ADR-0008, ADR-0007 or the reviewer notice?

| Document | Change | Reason |
|---|---|---|
| ADR-0008 | **None** | The questions of part 1 are rows with the choices "yes; no", as sections 10 and 13 have them. R5 is a check of the human at merge. ADR-0008 already has a list of such checks (section 10, "Protections that depend on the human merge"). R7 changes no answer and writes no changed answer. It obeys rule P7. Amendment 5 (the `festival` record) is the amendment that the spec already plans |
| ADR-0007 section 5 | **One line** (H9) | It forbids a detail that can identify the speaker together with other public facts. An answer to part 1 names no faith and no region, but a pattern of answers can let a person guess. The human accepted that risk (H1), also for the first reader (H6). The item "Accepted risk of festival answers" records this, as the item "Existing exposure" records its fact. The rules for the role ID and for region labels do not change. A lawyer checks L-F5 |
| The [reviewer notice](reviewer-notice.md) | **Yes** (row P10) | Part 1 says that the answers are used only for the Telugu content. Part 2 says that the portal does not use the answers to learn anything about the reader. Neither is correct for part 1 of batch 1: the answers select the later questions. The reader must also know that a "no" is public |

The human already decided when the notice changes (H4): before the first festival question, if no reader accepted the notice yet, with no new terms version. The answer does not cover the case that a reader accepted the notice first. In that case, the agent of row P10 stops and asks the human, because the change then needs a new terms version (reviewer notice, "Terms version").

A shared role ID or a second role ID (section 4.1) needs an amendment of ADR-0008. The human did not select one.

## 6. Proposed changes to other files

Bead OtherTongue-cdta.30 changed no other file but its own entry in `docs/README.md`. Each row is a proposal for the bead in the last column.

| # | File | Proposed change | Bead |
|---|---|---|---|
| P1 | `docs/specs/festivals.md`, section 2, rule 3 | Keep the rule: the first festival batch of a reader starts with one question for each festival. Add R2 (the reader agrees first), that each answer is public beside the role ID, and R5. | OtherTongue-cdta.71 |
| P2 | `docs/specs/festivals.md`, section 2, rule 4 | Give the result. The parts keep the role ID. The answer to a question of rule 3 is a public row of a batch file. R6 and R7 apply. Link to this file. | OtherTongue-cdta.71 |
| P3 | `content/plans/2026-12-23-festivals.md`, section 7 | Part 1 stays. Say that each answer is public and that a "no" needs no reason and no text. Change F-07, F-13, F-15 and F-40 as in section 3.4. Put in the batch line of section 3.5. Change the row counts: F-13 becomes 2 rows of batch 1, F-15 becomes 4 deferred rows, and F-40 becomes one row for each statement. The rows of part 1 stay in "Trim batch 1". Write the paragraph "Privacy" again with a link to section 3.3. | OtherTongue-cdta.71 |
| P4 | `.claude/skills/content-batch/SKILL.md` | A part for a festival batch: R2 before the batch is sent, R6 for the file name and the title, the batch line of section 3.5, R8 and the table of section 3.6 for the rows of a batch. | OtherTongue-cdta.71 |
| P5 | `docs/review-email.md`: a step before "Send the email", step 6 of "Steps" and step 2 of "Answers from the portal" (the last 2 have the name "Check the proposal"). `docs/review-portal.md`, "2. Make and load a review set" | Before a festival batch is sent: R2. Before `review load` of a festival batch: R2, and check that the notice of row P10 is deployed. In the 2 checks: a free text can also say something about the faith, the community, the family or the home place of the reader. Then do R7. | OtherTongue-cdta.71 |
| P6 | The real batch files | Batch 1 and each later festival batch obey R6 to R8, have the batch line, and hold the rows of section 3.6. | OtherTongue-cdta.32, OtherTongue-cdta.39 |
| P7 | `docs/design-standard/festivals.md` (rule of respect 5), `docs/design-standard/add-a-festival.md` (lines 13 and 71) | Row S8 of the spec: "a reader who says they can confirm the festival", with no word about a tradition or a region of a reader. Merge it before a festival record gets evidence. | OtherTongue-cdta.38 |
| P8 | The source records of the orders, and the citations of the date rows | Conditions C2, C3 and C5. | OtherTongue-cdta.33, OtherTongue-cdta.37 |
| P9 | The credits list | Condition C4 has 2 ways. The first way: the credits list counts a citation in a date row of a shipped festival, and a test shows it. Of beads OtherTongue-vjtr.7 and OtherTongue-cdta.31, the one that merges later builds it. The second way: the About screen has one sentence that names the orders of the year. If the first way is not in `main` in time, bead OtherTongue-cdta.33 makes a bead for the second way. The second way is built as the About group of Settings (bead OtherTongue-cdta.107) until the credits list replaces it. | OtherTongue-cdta.33 owns C4. OtherTongue-vjtr.7 and OtherTongue-cdta.31 build the first way |
| P10 | `docs/legal/reviewer-notice.md`, Part 1 and Part 2, and the same strings in `apps/web/src/lib/review/notice.ts` | Part 1, "Why": the sentence "We do not use them for anything else." becomes: "We also use your answers about festivals to select your later questions. We do not use your answers for anything else." Part 1, "Keep in mind", gets: "You also check short notes about Telugu culture. Your answers about festivals become public, also a "no". A person can try to guess something about you from them." In Part 2, the sentence "It does not use the answers to learn anything about you." becomes: "It does not use the answers to learn anything about you, with one exception. Your answers about festivals say which festival notes you are happy to check. We use them to select your later questions." No new row in "How long it is kept". No new terms version if no reader accepted the notice (H4). Check that first. If a reader accepted it, stop and ask the human. Also check the purpose table of Part 2. Merge and deploy before the first festival question. | OtherTongue-cdta.71 |
| P11 | `docs/specs/festivals.md`, section 15: rule 4, and row F4 of the table | The sentence "Bead F4 can write the drafts and the batch file before that release" is correct with H8 and stays. Add: the batch file is the complete batch 1. The human sends a festival batch only after the agreement of R2 and after step 2 of section 3.6. | OtherTongue-cdta.71 |
| P12 | `content/plans/2026-12-23-festivals.md`, section 7, "When the batch is sent" | Add the 2 new sentences of P11. | OtherTongue-cdta.71 |
| P13 | `docs/specs/festivals.md`, section 4, rules 4, 5, 10 and 12 | Rule 4 gets condition C2. Rule 5 gets condition C5. Rule 10 gets the steps of C3. Rule 12 gets condition C4 and a link to section 1 of this file. | OtherTongue-cdta.71 |

## 7. Open points

### For the human (bead OtherTongue-cdta.70)

The human answered each point. The words in quotation marks are the exact words of the answer that the human selected.

| # | Point | Recommended | Answer of the human |
|---|---|---|---|
| H1 | Accept R1 to R4 (a private question and a private "yes" list), or keep the 16 questions as rows of a batch file | Accept R1 to R4 | "Keep 16 rows in batch" (2026-12-25). R1, R3 and R4 are not in force |
| H2 | Approve or change the note for the reader and the batch line (section 3.5). Both texts changed after H1 | Approve. With it, the private document keeps the date of the agreement and a request to stop as long as the public answers of the reader are in use | "Approve with sentence (Recommended)" (2026-12-26). The added sentence: "The admin keeps both as long as your public answers are in use." |
| H3 | Accept the conditions C1 to C9 for a date row (section 1). Can a date row of an order ship before a lawyer answers L-F1 to L-F4, also the row for Easter Sunday? | Accept. Yes: the risk is Low | "Accept, ship all (Recommended)" (2026-12-25) |
| H4 | When does the reviewer notice get the change of P10? | Before the first festival question, if no reader accepted the notice yet | "Before festivals (Recommended)" (2026-12-26). No new terms version |
| H5 | What does bead OtherTongue-cdta.32 deliver before release 0.1.0-alpha.3: way A, way B or way C? | Way A | "A: general rows (Recommended)" (2026-12-25, before H1). H8 replaces it |
| H6 | Does the first reader do festival work under the same role ID (the item "Existing exposure" of ADR-0007 section 5)? | Yes, and you tell the reader what the item records before the agreement | "Yes, tell them first (Recommended)" (2026-12-26). The human also tells the reader that each yes and no is public for good |
| H7 | How long does the private document keep the "yes" list of a reader? | The point is gone: no list exists | "Drop it (Recommended)" (2026-12-25) |
| H8 | After H1: does bead OtherTongue-cdta.32 deliver the complete batch 1 before alpha.3, or only the general rows (way A)? | The complete batch 1 | "Complete batch 1 (Recommended)" (2026-12-25) |
| H9 | New, from the review of this file: does ADR-0007 section 5 get a line that records the risk that H1 and H6 accept, with a link to section 3.3? | Yes, one line, in a bead of its own, before the first festival question | "Yes, add the line (Recommended)" (2026-12-26) |

No festival batch goes to a reader before release 0.1.0-alpha.3 is out or before the agreement of R2.

### For a lawyer (before gate G6)

| # | Question | Why it matters |
|---|---|---|
| L-F1 | In India, is one festival date from a government order a fact with no copyright? The Copyright Policy of the central department is a notice on a site. Can it bind a visitor who takes one date and names the memorandum? | The policy forbids reproduction "in part" without permission. No page has a step in which a visitor agrees. |
| L-F2 | Each of the 2 states publishes a holiday notification for each year. Is it a matter of an Official Gazette under section 52(1)(q)(i) of the Copyright Act 1957? Does it matter for a date row? | An order of 2018 says that its notification goes into the Gazette. This review read no order of 2026. |
| L-F3 | The copyright page of the Telangana portal holds 3 texts that disagree. The order site says "all rights reserved". Which text applies to an order? | This review used the strictest text. |
| L-F4 | At most 17 festival rows take a date from the lists of one year, with 2 second holiday days. Does a database right or a compilation copyright limit this use? The question is for India, the EU and the UK. | The UK rule was read (no right for a maker outside the UK). The EU directive was not read. The statement about India is from background knowledge. |
| L-F5 | A role ID has public "yes" and "no" answers about festivals. Are they "personal data revealing religious beliefs or racial or ethnic origin" (GDPR and UK GDPR, Article 9(1))? If yes, is the agreement of R2 an explicit consent under Article 9(2)(a)? Does the item "Existing exposure" of ADR-0007 section 5 change an answer for the first reader? Is section 5 itself obeyed? | Only if GDPR applies to a reader at all (reviewer notice, point L4). Case C-184/20 of the EU court was not read. With that item, a person can more easily connect the role ID of the first reader to one person (section 3.1). |
| L-F6 | Under the DPDP Act, is the note of section 3.5 a valid notice? Is the agreement of R2 a valid consent for a public record that cannot be recalled? Section 6(1) limits consent to the data that the purpose needs: does that allow a public answer that the check of a note does not need? Does section 3(c)(ii) apply when the admin publishes the answers for the reader? Does the item "Existing exposure" change an answer for the first reader? How long can the admin keep the date of the agreement (R2)? | The reader can take back consent for the future only. Points L3 and L5 of the reviewer notice ask the same for all answers. |
| L-F7 | The link policies ask for a message about each link, and for a new window. Is a `url` in a source record or in a credits list a link under these policies? | The project sends no message today. C7 forbids frames. |

Points L3, L4 and L5 of the [reviewer notice](reviewer-notice.md) also apply.

## 8. Sources read and not read

All on 2026-12-24. "Fetched" means that the agent read the text of the page, not a summary. The agent read each `robots.txt` first ([fetch-source](../../.claude/skills/fetch-source/SKILL.md), step 0). The user-agent of the agent was the plain one of that skill. The agent did not go around a block. "Wayback snapshot" gives the time stamp of the copy at `web.archive.org`: the address of a copy is `https://web.archive.org/web/<time stamp>/<address>`.

**Hosts that an agent does not fetch** (condition C9). Each has a `robots.txt` that disallows the path, or a `robots.txt` that no tool could read (ADR-0007 section 4, item 5a).

| Host | State of `robots.txt` | What an agent can read |
|---|---|---|
| `goir.ap.gov.in` | Wayback snapshot 20230413001607: each path is disallowed, but for the policy pages | The policy pages. For another page: 1 archived page for each fact, and no copy of text |
| `ap.gov.in` | Not readable: the site did not answer, and the archive copy is not a `robots.txt` file | 1 archived page for each fact |
| `apegazette.cgg.gov.in`, `tggazette.cgg.gov.in` | Not readable: HTTP 403, and no archive copy | Nothing was read |
| `packolkata.gov.in` | Not readable: a certificate for another name, and no archive copy | 1 archived page for each fact |

`goir.telangana.gov.in` is not in this table: its `robots.txt` (Wayback snapshot 20250502105258) allows each path. The live site did not answer, so only archive copies were read. `dopt.gov.in`, `www.telangana.gov.in` and `www.census.gov` allow the paths that were read.

**Pages.**

| Source | Status |
|---|---|
| `https://goir.telangana.gov.in/Copyright.aspx` | Fetched (Wayback snapshot 20250430195900). |
| `http://goir.telangana.gov.in/Terms.aspx` | Fetched (Wayback snapshot 20250419045408). |
| Hyperlinking Policy and Privacy Policy of `goir.telangana.gov.in` | **Not read.** |
| [Telangana portal, Terms of Use](https://www.telangana.gov.in/terms-and-conditions/) | Fetched (live). No date. |
| [Telangana portal, Copyright Policy](https://www.telangana.gov.in/website-policies/copyright-policy/) | Fetched (live). No date. |
| [Telangana portal, Hyperlinking Policy](https://www.telangana.gov.in/website-policies/hyperlinking-policy/) | Fetched (live). No date. |
| [Telangana portal, Disclaimer](https://www.telangana.gov.in/disclaimer/) | Fetched (live). No warranty for accuracy. |
| [Telangana G.O.Rt.No.2493 of 16 November 2018 (a copy on a university site)](https://jntuh.ac.in/uploads/bulletins/2018GAD_RT2493.PDF) | Fetched (live). The site has no `robots.txt` (HTTP 404). |
| Telangana G.O.Rt.No.1743 of 28 November 2026 | **Not read.** The date and the number are from the plan. |
| `https://goir.ap.gov.in/copyright.aspx` | Fetched (Wayback snapshot 20220617022453). |
| `https://goir.ap.gov.in/terms-and-conditions.aspx` | Fetched (Wayback snapshot 20220818041507). |
| `https://goir.ap.gov.in/hyperlinking.aspx` | Fetched (Wayback snapshot 20220818041533). |
| `http://www.ap.gov.in:80/copyright-policy/` | Fetched (Wayback snapshot 20180609020428). Too old for a result. |
| Andhra Pradesh G.O.Rt.No.2231 of 30 November 2026 | **Not read.** The date and the number are from the plan. If it is in the state Gazette: **search summary only.** |
| DoPT [Copyright Policy](https://dopt.gov.in/cms/wp-json/wp/v2/pages?slug=copyright-policy), [Terms of use](https://dopt.gov.in/cms/wp-json/wp/v2/pages?slug=terms-of-use), [Hyper Link Policy](https://dopt.gov.in/cms/wp-json/wp/v2/pages?slug=hyper-link-policy) | Fetched (live), from the content address of the site. The pages for a person gave no text to the standard fetch (step 1). |
| DoPT memorandum F.No.12/2/2023-JCA of 16 July 2026 | **Not read.** |
| `http://packolkata.gov.in/` | Fetched (Wayback snapshot 20260819084754). The home page only. |
| Disclaimer page of `packolkata.gov.in` | **Not read.** |
| [US Census Bureau, Easter dates](https://www.census.gov/data/software/x13as/genhol/easter-dates.html), [policies](https://www.census.gov/about/policies.html), [citation page](https://www.census.gov/about/policies/citation.html) | Fetched (live). |
| [Copyright Act 1957 (India), on the site of the Copyright Office](https://www.copyright.gov.in/Documents/Copyrightrules1957.pdf) | Fetched (live). Sections 2(k), 2(o), 13(1), 17(d), 28, 52(1)(a) and 52(1)(q) read. The site has no `robots.txt` (HTTP 404). |
| [17 U.S.C. 102](https://www.law.cornell.edu/uscode/text/17/102) and [17 U.S.C. 105](https://www.law.cornell.edu/uscode/text/17/105) | Fetched (live). |
| UK Copyright and Rights in Databases Regulations 1997, regulations [13](https://www.legislation.gov.uk/uksi/1997/3032/regulation/13), [16](https://www.legislation.gov.uk/uksi/1997/3032/regulation/16) and [18](https://www.legislation.gov.uk/uksi/1997/3032/regulation/18) | Fetched (live). |
| [UK GDPR, Article 9](https://www.legislation.gov.uk/eur/2016/679/article/9) | Fetched (live). |
| [DPDP Act 2023 (a copy of the Gazette on the TRAI site)](https://www.trai.gov.in/sites/default/files/2024-09/DPDT_11082024.pdf) | Fetched (live). Sections 2(t), 3 and 6(1) read. |
| EU GDPR, Directive 96/9/EC (databases), case C-184/20 | **Not read.** Background knowledge. **Lawyer.** |
| A court decision of India about copyright in facts or in compilations | **Not read.** Background knowledge. **Lawyer.** |
| The Government Open Data License of India | **Not read.** `data.gov.in` gave HTTP 403 for `robots.txt`. This review did not check if a holiday list is on that platform. |
| The terms of timeanddate.com, drikpanchang.com, `vacanza/holidays` and Wikipedia | **Not read in this check.** Bead OtherTongue-cdta.41. |
| The terms of the news site, the compilation site and the mirror site of the plan, section 3.1 | **Not read.** None is a source of a row. |

**How the pages were read** (the steps of the `fetch-source` skill):

| Step | Result |
|---|---|
| Step 0, `robots.txt` | Read live for `dopt.gov.in`, `www.telangana.gov.in`, `www.census.gov`, `www.law.cornell.edu`, `www.legislation.gov.uk` and `www.trai.gov.in`. Read from the archive for the 2 state order sites. A real HTTP 404 for `www.copyright.gov.in` and `jntuh.ac.in`. Not readable for the hosts of the table above. |
| Step 1, the standard fetch | No text for the 2 DoPT pages that were tried. No connection for the state order sites. |
| Step 2, a public address for programs | The content address of `dopt.gov.in`. The Wayback copies of the state pages. |
| Step 3, `curl` with the user-agent of the skill | Each page with "(live)", but for the 3 DoPT texts. |
| Step 4, a browser | Not used: the agent had no browser tool. |

## Revisit when

- A person reads the order of a year and finds a new copyright page or new terms (C3).
- A PR wants to cite a source that section 2 does not allow, or a host that section 8 does not have.
- A second reader starts festival work, or a reader asks to take festival answers out of future use. With a second reader, this check weighs the second role ID again (section 4.1).
- A new public fact about a reader appears, as the item "Existing exposure" is for the first reader.
- A reader accepted the reviewer notice before row P10 is deployed (H4).
- The human selects another way to name a reader (section 4.1), or changes an answer of section 7.
- A free text about the faith or the home place of a reader gets into a file, a bead or a PR (R7). Then the human and `legal-privacy` decide what to do.
- A lawyer answers a point of section 7.
- The notice and consent duties of the DPDP Act start (May 2027).
- Bead OtherTongue-cdta.41 starts the work on computed dates.
