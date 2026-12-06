# ADR-0007: Content licence and source-use policy

- **Status:** Proposed
- **Date:** 2026-12-05
- **Deciders:** Project owner (human approver); legal-privacy
- **Bead:** OtherTongue-i3w.9 (proposal). The human decides in OtherTongue-i3w.10.

> **Not legal advice.** The legal-privacy agent wrote this ADR. It is not a lawyer. The ADR reduces risk and lists the decisions that belong to the human. Each item marked **Lawyer** needs a check by a qualified lawyer before public launch (Gate G6). Copyright law is different in each country. The project owner, the native speaker and the users are in different countries.

> **ADR number.** Bead OtherTongue-i3w.5 reserves ADR-0006 for the TTS model. This ADR uses 0007. Beads OtherTongue-i3w.7 (content schema) and OtherTongue-i3w.1 (audio build) will also write ADRs. Check that 0007 is still free before merge.

## Context

The code licence is BSD-3-Clause ([LICENSE](../../LICENSE)). `content/` holds the corpus: words, forms, glosses, example sentences, kinship terms and lessons ([ADR-0001](0001-technology-stack.md)). The plan lists the content licence as an open question for Gate G1 ([plan section 6](../plan.md)). The plan gives CC BY-SA as an example.

These facts affect the decision:

