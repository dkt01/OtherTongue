# ADR-0007: Content licence and source-use policy

- **Status:** Accepted (2026-12-05). The human accepted this ADR in chat: "I accept that ADR as well." Amended 2026-12-09: section 4 item 5 (Q10, bead OtherTongue-d55; Q11, bead OtherTongue-8cw). Amended 2026-12-14: section 5 credit text and more reviewers (Q12, human answer of 2026-12-13 in bead OtherTongue-fx8t.46; bead OtherTongue-fx8t.53). Amended 2026-12-14: section 5 credit wording (human answer "Change the wording", bead OtherTongue-fx8t.60). Amended 2026-12-16: section 4 item 5d, no new Ling citation or fetch (human answer of 2026-12-13 in chat, bead OtherTongue-uh5x). Amendment proposed 2026-12-19: section 3, `author` is the publisher, the fields `byline` and `part_of`, the display line and the credits list (Q13 and Q14, bead OtherTongue-vjtr.4). Amended 2026-12-26: section 5, the accepted risk of festival answers (human answer "Yes, add the line" in bead OtherTongue-cdta.70; bead OtherTongue-3vg9).
- **Date:** 2026-12-05
- **Deciders:** Project owner (human approver); legal-privacy
- **Bead:** OtherTongue-i3w.9 (proposal). The human decides in OtherTongue-i3w.10.

> **Not legal advice.** The legal-privacy agent wrote this ADR. It is not a lawyer. The ADR reduces risk and lists the decisions that belong to the human. Each item marked **Lawyer** needs a check by a qualified lawyer before public launch (Gate G6). Copyright law is different in each country. The project owner, the native speaker and the users are in different countries.

## Context

The code licence is BSD-3-Clause ([LICENSE](../../LICENSE)). `content/` holds the corpus: words, forms, glosses, example sentences, kinship terms and lessons ([ADR-0001](0001-technology-stack.md)). The plan lists the content licence as an open question for Gate G1 ([plan section 6](../plan.md)). The plan gives CC BY-SA as an example.

These facts affect the decision:

