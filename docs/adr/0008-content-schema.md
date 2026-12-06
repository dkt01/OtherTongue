# ADR-0008: Content schema for lexemes, kin terms, sources and verification

- **Status:** Proposed
- **Date:** 2026-12-06
- **Deciders:** Project owner (human approver); architect-backend. Reviewers: architect-frontend, linguist, skeptic.
- **Bead:** OtherTongue-i3w.7 (proposal). The human approves in OtherTongue-i3w.8.

## Context

Gate G1 needs an approved content schema. The schema is the contract between the people and agents who write content, the validator, the content-pack build and the app. It is hard to change after the first content pack ships, because events refer to content by item ID ([ADR-0002](0002-offline-storage-and-sync.md), content packs, rule 15).

These inputs set the forces:

1. [docs/plan.md](../plan.md) section 2 lists the lexeme fields and the three verification states.
2. [docs/specs/kinship.md](../specs/kinship.md) defines the kin path notation and the storage fields that Phase 4 needs (section 6). It leaves the final field names to this ADR. Question B2-01 (the age reference of `e` and `y` in spouse paths) is still open with the native speaker.
3. [docs/specs/romanization.md](../specs/romanization.md) defines `romanization_iso15919` and `romanization_casual[]`. Section 5 rule 2 says that a seed spelling that the speaker marked wrong is for search only. It must not be in the quiz accept set.
4. [docs/specs/keyboard.md](../specs/keyboard.md) section 6 defines the Telugu text rules (6.1), `compareAnswer` and `accepted_spellings[]` (6.3, rule 3) and the romanized path (6.4).
5. [ADR-0007](0007-content-licence-and-source-use.md) section 3 gives the minimum citation fields. It forbids verbatim quotes. Section 5 says that `reviewer` holds an opaque ID such as `ns-1`, and that region labels stay at state or zone level.
6. Factory hard rule 7: only a native speaker's answer makes content `native-verified`.
7. Many agents write content in parallel worktrees. Merge conflicts in content files cost review time.
8. The project runs on one NAS. Content is data in git, reviewed like code ([ADR-0001](0001-technology-stack.md)). No database is the source of truth for content.
9. More languages come later (plan section 4, Phase 7). Each content record needs a language.

## Decision

Store content as **one JSON file for each item**, in **one folder for each language** under `content/`. Validate it with a **TypeScript validator that uses JSON Schema (Ajv)** and shares the Telugu text code with the app. Store verification **inside each item**, with **evidence that points to a review batch and an item in that batch**.

The sections below give the details. Section 13 has full examples.

| # | Decision | Section |
|---|---|---|
| D1 | One JSON file for each item. Folder for each language and record type. The validator skips `content/plans/`, `content/fixtures/`, `content/review/`, `content/seed/` and `content/schema/`. | 1 |
| D2 | Item IDs match `^[a-z0-9-]{1,64}$`, start with the language code, are unique in the whole repository and never change. The file name is the ID. | 2 |
| D3 | Lexeme fields, with three spelling lists: `romanization_casual[]` (quiz and search), `search_spellings[]` (search only) and `accepted_spellings[]` (extra Telugu spellings for `compareAnswer`). | 3, 4 |
| D4 | Example sentences are their own records. Lexemes refer to them by ID. | 5 |
| D5 | Kin rules are their own records. They use the path notation of the kinship spec. The field names are `paths`, `speaker`, `rel_age_to_speaker`, `terms`, `candidates`, `basis`. | 6 |
| D6 | Source records hold the work. Citations in an item hold the source ID and a locator. | 7 |
| D7 | Verification is an object: `state`, `reviewer`, `evidence[]`. `native-verified` needs evidence from a review batch that covers every required aspect, and no open questions. | 8 |
| D8 | `reviewer` holds a role ID from `content/reviewers.json`, for example `ns-1`. Never a name. | 9 |
| D9 | Telugu text is NFC and has no invisible format characters. | 10 |
| D10 | One integer schema version for all content. A breaking change bumps it and comes with a forward and a backward migration script. | 11 |
| D11 | Validator: TypeScript and Ajv in the npm workspace `packages/content-tools`. Command `npm run content:validate`. CI job `content`, named **Content (schema, validate)**. | 12 |

## 1. Files and folders

```
content/
  schema/v1/              JSON Schema files (code, BSD-3-Clause). Not validated as content.
  reviewers.json          Role IDs (section 9)
  tags.json               Tag list (section 3)
  te/                     One folder for each language. The name is the language code.
    language.json         Language record
    lexemes/<id>.json     Lexeme records
    examples/<id>.json    Example sentence records
    kin/<id>.json         Kin rule records
    sources/<id>.json     Source records
  fixtures/               Skipped. Test fixtures with their own format (for example kinship-terms.json).
  plans/                  Skipped. Planning lists (for example core-entry-list.md).
  review/                 Not validated as records. The validator reads batch files only to check evidence (section 8).
  seed/                   Skipped. Raw input as received.
```

Rules:

