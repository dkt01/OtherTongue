# Legal and privacy check: festival date sources and questions for the readers

- **Date:** 2026-12-24
- **Bead:** OtherTongue-cdta.30 (bead F2 of the festival spec)
- **Status:** Draft. The human decides the points in [section 7](#7-open-points) (bead OtherTongue-cdta.70). A lawyer checks the lawyer items of section 7 before gate G6.
- **Author:** legal-privacy review (an agent, not a lawyer)
- **Texts checked:** [the plan](../../content/plans/2026-12-23-festivals.md), sections 3, 4, 7 and 8. [The spec](../specs/festivals.md): section 2, rules 3, 4, 6 and 7, and sections 3 to 5 and 15. Also [ADR-0007](../adr/0007-content-licence-and-source-use.md) (sections 2 to 5), [ADR-0008](../adr/0008-content-schema.md) (sections 8 to 11, amendments 2 to 4) and the [reviewer notice](reviewer-notice.md).
- **Not in this check:** the terms of a source of computed dates. They belong to bead OtherTongue-cdta.41 (the spec, section 4, rules 9 and 12).

> **Not legal advice.** An agent wrote this page. It is not a lawyer. It collects the public terms and the laws that apply, and it gives the smallest safe step. Items marked **Lawyer** need a qualified lawyer before gate G6. Items marked **Human** need the human to decide.

In this file, "the plan" and "the spec" are the 2 files above. "The standard" is the [design standard](../design-standard/festivals.md). A "reader" is a native speaker who confirms content (the spec, section 1). This file names no reader. It gives no fact about the faith, the home region or the community of a reader.

## Result

1. **A date with a source line can ship.** A festival date is a fact. A date row holds the date and a citation, and no text of the source. The risk is Low. Conditions C1 to C9 apply ([section 1](#1-can-a-date-with-a-source-line-ship)).
2. **The 3 government sources allow it.** The terms of the 2 state order sites and of the central department site do not forbid a date with a citation ([section 2](#2-result-for-each-date-source)). The pages of the 2 state order sites were read only as archive copies of 2022 to 2025. Thus the person who reads an order also reads the copyright page of that day (C3).
3. **The questions of part 1 must not go into a batch file.** Part 1 of the plan, section 7, has one question for each of the 16 festivals. Each answer is a "yes" or a "no" in a public file, beside the role ID of one reader. The plan, section 1, names the faith or the state of each festival. Thus the pattern can point to the faith or the home region of the reader. The human asks these questions in private. No public file holds the answers, and no agent gets them (R1 to R3, [section 3](#3-the-questions-for-the-readers)).
4. **Rows F-07, F-13, F-15 and F-40 change.** Each row asks about the language or about what people do. No row asks what the reader says or does (R8).
5. **The role ID stays.** The `**Reviewer:**` line, the `reviewer` of an evidence item and `verification.reviewer` keep the role ID of the reader, as ADR-0008 has it. A shared role ID or a second role ID hides nothing while 1 reader does festival work, and each has a cost ([section 4](#4-how-festival-content-names-a-reader)).
6. **One pattern cannot be removed.** The set of festivals with evidence, and later the set of decorated festivals, shows which festivals the readers confirmed. With 1 reader, it is the set of that reader. A festival with no row in the batch files of a reader also shows that the reader did not confirm it. Thus each reader agrees to this before the first festival question (R2, [section 3.5](#35-note-for-the-reader-draft)).
7. **ADR-0008 needs no amendment for this result** ([section 5](#5-does-adr-0008-need-an-amendment)).
8. **The limit of the human stays.** No festival batch goes to a reader before release 0.1.0-alpha.3 is out. The human decided this on 2026-12-23 (Q9; the spec, section 15, rule 4). The private question of R1 is the first step of the first festival batch. Thus this file applies the limit to that question also.
9. **Before that release, bead OtherTongue-cdta.32 can deliver only a part of batch 1.** A row about a festival comes into a batch file only after the private question (R4). Thus the complete batch file cannot be in `content/review/` before the release. The human selects 1 of 3 ways (H5, [section 3.6](#36-from-the-draft-rows-to-the-batch-file-of-a-reader)).
10. **The first reader needs more care.** ADR-0007 section 5 has the item "Existing exposure". This check weighs each pattern with it ([section 3.1](#31-what-a-pattern-shows), [section 4.1](#41-other-ways-to-name-a-reader-and-why-they-are-not-the-result)). The human decides (H6).

## Findings

```
[MAJOR] content/plans/2026-12-23-festivals.md:464 — Part 1 puts 16 "yes; no" answers of one reader into a public batch file beside the role ID, and section 1 of the same file names the faith or the state of each festival, so the answers can point to the faith or the home region of the reader (ADR-0007 section 5; DPDP Act section 6(1); UK GDPR Article 9(1)). Fix: rules R1 to R4 of section 3.3; bead OtherTongue-cdta.71 changes the plan and the spec.
[MAJOR] content/plans/2026-12-23-festivals.md:539 — F-40 is an open question about what families do on a day, and a reader answers such a question with the customs of the family of the reader, which can state a faith in a public file. Fix: "yes; no" rows about the statements of the draft note (R8), and the line of section 3.5 in the intro of each festival batch file (R7).
[MAJOR] docs/design-standard/festivals.md:99 — "a second reader from that tradition" gives the tradition of a reader, and public evidence then shows which role ID that reader has (also add-a-festival.md, lines 13 and 71). Fix: bead OtherTongue-cdta.38 applies row S8 of the spec before a festival record gets evidence.
[MAJOR] docs/specs/festivals.md:370 — Rule 4 lets bead F4 write the batch file before release 0.1.0-alpha.3, but a row about a festival cannot be in content/review/ before the reader has a list (R4), and the list comes after that release, so the bead cannot complete the file for the release. Fix: row P11 of section 6, and the answer of the human to H5.
[MINOR] content/plans/2026-12-23-festivals.md:452 — "When the batch is sent" has the same sentence as rule 4 of the spec, section 15. Fix: row P12 of section 6.
[MINOR] content/plans/2026-12-23-festivals.md:490 — F-07 asks which word the reader says "at home", so the answer is a fact about the home of the reader. Fix: ask which word people say in everyday talk (R8).
[MINOR] content/plans/2026-12-23-festivals.md:500 — F-13 asks which of 2 words the reader says, and section 6 of the plan (row 6.4) gives a region for each word. Fix: one "yes; no" row for each word (R8).
[MINOR] content/plans/2026-12-23-festivals.md:525 — F-15 has the same form as F-13, with 4 words, and section 2.6 of the plan gives a region for 2 of them. Fix: one "yes; no" row for each word (R8).
[MINOR] docs/legal/reviewer-notice.md:39 — The notice names words and phrases only, and it does not say that a set of public answers can point to something about the reader. Fix: the note of section 3.5 before the first festival question (R2); the human decides when the notice changes (H4).
[MINOR] docs/specs/festivals.md:124 — A pack row ships no `sources`, so a shipped date has no visible name of the order, and the policy of the central department asks for the name of the source. Fix: condition C4 and row P9 of section 6 (bead OtherTongue-cdta.33 owns the condition; beads OtherTongue-vjtr.7 and OtherTongue-cdta.31 build the credits list).
[MINOR] docs/specs/festivals.md:111 — An `expected` row holds 3 days and cites an order that gives 1 day, so the record can look as if the order gives the 3 days (the copyright pages forbid a misleading context). Fix: condition C5 (the `note` of the citation gives the day of the order).
[MINOR] content/plans/2026-12-23-festivals.md:398 — The terms of the 2 state order sites are now read, but only as archive copies of 2022 to 2025. Fix: condition C3 (the person who reads the order reads the copyright page on that day).
[NIT] content/plans/2026-12-23-festivals.md:403 — "Probably free to use. Confirm" is now confirmed for the United States: 17 U.S.C. 105(a). Fix: none.
```

VERDICT: CHANGES REQUESTED (0 blockers, 4 majors)

The verdict is about the questions for the readers, the words of the standard and the time of the batch file. It is not about the date sources: a date with a source line can ship.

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
2. **A holiday list as a whole can be a work.** A table is a literary work if it is original, and a government owns the lists that it makes. Thus the project does not copy a list or a large part of it. For 2027, the rows take 17 dates at most from the state orders (the plan, section 3.1). One of them is not verified: the first day of Bathukamma.
3. **The Gazette rule can help, but the result does not depend on it.** An older Telangana order of the same kind says that its notification goes into the state Gazette (section 2.1). If the order of a year is Gazette matter, section 52(1)(q)(i) allows more than the project does. This review read no order of 2026 and no Andhra Pradesh order. **Lawyer** (L-F2).
4. **Terms of a site.** The pages that were read are notices. None has a step in which a visitor agrees. Each link policy that was read allows a direct link. The strictest text is that of the central department. It forbids reproduction of its content, in part or in full, without permission. It also asks for the name of the source where another site refers to the content. A date with a citation reproduces no content, and it names the source. If such a notice can bind a visitor who takes one fact is a question for a lawyer (L-F1).
5. **Database right.** The project takes no list as a whole. The UK right needs a maker of the United Kingdom, so it does not apply to a list of an Indian government. The EU directive (96/9/EC, article 11) has the same kind of rule, and India has no such right. These 2 statements are from background knowledge. **Lawyer** (L-F4).
6. **Forks.** The content licence is CC BY-SA 4.0, and a fork can be commercial. No term that was read limits the use of a fact to a non-commercial use. A date carries no right of the source, so the licence of the project covers only the form of the record.

**Risk.** Low.

**Conditions.** A PR that adds a date row with a source obeys each of these. The spec already has C1, the first sentence of C2, and C8. This file adds the others.

| # | Condition | Why |
|---|---|---|
| C1 | The row holds the date and a citation. The repository holds no text, no table and no file of an order (the spec, section 4, rule 4). | ADR-0007 section 2. The policy of the central department forbids reproduction. |
| C2 | The `title` of the source record names the body, the number and the date of the order. The `url` is the address on the official site where the person read the order. It is not the address of a news site or of a site that compiles lists. The `licence` is `all-rights-reserved`. | A reference must let a person find the order. The credits list then shows the order under "Works consulted as evidence" (ADR-0007 section 3). |
| C3 | A person reads the order (the spec, section 4, rule 10). On the same day, that person does the steps of C3 below this table. | This review read the state pages only as archive copies (section 2). The Gazette fact is for the lawyer (L-F2). |
| C4 | A release that ships a date row of an order also shows the name of the order to the learner. The credits list of ADR-0007 section 3 is the place. It counts a citation in a date row of a shipped festival. | The policy of the central department asks for the name of the source. The copyright pages of the Andhra Pradesh order site and of the Telangana portal ask for it where material is published. |
| C5 | If a row holds a day that the order does not give, the `note` of the citation says which day the order gives. Examples: an `expected` row with 1 day on each side, and a row of 3 days for an order with 1 day. | The copyright pages of the central department, of the Telangana portal and of the Andhra Pradesh order site forbid a misleading context. The last 2 also ask for accurate use. |
| C6 | Take only the dates of the festivals of the list. Do not copy the other rows of a holiday list, also not into a plan or a bead. | Analysis, items 2 and 5. |
| C7 | No text of the app, the site or a doc says that a government approves the app or its dates. The project uses no emblem of a government. If a page shows the `url` of an order, it is a plain link. It is not a frame, and it does not show the page of the government inside the app. | Each link policy that was read forbids frames. The 3 copyright pages of C5 forbid a misleading context. |
| C8 | A news report, a compilation site and a mirror copy are never the source of a row (the spec, section 4, rule 10). | The date in the row must be the date of the order. The terms of those sites were not read. |
| C9 | An agent does not fetch an order from a host in the table "Hosts that an agent does not fetch" (section 8). A person reads the order in a browser. | ADR-0007 section 4, item 5. |

**The steps of C3:**

1. Read the copyright page of the site of the order. If the page now forbids a reference to an order, stop. Tell the human.
2. Look in the order for a sentence that puts its notification into the Gazette.
3. Write the 2 results and the date of the day into the `note` of the source record.

A `fixed` row has no source (the spec, section 4, rule 3). These conditions do not apply to it.

**Who applies each condition.** Rows P8 and P9 of section 6 have the same beads. Row P13 puts conditions C2 to C5 into the spec.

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
2. The human accepted that exposure for the data of that time. The answer did not include a pattern across festivals. Thus festival work under the same role ID is a new decision for the human (H6).
3. A consent is informed only if the person knows the facts that matter (DPDP Act, section 6(1)). Thus the first reader must have that item in view before the agreement of R2 ([section 3.5](#35-note-for-the-reader-draft)).

For a later reader, no such item exists today. R6 keeps it so.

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
- A question of part 1 is a question about the reader, not about the content. Its answer is not necessary in public to check a note. This is the point of section 6(1) and of the same principle in GDPR (data minimization).

### 3.3 Result: rules R1 to R8

These rules apply to each festival question, each festival batch file and each record with festival evidence. "The private document" is the document of ADR-0007 section 5. In it, the admin keeps the map from each role ID to the person. It is outside git and beads. [Section 3.6](#36-from-the-draft-rows-to-the-batch-file-of-a-reader) says what a "general row" and a "row about a festival" are.

| # | Rule |
|---|---|
| R1 | **The human asks the question of the spec, section 2, rule 3, in private.** It is not a row of a batch file, and it is not in the portal. The human asks it in a talk. A message is the second choice, because an account then keeps each "no". After a message, the human writes the list and deletes the message with the answers. The human asks about each festival of the list, in the order of the English alphabet, with the words of the plan. The human also asks about each candidate that a draft row names (today: row F-29). |
| R2 | **The reader agrees first.** Before the question, the human gives the reader the note of section 3.5. The human asks only after the reader agrees. The human writes the date of the agreement into the private document. |
| R3 | **Only the "yes" list is kept, and only in the private document.** For each role ID, the private document holds the festivals with the answer "yes". It holds no "no" and no reason. The list is not in git, not in a bead, not in a PR and not in the portal. It is in no chat with an agent and in no brief for an agent. The reader can take a festival off the list at any time. The human deletes the list of a reader when the reader asks for that, or when the reader stops festival work (H7). The date of the agreement stays, because it shows that the reader agreed. |
| R4 | **A batch file for a reader has no row about a festival that is not on the list of that reader.** The human puts the rows about a festival into the file by hand, and no agent gets the list (section 3.6). A general row can go to each reader. There are 2 reasons. First, a row that is in `main` cannot be removed (ADR-0008, batch file rule 5). Second, a row that the reader skips puts "skipped" into a public file, beside the name of the festival. That is a "no" in the words of the reader. R4 does not hide that a festival has no row (see "What R1 to R4 do not hide" below). |
| R5 | **Evidence follows the list.** A PR adds an evidence item for a festival only if the festival is on the list of the reader of that batch. This applies to the festival record, its note, its `name` lexeme and each greeting (the spec, section 2, rule 3). No tool can check this. The human checks it at merge, with the private document. |
| R6 | **No words about a reader.** No text says something about the faith, the home region, the community, the family or the tradition of a reader. No text says which festivals a reader can or cannot confirm. No text gives a reason why a festival has no reader. Here, "text" is each file, PR text, commit message, bead and report, and each message to an agent. The one description is "a reader who says they can confirm this festival" (the spec, section 2, rule 3). The name and the title of a batch file name no faith, no region and no community. |
| R7 | **Free text.** The intro of each festival batch file has the batch line of section 3.5. Before the human commits answers, the human reads each free text (ADR-0008, rule P7). A text can say something about the faith, the community, the family or the home place of the reader. Then the human does not write that answer into the batch file, and does not edit it. The cell stays empty, and the row stays open. The list below this table says how the human asks again. |
| R8 | **A row asks about the language or about what people do.** It does not ask what the reader says, does or keeps. It does not have the words "at home", "your family" or "in your town". A row that asks "which word" about words that differ by region becomes one "yes; no" row for each word. An open question about a custom becomes "yes; no" rows about the statements of the draft. |

**How the human asks again (R7):**

- **An email reply.** The human asks the reader for a new answer to that row.
- **A portal export.** An answer cannot change after the export (ADR-0016 section 4, rule 6). The command `npm run review:apply` with `--write` fills each open row that has an answer in the export. Thus the human makes the cell of that row empty again before the commit. A new row of a later batch file then asks the question again.
- If the reader gives no new answer, the row stays open.
- The first text does not go into git. It stays in the mail account of the human, or in the portal and the export file. The reviewer notice ("How long it is kept") gives the times for the portal.

R1 changes how the spec asks the question of rule 3. The rule itself stays: without the "yes" of a reader for a festival, no answer of that reader is evidence for it. **Human** (H1). The spec, section 2, rule 4, makes this check the decision before a question of rule 3 is sent. Thus R1 to R8 apply to the first question, also before bead OtherTongue-cdta.71 changes the spec.

R8 is a rule for festival batches. Other batches also have rows that ask which word the reader uses (the category `alt-word`). This check does not cover them.

A choice was necessary for R1. The other choice keeps part 1 as rows of the batch file, with the agreement of R2. It is easier for the human, and a file shows that each reader was asked. It is not the result of this check, for 3 reasons:

1. It publishes each "no" as an answer of the reader, and each reason that the reader writes for a "no".
2. It makes the portal hold answers about the reader. That is against the sentence of the reviewer notice in section 3.2.
3. The public answer is not necessary for the purpose.

**What R1 to R4 do not hide.** The list of the plan is public, and the batch files of a reader show which festivals have rows. Thus a person can see which festivals have no row for a role ID. At first, such a festival can be one whose rows are not written yet. Later, the set is near to the set of the answers "no". R1 to R4 keep 4 things out of public view:

1. A "no" as an answer of the reader.
2. A reason for a "no".
3. The day of each answer to the question of R1.
4. A "yes" for a festival that has no row yet.

The note of section 3.5 tells the reader this limit.

### 3.4 Result for each row of the plan, section 7

| Rows | Result |
|---|---|
| Part 1: F-01a to F-01e, F-02a to F-02e, F-36a to F-36e and F-37a (16 rows) | **Not rows of a batch file** (R1 to R3). The words of the question are good: they ask about confidence, and they name no faith. The order of the English alphabet stays, so the order shows no axis of the list. F-37a (New Year's Day) has the same result as the other 15 rows. |
| F-38 (the name of New Year's Day) | Good. It asks which name people use. The answer is free text, so R7 applies. |
| F-03 to F-06, F-08 | Good. Each asks what the reader sees most often, or what people use. |
| **F-07** ("festival", the word "at home") | **Change** (R8). Proposed: "Which word do people say for "festival" in everyday talk?", with the same 2 choices. |
| F-09a, F-09b, F-10 | Good. An answer about a region is not a citation for a region (the spec, section 2, rule 5). |
| **F-13** ("kite", 2 words) | **Change** (R8). Proposed: 2 rows of one group, each with the choices "yes; no": "Do people say గాలిపటం for "kite"?" and "Do people say పతంగి for "kite"?". Reason: the plan, section 6 (row 6.4), gives a region for each word, so one choice between them is a public pointer to a region. |
| F-14, F-16 to F-22 | Good. F-20 asks what the reader hears from Telugu speakers. That is a question about the language. |
| F-11, F-12, F-23 to F-28, F-32, F-33, F-35 (deferred rows) | Good, with R4: a row about a festival goes only to a reader with that festival on the list. |
| F-29 (Atla Taddi, a candidate of group C) | Good, with R1 and R4. The candidate is not in the list. Thus the human also asks about it in the question of R1. The row goes only to a reader with the candidate on the list. |
| F-30 (a festival of one region) | Good. It names no festival, so it is a general row (section 3.6). The answer is free text, so R7 applies. |
| F-34 (2 festivals) | Good, with R4. The row is about 2 festivals. It goes only to a reader with the 2 festivals on the list. |
| **F-15** ("firecrackers", 4 words) | **Change** (R8), as F-13: one "yes; no" row for each of the 4 words. |
| F-39 (the greeting of New Year's Day), F-42 ("Happy New Year" in chat) | Good. |
| **F-40** (what families do on New Year's Day) | **Change** (R8). The content bead writes the draft of the note first (the plan, section 2.9). The batch then has one "yes; no" row for each statement of that draft. An example: "Do many Telugu families do this on New Year's Day, 1 January? (the statement)". Reason: a reader answers an open question about a custom with the customs of the family of the reader. |
| F-41 (the drawing for New Year's Day) | Good. How a row shows a drawing is open (the spec, section 3, rule 10). R4 and R7 apply to the solution of bead OtherTongue-cdta.34. |

R4 applies to each row about a festival (section 3.6), in batch 1 and in each later batch. The rows F-07, F-13, F-15, F-18, F-22 and F-30 are general rows. The choice "no" lets the reader write a reason (the `content-batch` skill). Thus R7 also applies to each "yes; no" row.

The plan asks if "a possible change is to ask which word people use" (section 7, "Privacy"). The answer is yes for F-07. For F-13 and F-15 it is not sufficient, because the reader still selects one word of a region. One row for each word asks a fact about the language, and a reader can say "yes" to each word.

### 3.5 Note for the reader (draft)

**The note.** The human gives it to the reader before the question of R1, in a talk or in a message. It is a draft. The human approves it (H2), and a lawyer checks it (L-F5, L-F6). It is English. A written Telugu text needs a check by a native speaker.

> Before the festival questions
>
> - We want to add short notes about Telugu festivals to the app. We ask you to check some of them: the names, the greetings, the notes and the small drawings.
> - First we ask one question: which festivals are you happy to check? Say yes for a festival if you know it well enough to check a short note about it. You can say yes for many festivals, for a few, or for none.
> - A yes does not mean that you keep the festival. We do not ask about your faith, your family, your community or your home place. Please do not write about them in your answers.
> - Your answers to this first question stay with the admin. The admin writes down only the festivals with a yes. The admin does not write down a no, and does not ask for a reason.
> - Only the admin keeps this list. It does not go to GitHub, and the admin does not give it to an AI tool.
> - After that, we send you questions about the festivals on your list. Only your answers to those questions become public on GitHub with your code, as your other answers do.
> - So people can see which festivals your code checked. They can also see which festivals in the app your code did not check. A person can try to guess something about you from that. If you do not want this for a festival, do not say yes for it.
> - You can take a festival off your list at any time. Then we send you no more questions about it. You can also ask the admin to delete your list. Answers that are already public stay public.

**For the first reader.** Before the agreement of R2, the human also tells the first reader what the item "Existing exposure" of ADR-0007 section 5 records. The human says it in the talk. The note does not hold it, and no file gets a new text about it. Reason: the reader then decides with that fact in view (section 3.1).

**The batch line.** The intro of each festival batch file has this line (R7):

> Tell us what people say and do. Do not write about your own family, your faith, your community or your home place. Your answers become public.

### 3.6 From the draft rows to the batch file of a reader

This section says how R4 works. It also says what bead OtherTongue-cdta.32 can deliver before release 0.1.0-alpha.3.

**The 2 kinds of rows.**

- A **row about a festival** has a question that asks about one festival of the list, or about one candidate. A row is also about a festival if its answer can be evidence for that festival. Such evidence is for the festival record, the note, the `name` lexeme or a greeting (the spec, section 2, rule 3). A row that asks about 2 festivals is about each of them (F-34).
- Each other row is a **general row**. One example is a row about a word that is not the name of a festival (F-07, F-13, F-15, F-18). A row about the list as a whole is also a general row, although it can name festivals of the list (F-22, F-30).

The linguist gives the kind of each draft row in the draft. If the kind is not clear, the row is a row about a festival.

**The steps.**

| Step | Who | What | When |
|---|---|---|---|
| 1 | The linguist (bead OtherTongue-cdta.32) | Writes the drafts of the name records and of the greeting records. Writes the draft rows about each festival of the list, in a file that is not in `content/review/`. The plan, section 7, is such a file. The draft rows are the same for each reader. Each draft row names the festival or the festivals that it is about | Before the list exists. This step does not wait for the release |
| 2 | The linguist | Writes the batch file of the reader in `content/review/`, with the general rows only and with the batch line of section 3.5. The file passes the batch checks (the `content-batch` skill, steps 4 and 5) | Before the list exists. Way A of H5 puts this step before the release |
| 3 | The human | Gives the note to the reader and gets the agreement. Asks the question of R1. Writes the list into the private document (R1 to R3) | After the answers to H1 and H2, and for the first reader also H6. After the release, unless the human selects way C of H5 |
| 4 | The human, by hand | Copies each draft row about a festival of the list of that reader into the batch file. Gives each row the next free row ID. Runs the 2 checks of step 2. Commits and pushes | After step 3 |
| 5 | An agent | Does the other steps of the `content-batch` skill. One example is step 3 of the skill, the `questions` of the records. The agent reads only the commit that the human pushed | After step 4 |
| 6 | The human | Sends the batch | After step 5, and after the release |

Rules for steps 4 and 5:

- The human does step 4 in an editor, and not in a chat with an agent. The human gives the list to no agent.
- A row about 2 festivals goes into the file only if the 2 festivals are on the list.
- An agent does not ask which festivals are on a list. If a message gives a list to an agent by mistake, the agent tells the human. The agent writes the list into no file, no bead and no brief.
- The human adds rows to the file of step 2 only while that file is not in the portal and not in an email. After that, a new question goes into a new batch file (ADR-0008, rule P6).
- If the file has more than 30 minutes of work, the human copies fewer rows. The other rows wait for a later batch.
- Each later festival batch uses the same steps (bead OtherTongue-cdta.39).

After step 4, the public file shows which festivals have rows for that role ID. Section 3.3 ("What R1 to R4 do not hide") gives the limit of these rules.

**What bead OtherTongue-cdta.32 delivers for release 0.1.0-alpha.3.** The bead has the label `alpha-3`, and it blocks the check of that release (bead OtherTongue-cdta.18). A note of 2026-12-24 on the bead has a reading that the human did not confirm yet. The reading: for that release, the bead is done when the batch file passes its checks. With R4, the complete batch file needs the list of the reader. This file puts the question of R1 after the release (Result, item 8). Thus the release would wait for a file that waits for the release. The human selects 1 of 3 ways (H5):

| Way | Before the release | After the release | Cost |
|---|---|---|---|
| A (recommended) | Steps 1 and 2. For the release, the bead is done when the file of step 2 passes the batch checks | Steps 3 to 6 | The file of step 2 is small. This check did not run the batch checks on such a file. If no general row is ready before the release, way B applies |
| B | Step 1 only. No festival batch file is in `content/review/`. The bead does not block the release: a `pm` agent changes the bead or splits it | Steps 2 to 6 | The batch checks run only after the release |
| C | Steps 1 to 5. The human asks the question of R1 before the release | Step 6 | The reader gets the note and the question before the release. The public file shows the festival set of the reader before the release. This way changes how this file applies the limit of Q9 |

Way C is not a result of this check. The limit of Q9 names the batch. This file applies it to the question of R1 also, and only the human can change that. In each way, no batch goes to a reader before the release. In each way, steps 3 to 6 wait for the answers to H1 and H2. For the first reader, they also wait for the answer to H6.

2 texts say that bead F4 can write "the drafts and the batch file" before the release. They are rule 4 of the spec, section 15, and "When the batch is sent" in the plan, section 7. With way A, that is true only for the file of step 2. Rows P11 and P12 of section 6 propose the new sentences.

## 4. How festival content names a reader

The spec, section 2, rule 4, names the parts that put a role ID beside a festival. This table has the result for each part. It also has the 3 parts that the notes of the bead add. They are the festival report, the state of the festival records and the set of decorated festivals.

| Part | Today (ADR-0008) | Result |
|---|---|---|
| An answer to a question of the spec, section 2, rule 3 | The plan: a row of a batch file | **In no file of the repository, and in no chat with an agent** (R1 to R3). The private document holds the "yes" list. |
| The `**Reviewer:**` line of a festival batch file | The role ID of the one reader of the file (section 10, batch file rule 1; rule P9) | **No change.** R4, R6 and R7 apply to the file. |
| The `reviewer` of an evidence item | The role ID of the `**Reviewer:**` line | **No change.** R5 applies. |
| `verification.reviewer` and `promoted_by` | One native speaker role, and one maintainer role (section 10; Amendment 3) | **No change.** |
| The verification report | It prints each answer that a PR fills, and each evidence item, with the batch row | **No change.** It prints nothing that the diff of the PR does not have. R7 comes before the PR, so no free text about a reader gets into the report. R6 applies to the text that an agent adds to a Review Packet. |
| The festival report | It prints no reader role and no count of readers (the spec, section 2, rule 6) | **Confirmed.** It also gives no reason that names a reader. It names the record that blocks a decoration, as the spec says. |
| The state of the festival records | Section 4.2 | **Cannot be removed.** R2 and R6 are the controls. |
| The set of decorated festivals | Section 4.2 | **Cannot be removed.** R2 and R6 are the controls. |

### 4.1 Other ways to name a reader, and why they are not the result

| Way | What it hides | Why not |
|---|---|---|
| One shared role ID for the festival work of all readers | Which reader confirmed which festival | Each reader still has a batch file of their own (rule P9: one answer cell for each row). The file shows the set of one person, with no name. With 1 reader, it hides nothing. It needs changes of ADR-0008 (section 11, rule 5; rule P9; Amendment 3) and of ADR-0007 section 5. It also needs changes of the reviewer notice ("The code stays the same for you") and of the portal (one account, one role). It also removes the credit of each answer. |
| A second role ID for the festival work of each reader | The link between the festival answers and the other answers of a reader | With 1 reader, it hides nothing: the rule is public, so 2 roles are 1 person. With more readers, it hides the link only in part. The text below this table has the reasons and the costs. |
| No evidence for a festival until 2 readers confirmed it | The set of the first reader | It changes the answer of the human to Q3 ("Start, seek more readers (Recommended)"). With 2 readers, the 2 batch files still show 2 sets. |

**The second role ID, weighed again with ADR-0007 section 5, "Existing exposure".** That item is about the first reader, and thus about the role ID of that reader (section 3.1). With a second role ID, the festival set of that reader is not beside that role ID. Thus this way has more value for the first reader than for a later reader, and this check weighs it again. It is still not the result, for 3 reasons:

1. **The rule is public.** A second role ID needs an amendment of ADR-0008 (section 11) and a change of the reviewer notice ("The code stays the same for you"). The 2 texts are in the public repository. `content/reviewers.json` shows the number of roles. Thus, while 1 reader does festival work, each person can see that the 2 role IDs are 1 person.
2. **The git history links the IDs.** The day on which a role comes into `content/reviewers.json` is in the history. With few readers, that day and the days of the batch files show which 2 IDs go together.
3. **The cost.** Each reader needs a second portal account, or the portal changes. The credit of an answer then has 2 codes for 1 person.

With 2 or more readers in festival work, a second role ID can hide the link in part. Then its value for the first reader is real. Thus the result today is one role ID, and the human decides with the item in view (H6). This check comes back to the point when a second reader starts festival work ("Revisit when").

### 4.2 The state of the festival records and the set of decorated festivals

A festival gets a decoration only when its record, its note, its `name` lexeme and each greeting are `native-verified` (the spec, section 5, rule 2). Each of these states needs evidence of a reader. Thus 3 public facts show which festivals the readers confirmed, with no role ID in view:

1. Which festival records have evidence, in the repository.
2. Which culture notes have the tag "Unverified", in the app.
3. Which festivals decorate the app.

`content/reviewers.json` shows the number of native speaker roles. With 1 role, the 3 facts show the "yes" list of 1 person. With more roles, they show the union of the lists, and the batch files show the list of each role.

No rule about a role ID removes this. The human decided that the decorations start with the confirmed set (Q3), and this check does not change that answer. The controls are:

- **R2:** each reader knows this before the first "yes", and selects the festivals.
- **R6:** no text gives a reader as the reason for a state. The app shows "Unverified" and no reason. The festival report names the record that blocks a decoration, not a reader.
- **The standard:** it has the words "outside the tradition or the region of the first reader" and "a second reader from that tradition". These words give the tradition of a reader. With them, the public state of a festival is a statement about a reader. Row S8 of the spec replaces them. Bead OtherTongue-cdta.38 applies row S8 before a festival record gets evidence.

## 5. Does ADR-0008 need an amendment?

**No, not for this result.** R1 to R8 use the batch files, the evidence items and the role IDs as ADR-0008 has them:

- R1 to R3 put nothing into a file of the repository, so no schema and no rule of a batch file changes.
- R4 lets the human add rows to a batch file while the rows are open and the file is not in the portal. ADR-0008 does not forbid that the human writes a question row. The `content-batch` skill names the linguist as the writer, and row P4 of section 6 changes the skill.
- R5 is a check of the human at merge. ADR-0008 already has a list of such checks (section 10, "Protections that depend on the human merge"). The check belongs to the festival spec, section 2, rule 3.
- R7 changes no answer and writes no changed answer. It obeys rule P7 and protection 1 of section 10.
- Amendment 5 (the `festival` record, bead OtherTongue-cdta.31) is the amendment that the spec already plans. This check adds nothing to it.

An amendment is necessary only if the human selects the shared role ID or the second role ID of section 4.1. Then the human decides it as an amendment (the spec, section 2, rule 4).

## 6. Proposed changes to other files

This bead changes no other file. Each row is a proposal for the bead in the last column.

| # | File | Proposed change | Bead |
|---|---|---|---|
| P1 | `docs/specs/festivals.md`, section 2, rule 3 | Replace "The first festival batch of a reader starts with one question for each festival of the list" with R1 to R3. The human asks in private before the first festival batch. No file of the repository holds the answers. Add R4 and R5. | OtherTongue-cdta.71 |
| P2 | `docs/specs/festivals.md`, section 2, rule 4 | Give the result. The parts keep the role ID. The answer to a question of rule 3 is in no file of the repository and in no chat with an agent. R6 and R7 apply. Link to this file. | OtherTongue-cdta.71 |
| P3 | `content/plans/2026-12-23-festivals.md`, section 7 | Part 1 becomes the list of the questions that the human asks in private. Change F-07, F-13, F-15 and F-40 as in section 3.4. Give the kind of each draft row (section 3.6). Update "Trim batch 1", the paragraph "Privacy" and the row count of batch 1. | OtherTongue-cdta.71 |
| P4 | `.claude/skills/content-batch/SKILL.md` | A part for a festival batch: R4 with the steps of section 3.6, R6 for the file name and the title, the batch line of section 3.5, and R8. | OtherTongue-cdta.71 |
| P5 | `docs/review-email.md`: step 6 of "Steps" and step 2 of "Answers from the portal". The 2 steps have the name "Check the proposal" | A free text can also say something about the faith, the community, the family or the home place of the reader. Then do R7. Add step 4 of section 3.6 for the human. | OtherTongue-cdta.71 |
| P6 | The real batch files | Batch 1 and each later festival batch obey R4 and R6 to R8. | OtherTongue-cdta.32, OtherTongue-cdta.39 |
| P7 | `docs/design-standard/festivals.md` (rule of respect 5), `docs/design-standard/add-a-festival.md` (lines 13 and 71) | Row S8 of the spec: "a reader who says they can confirm the festival", with no word about a tradition or a region of a reader. Merge it before a festival record gets evidence. | OtherTongue-cdta.38 |
| P8 | The source records of the orders, and the citations of the date rows | Conditions C2, C3 and C5. | OtherTongue-cdta.33, OtherTongue-cdta.37 |
| P9 | The credits list | Condition C4 has 2 ways. The first way: the credits list counts a citation in a date row of a shipped festival, and a test shows it. Of beads OtherTongue-vjtr.7 and OtherTongue-cdta.31, the one that merges later builds it. The second way: the About screen has one sentence that names the orders of the year. If the first way is not in `main` in time, bead OtherTongue-cdta.33 makes a bead for the second way. | OtherTongue-cdta.33 owns C4. OtherTongue-vjtr.7 and OtherTongue-cdta.31 build the first way |
| P10 | `docs/legal/reviewer-notice.md`, Part 1 and Part 2 | Part 1 gets 2 sentences. The reader also checks short notes about Telugu culture. A set of public answers can let a person guess something about the reader. Part 2 gets one row in "How long it is kept", for the festival list of R3. A change of meaning needs a new terms version if a reader already accepted the notice. | The human decides when (H4) |
| P11 | `docs/specs/festivals.md`, section 15: rule 4, and row F4 of the table | Say what bead F4 can write before the release, as the human answers H5. With way A, that is the drafts, the draft rows and the batch file with the general rows. The rows about a festival come into the file after the question of R1. Say when the human asks the question of R1. | OtherTongue-cdta.71 |
| P12 | `content/plans/2026-12-23-festivals.md`, section 7, "When the batch is sent" | The same sentences as P11. | OtherTongue-cdta.71 |
| P13 | `docs/specs/festivals.md`, section 4, rules 4, 5, 10 and 12 | Rule 4 gets condition C2. Rule 5 gets condition C5. Rule 10 gets the steps of C3. Rule 12 gets condition C4 and a link to section 1 of this file. | OtherTongue-cdta.71 |

## 7. Open points

### For the human (bead OtherTongue-cdta.70)

The text of bead OtherTongue-cdta.70 has the same 7 points. If the 2 texts differ, this table applies.

| # | Point | Recommended |
|---|---|---|
| H1 | Accept R1 to R4 (sections 3.3 and 3.6). You ask each reader in private which festivals the reader can confirm. You keep only the "yes" list, in the private document. You give the list to no agent. You put the rows about a festival into the batch file by hand. The other choice keeps the 16 questions as rows of a batch file, with the agreement of R2. | Accept R1 to R4 |
| H2 | Approve or change the note for the reader and the batch line (section 3.5). | Approve |
| H3 | Accept the conditions C1 to C9 for a date row (section 1). With them, can a date row of an order ship before a lawyer answers L-F1 to L-F4? This includes a row for Easter Sunday that cites the central list. The policy of that list forbids reproduction without permission (section 2.3). The other choice for that row: no row for Easter Sunday until the lawyer answers. | Accept. Yes, the rows can ship: the risk is Low |
| H4 | When does the reviewer notice get the change of P10? If no reader accepted the notice yet, the change needs no new terms version. | Before the first festival question, if no reader accepted the notice yet. If not, the note of section 3.5 is sufficient until gate G6 |
| H5 | What does bead OtherTongue-cdta.32 deliver before release 0.1.0-alpha.3: way A, way B or way C (section 3.6)? With way A and way B, the question of R1 waits for the release. With way C, you ask it before the release. | Way A |
| H6 | The item "Existing exposure" of ADR-0007 section 5 applies to the first reader (sections 3.1 and 4.1). Does that reader do festival work under the same role ID? The first choice: yes, with R1 to R8, and you tell the reader what the item records before the agreement of R2. The second choice: no festival evidence from that reader until a second reader does festival work. The third choice: a second role ID now, with an amendment of ADR-0008. | The first choice. The reader decides with the fact in view. A lawyer checks L-F5 |
| H7 | How long does the private document keep the "yes" list of a reader (R3)? | Until the reader asks you to delete it, or stops festival work. Then you delete it in 30 days or less. The date of the agreement stays |

No festival batch goes to a reader before release 0.1.0-alpha.3 is out, and not before the answers to H1 and H2. The question of R1 has the same 2 limits, unless the human selects way C of H5. Way C removes only the limit of the release. The question of R1 does not go to the first reader before the answer to H6.

### For a lawyer (before gate G6)

| # | Question | Why it matters |
|---|---|---|
| L-F1 | In India, is one festival date from a government order a fact with no copyright? The Copyright Policy of the central department is a notice on a site. Can it bind a visitor who takes one date and names the memorandum? | The policy forbids reproduction "in part" without permission. No page has a step in which a visitor agrees. |
| L-F2 | Each of the 2 states publishes a holiday notification for each year. Is it matter of an Official Gazette under section 52(1)(q)(i) of the Copyright Act 1957? Does it matter for a date row? | An order of 2018 says that its notification goes into the Gazette. This review read no order of 2026. |
| L-F3 | The copyright page of the Telangana portal holds 3 texts that disagree. The order site says "all rights reserved". Which text applies to an order? | This review used the strictest text. |
| L-F4 | The rows take 17 dates at most from the lists of one year. Does a database right or a compilation copyright limit this use? The question is for India, the EU and the UK. | The UK rule was read (no right for a maker outside the UK). The EU directive was not read. The statement about India is from background knowledge. |
| L-F5 | A role ID has a set of festivals that it confirmed. Is that set "personal data revealing religious beliefs or racial or ethnic origin" (GDPR and UK GDPR, Article 9(1))? If yes, is the agreement of R2 an explicit consent under Article 9(2)(a)? Does the item "Existing exposure" of ADR-0007 section 5 change an answer for the first reader? | Only if GDPR applies to a reader at all (reviewer notice, point L4). Case C-184/20 of the EU court was not read. With that item, a person can more easily connect the role ID of the first reader to one person (section 3.1). |
| L-F6 | Under the DPDP Act, is the note of section 3.5 a valid notice? Is the agreement of R2 a valid consent for a public record that cannot be recalled? Does section 3(c)(ii) apply when the admin publishes the answers for the reader? Does the item "Existing exposure" change an answer for the first reader? How long can the admin keep the "yes" list and the date of the agreement (R3, H7)? | The reader can take back consent for the future only. Points L3 and L5 of the reviewer notice ask the same for all answers. |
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
- The human selects another way to name a reader (section 4.1), or another way for H5 or H6.
- A list of a reader gets into a chat with an agent, a bead or a file (R3). Then the human and `legal-privacy` decide what to do.
- A lawyer answers a point of section 7.
- The notice and consent duties of the DPDP Act start (May 2027).
- Bead OtherTongue-cdta.41 starts the work on computed dates.