1. **Code licences do not fit text and data well.** BSD-3-Clause speaks about "source code" and "binary form". It does not cover database rights (EU, UK). It gives no clear attribution rule for a word list or an audio clip.
2. **The corpus-collector copies from third parties.** It cites film dialogue, songs, news, social media and forums ([corpus-collector](../../.claude/agents/corpus-collector.md)). We do not own these texts. We cannot put them under our licence. A short quotation is legal in some countries for some purposes. The rules are not the same everywhere.
3. **Social media posts contain personal data.** Names, handles, profile URLs and photos are personal data under GDPR, UK GDPR, CCPA/CPRA and India's DPDP Act 2023. A verbatim quote can also identify its author through a web search.
4. **The native speaker stays anonymous.** Seed batch item E4 ([content/review/2026-12-05-seed-batch.md](../../content/review/2026-12-05-seed-batch.md)) records the answer "anonymous". The seed word lists in `content/seed/raw/` come from this speaker.
5. **The audio comes from Indic Parler-TTS.** The model is Apache-2.0. The human approved a credit line on 2026-12-05 ([spikes/tts/samples/NOTICE.md](../../spikes/tts/samples/NOTICE.md), [spike 0001 licence notes](../spikes/0001-tts.md#licence-notes)). Part of the training data is CC BY 4.0. One part (IndicTTS, IIT Madras) has a custom licence that asks for a copyright notice.
6. **Open data that we may want to import uses CC BY-SA.** Wiktionary text is CC BY-SA 4.0 (and GFDL). Only a corpus under CC BY-SA 4.0 (or a compatible licence) can include it.
7. **Forks are expected.** The project is open source. Other people can fork the app for another language or for a commercial product. The licence must tell them what they can do.
8. **Teachers will submit content later (Phase 5).** Their lessons need a licence grant. This ADR sets the default for shared content. Private teacher content is out of scope here.

## Decision

Recommendation (the human decides):

1. **License the project's own content under CC BY-SA 4.0.** This covers text, data and generated audio in `content/` and in content packs. The code stays BSD-3-Clause.
2. **Keep third-party quotations outside the licence.** Mark each one in the data. Keep each one short. Give a citation for each one.
3. **Write our own example sentences.** A third-party source is evidence that people use a word. The shipped example is a sentence that the project writes. A verbatim quote is the exception, not the rule.
4. **Credit the native speaker without a name.**
5. **Credit Indic Parler-TTS wherever audio ships.** Use the approved line from `NOTICE.md`.

The sections below give the details for items 1 to 6 of the bead.

### 1. Licence for `content/`

| Material | Licence | Notes |
|---|---|---|
| Entries, glosses, forms, romanizations, kinship data, lessons, example sentences written by the project | CC BY-SA 4.0 | Includes database rights (CC 4.0 section 4). |
| Audio generated from project text | CC BY-SA 4.0, to the extent that the project has rights in it | Plus the Parler credit line. See section 6. |
| Third-party quotations (`quote` text in a citation) | **Not licensed by the project.** The owner keeps all rights. | We use them under quotation or fair-dealing rules. A fork must check that its own use is legal. |
| Imported open data (for example Wiktionary) | Its own licence. Only CC BY-SA 4.0, CC BY 4.0, CC0 or public domain. | Record the source and licence in the entry. |
| Code in `content/` (validators, scripts) | BSD-3-Clause | Same as the rest of the repository. |
| Raw seed lists in `content/seed/raw/` | CC BY-SA 4.0, **after** the native speaker gives written permission | Until then, keep the files as they are. Do not copy them into other projects. See open question Q3. |

Required files and text (follow-up work after acceptance):

- `content/LICENSE` with the CC BY-SA 4.0 legal code, and a short `content/NOTICE.md` that lists the exceptions above.
- A "Licence" section in the root `README.md`: code BSD-3-Clause, content CC BY-SA 4.0, quotes owned by others.
- A content clause in `CONTRIBUTING.md`: "You license your content contributions under CC BY-SA 4.0. You confirm that you wrote them, or that their source allows this licence."
- Each content pack carries a licence field and a credits file. The app shows them on an "About and credits" page.
- **Do not encrypt content packs and do not add DRM.** CC 4.0 section 2(a)(5)(C) forbids technical measures that stop users from using their licence rights. Signing a pack for integrity is allowed ([ADR-0002](0002-offline-storage-and-sync.md)).

Attribution text for reusers (TASL: title, author, source, licence):

> "Other Tongue Telugu corpus" by the Other Tongue contributors, https://github.com/dkt01/OtherTongue, licensed under CC BY-SA 4.0. Audio generated with Indic Parler-TTS (credit line in NOTICE.md).

### 2. Maximum length of a quoted source text

A quote is legal in most places only if it is short, needed for the purpose, and credited. These limits are stricter than most laws require. They give a margin for countries with narrow exceptions.

| Source type | Maximum for one quote | Maximum from one work in the whole corpus |
|---|---|---|
| Film or series dialogue, subtitles | One sentence, 12 words or fewer | 5 quotes |
| Song lyrics, poems | One line, 6 words or fewer. Never a full refrain. | 1 quote |
| News article | The headline, or one sentence of 12 words or fewer | 3 quotes |
| Book, textbook, phrasebook | One sentence, 12 words or fewer | 3 quotes |
| Public social media post or forum post | Do not quote posts by private individuals. Paraphrase into a project sentence. Accounts of organisations and public figures: one sentence, 12 words or fewer. | 1 quote |
| Dictionary | Do not quote definitions or examples. See section 4. | 0 |

Rules for every quote:

- A "word" is a token between spaces, in Telugu script or in romanization.
- Use a quote only to show real use of a word or form. Do not use a quote as decoration.
- Do not make audio of a quote. Audio is for project text only. (A synthetic voice that reads a famous film line can look like an imitation of the actor.)
- Do not translate a whole passage. A translation of a long passage is also a copy.
- Do not change a quote. If you shorten it, show the gap with "…".
- Do not use a quote that says something negative or false about a real, named person.

Legal background (not legal advice):

- **US:** fair use, 17 U.S.C. 107. Four factors. Teaching use and short length help. A commercial fork has a weaker case.
- **UK:** CDPA 1988 section 30(1ZA). Quotation for any purpose is allowed if it is fair dealing, needed and credited.
- **EU:** InfoSoc Directive 2001/29/EC article 5(3)(d). Each member state implements it differently.
- **India:** Copyright Act 1957 section 52(1)(a). Fair dealing covers private use and research, criticism or review, and news reporting. There is **no** general quotation exception. Section 52(1)(i) covers teaching "in the course of instruction". A public language app is not clearly inside either rule. The Indian film and music industry enforces its rights actively. **Lawyer:** this is the highest legal risk in this ADR.

### 3. Fields of a citation

Every source record has these fields. The content schema ADR (bead OtherTongue-i3w.7) chooses the field names and types. This ADR gives the minimum content.

| Field | Required | Content |
|---|---|---|
| `type` | yes | One of: `film`, `series`, `song`, `news`, `social`, `forum`, `book`, `dictionary`, `website`, `dataset`, `native-speaker`, `project`. |
| `title` | yes | Title of the work. For a post: platform and a short description, for example "Public post, X, cooking account". |
| `url` | yes, with exceptions | A link to the official or legal source. Leave it empty for a film without a legal online copy, for a book, and for a post by a private individual (section 4). Never link to a pirate copy. |
| `accessed` | yes | Date you read the source, ISO 8601 (`2026-12-05`). |
| `published` | if known | Year, or full date for news. |
| `author` | if known | Studio, publisher, news outlet, writer or organisation. Never a private individual. |
| `locator` | if known | Timestamp (`01:12:30`), page, verse or section. |
| `quote` | no | The quoted text. It must follow section 2. A validator checks the word count. |
| `licence` | if known | Licence of the source, for example `CC-BY-SA-4.0`, `public-domain`, `all-rights-reserved`. |
| `note` | no | Free text. Do not put personal data in it. |

Display format (one line, in the dictionary and in credits):

```
<Title> (<type>, <published year>), <author>. <locator>. <url>. Accessed <YYYY-MM-DD>.
```

Examples:

```
<Film title> (film, 2020), <studio>. 01:12:30. Accessed 2026-12-05.
<Headline> (news, 2026-11-30), <news outlet>. https://<outlet>/<article>. Accessed 2026-12-05.
Public post by a private individual (social, X, 2026-11). Accessed 2026-12-05.
```

### 4. Sources that we must not use

Do not copy text, and do not record personal data, from these sources:

1. **Private or closed spaces.** Private accounts, closed groups, WhatsApp or Telegram groups, direct messages, email, and content behind a login or a paywall.
2. **Personal data of private individuals.** Do not record names, handles, profile URLs, photos, phone numbers or locations. For a post by a private individual, keep only the platform, the month and the search terms. Do not quote the post (section 2).
3. **Content by or about children.** Do not use posts by people who appear to be under 18, or posts about a named child.
4. **Pirate or unlicensed copies.** Unofficial subtitle sites, leaked scripts, torrent sites, and lyrics sites without a licence. You may cite a film or a song by title. Check a line against an official release (for example the studio's own channel).
5. **Sites that forbid copying or automated access.** Respect `robots.txt` and the site terms. Read single pages only. Do not bulk-download or scrape a site.
6. **Copyrighted dictionaries, grammars and textbooks.** Do not copy their entries, definitions, example sentences, romanization tables or word lists. You may use them to check a fact (for example that a word exists or its meaning). Then write the entry in your own words.
7. **Data with NC or ND terms.** Do not import content under CC BY-NC, CC BY-ND, CC BY-NC-SA or any "research only" terms. These conflict with CC BY-SA 4.0 and with commercial forks. (Meta MMS was dropped for this reason.)
8. **Machine translation and unreviewed AI text from other sites.** These are not evidence of real use.
9. **Hate speech, harassment and defamatory content.** Do not quote it. A learner may need to recognize a slur. Then write a project entry with register `vulgar` and no source quote.

Allowed open sources: public-domain works (for example C. P. Brown's dictionary; mark old forms as `old-fashioned`), Wiktionary (CC BY-SA 4.0, with attribution), and datasets under CC0, CC BY 4.0 or CC BY-SA 4.0.

### 5. Credit for the anonymous native speaker

The speaker asked to stay anonymous (seed batch item E4).

- **Public credit text:** "Seed vocabulary and review by a native Telugu speaker, who asked not to be named." Use it on the credits page, in `content/NOTICE.md` and in content pack credits.
- **Do not publish** the name, initials, region of origin, relation to the project owner, or any detail that can identify the speaker together with other public facts.
- **In the data:** set `reviewer` to an opaque ID (for example `ns-1`). Keep the map from ID to person outside the repository.
- **In git:** the project owner commits the speaker's answers. The speaker does not commit with a personal Git identity.
- **Licence right:** CC 4.0 section 3(a)(1)(A)(i) and 3(a)(3) let a licensor ask for a pseudonym or for no name. So anonymous credit is compatible with CC BY-SA 4.0. Reusers must keep the credit text above.
- **Permission:** the speaker owns the rights in their word lists and corrections, to the extent that rights exist (a plain word list has little copyright, but its selection can). Get a short written permission to license them under CC BY-SA 4.0. Store it privately, not in git. See Q3.
- **Existing exposure:** item E2 in the seed batch file is public and gives the speaker's district. Alone it is a weak identifier. See Q4.

### 6. Compatibility with the TTS model licence

| Question | Finding |
|---|---|
| Does Apache-2.0 restrict the audio output? | No. Apache-2.0 governs the model ("the Work"). The model card states no output restriction. The audio is probably not a "Derivative Work" of the model. |
| Do the CC BY 4.0 training datasets reach the audio? | Probably not as a legal duty. We credit them anyway in the approved line. This costs nothing and lowers risk. |
| IndicTTS custom licence (IIT Madras) | It asks for a copyright notice. The approved credit line contains it. The question email (bead OtherTongue-nie) is still recommended. It does not block. |
| Can we put the audio under CC BY-SA 4.0? | Yes. Nothing in Apache-2.0 or the credit line conflicts. The audio reads project text that is CC BY-SA 4.0, so ShareAlike applies to the audio as an adaptation of that text. |
| Is there copyright in machine-made audio? | Unclear. In the US, works without human authorship are not protected. In the UK (CDPA section 9(3)) and India, the person who makes the arrangements can be the author. Our CC BY-SA label is safe in both cases. Where no right exists, the label has no effect. |
| Hugging Face gate conditions | The model card does not show the full gate text. The human accepted it on 2026-12-05. **Check** that the gate text adds no limit on outputs or commercial use. Record the result in ADR-0006. |
| Voice identity | Do not present the voices as real people (NOTICE.md). Do not make audio of third-party quotes (section 2). |

**Effect on forks:** a fork can reuse the audio under CC BY-SA 4.0. It must keep the Parler credit line and the ShareAlike terms. A fork that generates new audio with Parler must accept the Hugging Face gate itself.

## Effect on forks

| A fork that… | Must… |
|---|---|
| uses only the code | follow BSD-3-Clause. No content duties. |
| ships our content or audio | keep the CC BY-SA 4.0 notice and the credits (contributors, anonymous speaker, Parler). Share its changes to the content under CC BY-SA 4.0. |
| sells the app | do so freely. CC BY-SA 4.0 allows commercial use. |
| keeps its own added content proprietary | keep that content separate from ours. Content mixed into our entries is an adaptation and must be CC BY-SA 4.0. Code that displays content does not become CC BY-SA. |
| ships the third-party quotes | check its own legal basis. Our licence does not cover them. A commercial fork or a fork in India has more risk. The simple path: drop every `quote` field. |

## Options considered

| Option | Advantages | Disadvantages |
|---|---|---|
| **A. CC BY-SA 4.0 for content, BSD-3 for code (chosen)** | Corpus stays open in forks. Can import Wiktionary. Covers database rights. Well known. Commercial use is allowed. | ShareAlike adds a duty for reusers. Teachers' shared content must use the same licence. Two licences in one repository. |
| B. CC BY 4.0 | Simplest reuse. Compatible into CC BY-SA. | Cannot import Wiktionary or other CC BY-SA data. A company can close a fork of the corpus. |
| C. CC0 1.0 | No duties for reusers. Easiest for other apps and research. | Cannot import CC BY-SA data. Credit to the speaker and to Parler becomes a request, not a duty. |
| D. BSD-3-Clause for everything | One licence. | Written for software. Unclear for text, audio and database rights. Weak attribution rules for data. |
| E. ODbL for the database, CC BY-SA for text and audio | Precise for databases (OpenStreetMap model). | Two data licences. Hard to say which part is "database" and which is "content". Not compatible with Wiktionary imports. |
| F. CC BY-NC-SA 4.0 | Stops commercial reuse. | Not open source in the usual sense. Blocks commercial forks. Conflicts with the plan's open-source goal. |

## Consequences

- **Good:**
  - Reusers and forks know their rights and duties for code, content, audio and quotes.
  - The corpus-collector has clear limits. A validator can check most of them.
  - Project sentences instead of quotes lower the copyright risk and the personal-data risk.
  - The speaker's wish to stay anonymous is respected and is compatible with the licence.
- **Bad:**
  - The collector must write its own examples. This is more work than copying.
  - ShareAlike can stop some reusers who want to mix the corpus with closed content.
  - The repository has two licences. Contributors must know which one applies.
  - Quotes stay a legal risk in India even with these limits.
- **Follow-up (create after the human accepts):**
  - Add `content/LICENSE`, `content/NOTICE.md`, a README licence section and a content clause in `CONTRIBUTING.md`.
  - Add a quote-length and banned-field check to the content-schema validator (bead OtherTongue-i3w.7 or a child).
  - Update `.claude/agents/corpus-collector.md` to cite this ADR and use the limits above.
  - Get the native speaker's written permission (private record).
  - Put the Parler gate-text check into ADR-0006 (bead OtherTongue-i3w.5).
  - Teacher content licence for Phase 5 (private and shared lessons).

## Risks for the human

| # | Risk | Law or licence | Level | Smallest fix |
|---|---|---|---|---|
| R1 | Film and song quotes are not clearly legal in India for a public app. | Copyright Act 1957 s. 52 | High | Write project sentences. Keep quotes rare and under the limits. **Lawyer** before G6. |
| R2 | A song-line quote draws a takedown from a music label. | Copyright law, all countries | Medium | 6-word limit, 1 per song, no audio. Takedown process (R8). |
| R3 | A quote or citation identifies a private social media user. | GDPR, UK GDPR, CCPA/CPRA, DPDP Act | Medium | No quotes and no URLs for private individuals (section 4). |
| R4 | The speaker's identity becomes public through credits, git or region data. | Privacy (speaker's own wish); GDPR if in scope | Medium | Opaque reviewer ID; owner commits; no region in credits. |
| R5 | No written permission from the speaker to license the seed lists. | Copyright (selection of a list) | Low | Short written permission, stored privately. |
| R6 | The Parler gate text limits outputs or commercial use. | Hugging Face gate terms | Low | Read and record the gate text in ADR-0006. |
| R7 | IndicTTS licence needs more than the notice. | IIT Madras custom licence | Low | Send the question email (bead OtherTongue-nie). |
| R8 | No takedown process exists yet for a rights holder. | DMCA 512 (US), IT Rules 2021 (India), EU DSA | Medium | Add a contact address and a 7-day removal rule to `SECURITY.md` or a new `docs/legal/takedown.md` before the first public content pack. |
| R9 | AI-written example sentences may have no copyright. Our licence then has no effect on them. | US Copyright Office guidance | Low | Accept. The licence label is harmless. Human edits add authorship. |
| R10 | A future maintainer encrypts content packs. | CC BY-SA 4.0 s. 2(a)(5)(C) | Low | This ADR forbids it. Signing stays allowed. |

## Open questions for the human

1. **Q1. Licence choice.** Accept CC BY-SA 4.0 (option A)? Or choose CC BY 4.0 (B) for simpler reuse, or CC0 (C)? The choice of B or C means that we cannot import Wiktionary data.
2. **Q2. Verbatim quotes at all?** Option 1 (recommended): allow quotes within the limits of section 2. Option 2 (safest): store no verbatim quotes. Keep only citations as evidence, and ship project sentences only. Option 2 removes R1 and R2 almost fully.
3. **Q3. Speaker permission.** Will you ask the speaker for a short written permission to license their contributions under the content licence? Where will you store it?
4. **Q4. Region detail.** The seed batch file shows the speaker's district (item E2). Keep it (it helps region labels), or replace it with a broader region such as "coastal Andhra"?
5. **Q5. Quote limits.** Are the numbers in section 2 (12 words, 6 words for songs, per-work caps) acceptable? Lower numbers mean less risk and less real-world flavour.
6. **Q6. Lawyer.** Will you get a lawyer's review (India and your home country) of section 2 and R1 before Gate G6? An earlier review is better if the corpus grows with many film quotes.
7. **Q7. Copyright holder name.** The code LICENSE names the project owner. Use "Other Tongue contributors" for content, or the owner's name?

## Revisit when

- A lawyer gives advice that changes the quote limits or the licence.
- The project wants to import data under a licence that CC BY-SA 4.0 cannot accept.
- Phase 5 starts and teachers can share lessons.
- A rights holder sends a takedown request.
- A court or a law changes the status of machine-generated audio or text.