1. **Format.** JSON, UTF-8 without a byte order mark, LF line ends. Prettier formats the files (it already runs on JSON in pre-commit).
2. **One item in one file.** The file name is `<id>.json`. The folder must match the record `type`.
3. **Literal Telugu.** Write Telugu characters as they are. Do not write `\u0C..` escapes. Diffs then stay readable for the reviewer. The validator checks the raw bytes for escapes of code points above U+007F.
4. **Language folders.** A folder directly under `content/` whose name matches `^[a-z]{2,3}$` and that has a `language.json` is a language folder. The name is the BCP 47 language subtag (`te`).
5. **Skip list.** The validator skips `plans/`, `fixtures/`, `review/`, `seed/` and `schema/`. Any other folder under `content/` that is not a language folder is an error. This catches a typo such as `content/tel/`.
6. **Language field.** Every record has `language`. It must equal the folder name. This gives every record that holds language content a language ID, as the back end rules require.
7. **Language record.** `content/<lang>/language.json` has `schema_version`, `type` (`language`), `id` (the language code, with no prefix), `name_en` (`Telugu`), `script_code` (ISO 15924, `Telu`) and `canonical_romanization` (`iso15919`).
8. **Tag list.** `content/tags.json` has `schema_version` and `tags[]`. Each tag has `id` (`^[a-z0-9-]{1,32}$`) and `label_en`. Tags are the same for all languages.

## 2. Common fields and the item ID rule

Every record has these fields.

| Field | Type | Rule |
|---|---|---|
| `schema_version` | integer | The current content schema version (section 11). Now `1`. |
| `type` | string | `lexeme`, `example`, `kin-rule`, `source` or `language`. |
| `id` | string | The item ID. Rules below. |
| `language` | string | The language code, for example `te`. |
| `revision` | integer | Starts at `1`. Add 1 for each change to the content (section 8, change rule). Not in `source` and `language` records. |

**Item ID rule.**

1. An ID matches `^[a-z0-9-]{1,64}$` (ADR-0002, rule 15). This also applies to form IDs in `forms[]`.
2. An ID starts with the language code and a hyphen (`te-`). Events refer to an item by ID only, without a language. The prefix makes IDs unique across languages with no central list.
3. An ID is unique in the whole repository, across all languages and all record types, including form IDs.
4. Type prefixes: kin rules start with `te-kin-`, examples with `te-ex-`, sources with `te-src-`. A lexeme ID must not start with one of these prefixes.
5. An ID never changes. If the spelling of a word changes (for example the seed typo కోడుకు to కొడుకు), the ID stays. The ID is a label, not data. Do not read meaning from it.
6. Convention (not checked): make a lexeme ID from the language code and the preferred casual form, in ASCII (`te-koduku`). For two words with the same spelling, add a short English word (`te-palu-milk`, `te-pallu-teeth`). Make a form ID from the lexeme ID and the form kind (`te-kannu-plural`).
7. To retire an item after a content pack has shipped it, keep the file. Set `superseded_by` to the ID of the item that replaces it. The pack build bead adds a list of shipped IDs. After that, the validator reports an error if a shipped ID has no file. Before the first pack ships, an item can be deleted.

## 3. Lexeme fields

| Field | Type | Required | Rule |
|---|---|---|---|
| `script` | string | yes | The word in the native script of the language (Telugu for `te`). NFC (section 10). The name comes from plan section 2. It holds the text, not the name of a writing system. |
| `romanization_iso15919` | string | yes | The canonical ISO 15919 form (romanization spec section 2). Bead i3w.14 checks it against `script`. |
| `romanization_casual` | string[] | yes, 1 or more | The casual spellings that count as correct in quizzes and that search finds. The first item is the preferred display form. Lower-case ASCII letters, space, hyphen and apostrophe only. Romanization spec section 5 gives the content rules. |
| `search_spellings` | string[] | no | Spellings that search finds but quizzes do not accept. Latin or Telugu. Use it for a seed spelling that the speaker marked wrong (for example `carman`, `eedhu`, `gorllu`, or the seed script కోడుకు). |
| `accepted_spellings` | string[] | no | Other Telugu-script spellings of the same form that `compareAnswer` accepts as `variant` (keyboard spec 6.3, rule 3). Example: అంటే and అన్టే. |
| `gloss_en` | string[] | yes, 1 or more | English meanings. The first is the main gloss. For a kin term, give a short gloss. The kin rules hold the exact paths. |
| `part_of_speech` | enum | yes | `noun`, `pronoun`, `verb`, `adjective`, `adverb`, `numeral`, `postposition`, `conjunction`, `interjection`, `particle`, `phrase`. |
| `forms` | object[] | no | Other forms of the word (section 4). |
| `register` | enum | yes | `colloquial`, `neutral`, `formal`, `old-fashioned`, `vulgar`. `vulgar` comes from ADR-0007 section 4, item 9. |
| `region_notes` | string or null | no | Where the word is used. State or zone level only: Telangana, coastal Andhra, Rayalaseema (ADR-0007 section 5). Never a district. |
| `examples` | string[] | no | IDs of `example` records, in display order. |
| `synonyms` | string[] | no | IDs of other lexemes with the same meaning. Each link must exist in both lexemes. |
| `audio` | string[] | no | Keys of the audio manifest from bead i3w.1. This ADR does not define audio storage or the key format. The validator checks that each key is in the manifest when the manifest exists. |
| `tags` | string[] | no | Topic tags from `content/tags.json` (for example `family`, `body`, `numbers`, `verbs`). The validator counts entries by tag for the G1 report. |
| `sources` | object[] | yes for `agent-checked` and `native-verified` | Citations (section 7). |
| `questions` | string[] | no | IDs of open questions for the native speaker or the human (for example `B2-01`, `R7`). Pattern `^[A-Za-z0-9-]{1,32}$`. |
| `note` | string | no | A note for authors and reviewers. No personal data. The content pack does not ship it. |
| `superseded_by` | string | no | Section 2, rule 7. |
| `verification` | object | yes | Section 8. |
| `revision` | integer | yes | Section 2. |

**Two words or one word with two forms.** Bead i3w.15 asks how to link two words in one seed row (for example అన్న and అన్నయ్య, భర్త and మొగుడు).