1. **Code licences do not fit text and data well.** BSD-3-Clause speaks about "source code" and "binary form". It does not cover database rights (EU, UK). It gives no clear attribution rule for a word list or an audio clip.
2. **The corpus-collector quotes from third-party sources.** It cites film dialogue, songs, news, social media and forums ([corpus-collector](../../.claude/agents/corpus-collector.md)). We do not own these texts. We cannot put them under our licence. A short quotation is lawful in some countries for some purposes. The rules are not the same everywhere.
3. **Social media posts contain personal data.** Names, handles, profile URLs and photos are personal data under GDPR, UK GDPR, CCPA/CPRA and India's DPDP Act 2023. A verbatim quote can also identify its author through a web search.
4. **The native speaker stays anonymous.** Seed batch item E4 ([content/review/2026-12-05-seed-batch.md](../../content/review/2026-12-05-seed-batch.md)) records the answer "anonymous". The seed word lists in `content/seed/raw/` come from this speaker.
5. **The audio comes from Indic Parler-TTS.** The model is Apache-2.0. The human approved a credit line on 2026-12-05 ([spikes/tts/samples/NOTICE.md](../../spikes/tts/samples/NOTICE.md), [spike 0001 licence notes](../spikes/0001-tts.md#licence-notes)). Part of the training data is CC BY 4.0. One part (IndicTTS, IIT Madras) has a custom licence that asks for a copyright notice.
6. **Open data that we may want to import uses CC BY-SA.** Wiktionary text is CC BY-SA 4.0 (and GFDL). Only a corpus under CC BY-SA 4.0 (or a compatible licence) can include it.
7. **Forks are expected.** The project is open source. Other people can fork the app for another language or for a commercial product. The licence must tell them what they can do.
8. **Teachers will submit content later (Phase 5).** Their lessons need a licence grant. This ADR sets the default for shared content. Private teacher content is out of scope here.
9. **The repository is public.** Everything in a commit is published at that commit. This applies to quotes, citations and personal data, not only to content packs.

## Decision

The human answered every open question on 2026-12-05 (see "Questions and decisions"). The answers agree with the recommendation below. The human accepted the ADR on 2026-12-05.

1. **License the project's own content under CC BY-SA 4.0.** This covers text, data and generated audio in `content/` and in content packs. The code stays BSD-3-Clause.
2. **Store no verbatim third-party quotes until a lawyer reviews risk R1.** A citation is evidence that people use a word. Every example sentence is written by the project. The human chose this (Q2, option 2). The human is not consulting a lawyer yet (Q6), so R1 stays open and this rule stays in force.
3. **Credit the native speaker without a name.**
4. **Credit Indic Parler-TTS wherever audio ships.** Use the approved line from `NOTICE.md`.

The sections below give the details for each decision above.

### 1. Licence for `content/`

| Material | Licence | Notes |
|---|---|---|
| Entries, glosses, forms, romanizations, kinship data, lessons, example sentences written by the project | CC BY-SA 4.0 | Includes database rights (CC 4.0 section 4). |
| Audio generated from project text | CC BY-SA 4.0, to the extent that the project has rights in it | Plus the Parler credit line. See section 6. |
| Third-party quotations | None stored (Q2 option 2). If quotes are allowed later: **not licensed by the project.** The owner keeps all rights. | If allowed later, we use quotes under quotation or fair-dealing rules. A fork must check that its own use is lawful. |
| Imported open data (for example Wiktionary) | Its own licence. Only CC BY-SA 4.0, CC BY 4.0, CC0 or public domain. | Record the source and licence in the entry. Wiktionary rules are in section 4. |
| Code in `content/` (validators, scripts) | BSD-3-Clause | Same as the rest of the repository. |
| Raw seed lists in `content/seed/raw/` | CC BY-SA 4.0. The native speaker gave written permission (human, 2026-12-06). | See below and Q3. |

**Raw seed lists.** The files have been public since commit `87cce15`. The root LICENSE is BSD-3-Clause, so a reader can think that it covers them. It did not cover them until the speaker gave permission. Update 2026-12-06: the speaker's written permission is recorded (see Q3). The notice in `content/seed/raw/README.txt` now states CC BY-SA 4.0.

Required files and text (follow-up work after acceptance):

- `content/LICENSE` with the CC BY-SA 4.0 legal code, and a short `content/NOTICE.md` that lists the exceptions above.
- A "Licence" section in the root `README.md`: code BSD-3-Clause, content CC BY-SA 4.0, quotes (if any) owned by others.
- A content clause in `CONTRIBUTING.md`: "You license your content contributions under CC BY-SA 4.0. You confirm that you wrote them, or that their source allows this licence."
- Each content pack carries a licence field and a credits file. The app shows them on an "About and credits" page.
- **Do not encrypt content packs and do not add DRM.** CC 4.0 section 2(a)(5)(C) forbids technical measures that stop users from using their licence rights. Signing a pack for integrity is allowed ([ADR-0002](0002-offline-storage-and-sync.md)).

Attribution text for reusers (TASL: title, author, source, licence):

> "Other Tongue Telugu corpus" by the Other Tongue contributors, https://github.com/dkt01/OtherTongue, licensed under CC BY-SA 4.0. Audio generated with Indic Parler-TTS (credit line in NOTICE.md).

"Other Tongue contributors" is not a legal entity. Each contributor licenses their own contribution (Q7, option a, human decision 2026-12-05).

### 2. Quotations: default and limits

**Rule (human decision, Q2 option 2): no verbatim quotes.** Do not store a quote in the repository. A `quote` field in a public repository is published from its first commit, not only when a content pack ships. Record the citation (section 3) as evidence. Write a project sentence that shows the same word or form.

**If quotes are ever allowed** (a later change to Q2, after a lawyer reviews R1), these limits apply. The human found them reasonable (Q5). They are not used now. The numbers are project caution, not a legal threshold. No law measures quotation by word count. A short quote can still take "the heart" of a work and be unlawful. A quote is more likely to be lawful if it is short, needed for the purpose, and credited.

Counting (proposal):

- **Telugu script:** count aksharas (written syllables) with the akshara segmenter in `@othertongue/lang-te/text` ([keyboard spec](../specs/keyboard.md)). Telugu joins many meanings into one word, so a word count is too loose.
- **Romanized Telugu or English:** count words (tokens between spaces).

| Source type | Maximum for one quote (proposal) | Maximum from one work in the whole corpus |
|---|---|---|
| Film or series dialogue, subtitles | One sentence: 25 aksharas, or 12 romanized words | 5 quotes |
| Song lyrics, poems | One line: 12 aksharas, or 6 romanized words | 1 quote |
| News article | The headline, or one sentence: 25 aksharas, or 12 words | 3 quotes |
| Book, textbook, phrasebook | One sentence: 25 aksharas, or 12 words | 3 quotes |
| Public social media post or forum post | Do not quote posts by private individuals. Paraphrase into a project sentence. Accounts of organizations and public figures: one sentence, 25 aksharas or 12 words. | 1 quote |
| Dictionary (except Wiktionary, section 4) | Do not quote definitions or examples. See section 4. | 0 |

Rules for every quote:

- Never quote a punch line ("punch dialogue"), a title line or a refrain (pallavi) of a film or a song. These are often "the heart" of the work.
- Use a quote only to show real use of a word or form. Do not use a quote as decoration.
- Do not make audio of a quote. Audio is for project text only. (A synthetic voice that reads a famous film line can look like an imitation of the actor.)
- Do not translate a whole passage. A translation of a long passage is also a copy.
- Do not change a quote, except to shorten it. Show each gap with "…".
- Do not use a quote that says something negative or false about a real, named person.

Legal background (not legal advice):

- **US:** fair use, 17 U.S.C. 107. Four factors apply. Teaching use and short length help. A commercial fork has a weaker case.
- **UK:** CDPA 1988 section 30(1ZA). Quotation "for criticism, review or otherwise" is allowed if four conditions are true: the work is already public, the use is fair dealing, the quote is no longer than the purpose needs, and the quote has a sufficient acknowledgement.
- **EU:** InfoSoc Directive 2001/29/EC article 5(3)(d). It allows quotations for purposes such as criticism or review, from works that are lawfully public, with the source and the author's name, in accordance with fair practice, and only to the extent that the purpose needs. It is optional. Each member state implements it differently.
- **India:** Copyright Act 1957 section 52(1)(a). Fair dealing covers private or personal use (including research), criticism or review, and reporting of current events. There is **no** general quotation exception. Section 52(1)(i) covers reproduction by a teacher or a pupil "in the course of instruction". Section 52(1)(h) allows short passages from published literary or dramatic works in a collection for instructional use, but only if the collection is mainly non-copyright matter, its title says that it is for instruction, and the same publisher uses no more than two passages by one author in five years. It does not cover films or sound recordings as such. A public language app is not clearly inside any of these rules. The Indian film and music industry enforces its rights actively. **Lawyer:** this is the highest legal risk in this ADR (R1).

### 3. Fields of a citation

Every source record has these fields. [ADR-0008](0008-content-schema.md) section 8 and its Amendment 4 give the field names and types. This ADR gives the minimum content. Amendment proposed 2026-12-19 (bead OtherTongue-vjtr.4): `author` is the publisher (Q13), the fields `byline` and `part_of`, the display line and the credits list (Q14).

| Field | Required | Content |
|---|---|---|
| `type` | yes | One of: `film`, `series`, `song`, `news`, `social`, `forum`, `book`, `dictionary`, `website`, `dataset`, `native-speaker`, `project`. |
| `title` | yes | Title of the work. For a post: platform and a short description, for example "Public post, X, cooking account". |
| `url` | yes, with exceptions | A link to the official or legal source. Leave it empty for a film without a legal online copy, for a book, and for a post by a private individual (section 4). Never link to a pirate copy. For Wiktionary, link to the exact page revision (`oldid`). A parent record links to the home page of its site (`part_of` below). |
| `accessed` | yes | Date you read the source, ISO 8601 (`2026-12-05`). For a parent record: the date that someone read the terms of the site. |
| `published` | if known | Year, full date for news, or year and month for a social post. |
| `author` | if known | The publisher: studio, publisher, news outlet or organization. For a wiki, the collective credit that the site asks for, for example "Wiktionary contributors". Never a writer and never a private individual (Q13). |
| `byline` | if printed | The credit name of the writer, exactly as the published work prints it, pen names included. Not for `native-speaker`, `social` or `forum`. See "Bylines" below. |
| `part_of` | no | The parent record: the record of the site or of the whole work. A page record (the child) takes `author` and `licence` from the parent when it omits them. ADR-0008 Amendment 4 gives the rules. A citation names the child, never the parent. |
| `locator` | if known | Timestamp (`01:12:30`), page, verse or section. |
| `quote` | no | Not used now (Q2 option 2). The validator rejects it. If quotes are allowed later, it must follow section 2. |
| `licence` | if known | Licence of the source, for example `CC-BY-SA-4.0`, `public-domain`, `all-rights-reserved`. If neither the record nor its parent has a licence, the display line and the credits list treat the record as `all-rights-reserved`. |
| `note` | no | Free text. Do not put personal data in it. |

**Resolved record.** The display line and the credits list use the resolved record of each source. That is the record with the `author` and `licence` of its parent where it omits them (ADR-0008 Amendment 4, rule S2).

**Bylines.** A printed byline is public, but it is still personal data. Record it only as the published work prints it. When the writer asks, remove it from the record in a PR. Each place that shows the credits list or the display line then drops it at its next build. These places are the content pack credits file, the About screen and the landing site. A rewrite of git history is a separate human decision (as for Q4). The human chose the field (Q14). The removal rule was part of the chosen option. The human did not answer it separately.

Display format (one line, in credits). The dictionary entry page shows no sources in v1 ([dictionary spec](../specs/dictionary.md) section 11.5, H11).

```
<Title>, by <byline> (<type>, <published>). <author>. <locator>. <url>. Accessed <YYYY-MM-DD>.
```

Leave out each empty part with its punctuation. With no byline, the line starts with `<Title> (<type>, <published>).`

Examples:

```
<Film title> (film, 2020). <studio>. 01:12:30. Accessed 2026-12-05.
<Headline> (news, 2026-11-30). <news outlet>. https://<outlet>/<article>. Accessed 2026-12-05.
<Story title>, by <byline> (website, 2026-12). <magazine>. https://<magazine>/<story>. Accessed 2026-12-11.
Public post, X, cooking account (social, 2026-11). Accessed 2026-12-05.
```

**Credits list** (Q14). Bead OtherTongue-vjtr.7 builds it. Bead OtherTongue-6l7.23 shows it.

1. **What it holds.** The resolved records of the sources that the shipped items cite. Records with `type` `native-speaker` are not listed by name. The credit text of section 5 covers them.
2. **Works.** A parent and its children are one work. A record with no `part_of` that no record names as its parent is its own work.
3. **Two sections, in this order.** Each record goes in the section of its own resolved licence.
   - **"Adapted licensed material".** Each record with an open licence: `CC-BY-SA-4.0`, `CC-BY-4.0`, `CC0-1.0` or `public-domain` (section 1, imported open data). Each work shows its name (the `title` of the parent, or of the record), its `author`, a link to the licence and, where item 5 applies, the modification notice. A `public-domain` work has no licence link. Then each child follows, with its `title` and its pinned `url`. A count of pages or a link to the home page alone is not enough. Section 4 (Wiktionary) allows a link to each page or a list of all authors. For `CC-BY-SA-4.0` pages, this ADR keeps a link to each page.
   - **"Works consulted as evidence (nothing copied; owners keep all rights)".** Every other listed record, grouped by work in the same way, each with its display line.
4. **One work in two sections.** If the children of one work have different resolved licences (the warning of ADR-0008 Amendment 4, rule S2), the work shows in each section that holds one of its records.
5. **Modification notice.** One fixed text: "Adapted: Other Tongue took facts and entry data from these pages and wrote them in its own words and format." It applies only to a work from which Other Tongue takes facts and entry data. Other Tongue takes no quotes from that work (section 2). Wiktionary is an example (section 4). This notice does not cover an as-is import of open data (section 1). The PR that adds such an import decides its notice, if one is needed.
6. **Places.** The same two sections appear in the content pack credits file, on the About screen of the app and on the landing site (ADR-0006 D10, rule 4). Each place has every page link of the adapted section. The About screen shows each work with a count of its records and a control that expands the list. [ADR-0006](0006-tts-model-credits-and-clip-replacement.md) D10 gives the other items of the credits file.

### 4. Sources that we must not use

Do not copy text, and do not record personal data, from these sources:

1. **Private or closed spaces.** Private accounts, closed groups, WhatsApp or Telegram groups, direct messages, email, and content behind a login or a paywall.
2. **Personal data of private individuals.** Do not record names, handles, profile URLs, photos, phone numbers or locations. For a post by a private individual, keep only the platform, the month and the search terms. Do not quote the post (section 2).
3. **Content by or about children.** Do not use posts by people who appear to be under 18, or posts about a named child.
4. **Pirate or unlicensed copies.** Unofficial subtitle sites, leaked scripts, torrent sites, and lyrics sites without a licence. You may cite a film or a song by title. Check a line against an official release (for example the studio's own channel).
5. **Sites that forbid copying or automated access.** Respect `robots.txt` and the site terms. Read single pages only. Do not bulk-download or scrape a site. Amended 2026-12-09 (Q10 and Q11) and 2026-12-16 (Q11, bead OtherTongue-uh5x), four rules:
   - **a. Site that blocks AI crawlers in `robots.txt`.** A site blocks AI crawlers when a `Disallow` in the group for `*` or for a named AI agent covers the cited path, with no more specific `Allow`. The named agents are GPTBot, ClaudeBot, anthropic-ai, CCBot and Google-Extended. For such a site, an agent may read single archived pages (for example Wayback copies), one page for each fact. It must not copy text. It must not fetch the live site with WebFetch, curl, a browser or any other fallback. It may read `robots.txt` itself. If it cannot read `robots.txt` by curl, WebFetch or a Wayback copy, it treats the site as blocking. A real 404 means the site is not blocking. The human accepts the legal risk of this.
   - **b. Omniglot.** Keep the existing citations of Omniglot. Add no new Omniglot fetch and no new Omniglot citation.
   - **c. Site that returns 403 but does not block AI crawlers in `robots.txt`.** The fallbacks of the `fetch-source` skill stay allowed. The skill must read `robots.txt` before any fetch of the live site, including WebFetch.
   - **d. Ling (ling-app.com) and Omniglot are backup sources only.** Neither can be a primary source. Each can back up a source that is valid without it. Item 5b still applies: add no new Omniglot citation. An agent must not add a new Ling citation. Each of these is a new citation: a new Ling source record, a new entry or reference that cites a Ling source record, and a new `supports` value on an existing Ling citation. An agent must not fetch a Ling page or `robots.txt` on ling-app.com. This ban applies to every tool and route, and to archive copies. For Ling, this ban overrides items 5a and 5c. Existing Ling and Omniglot citations stay as backup only. An existing Ling citation is one that was on `main` on 2026-12-13. An entry that cites one of them must also cite at least one source that is neither Ling nor Omniglot. A claim in `supports` (for example `meaning` or `register`) that only these two sites support is not proven. This rule sets the weight of the evidence. It does not allow any access or citation that items 5a to 5c or the site terms forbid.
6. **Copyrighted dictionaries, grammars and textbooks.** Do not copy their entries, definitions, example sentences, romanization tables or word lists. You may use them to check a fact (for example that a word exists or its meaning). Then write the entry in your own words.
7. **Data with NC or ND terms.** Do not import content under CC BY-NC, CC BY-ND, CC BY-NC-SA or any "research only" terms. These conflict with CC BY-SA 4.0 and with commercial forks. (Meta MMS was dropped for this reason.)
8. **Machine translation and unreviewed AI text from other sites.** These are not evidence of real use.
9. **Hate speech, harassment and defamatory content.** Do not quote it. A learner may need to recognize a slur. Then write a project entry with register `vulgar` and no source quote.

Allowed open sources:

- **Wiktionary (CC BY-SA 4.0).** This is an exception to the dictionary rule in item 6 and in section 2. Import only definitions, forms and other entry data. Never import Wiktionary's quotations or usage examples, because they often quote copyrighted works. Record the page URL and the revision ID for each entry. Attribute as the Wikimedia Terms of Use allow: a link to the page (or a stable copy), or a list of all authors. Wiktionary's own copyright page says that third-party material in an entry keeps its own rights.
- **Public-domain works**, for example C. P. Brown's Telugu dictionary. Mark old forms as `old-fashioned`. A digitized copy can have its own terms, even when the old text is public domain. Read the terms of the site that you use. Do not bulk-extract from a site whose terms forbid it. Known copies (checked 2026-12-05):
  - The Digital South Asia Library (DSAL) copy is the 1903 second edition. DSAL labels it CC BY-NC-ND 2.0. Do not use it: item 7 forbids NC and ND terms. (A CC label on a scan of a public-domain text may not bind, but we follow it.)
  - The Internet Archive has scans of the 1852 first edition with the Public Domain Mark 1.0. Brown died in 1884. Prefer these scans.
  - Other people revised the 1903 edition. Human decision (Q9): use the 1903 edition only if it is proven public domain. Until then, use the 1852 edition. See "Proof for the 1903 edition" below.

**Proof for the 1903 edition.** The legal-privacy agent collects the evidence in a bead. The human approves it. The proof must give:

1. The edition details from the title page and preface of the 1903 edition: title, publisher, place, year, and the name of every reviser or editor.
2. For each named person, the date of death from a reliable source (for example a library authority record), with a link.
3. A result: every person died before 1 January 1956. This meets life plus 70 years (UK, EU) and life plus 60 years (India). Use the stricter rule, because forks can be in any country. In the US, a work published in 1903 is public domain.
4. A copy of the scan that is not under NC or ND terms (not the DSAL copy).

If one person's date of death is unknown, the proof fails. Use the 1852 edition.
- **Datasets under CC0, CC BY 4.0 or CC BY-SA 4.0.**

### 5. Credit for the anonymous native speaker

The speaker asked to stay anonymous (seed batch item E4).

- **Public credit text:** "Seed vocabulary by a native Telugu speaker. Review by native Telugu speakers, who are not named." Use it on the credits page, in `content/NOTICE.md` and in content pack credits. The text is for any number of reviewers and names nobody (Q12). Do not add a role ID or a count of reviewers to it.
- **Do not publish** the name, initials, region of origin, relation to the project owner, or any detail that can identify the speaker together with other public facts.
- **In the data:** set `reviewer` to an opaque ID (for example `ns-1`). Keep the map from ID to person outside the repository. See Q3 for where.
- **In the app:** if the speaker later reviews in the app ([ADR-0004](0004-authentication-and-sessions.md) accounts), content packs carry only `ns-1`. They never carry the account ID, the username or the email. See Q8.
- **In git:** the project owner commits the speaker's answers. The speaker does not commit with a personal Git identity.
- **Region labels:** the linguist labels region ([linguist](../../.claude/agents/linguist.md), item 5). A region label comes from the linguist's cited sources. It never comes from "what `ns-1` speaks". Give region at state or zone level only (for example Telangana, coastal Andhra, Rayalaseema). Region labels on entries that `ns-1` reviewed must not point to the speaker's district.
- **Licence right:** CC 4.0 section 3(a)(1)(A)(i) and 3(a)(3) let a licensor ask for a pseudonym or for no name. So anonymous credit is compatible with CC BY-SA 4.0. Reusers must keep the credit text above.
- **Permission:** the speaker owns the rights in their word lists and corrections, to the extent that rights exist. A plain word list has little copyright, but its selection can. The speaker gave written permission to license them under CC BY-SA 4.0 (Q3). It is stored privately, not in git.
- **More reviewers (Q12):** each other native speaker reviewer gets an opaque role ID of their own (for example `ns-2`). The rules above for `ns-1` apply to each of them: in the data, in the app, in git and for region labels. The grant of such a reviewer is the tick box of the [reviewer notice](../legal/reviewer-notice.md). No separate written permission is needed for alpha. The admin keeps the map from each role ID to the person in the same private document as for `ns-1`, outside git and beads. **Lawyer:** check L1 of the reviewer notice (is the tick box a signed writing in India) before Gate G6.
- **Existing exposure:** answer E2 in the seed batch file gives the speaker's district and state. It has been in the public repository since commit `bedfa06` (PR #23). The project owner's name is public in LICENSE. A change to the file now does not remove E2 from git history. The human accepted this exposure (Q4): E2 stays, with no history rewrite. The region-label rule above still applies.
- **Accepted risk of festival answers:** each festival answer of a reader is public beside the role ID. A person can try to guess the faith or the home region of the reader from the pattern. The human accepted this risk, also for the speaker of the item above ([festival check, section 3.3](../legal/festival-sources-and-readers.md#the-risk-that-remains-after-h1)).

### 6. Compatibility with the TTS model licence

| Question | Finding |
|---|---|
| Does Apache-2.0 restrict the audio output? | No. Apache-2.0 governs the model ("the Work"). The model card states no output restriction. Apache-2.0 defines a "Derivative Work" as a work based on the Work that is itself an original work of authorship. The audio contains no part of the model's code or weights, so it is not a Derivative Work in that sense. The NOTICE duty in section 4(d) applies to Derivative Works only. |
| Do the CC BY 4.0 training datasets reach the audio? | Not as a clear legal duty, because the audio does not reproduce the training recordings. We credit them anyway in the approved line. This costs nothing and lowers risk. |
| IndicTTS custom licence (IIT Madras) | It asks for a copyright notice. The approved credit line contains it. It is not clear if the notice duty applies to generated audio. The question email (bead OtherTongue-nie) is still recommended. It does not block. |
| Can we put the audio under CC BY-SA 4.0? | Yes. The project licenses the audio directly. Nothing in Apache-2.0 or the credit line conflicts. |
| Is there copyright in machine-made audio? | It depends on the country. The audio is a sound recording. In the UK (CDPA section 9(2)(aa)) and India (Copyright Act section 2(d)(v)), the author of a sound recording is its producer: the person who takes the initiative and responsibility for making it. So the project can hold a sound-recording right there. In the US, the Copyright Office requires human authorship; prompts alone do not make a user the author (Copyright and AI, Part 2, January 2025). The CC BY-SA label does no harm in either case. Where no right exists, the label has no effect. |
| Hugging Face gate conditions | The model card states Apache 2.0 (confirmed by the human while signed in, 2026-12-05). The card does not show the gate text. The human accepted the gate on 2026-12-05. **Check** that the gate text adds no limit on outputs or commercial use. Record the result in ADR-0006. |
| Voice identity | Do not present the voices as real people (NOTICE.md). Do not make audio of third-party quotes (section 2). |

**Effect on forks:** a fork can reuse the audio under CC BY-SA 4.0. It must keep the ShareAlike terms. It should keep the Parler credit line. It must keep the line if the IndicTTS notice duty applies to the audio (open, bead OtherTongue-nie). A fork that generates new audio with Parler must accept the Hugging Face gate itself.

## Effect on forks

| A fork that… | Must… |
|---|---|
| uses only the code | follow BSD-3-Clause. No content duties. |
| ships our content or audio | keep the CC BY-SA 4.0 notice and the contributor and speaker credits. Share its changes to the content under CC BY-SA 4.0. It should keep the Parler credit line (section 6). |
| sells the app | do so freely. CC BY-SA 4.0 allows commercial use. |
| keeps its own added content proprietary | keep that content separate from ours. Content mixed into our entries is an adaptation and must be CC BY-SA 4.0. Code that displays content does not become CC BY-SA. |
| ships third-party quotes (only if quotes are allowed later) | check its own legal basis. Our licence does not cover them. A commercial fork or a fork in India has more risk. The simple path: drop every `quote` field. |

## Options considered

| Option | Advantages | Disadvantages |
|---|---|---|
| **A. CC BY-SA 4.0 for content, BSD-3 for code (recommended)** | Corpus stays open in forks. Can import Wiktionary. Covers database rights. Well known. Commercial use is allowed. | ShareAlike adds a duty for reusers. Teachers' shared content must use the same licence. Two licences in one repository. |
| B. CC BY 4.0 | Simplest reuse. Compatible into CC BY-SA. | Cannot import Wiktionary or other CC BY-SA data. A company can close a fork of the corpus. |
| C. CC0 1.0 | No duties for reusers. Easiest for other apps and research. | Cannot import CC BY-SA data. Credit to the speaker and to Parler becomes a request, not a duty. |
| D. BSD-3-Clause for everything | One licence. | Written for software. Unclear for text, audio and database rights. Weak attribution rules for data. |
| E. ODbL for the database, CC BY-SA for text and audio | Precise for databases (OpenStreetMap model). | Two data licences. Hard to say which part is "database" and which is "content". Not compatible with Wiktionary imports. |
| F. CC BY-NC-SA 4.0 | Stops commercial reuse. | Not open source in the usual sense. Blocks commercial forks. Conflicts with the plan's open-source goal. |

## Consequences

- **Good:**
  - Reusers and forks know their rights and duties for code, content, audio and quotes.
  - The corpus-collector has clear rules. A validator can check most of them.
  - Project sentences instead of quotes remove most of the copyright risk and the personal-data risk.
  - The speaker's wish to stay anonymous is respected and is compatible with the licence.
- **Bad:**
  - The collector must write its own examples. This is more work than copying.
  - The corpus shows less real-world text. Learners see project sentences, not film lines.
  - ShareAlike can stop some reusers who want to mix the corpus with closed content.
  - The repository has two licences. Contributors must know which one applies.
  - The speaker's district stays in public git history (Q4, accepted by the human).
- **Follow-up.** Create one bead for each item after the human accepts:
  - Add `content/LICENSE`, `content/NOTICE.md` and a README license section. Done in bead OtherTongue-wuc (PR #71). The content clause in `CONTRIBUTING.md` is a separate bead.
  - Add a notice in `content/seed/raw/`: "These files are not covered by the repository licence. Do not reuse them until the notice changes." Remove it when the speaker gives permission. Done in bead OtherTongue-t0r: [content/seed/raw/README.txt](../../content/seed/raw/README.txt). Bead OtherTongue-wuc tracks the written permission.
  - Add a quote check to the content-schema validator: reject any `quote` field (Q2 option 2). Bead OtherTongue-i3w.7 or a child.
  - Update `.claude/agents/corpus-collector.md` and `.claude/agents/linguist.md` to cite this ADR (quotes, region labels).
  - Record the native speaker's written permission to license their contributions under CC BY-SA 4.0, and choose where the map from `ns-1` to the person is kept. Both stay private, outside git and beads. On 2026-12-06 the human stated that the speaker gave written permission for all four kinds of contribution (seed lists, corrections, batch answers and audio ratings). The permission and the ID map are separate private documents outside the repository. Prepared in bead OtherTongue-wuc (PR #71): `content/LICENSE`, `content/NOTICE.md` and the notice in `content/seed/raw/README.txt`.
  - Prove or disprove that the 1903 Brown edition is public domain (section 4, "Proof for the 1903 edition"). Until then, use the 1852 edition only.
  - Put the Parler gate-text check into ADR-0006 (bead OtherTongue-i3w.5).
  - Teacher content licence for Phase 5 (private and shared lessons).

## Risks for the human

| # | Risk | Law or licence | Level | Smallest fix |
|---|---|---|---|---|
| R1 | Film and song quotes are not clearly lawful in India for a public app. | Copyright Act 1957 s. 52 | Low now (no quotes, Q2); High if quotes are allowed | No verbatim quotes. R1 stays open: the human is not consulting a lawyer yet (Q6). **Lawyer** before any quote enters the repository. |
| R2 | A song-line quote draws a takedown from a music label. | Copyright law, all countries | Low now (no quotes, Q2); Medium if quotes are allowed | No quotes. If allowed later: 1 short line per song, no refrain, no audio. Takedown process (R8). |
| R3 | A quote or citation identifies a private social media user. | GDPR, UK GDPR, CCPA/CPRA, DPDP Act | Medium | No quotes and no URLs for private individuals (section 4). |
| R4 | The speaker's identity becomes public through credits, git, region labels or the district in E2. | Privacy (speaker's own wish); GDPR if in scope | Medium | Opaque reviewer ID; owner commits; region labels from sources at state or zone level; Q4 decision on E2. |
| R5 | No written permission from the speaker to license the seed lists, which are already public. | Copyright (selection of a list) | Low | Permission recorded 2026-12-06 (Q3), stored privately. Closed when PR #71 merges. |
| R6 | The Parler gate text limits outputs or commercial use. | Hugging Face gate terms | Low | The licence is confirmed: the model card says Apache 2.0 (pasted by the human, signed in, 2026-12-05). Still missing: the text of the access conditions that the human accepted. Read and record it in ADR-0006. |
| R7 | IndicTTS licence needs more than the notice. | IIT Madras custom licence | Low | Send the question email (bead OtherTongue-nie). |
| R8 | No takedown process exists yet for a rights holder. | DMCA 512 (US), IT Rules 2021 (India), EU DSA | Medium | Add a contact address and a 7-day removal rule to `SECURITY.md` or a new `docs/legal/takedown.md` before the first public content pack. |
| R9 | AI-written example sentences may have no copyright. Our licence then has no effect on them. | US Copyright Office, Copyright and AI Part 2 (January 2025); UK CDPA s. 9(3) and India s. 2(d)(vi) give computer-generated works to the person who arranges or causes them | Low | Accept. The licence label is harmless. Human selection and edits can add authorship (case by case). |
| R10 | A future maintainer encrypts content packs. | CC BY-SA 4.0 s. 2(a)(5)(C) | Low | This ADR forbids it. Signing stays allowed. |
| R11 | An agent reads an archived copy of a site that blocks AI crawlers. | Site terms and `robots.txt` (section 4 item 5a); copyright | Low | Accepted by the human 2026-12-09 (Q10). Smallest fix: one archived page for each fact, and copy no text. |

## Questions and decisions

All questions are answered. The human can now accept this ADR, or send it back.

| # | Question | Recommendation | Human decision (2026-12-05) |
|---|---|---|---|
| Q1 | Licence for content: CC BY-SA 4.0 (A), CC BY 4.0 (B) or CC0 (C)? B and C block Wiktionary imports. | A: CC BY-SA 4.0 for content; BSD-3-Clause for code. | **A.** CC BY-SA 4.0 for content, BSD-3-Clause for code. |
| Q2 | Verbatim quotes? Option 1: short quotes under section 2. Option 2: citations as evidence, no verbatim quotes. A quote in the public repository is published from its first commit. | Option 2 until a lawyer reviews R1. | **Option 2.** Citations as evidence, no verbatim quotes. |
| Q3 | Written permission from the speaker to license their contributions? Where do the permission and the map from `ns-1` to the person stay? | Ask for a short written permission. Keep both private, for example in the owner's password manager. | "The native speaker is a partner in developing the project." This was not a written permission. **Answered 2026-12-06:** the human holds the speaker's written permission for seed lists, corrections, batch answers and audio ratings. The ID map is a separate private document outside git. |
| Q4 | Answer E2 (district) is public since `bedfa06`. (a) Accept the exposure. (b) Change E2 from now on; history keeps it. (c) Rewrite history: force push to `main`, new SHAs, broken PR links, old PR refs and clones keep E2. | No recommendation; the cost of each choice is listed. | **(a) Accept the exposure.** E2 stays in git history. No history rewrite. Region labels still come from cited sources, never from what `ns-1` speaks (section 5). |
| Q5 | Are the quote limits in section 2 acceptable? | Yes, as project caution, not a legal threshold. | "Those limits are reasonable." Under Q2 option 2 they are not used now. They apply only if quotes are allowed later. |
| Q6 | Lawyer's review of section 2 and R1? | Before any quote enters the repository, or before Gate G6. | **Not yet.** R1 stays open. Option 2 of Q2 stays in force until a lawyer reviews R1. |
| Q7 | Who is the licensor? (a) Each contributor licenses their own contribution; attribution names "the Other Tongue contributors". (b) Assignment to the owner or a contributor licence agreement. | (a) | **(a).** |
| Q8 | If the speaker reviews in the app, the server links reviews to an account (personal data under the privacy policy). Content packs carry only `ns-1`. Acceptable? | Yes, with packs that carry only `ns-1`. | "This is acceptable." |
| Q9 | Brown's dictionary: 1852 first edition (Internet Archive, Public Domain Mark) only, or the 1903 edition after a check? DSAL's 1903 copy is CC BY-NC-ND 2.0 and is excluded. | 1852 only, unless the 1903 check passes. | **Use the 1903 edition only if it is definitively proven public domain. Otherwise use the 1852 edition.** Default: 1852 until the proof in section 4 passes. |
| Q10 | May agents read sites that block AI crawlers in `robots.txt`, through an archive or curl? (Bead OtherTongue-d55.) | Do not read them. | **No to the recommendation (2026-12-09, chat).** An agent may read single archived pages, one page for each fact, to check a fact. It copies no text. The human accepts the legal risk. Omniglot: keep existing citations, add none. A 403 site that does not block AI crawlers keeps the `fetch-source` fallbacks. See section 4 item 5. |
| Q11 | May Ling blog pages be cited as fact-check evidence? The Ling terms of service forbid data mining and robots. (Bead OtherTongue-8cw.) | Choose: keep the citations and accept the risk, or remove Ling as a source. | **Backup only (2026-12-09, chat).** Ling cannot be a primary source, like Omniglot, but can back up a valid source. See section 4 item 5d. **No new use (2026-12-13, chat).** Agents add no new Ling citation and do not fetch Ling. Existing backup citations stay. |
| Q12 | More than one native speaker reviewer (bead OtherTongue-fx8t.46): (1) lift the "`ns-1` only" rule of the review portal? (2) Which credit text? (3) Is the tick box of the reviewer notice enough as the grant of a new reviewer? (4) Keep the terms version if nobody accepted yet? | (1) Yes. (2) One text for any number of reviewers, with no names. (3) Yes for alpha; lawyer check L1 before Gate G6. (4) Yes. | **"Accept all (Recommended)" (2026-12-13, chat).** The credit text in section 5 changed to "Seed vocabulary by a native Telugu speaker. Review by native Telugu speakers who asked not to be named." See section 5, "More reviewers". **Change, 2026-12-14 (bead OtherTongue-fx8t.60):** the human selected "Change the wording". A later reviewer only agrees to the text. That reviewer did not ask to stay unnamed. Section 5 has the current text. |
| Q13 | Is the `author` of a source record the writer or the publisher? (Bead OtherTongue-7la, after PR #100.) | Choose one rule and record it in section 3. | **Publisher (2026-12-09, chat).** Bead OtherTongue-vjtr.4 records it in section 3. Q14 adds the `byline` field for the writer. |
| Q14 | Source records (epic OtherTongue-vjtr): (1) how to group related records, (2) where the byline of a writer goes, (3) which sources the credits list, and how. | (1) Display only, (2) a `byline` field, (3) two sections in every place. | **"1: B", "2: A", "3: A" (2026-12-11, chat).** (1) Parent records with `part_of` ([ADR-0008](0008-content-schema.md) Amendment 4). (2) A `byline` field. `author` stays the publisher. The removal-on-request rule was part of option a. The human did not answer it separately. (3) Two credit sections in the pack credits file, on the About screen and on the landing site. See section 3. |

## Sources checked

The agent read these sources on 2026-12-05 to check the claims above. It quotes only short fragments.

| Source | Status |
|---|---|
| [CC BY-SA 4.0 legal code](https://creativecommons.org/licenses/by-sa/4.0/legalcode.en) (sections 1, 2(a)(5)(C), 3(a), 3(b), 4) | fetched 2026-12-05 |
| [Indian Copyright Act 1957](https://copyright.gov.in/documents/copyrightrules1957.pdf), official consolidated PDF, through an Internet Archive copy of 2026-11-10 (sections 2(d), 2(uu), 52(1)) | fetched 2026-12-05. The India Code page returned HTTP 403. |
| [UK CDPA 1988 section 30](https://www.legislation.gov.uk/ukpga/1988/48/section/30) and [section 9](https://www.legislation.gov.uk/ukpga/1988/48/section/9) | fetched 2026-12-05 |
| [17 U.S.C. 107](https://www.law.cornell.edu/uscode/text/17/107) | fetched 2026-12-05 |
| [InfoSoc Directive 2001/29/EC](https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX:32001L0029), article 5(3)(d) | fetched 2026-12-05 |
| [Apache License 2.0](https://www.apache.org/licenses/LICENSE-2.0) (section 1 definitions, section 4(d)) | fetched 2026-12-05 |
| [US Copyright Office, Copyright and AI Part 2](https://www.copyright.gov/ai/Copyright-and-Artificial-Intelligence-Part-2-Copyrightability-Report.pdf) (January 2025) | fetched 2026-12-05 |
| [Wiktionary:Copyrights](https://en.wiktionary.org/wiki/Wiktionary:Copyrights) | fetched 2026-12-05. The page says that it is old and partly a draft. |
| [Wikimedia Terms of Use](https://foundation.wikimedia.org/wiki/Policy:Terms_of_Use), section 7 | fetched 2026-12-05 |
| [DSAL, Brown's Telugu-English dictionary](https://dsal.uchicago.edu/dictionaries/brown/) | fetched 2026-12-05 |
| Internet Archive search for Brown's dictionaries (licence field) | fetched 2026-12-05 |
| [Indic Parler-TTS model card](https://huggingface.co/ai4bharat/indic-parler-tts) | fetched 2026-12-05 |
| Indic Parler-TTS model card, as pasted by the human (signed in): "This model is permissively licensed under the Apache 2.0 license." | read 2026-12-05. Licence: Apache 2.0. |
| Indic Parler-TTS gate (access conditions) text on Hugging Face | **not read.** It was not in the human's paste. Still missing: what user data the gate shares, and any terms on use, outputs or commercial use. See R6. |
| IIT Madras IndicTTS licence | not read again in this ADR. See [spike 0001 licence notes](../spikes/0001-tts.md#licence-notes). |

## Revisit when

- A lawyer gives advice that changes the quote rules or the licence.
- The project wants to import data under a licence that CC BY-SA 4.0 cannot accept.
- Phase 5 starts and teachers can share lessons.
- A rights holder sends a takedown request.
- A court or a law changes the status of machine-generated audio or text.