- If both are full words in common use, make two lexemes and link them with `synonyms`. This applies to అన్న / అన్నయ్య, తాత / తాతయ్య and భర్త / మొగుడు. The kinship fixture also has a term for each of them.
- If one exists only as a form of the other (a plural, an oblique form, a call form, a conjugation), put it in `forms[]`.

**Why three spelling lists.** Keyboard spec 6.4 rule 4 compares a romanized answer with every `romanization_casual[]` value. Romanization spec section 5 rule 2 says a wrong seed spelling must stay searchable but must not be accepted. One list cannot do both. A flag on each list item can, but then every reader of the list must check the flag. A separate `search_spellings[]` list keeps 6.4 rule 4 true as written. `accepted_spellings[]` is for Telugu script only. It is the list that 6.3 rule 3 calls "a future `accepted_spellings[]`".

**Forms and `compareAnswer`.** Keyboard spec 6.3 rule 3 says accepted forms come from `forms[]` and `accepted_spellings[]`. This ADR uses only `accepted_spellings[]` for that. Each form in `forms[]` is its own quiz target with its own ID. Reason: batch 1 (B1 to B6) shows that the singular and the plural are different answers (కన్ను eye, కళ్ళు eyes). If a quiz asks for "eye", కళ్ళు must not count. Follow-up: change keyboard spec 6.3 rule 3 after the human accepts this ADR.

## 4. Forms

Each item in `forms[]` has these fields.

| Field | Type | Required | Rule |
|---|---|---|---|
| `id` | string | yes | Item ID rule (section 2). Events can refer to a form. |
| `kind` | enum | yes | `plural`, `oblique`, `vocative`, `short`, `colloquial`, `conjugated`, `infinitive`, `imperative`, `verbal-noun`, `participle`. |
| `features` | object | no | Grammar features. Keys: `person` (`1`, `2`, `3`), `number` (`sg`, `pl`), `gender` (`m`, `non-m`, `f`, `n`), `tense` (`past`, `non-past`, `future`), `polarity` (`pos`, `neg`), `politeness` (`plain`, `polite`), `case` (`nom`, `obl`, `dat`, `acc`, `voc`). The linguist can add a value. An added value is an additive change (section 11). |
| `script` | string | yes | NFC. |
| `romanization_iso15919` | string | yes | |
| `romanization_casual` | string[] | yes, 1 or more | |
| `search_spellings` | string[] | no | |
| `accepted_spellings` | string[] | no | |
| `register` | enum | no | Leave it out if it is the same as the lexeme. An old-fashioned form uses `old-fashioned` (romanization spec section 5, rule 4). |
| `region_notes` | string | no | Same rule as the lexeme. |
| `audio` | string[] | no | |
| `note` | string | no | |

A form has no own `verification`. The lexeme verification covers the forms through the `forms` aspect (section 8).

## 5. Example sentence records

An example is a record with `type` `example`, in `content/<lang>/examples/`. It has its own ID, so audio, quizzes and events can refer to it. A lexeme lists the examples that show it in `examples[]`. The example does not link back. The validator builds the reverse index.

| Field | Type | Required | Rule |
|---|---|---|---|
| `script` | string | yes | The sentence. NFC. |
| `romanization_iso15919` | string | yes | |
| `romanization_casual` | string[] | yes, 1 or more | |
| `translation_en` | string | yes | A natural English translation. |
| `literal_en` | string | no | A word-by-word gloss. |
| `register` | enum | yes | Same values as the lexeme. |
| `region_notes`, `audio`, `tags`, `sources`, `questions`, `note`, `superseded_by`, `verification`, `revision` | | | Same rules as the lexeme. |

The project writes every example sentence (ADR-0007, decision 2). No record type has a `quote` field. The validator rejects a `quote` key anywhere with a message that names ADR-0007.

## 6. Kin rule records

A kin rule is a record with `type` `kin-rule`, in `content/<lang>/kin/`. One rule is one row of the kinship spec tables: a path list, conditions and an ordered term list.

| Field | Type | Required | Rule |
|---|---|---|---|
| `paths` | string[] | yes, 1 or more | Paths in the grammar of kinship spec section 2.2. The validator parses each path and applies the rules of section 2.3. |
| `speaker` | enum | yes | `male`, `female`, `any`. A path whose first step is `W` needs `male`. A path whose first step is `H` needs `female`. |
| `rel_age_to_speaker` | enum | yes | `older`, `younger`, `any`. The age of the last person on the path compared with the ego (kinship spec section 3). |
| `terms` | string[] | yes | Lexeme IDs, in the order of the speaker's everyday preference (kinship spec 4.4). Empty only if `basis` is `open`. |
| `candidates` | string[] | no | Lexeme IDs that the seed suggests but no answer confirms. Only if `basis` is `open`. |
| `basis` | enum | yes | `native-answer`, `seed`, `agent-inferred`, `open`. The kinship fixture value `batch1` maps to `native-answer`, so the value works for every batch. |
| `sources`, `questions`, `note`, `superseded_by`, `verification`, `revision` | | | Same rules as the lexeme. A rule with basis `agent-inferred` or `open` must have one or more `questions`. |

Validator rules for kin rules:

1. Every path parses. A path has no `e` or `y` prefix on `S` or `D`. A path is not `M.S` or `F.D`.
2. The path is valid for the `speaker` value (rule above).
3. `terms` and `candidates` refer to lexemes of the same language.
4. Two rules with the same path, `speaker` and `rel_age_to_speaker` are an error. Use one rule with more terms.
5. The rules do not hold the fixture rows that the resolver derives (cousins, in-laws). Bead i3w.18 writes the base terms and rules. The fixture stays the independent check (kinship spec section 6).

**Recommendation for `rel_age_to_speaker` and B2-01.** B2-01 is still open with the speaker. This ADR recommends:

1. Keep the field name `rel_age_to_speaker` and the meaning in kinship spec section 3: the last person on the path compared with the ego.
2. Freeze the notation meaning of `e` and `y`: always compared with the **previous person on the path**, also after `W` and `H`. This is a rule of the notation, not a claim about Telugu. It is the working choice in kinship spec section 2.1.
3. Keep the claim about Telugu in the data, and keep it open. Each of the 8 spouse's-sibling rules (`W.eB`, `W.yB`, `W.eZ`, `W.yZ`, `H.eB`, `H.yB`, `H.eZ`, `H.yZ`) lists `B2-01` in `questions`. A rule with an open question cannot be `native-verified` (section 8). So no spouse's-sibling rule becomes verified before the speaker answers.
4. Every possible answer fits the schema with no schema change:
   - The age is compared with the spouse: keep `W.eB` and the other 7 paths as they are.
   - The age is compared with the ego: rewrite each rule to the path without a prefix and set `rel_age_to_speaker` (for example `W.B` with `older`). Bead i3w.22 makes this data change.
   - The term depends on both ages: use a prefixed path and `rel_age_to_speaker` together (for example `W.eB` with `younger`).

Reason: the validator and the resolver need one fixed meaning to parse paths now (beads i3w.11, i3w.18, i3w.19). A special case for spouse paths makes the grammar depend on the step before. It also gives the data two ways to write one fact. The kinship spec recommends that this ADR does not freeze the meaning of `e` and `y` in spouse paths. This recommendation freezes only the notation. The meaning for Telugu stays open, blocked by `questions`. The human decides (question H1).

## 7. Source records and citations

A source record (`type` `source`, in `content/<lang>/sources/`) describes one work. A citation inside an item points to a source and gives the place in that work.

**Source record fields.** These are the ADR-0007 section 3 fields. ADR-0007 calls the first field `type`. Every record already uses `type` for the record type, so the source field is `source_type`.

| Field | Type | Required | Rule |
|---|---|---|---|
| `source_type` | enum | yes | `film`, `series`, `song`, `news`, `social`, `forum`, `book`, `dictionary`, `website`, `dataset`, `native-speaker`, `project`. |
| `title` | string | yes | ADR-0007 section 3. For a post: platform and a short description. |
| `url` | string or null | yes | `https` only. Null for a film without a legal online copy, a book, a post by a private individual, and a `native-speaker` source. For Wiktionary, the exact revision (`oldid`), so each Wiktionary page revision is its own source record. |
| `accessed` | date | yes | ISO 8601 (`2026-12-05`). For a `native-speaker` source, the date the list arrived. |
| `published` | string | no | `YYYY`, `YYYY-MM` or `YYYY-MM-DD`. |
| `author` | string | no | Studio, publisher, outlet or organization. Never a private individual. Never set for `native-speaker` or `social`. |
| `locator` | string | no | A place that is the same for every citation of this source. |
| `licence` | string | no | SPDX ID or `public-domain` or `all-rights-reserved`. |
| `note` | string | no | No personal data. |

`id`, `language` and `schema_version` follow section 2. A source has no `revision` and no `verification`: it is a reference, not taught content.

**Citation fields** (items of `sources[]` in a lexeme, example or kin rule):

| Field | Type | Required | Rule |
|---|---|---|---|
| `source` | string | yes | The ID of a source record of the same language. |
| `locator` | string | no | The place for this item: a timestamp, a page, a row (`Body Parts.md, row Eye`). |
| `note` | string | no | For example `seed spelling: Kallu`. No personal data. |

Validator rules: no `quote` key anywhere; `author` is absent for `native-speaker` and `social`; `url` is null for `native-speaker`; the URL host is not on a deny list of known pirate and private-message hosts (the list lives in the validator; ADR-0007 section 4 gives the categories).

**Seed lists and review batches.** Each seed file in `content/seed/raw/` gets one source record with `source_type` `native-speaker` (for example `te-src-seed-body-parts`). A review batch is not a source record. It is evidence for verification (section 8).

## 8. Verification

`verification` is an object in every lexeme, example and kin rule.

| Field | Type | Rule |
|---|---|---|
| `state` | enum | `draft`, `agent-checked`, `native-verified`. |
| `reviewer` | string or null | A role ID from `content/reviewers.json` (section 9). Null for `draft`. |
| `evidence` | object[] | Native speaker answers. Each item: `batch` (the file name of a batch in `content/review/` without `.md`), `item` (the row ID in the batch, for example `D8`) and `covers` (the aspects that the answer confirms). Evidence can exist in any state. |

Plan section 2 lists `verification` and `reviewer` as two fields. This ADR puts `reviewer` inside `verification`, so the state, the person who set it and the proof stay together.

**Aspects.** An answer often confirms one part of an item. Batch 1 item A1 confirms the spelling of కొడుకు. It does not confirm the casual romanizations. The `covers` values are:

| Aspect | Covers |
|---|---|
| `script` | `script`, `accepted_spellings`, and which spellings are wrong |
| `meaning` | `gloss_en`, `part_of_speech` |
| `forms` | `forms[]` |
| `register` | `register`, `region_notes` |
| `romanization` | `romanization_casual` |
| `text` | an example's `script`, `translation_en`, `literal_en` |
| `kin` | a kin rule's `paths`, `speaker`, `rel_age_to_speaker`, `terms` and their order |

`romanization_iso15919` needs no answer. The validator makes it from `script` by rule (bead i3w.14).

**Who sets each state.**

| State | Who sets it | Conditions the validator checks |
|---|---|---|
| `draft` | Any author: corpus-collector, linguist, a seed conversion bead, a human. New items start here. | Schema only. `reviewer` is null. |
| `agent-checked` | The linguist agent, after its checklist. A human maintainer can also set it. | `reviewer` is a role of kind `agent` or `maintainer`. A lexeme has one or more `sources`. A kin rule has `sources`, or basis `agent-inferred` with `questions`. |
| `native-verified` | An agent or a human **writes** the state only to record an answer that the native speaker gave in a review batch (factory hard rule 7). The answer is the authority, not the writer. The human merges the PR. | All of the rules below. |

**Rules for `native-verified`.**

1. `reviewer` is a role of kind `native-speaker` for the record's language.
2. `evidence` has one or more items. Each `batch` file exists in `content/review/`. The batch file has a table row whose first cell is the `item` ID and whose last cell (the answer) is not empty. Batch files must keep this layout. Bead i3w.20 and later batch beads follow it.
3. The union of `covers` over all evidence contains every required aspect:
   - lexeme: `script`, `meaning`, `register` and `romanization`, and `forms` if `forms[]` is not empty;
   - example: `text`;
   - kin rule: `kin`.
4. `questions` is empty.
5. A lexeme has one or more `sources`.
6. A seed list is not evidence. The speaker wrote the seed lists, but they had errors (plan section 2). Only a review batch answer counts.

Effect: most seed lexemes stay `agent-checked` until batch 3 (bead i3w.25) confirms forms, registers and casual romanizations. This is intended. G1 needs the seed corpus `native-verified`, so batch 3 must ask about every seed lexeme.

**Change rule.** CI compares each changed file with the merge base (`--base origin/main`). A local run without a base skips these checks and prints a notice.

1. A **content change** is a difference in the parsed JSON outside `revision` and `verification`. A format-only change is not a content change.
2. A content change needs `revision` = base `revision` + 1.
3. If the base state is `native-verified` and the file has a content change, the head must do one of these: add an evidence item that is not in the base, or set the state to `agent-checked` or `draft`. This stops a silent edit of verified content.
4. A record with `superseded_by` keeps its last state.

**What ships** (for the content pack bead): `native-verified` items go into built-in lessons. `agent-checked` items can go into the dictionary with an "unverified" badge (plan section 3.4). `draft` items never ship. The pack does not ship `note` or `questions`.

## 9. Reviewer role IDs

`content/reviewers.json` lists every role ID:

```json
{
  "schema_version": 1,
  "reviewers": [
    { "id": "ns-1", "kind": "native-speaker", "languages": ["te"] },
    { "id": "linguist", "kind": "agent", "languages": ["te"] },
    { "id": "maintainer-1", "kind": "maintainer", "languages": ["te"] }
  ]
}
```

1. A role ID matches `^[a-z][a-z0-9]*(-[a-z0-9]+)*$`.
2. A role ID is never a name, initials, a username or an email. The map from `ns-1` to the person stays outside the repository (ADR-0007 section 5, Q3).
3. The bead text gives `native-1` as an example. ADR-0007 is accepted and uses `ns-1`. This ADR uses `ns-1`.
4. Only the human adds or changes an entry of kind `native-speaker`. The validator cannot check who made a change. The human checks it at merge.
5. A role ID never changes and is never reused for another person.

## 10. Telugu text rules

These rules apply to every Telugu-script string: `script`, `accepted_spellings`, Telugu items in `search_spellings`, and the same fields in forms and examples. They follow keyboard spec section 6.1.

1. The string is NFC.
2. It has none of U+200B, U+FEFF, U+200E, U+200F, U+00AD. This is an error.
3. It has no U+200C (ZWNJ) or U+200D (ZWJ). This is a warning, not an error (keyboard spec 6.1 step 2 removes them in the compare).
4. It has no space at the start or the end and no run of two or more spaces.
5. A lexeme or form `script` has Telugu block characters (U+0C00 to U+0C7F) and spaces only. An example `script` and a `phrase` lexeme can also have `.`, `,`, `?` and `!`.
6. Romanization strings are NFC. `romanization_casual` and Latin `search_spellings` use lower-case ASCII letters, space, hyphen and apostrophe only. Two casual spellings of one item must not be equal after `normalizeLatin` (keyboard spec 6.4).
7. If a casual spelling of one lexeme equals a casual spelling of another lexeme after `normalizeLatin`, the validator gives a warning (romanization spec section 5, rule 3). It is not an error until the human decides the quiz pool (bead mny).

## 11. Schema version and schema changes

1. One integer version applies to all content: `schema_version`. Now `1`. The JSON Schema files are in `content/schema/v<N>/`.
2. All files in the repository have the same version. The validator rejects a mixed set.
3. **Additive change** (a new optional field, a new enum value that old readers can ignore): no version bump. Update the schema files, this ADR's successor or an amendment note, and the validator in one PR.
4. **Breaking change** (a removed or renamed field, a changed meaning, a new required field): bump the version. The PR has:
   - a forward migration script and a backward migration script in `packages/content-tools/migrations/` (for example `0001-to-0002.ts` and `0002-to-0001.ts`);
   - a test that runs forward then backward on all content and gets the same files;
   - the changed files, made by the script in the same PR;
   - a new ADR that supersedes the changed part of this one.
5. The content pack manifest field `schemaVersion` (ADR-0002) is the content schema version. The app refuses a pack version that it cannot read.
6. Content lives in git. A migration is a normal PR, and git keeps the old files. No backup step is needed beyond git. When the API stores content in PostgreSQL later, that database migration needs its own runbook step.

## 12. The validator

**Tool.** TypeScript on Node, in a new npm workspace `packages/content-tools`. Ajv validates the JSON Schema (draft 2020-12) files. TypeScript code runs the checks that JSON Schema cannot express. The validator imports `normalizeTelugu` and `normalizeLatin` from the planned `@othertongue/lang-te/text` package (keyboard spec section 6).

**Reason.** The validator and the app must agree on Telugu text. One implementation of the normalization and transliteration rules, used in both places, removes the risk that two codebases disagree. The repository already runs Node in CI and pre-commit. JSON Schema files also give editor checks while an author writes JSON.

**Command.** `npm run content:validate`. Option `--base <ref>` turns on the change rule (section 8). Each error gives the file, the item ID, the field and the problem. At the end, the validator prints the count of items by state, by type and by tag. The G1 report uses this output (bead i3w.12).

**CI job.** Job ID `content`, name **Content (schema, validate)**, in `.github/workflows/ci.yml`. It runs `npm ci` and `npm run content:validate -- --base origin/main`. It needs `fetch-depth: 0` for the base. Bead i3w.13 adds the job and a pre-commit hook `content-validate` for files under `content/`. That bead also updates `docs/building.md`.

**Checks.**

| # | Check | Bead |
|---|---|---|
| 1 | JSON Schema for each record type. Unknown fields are errors (`additionalProperties: false`). | i3w.11 |
| 2 | Folder layout and skip list (section 1). File name equals ID. Folder matches type. `language` equals folder. | i3w.11 |
| 3 | ID pattern, language prefix, type prefix, unique across the repository (forms included). | i3w.12 |
| 4 | References resolve to the right type and language: `examples`, `synonyms` (both ways), `terms`, `candidates`, `sources[].source`, `tags`, `reviewer`, `superseded_by`. | i3w.12 |
| 5 | Telugu and romanization text rules (section 10). | i3w.12 |
| 6 | Kin path grammar, speaker rule and kin rule rules (section 6). | i3w.12 |
| 7 | Verification rules and evidence in batch files (section 8). | i3w.12 |
| 8 | No `quote` key anywhere. Source field rules (section 7). | i3w.12 |
| 9 | Change rule against the merge base (section 8). | i3w.12 or a child bead |
| 10 | ISO 15919 form equals the transliteration of `script`. | i3w.14 |
| 11 | Raw files have no `\u` escapes above U+007F (section 1). | i3w.11 |
| 12 | All files have the same `schema_version` (section 11). | i3w.11 |

## 13. Full examples

These examples show the format. They are not content. Their verification states are what the data supports today. No example is `native-verified`. The verb and its forms are agent knowledge with no source check.

### 13.1 Noun: కన్ను (eye), with the seed plural

The seed list gives కళ్ళు for "Eye". Batch 1 item B1 confirms that కళ్ళు is "eyes" and కన్ను is "eye". B1 does not confirm the register or the casual romanizations, so the state stays `agent-checked`.

`content/te/lexemes/te-kannu.json`:

```json
{
  "schema_version": 1,
  "type": "lexeme",
  "id": "te-kannu",
  "language": "te",
  "script": "కన్ను",
  "romanization_iso15919": "kannu",
  "romanization_casual": ["kannu", "kanu"],
  "search_spellings": [],
  "accepted_spellings": [],
  "gloss_en": ["eye"],
  "part_of_speech": "noun",
  "forms": [
    {
      "id": "te-kannu-plural",
      "kind": "plural",
      "features": { "number": "pl" },
      "script": "కళ్ళు",
      "romanization_iso15919": "kaḷḷu",
      "romanization_casual": ["kallu"],
      "search_spellings": [],
      "accepted_spellings": []
    }
  ],
  "register": "neutral",
  "region_notes": null,
  "examples": [],
  "synonyms": [],
  "audio": [],
  "tags": ["body"],
  "sources": [
    {
      "source": "te-src-seed-body-parts",
      "locator": "Body Parts.md, row Eye",
      "note": "The seed gives the plural కళ్ళు for Eye. Seed spelling: Kallu."
    }
  ],
  "questions": [],
  "verification": {
    "state": "agent-checked",
    "reviewer": "linguist",
    "evidence": [
      {
        "batch": "2026-12-05-seed-batch",
        "item": "B1",
        "covers": ["script", "meaning", "forms"]
      }
    ]
  },
  "revision": 1
}
```

Note: `kalu` is not in the casual list of the plural. It is also a spelling of కాలు (leg). Romanization spec section 5, rule 3 forbids it.

### 13.2 Verb: తిను (to eat)

The core entry list has తిను as VRB-05. No batch has asked about it. The state is `draft`.

`content/te/lexemes/te-tinu.json`:

```json
{
  "schema_version": 1,
  "type": "lexeme",
  "id": "te-tinu",
  "language": "te",
  "script": "తిను",
  "romanization_iso15919": "tinu",
  "romanization_casual": ["tinu", "thinu"],
  "search_spellings": [],
  "accepted_spellings": [],
  "gloss_en": ["to eat", "eat"],
  "part_of_speech": "verb",
  "forms": [
    {
      "id": "te-tinu-past-1sg",
      "kind": "conjugated",
      "features": { "person": "1", "number": "sg", "tense": "past", "polarity": "pos" },
      "script": "తిన్నాను",
      "romanization_iso15919": "tinnānu",
      "romanization_casual": ["tinnanu", "thinnanu"]
    },
    {
      "id": "te-tinu-nonpast-1sg",
      "kind": "conjugated",
      "features": { "person": "1", "number": "sg", "tense": "non-past", "polarity": "pos" },
      "script": "తింటాను",
      "romanization_iso15919": "tiṁṭānu",
      "romanization_casual": ["tintanu", "thintanu"]
    },
    {
      "id": "te-tinu-verbal-noun",
      "kind": "verbal-noun",
      "script": "తినడం",
      "romanization_iso15919": "tinaḍaṁ",
      "romanization_casual": ["tinadam", "thinadam"]
    }
  ],
  "register": "neutral",
  "region_notes": null,
  "examples": ["te-ex-nenu-annam-tinnanu"],
  "synonyms": [],
  "audio": [],
  "tags": ["verbs", "food"],
  "sources": [],
  "questions": [],
  "note": "Forms are agent knowledge. The collector bead adds sources.",
  "verification": { "state": "draft", "reviewer": null, "evidence": [] },
  "revision": 1
}
```

`content/te/examples/te-ex-nenu-annam-tinnanu.json`:

```json
{
  "schema_version": 1,
  "type": "example",
  "id": "te-ex-nenu-annam-tinnanu",
  "language": "te",
  "script": "నేను అన్నం తిన్నాను.",
  "romanization_iso15919": "nēnu annaṁ tinnānu.",
  "romanization_casual": ["nenu annam tinnanu"],
  "translation_en": "I ate rice.",
  "literal_en": "I rice ate.",
  "register": "neutral",
  "audio": [],
  "tags": ["food"],
  "sources": [],
  "questions": [],
  "verification": { "state": "draft", "reviewer": null, "evidence": [] },
  "revision": 1
}
```

### 13.3 Kin rule: బావ for a man's wife's older brother

Batch 1 item D8 confirms the term. B2-01 is open, so the state cannot be `native-verified`. The lexeme `te-bava` is not shown.

`content/te/kin/te-kin-bava-w-eb.json`:

```json
{
  "schema_version": 1,
  "type": "kin-rule",
  "id": "te-kin-bava-w-eb",
  "language": "te",
  "paths": ["W.eB"],
  "speaker": "male",
  "rel_age_to_speaker": "any",
  "terms": ["te-bava"],
  "candidates": [],
  "basis": "native-answer",
  "sources": [{ "source": "te-src-seed-relationships", "locator": "Relationships.md, row Bava" }],
  "questions": ["B2-01"],
  "note": "Speaker: always the wife's older brother for a man (D8). Older than the wife or older than the man is open (B2-01).",
  "verification": {
    "state": "agent-checked",
    "reviewer": "linguist",
    "evidence": [{ "batch": "2026-12-05-seed-batch", "item": "D8", "covers": ["kin"] }]
  },
  "revision": 1
}
```

### 13.4 Source record: a seed list

`content/te/sources/te-src-seed-body-parts.json`:

```json
{
  "schema_version": 1,
  "type": "source",
  "id": "te-src-seed-body-parts",
  "language": "te",
  "source_type": "native-speaker",
  "title": "Seed word list: Body Parts, from the native speaker ns-1",
  "url": null,
  "accessed": "2026-12-05",
  "locator": "content/seed/raw/Body Parts.md",
  "note": "Raw list as received. Not covered by the repository licence until the speaker gives written permission (ADR-0007, Q3)."
}
```

### 13.5 The shape of a `native-verified` block

This block shows the shape only. The second batch name is a placeholder. Do not copy it into `content/`.

```json
{
  "verification": {
    "state": "native-verified",
    "reviewer": "ns-1",
    "evidence": [
      { "batch": "2026-12-05-seed-batch", "item": "A1", "covers": ["script", "meaning"] },
      { "batch": "<batch-3-file>", "item": "<row>", "covers": ["register", "romanization", "forms"] }
    ]
  }
}
```

## Options considered

**File format and granularity**

| Option | Advantages | Disadvantages |
|---|---|---|
| **A. JSON, one file for each item (chosen)** | No merge conflicts between parallel agent PRs. Small diffs. Git history for each item. Prettier and JSON Schema already work. The kinship fixture is JSON. Same format as content packs. | Many small files (about 1 000 at G1 with forms and examples in their own files). No comments: authors use `note`. Cross-file references need the validator to resolve them. |
| B. YAML, one file for each item | Comments. Less punctuation, easier for a human to write. | Implicit typing (`no`, `on`, `1e3` change type). Two YAML parsers can disagree. A second format next to packs. Indentation errors in long Telugu lines are hard to see. |
| C. JSON, one file for each topic (an array) | Fewer files. A topic reads as one list. | Parallel collector beads edit the same file and conflict. A large diff hides one changed entry. |
| D. A database (SQLite or PostgreSQL) as source of truth, with an export | Real foreign keys. Queries. | Content is no longer reviewed like code in PRs. Agents need a database in each worktree. Against ADR-0001 (content as data in git). |

**Validator**

| Option | Advantages | Disadvantages |
|---|---|---|
| **A. TypeScript on Node with Ajv (chosen)** | Shares `normalizeTelugu`, `normalizeLatin` and the transliteration with the app, so they cannot disagree. Node is already in CI and pre-commit. Fast to change for agents that write content. | Adds Ajv as a dependency. The Rust API does not reuse the checks. If the API later reads raw content, it needs its own types. |
| B. Rust binary with serde and the `jsonschema` crate | Types can be shared with the API. Strong typing. | A second Telugu normalizer in Rust that must match the TypeScript one byte for byte. Slower compile in pre-commit. The API reads content packs, not raw content, so the shared types give little. |
| C. Python with `jsonschema` | Short scripts. | A third language and toolchain in CI and on every dev machine. A third normalizer. |

**Where verification lives**

| Option | Advantages | Disadvantages |
|---|---|---|
| **A. An object in each item, with evidence and aspects (chosen)** | The state and its proof are in the item. The validator checks the proof. Partial answers are recorded without a false `native-verified`. | More fields. Authors must choose `covers` values. Seed items stay `agent-checked` until batch 3. |
| B. Flat `verification` and `reviewer` fields as in plan section 2 | Simple. Matches the plan words. | No link from a verified item to the answer. Hard rule 7 cannot be checked. A partial answer marks the whole item verified. |
| C. A ledger in each review batch (a JSON list of item IDs and states) | One place for each batch. | Two sources of truth for the state. The app and the pack build must join two files. An item can change after the ledger and still look verified. |

**Search-only and accepted spellings**

| Option | Advantages | Disadvantages |
|---|---|---|
| **A. Three lists: `romanization_casual`, `search_spellings`, `accepted_spellings` (chosen)** | Each list has one use. Keyboard spec 6.4 rule 4 stays true as written. | Three lists to explain. An author can put a form in the wrong list. The validator catches duplicates, not intent. |
| B. Objects in `romanization_casual` with a `search_only` flag | One list. | Every reader must check the flag. A reader that forgets it accepts a wrong spelling in a quiz. |

**Spouse-path ages (B2-01)**

| Option | Advantages | Disadvantages |
|---|---|---|
| **A. One notation meaning (previous person). Facts stay open through `questions` (chosen)** | One grammar rule. Every answer fits with a data change only. The validator and resolver can start now. | If the answer is "compared with the ego", bead i3w.22 rewrites 8 rules. |
| B. A special meaning for `e` and `y` after `W` and `H` | The data does not change if the answer is "compared with the ego". | The grammar depends on the step before. Two ways to write one fact. The rule is a guess until B2-01. |
| C. Leave the meaning undefined until B2-01 | No guess. | The validator and resolver cannot treat prefixes in spouse paths. Beads i3w.18 and i3w.19 wait for the speaker. |

## Consequences

- **Good:**
  - Builders can write the schema files and the validator from this ADR (beads i3w.11, i3w.12, i3w.13, i3w.14).
  - A `native-verified` item always points to a recorded answer. The validator checks hard rule 7 as far as a tool can.
  - A verified item cannot change silently. The change rule forces new evidence or a lower state.
  - Parallel content PRs do not conflict. Each item is one file.
  - A new language is a new folder and a language module. IDs stay unique.
- **Bad:**
  - Most seed lexemes stay `agent-checked` until batch 3. G1 needs batch 3 to cover every seed lexeme.
  - Many small files. A reader needs the validator summary to see the whole corpus.
  - The `covers` choice is a judgment call. The linguist makes it. The human checks it in the PR.
  - The validator depends on `@othertongue/lang-te/text`, which does not exist yet. Bead i3w.12 must build the normalizer first or with it.
- **Follow-up:**
  - Keyboard spec 6.3 rule 3: accepted forms come from `accepted_spellings[]` only (section 3). Change after acceptance.
  - Plan section 2: add `search_spellings`, `accepted_spellings`, `questions`; note that `reviewer` is inside `verification`. Change after acceptance.
  - Kinship spec section 5 and 6: the fixture value `batch1` maps to `native-answer`; final field names are in this ADR.
  - Beads i3w.4 and i3w.23 say to write "Krishna District, Andhra Pradesh" as region. ADR-0007 section 5 forbids district-level labels on entries that `ns-1` reviewed. Use "coastal Andhra" (question H4).
  - The content pack bead adds the list of shipped IDs (section 2, rule 7) and the pack format.
  - Bead mny decides the quiz pool and design B. The `questions` field in this ADR answers part of mny.

## Questions for the human

| # | Question | Recommendation |
|---|---|---|
| H1 | B2-01 is open. Freeze `e` and `y` as "compared with the previous person on the path" for all paths, and keep the Telugu fact open through `questions: ["B2-01"]` (section 6)? | Yes. Every answer then fits with a data change only. |
| H2 | Aspect coverage (section 8): a lexeme is `native-verified` only when answers cover spelling, meaning, register, casual romanization and forms. Accept that seed items stay `agent-checked` until batch 3? | Yes. Correctness comes first. The alternative (one answer verifies the whole item) marks unchecked forms as verified. |
| H3 | Add `questions` to the content model (bead mny asks this too)? | Yes. It blocks `native-verified` while a question is open. |
| H4 | Region labels: beads i3w.4 and i3w.23 say "Krishna District". ADR-0007 section 5 says state or zone level only. Use "coastal Andhra"? | Yes, follow the accepted ADR-0007. |
| H5 | Respect forms (మామగారు, the గారు suffix from C6) are not a register value. Add a `politeness` field now, or wait until the linguist meets more cases? | Wait. Use `forms[]` with `features.politeness` and `note` until then. Adding a field later is an additive change. |

## Revisit when

- The native speaker answers B2-01 in a way that the three cases in section 6 do not cover.
- A second language needs a canonical romanization that is not ISO 15919, or a script field that is not one string.
- The speaker reviews in the app (ADR-0007 Q8). Then evidence needs a second kind next to review batch files.
- The corpus grows past about 20 000 files, or validation takes more than 30 seconds in pre-commit.
- The API needs to read raw content instead of content packs.
