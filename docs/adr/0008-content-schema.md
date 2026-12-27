# ADR-0008: Content schema for lexemes, kin terms, sources and verification

- **Status:** Accepted (2026-12-06). The human approved this ADR in chat with the answers to H1 to H17 recorded in the last column of "Questions for the human". Two answers change the text: H4 and H15.
- **Date:** 2026-12-06
- **Deciders:** Project owner (human approver); architect-backend. Reviewers: architect-frontend, linguist, skeptic.
- **Bead:** OtherTongue-i3w.7 (proposal). The human approves in OtherTongue-i3w.8.

## Context

Gate G1 needs an approved content schema. The schema is the contract between these parties: the people and agents who write content, the validator, the content-pack build and the app. It is hard to change after the first content pack ships. Events refer to content by item ID ([ADR-0002](0002-offline-storage-and-sync.md), content packs, rule 15).

These inputs give the requirements and the limits:

1. [docs/plan.md](../plan.md) section 2 lists the lexeme fields and the three verification states.
2. [docs/specs/kinship.md](../specs/kinship.md) defines the kin path notation and the storage fields that Phase 4 needs (section 6). It leaves the final field names to this ADR. Question B2-01 is still open with the native speaker. B2-01 asks what `e` and `y` compare in spouse paths.
3. [docs/specs/romanization.md](../specs/romanization.md) defines `romanization_iso15919` and `romanization_casual[]`. Section 5 rule 2 says this: a seed spelling that the speaker marked wrong is for search only. It must not be in the quiz accept set.
4. [docs/specs/keyboard.md](../specs/keyboard.md) section 6 defines the Telugu text rules (6.1), `compareAnswer` and `accepted_spellings[]` (6.3, rule 3) and the romanized path (6.4).
5. [ADR-0007](0007-content-licence-and-source-use.md) section 3 gives the minimum citation fields. ADR-0007 forbids verbatim quotes. Its section 5 says that `reviewer` holds an opaque ID such as `ns-1`. It also says that region labels come from cited sources, never from what `ns-1` speaks.
6. Factory hard rule 7: Telugu content is not correct until a native speaker verifies it. Agents do not mark content `native-verified`.
7. Many agents write content in parallel worktrees. Merge conflicts in content files cost review time.
8. The project runs on one NAS. Content is data in git. People review it like code ([ADR-0001](0001-technology-stack.md)). No database is the source of truth for content.
9. More languages come later (plan section 4, Phase 7). The back end design rule 4 in `.claude/agents/architect-backend.md` says: every table that holds language content has a language ID.
10. Two proposed ADRs need fields from this ADR. ADR-0006 (PR #38) needs a synthesis-text hint field. ADR-0009 (PR #41) needs the place of `audio[]`, the text fields that have audio, and a validator skip for `content/audio/`. This ADR defines these fields (section 6). Section 6 also lists the changes that PR #41 needs.

## Decision

Store content as **one JSON file for each item**, in **one folder for each language** under `content/`. Validate it with a **TypeScript validator that uses JSON Schema (Ajv)**. The validator uses the same Telugu text code as the app. Store verification **inside each item**. A verification has **evidence that points to a review batch and to an item in that batch**, with the **aspects** and **targets** that the answer confirms.

Sections 1 to 15 below are the details of this decision. Section 15 has full examples.

| # | Decision | Section |
|---|---|---|
| D1 | One JSON file for each item. One folder for each language and record type. The validator skips six named folders (section 1). | 1 |
| D2 | Item IDs match `^[a-z0-9-]{1,64}$`. They start with the language code. They are unique in the whole repository. They never change. The file name is the ID. | 2 |
| D3 | Lexeme fields, with three spelling lists: `romanization_casual[]` (quiz, search and display: the first item is the main form that learners see), `search_spellings[]` (search only) and `accepted_spellings[]` (extra Telugu spellings for `compareAnswer`). ISO 15919 stays the stored canonical form. | 3, 4 |
| D4 | Example sentences are their own records. Lexemes refer to them by ID. | 5 |
| D5 | Audio fields: `audio[]` and `tts_text` on each lexeme, form and example. `content/audio/` belongs to ADR-0009. | 6 |
| D6 | Kin rules are their own records. Every rule is stored, also cousins and in-laws (model a, question H6). | 7 |
| D7 | Source records hold the work. Citations in an item hold the source ID and a locator. | 8 |
| D8 | Region claims use controlled `regions[]` values and need a citation that is not the native speaker. | 9 |
| D9 | Verification is an object with `state`, `reviewer`, `promoted_by`, `evidence[]` and `reopened[]`. `native-verified` needs evidence that covers every required aspect and target, and no open questions. | 10 |
| D10 | `reviewer` and `promoted_by` hold role IDs from `content/reviewers.json`, for example `ns-1`. Never a name. | 11 |
| D11 | Telugu text is NFC and has no invisible format characters. | 12 |
| D12 | One integer source schema version for all content files. A breaking change bumps it and comes with migration scripts. The pack format has its own version. | 13 |
| D13 | Validator: TypeScript and Ajv in the npm workspace `packages/content-tools`. Command `npm run content:validate`. CI job `content`, named **Content (schema, validate)**. | 14 |

## 1. Files and folders

```
content/
  schema/v1/              JSON Schema files (code, BSD-3-Clause). Not validated as content.
  reviewers.json          Role IDs (section 11)
  tags.json               Tag list (section 3)
  shipped-ids.json        IDs that a content pack shipped. Append-only (section 2, rule 9). The pack build bead adds it.
  te/                     One folder for each language. The name is the language code.
    language.json         Language record
    lexemes/<id>.json     Lexeme records
    examples/<id>.json    Example sentence records
    kin/<id>.json         Kin rule records
    sources/<id>.json     Source records
  audio/                  Owned by ADR-0009 (manifest, recipes). Skipped by the schema checks of this ADR.
  fixtures/               Skipped. Test fixtures with their own format (for example kinship-terms.json).
  plans/                  Skipped. Planning lists (for example core-entry-list.md).
  review/                 Not validated as records. The validator reads batch files to check evidence (section 10).
  seed/                   Skipped. Raw input as received.
```

Rules:

1. **Format.** Use JSON, UTF-8 without a byte order mark, and LF line ends. Prettier formats the files. Prettier already runs on JSON in pre-commit.
2. **One item in one file.** The file name is `<id>.json`. The folder must match the record `type`. Exception: the language record is always `content/<lang>/language.json`.
3. **Literal Telugu.** Write Telugu characters as they are. Do not write `\u0C..` escapes. Then diffs stay readable for the reviewer. The validator checks the raw bytes for escapes of code points above U+007F.
4. **Language folders.** A language folder is a folder directly under `content/` that has a `language.json`. Its name must match `^[a-z]{2,3}$`. The name is the ISO 639 language code (`te`). The app UI uses the BCP 47 tag that `language.json` gives.
5. **Skip list.** The schema checks skip `audio/`, `fixtures/`, `plans/`, `review/`, `seed/` and `schema/`. The validator runs the ADR-0009 audio checks on `audio/` (section 14). Any other folder under `content/` that is not a language folder is an error. This catches a typo such as `content/tel/`.
6. **Language field.** Every record has `language`. It must equal the folder name. So every record that holds language content has a language ID (back end design rule 4).
7. **Language record.** `content/<lang>/language.json` has these fields: `schema_version`, `type` (`language`), `id` (the language code), `language` (equal to the folder name), `bcp47` (`te-IN`), `name_en` (`Telugu`), `script_code` (ISO 15924, `Telu`) and `canonical_romanization` (`iso15919`). The language record ID has no prefix. It is the only exception to the prefix rule and to the file name rule in section 2.
8. **Tag list.** `content/tags.json` has `schema_version` and `tags[]`. Each tag has `id` and `label_en`. A tag ID matches `^[a-z0-9-]{1,32}$`. Tags are the same for all languages.

## 2. Common fields and the item ID rule

Every record has these fields.

| Field | Type | Rule |
|---|---|---|
| `schema_version` | integer | The current source schema version (section 13). Now `1`. |
| `type` | string | One of `lexeme`, `example`, `kin-rule`, `source`, `language`. |
| `id` | string | The item ID. The rules are below. |
| `language` | string | The language code, for example `te`. |
| `revision` | integer | A new file starts at `1`. Add 1 in a PR that makes a content change (section 10, change rule). `source` and `language` records have no `revision`. |

**Item ID rule.**

1. An ID matches `^[a-z0-9-]{1,64}$` (ADR-0002, rule 15). This rule also applies to form IDs in `forms[]`.
2. An ID starts with the language code and a hyphen (`te-`). Events refer to an item by ID only, with no language. The prefix makes IDs unique across languages with no central list.
3. An ID is unique in the whole repository. This applies across all languages and all record types. Form IDs are included.
4. Type prefixes:
   - A kin rule ID starts with `te-kin-`.
   - An example ID starts with `te-ex-`.
   - A source ID starts with `te-src-`.
   - A lexeme ID must not start with one of these three prefixes.
   - A form ID starts with the ID of its lexeme and a hyphen (`te-kannu-plural`).
5. An ID never changes. The spelling of a word can change, for example from the seed typo కోడుకు to కొడుకు. The ID stays the same. The ID is a label, not data. Do not read meaning from it.
6. Convention (the validator does not check it): make a lexeme ID from the language code and the preferred casual form, in ASCII (`te-koduku`). Two words can have the same spelling. Then add a short English word (`te-palu-milk`, `te-pallu-teeth`).

**Retired items.**

1. Before the first content pack ships, a person can delete an item.
2. After an item ships, keep its file. Set `superseded_by` to the ID of the item that replaces it. Lexemes, forms, examples and kin rules can have `superseded_by`.
3. The target of `superseded_by` has the same language. These targets are allowed:
   - a lexeme, example or kin rule points to a record of the same type.
   - a form points to a form of the same lexeme, to a form of another lexeme, or to a lexeme.
   - a lexeme points to a lexeme or to a form (for example, a word that turned out to be a form of another word).
4. The target does not have `superseded_by` itself. So chains and cycles are not possible. The target is in a state that ships (`agent-checked` or `native-verified`). Otherwise the pack build cannot ship the alias.
5. When a lexeme gets `superseded_by`, every shipped form of that lexeme also gets its own `superseded_by`.
6. A superseded record or form is frozen. Only its `superseded_by` value can change. A superseded form is not a quiz target, and coverage (section 10) does not require it.
7. No reference points to a superseded item. Examples: `examples`, `synonyms`, `terms`, `candidates`. The validator reports such a reference as an error.
8. The pack ships a superseded item or form as an alias stub: `{ "id", "superseded_by" }`. The app then maps old events to the new item.
9. The pack build bead adds the committed file `content/shipped-ids.json`. Each entry has an ID (record or form) and `first_pack` (the pack ID and version that shipped it first). The file is append-only: the validator compares it with the base and rejects a removed or changed entry. The validator also reports an error if a shipped ID has no record or form. The pack build fails unless `content/shipped-ids.json` at the build commit already lists every ID that the pack ships.

## 3. Lexeme fields

| Field | Type | Required | Rule |
|---|---|---|---|
| `script` | string | yes | The word in the native script of the language (Telugu for `te`), as NFC text (section 12). Plan section 2 gives the field this name. The value is the word itself. It is not the name of a writing system. |
| `romanization_iso15919` | string | yes | The standard ISO 15919 form (romanization spec section 2). The validator makes the ISO form from `script` by rule. It reports an error if the two are different (bead i3w.14). It is the stored canonical form. The app does not show it to learners as the main form (see "Which spelling the learner sees" below). |
| `romanization_casual` | string[] | yes, 1 or more | The casual spellings that quizzes accept and that search finds. **The first item is the main display form.** Use lower-case ASCII letters, space, hyphen and apostrophe only. Romanization spec section 5 gives the content rules. |
| `search_spellings` | string[] | no | Spellings that search finds but quizzes do not accept. Latin or Telugu. Use this list for a seed spelling that the speaker marked wrong. Examples: `carman`, `eedhu`, `gorllu`, and the seed script కోడుకు. |
| `accepted_spellings` | string[] | no | Other Telugu-script spellings of the same word. `compareAnswer` accepts them as `variant` (keyboard spec 6.3, rule 3). Example: అంటే and అన్టే. |
| `gloss_en` | string[] | yes, 1 or more | English meanings. The first is the main gloss. For a kin term, give a short gloss. The kin rules hold the exact paths. |
| `part_of_speech` | enum | yes | `noun`, `pronoun`, `verb`, `adjective`, `adverb`, `numeral`, `postposition`, `conjunction`, `interjection`, `particle`, `phrase`. |
| `forms` | object[] | no | Other forms of the word (section 4). |
| `register` | enum | yes | `colloquial`, `neutral`, `formal`, `literary`, `old-fashioned`, `slang`, `vulgar`. `vulgar` comes from ADR-0007 section 4, item 9. |
| `regions` | enum[] | no | Section 9. Values: `telangana`, `coastal-andhra`, `rayalaseema`. An empty list means "no region claim". |
| `region_notes` | string or null | no | Section 9. |
| `examples` | string[] | no | IDs of `example` records, in display order. |
| `synonyms` | string[] | no | IDs of other lexemes with the same meaning. Each link must exist in both lexemes. |
| `audio` | string[] | no | Audio keys for `script` (section 6). |
| `tts_text` | string or null | no | Synthesis-text hint for `script` (section 6). |
| `tags` | string[] | no | Topic tags from `content/tags.json`, for example `family`, `body`, `numbers`, `verbs`. The validator counts entries by tag for the G1 report. |
| `sources` | object[] | yes for `agent-checked`, unless the item has native-speaker `evidence`. Optional for `native-verified`: list third-party sources only (H15). | Citations (section 8). |
| `questions` | string[] | no | IDs of open questions (format below). |
| `note` | string | no | A note for authors and reviewers. Do not put personal data in it. The content pack does not ship it. |
| `superseded_by` | string | no | Section 2. |
| `verification` | object | yes | Section 10. |
| `revision` | integer | yes | Section 2. |

**Question IDs.** The syntax tells the three kinds apart. The validator matches the whole ID. Any other ID is an error.

- **Batch question ID:** `^B[0-9]+-[0-9]{2,3}[a-z]?$`, for example `B2-01` or `B2-01b`. The number after `B` is the batch number (batch file rule 1). An ID with no letter names a **group**: every row whose ID is that ID, or that ID plus one letter. So `B2-01` names the rows `B2-01a` to `B2-01i`. An ID with a letter names that one row. Once a batch file with that number exists, the ID must name one or more rows in it. Until then, the ID must appear in a planned-question table that the validator knows (now: kinship spec section 9). The validator then gives a warning. Only evidence from the batch rows can close it (change rule 9). Change rule 10 allows a replacement.
- **Spec question ID:** `^spec-(rom|kin|kbd)-[A-Za-z0-9-]{1,16}$`, for example `spec-rom-R7`. `rom` is the romanization spec, `kin` the kinship spec, `kbd` the keyboard spec. The part after the prefix must appear in that document, and it must not match the batch question ID pattern. The validator cannot see if it is answered. The report lists each removal for the human.
- **Pending ID:** `^pending-[a-z0-9-]{1,48}$`, for example `pending-kandlu`, for a question that is not in a batch yet. The next batch bead moves it into a batch and changes the ID. The report lists each removal.

**Two words, or one word with two forms.** Bead i3w.15 asks how to link two words in one seed row. Examples: అన్న and అన్నయ్య, భర్త and మొగుడు.

- Both can be full words in common use. Then make two lexemes. Link them with `synonyms`. This rule applies to అన్న / అన్నయ్య, తాత / తాతయ్య and భర్త / మొగుడు. The kinship fixture also has a term for each of them.
- One can exist only as a form of the other: a plural, an oblique form, a call form or a verb form. Then put it in `forms[]`.

**Which spelling the learner sees (human decision of 2026-12-06, bead mny, design A).** A quiz accepts the listed spellings only. There is no rule-based matcher. The schema stores the display choice in the list order, with no new field:

1. The first item of `romanization_casual[]` is the **main display form**. It is the casual spelling that native speakers type in messages. The app shows it to learners, for the lexeme and for each form and example.
2. The app does not show `romanization_iso15919` to learners as the main form, because the bars over long vowels are not common in messages. ISO 15919 stays the stored canonical form, for the validator, for search and for the audit trail. The app can show it in an optional detail view.
3. If a learner types a valid listed spelling that is not the first item, the answer is correct. The app then shows the other listed forms (human decision, same date). This is app behavior. It needs no field.
4. The validator already gives this rule its guard: every item of `romanization_casual[]` is lower-case ASCII (section 12, rule 6), so the main form never has a diacritic. The validator cannot know which item is best. The author picks it. The native speaker confirms the list and its order through aspect `romanization` (section 10), so a change of the first item is a content change. Batch 3 asks which spelling is the main one (bead aev).
5. Checked, no conflict: the lexeme ID convention (section 2, item ID rule 6) uses the preferred casual form, which is the first item. The romanization spec section 5 rule 1 says the same. Its table in section 1 says the ISO form is "used for display". Bead aev changes that sentence.
6. No new question for the human, because no choice remains for the schema.

**Why three spelling lists.** Keyboard spec 6.4 rule 4 compares a romanized answer with every `romanization_casual[]` value. Romanization spec section 5 rule 2 says this: a wrong seed spelling stays searchable, but quizzes do not accept it. One list cannot do both. A flag on each list item can do both, but then every reader of the list must check the flag. A separate `search_spellings[]` list keeps 6.4 rule 4 true as written. `accepted_spellings[]` is for Telugu script only. Keyboard spec 6.3 rule 3 calls it "a future `accepted_spellings[]`".

**Forms and `compareAnswer`.** Keyboard spec 6.3 rule 3 says that accepted forms come from `forms[]` and `accepted_spellings[]`. This ADR uses `accepted_spellings[]` for that. Each form in `forms[]` is its own quiz target with its own ID. Reason: batch 1 (B1 to B6) shows that the singular and the plural are different answers. Example: కన్ను is "eye" and కళ్ళు is "eyes". If a quiz asks for "eye", కళ్ళు must not count. Question H8 asks if forms of kind `short` and `colloquial` also count for the headword.

## 4. Forms

Each item in `forms[]` has these fields.

| Field | Type | Required | Rule |
|---|---|---|---|
| `id` | string | yes | Item ID rule (section 2). Events can refer to a form. |
| `kind` | enum | yes | See the kind table below. |
| `features` | object | no | Grammar features. See the feature table below. |
| `script` | string | yes | NFC. |
| `romanization_iso15919` | string | yes | Same rule as the lexeme. |
| `romanization_casual` | string[] | yes, 1 or more | Same rule as the lexeme. |
| `search_spellings` | string[] | no | Same rule as the lexeme. |
| `accepted_spellings` | string[] | no | Same rule as the lexeme. |
| `gloss_en` | string[] | no | An English gloss of this form, for example `eyes`. Quizzes use it when they ask for the form. |
| `register` | enum | no | Leave it out if the register is the same as the lexeme. An old-fashioned form uses `old-fashioned` (romanization spec section 5, rule 4). |
| `regions` | enum[] | no | Same rule as the lexeme. |
| `region_notes` | string or null | no | Same rule as the lexeme. |
| `audio` | string[] | no | Audio keys for the form `script` (section 6). |
| `tts_text` | string or null | no | Synthesis-text hint for the form `script` (section 6). |
| `note` | string | no | Same rule as the lexeme. |
| `superseded_by` | string | no | A form or a lexeme that replaces this form (section 2). |

A form has no own `verification`. The lexeme verification covers each form through targets (section 10).

**Form kinds.**

| Kind | Meaning |
|---|---|
| `plural` | Plural of a noun. |
| `oblique` | Oblique stem of a noun, for example కంటి in కంటి డాక్టర్. |
| `case` | A noun with a case suffix. `features.case` gives the case. |
| `vocative` | Call form, for example బావా. |
| `short` | A shorter form of the same word. |
| `colloquial` | A spoken form that differs from the written form. |
| `finite` | A finite verb form with person, number and tense. |
| `negative` | A negative finite verb form only, for example తినను. |
| `imperative` | A command form. A negative command (for example తినకు, తినకండి) is also `imperative`, with `mood` `prohibitive` and `polarity` `neg`. |
| `infinitive` | The infinitive, for example తిన. It is formal or written. Speech uses other forms more. |
| `verbal-noun` | The verbal noun, for example తినడం. |
| `conjunctive-participle` | The form that joins two actions, for example తిని. |
| `relative-participle` | The adjective form of a verb. |
| `conditional` | The "if" form of a verb, for example తింటే. |
| `hortative` | The "let us" form, for example తిందాం. |
| `purposive` | The "in order to" form, for example తినడానికి. |

**Feature keys and values.**

| Key | Values |
|---|---|
| `person` | `1`, `2`, `3` |
| `number` | `sg`, `pl` |
| `gender` | Verbs: `m`, `non-m`. Nouns and pronouns: `m`, `f`, `n`. |
| `humanness` | `human`, `non-human`. Use it on third person plural verb forms: the verb agrees with a human or a non-human subject. |
| `clusivity` | `incl`, `excl` (for example మనం against మేము) |
| `tense` | `past`, `non-past`, `future`. For Telugu, a form such as తింటాను is `non-past` (it means "I eat" or "I will eat"). Telugu data does not use `future`. Other languages can. |
| `aspect` | `progressive`, `perfect`. A verb form with no marked aspect has no `aspect` key. |
| `mood` | `indicative`, `imperative`, `prohibitive` (for example తినకు), `hortative`, `conditional`, `permissive` |
| `polarity` | `pos`, `neg` |
| `politeness` | `plain`: the నువ్వు level. `polite`: the మీరు level, or the imperative with -ండి. `honorific`: a third person singular form with -ారు (`number` `sg`), or a term with గారు. A third person plural form has no `politeness` key. |
| `case` | `nom`, `obl`, `acc`, `dat`, `gen`, `inst`, `loc`, `abl`, `soc`, `voc` |

An imperative form has `person` `2`. The linguist can add a kind, a key or a value. This is an additive change (section 13). The human decides the first list of kinds (question H8).

## 5. Example sentence records

An example is a record with `type` `example`, in `content/<lang>/examples/`. It has its own ID, so audio, quizzes and events can refer to it. A lexeme lists the examples that show it in `examples[]`. The example does not link back. The validator builds the reverse index.

| Field | Type | Required | Rule |
|---|---|---|---|
| `script` | string | yes | The sentence. NFC. |
| `romanization_iso15919` | string | yes | Same rule as the lexeme. |
| `romanization_casual` | string[] | yes, 1 or more | Same rule as the lexeme. |
| `translation_en` | string | yes | A natural English translation. |
| `literal_en` | string | no | A word-by-word gloss. |
| `register` | enum | yes | Same values as the lexeme. |
| `regions`, `region_notes` | enum[], string or null | no | Same rules as the lexeme. |
| `audio`, `tts_text` | string[], string or null | no | Audio for the sentence `script` (section 6). |
| `tags`, `sources`, `questions`, `note`, `superseded_by` | as in the lexeme | no | Same rules as the lexeme. |
| `verification`, `revision` | object, integer | yes | Same rules as the lexeme. |

The project writes every example sentence (ADR-0007, decision 2). No record type has a `quote` field. The validator rejects a `quote` key anywhere. The message names ADR-0007.

## 6. Audio fields (for ADR-0006 and ADR-0009)

ADR-0009 (PR #41) defines the audio key, the manifest in `content/audio/`, clip storage and clip approval. ADR-0006 (PR #38) defines the replacement ladder. This section defines only the fields in content items. Both ADRs depend on these fields.

1. **Text fields with audio.** Three fields can have audio: the lexeme `script`, each form `script`, and the example `script`. The lexeme, each form and each example have their own `audio` and `tts_text` fields.
2. **`audio`.** A list of audio keys for the `script` (and `tts_text`) of the same object. The object gives the field, so the key needs no field name. Now the list has at most one key (`maxItems: 1`). A human recording (ADR-0006 D5, step 5) replaces the key. A later change to allow more keys is an additive change. The key format belongs to ADR-0009. The key tool of ADR-0009 writes the keys.
3. **`tts_text`.** An optional NFC string, or null. It is the synthesis-text hint of ADR-0006 D5, step 4. The model reads it in place of `script`. The display text does not change. It must have the same Telugu letters as `script`, in the same order. Only spaces and the punctuation that section 12, rule 5 allows can be different. The validator checks this. The ADR-0009 recipe field `tts_text` takes its value from this field (X11 in PR #41).
4. **Change rule exemption.** A change to `audio` or `tts_text` is not a content change (section 10). It does not change `revision`. It does not reopen a verified aspect, and it needs no new text evidence. Clip approval follows ADR-0006 and ADR-0009.
5. **Audio checks.** The validator runs the ADR-0009 audio checks ("From content to audio", validator rules) in the same CI job (section 14, check 13).

**Dependencies on ADR-0009 (PR #41).** This ADR replaces the X2 shape `{ field, key }` of ADR-0009 with the list in rule 2. ADR-0009 names its own parts by section title, and this list does too. PR #41 needs these changes:

1. X2: keep it. `audio[]` holds keys only, with `maxItems: 1`. The object that holds `audio` gives the text field.
2. Section 4 "From content to audio", rule 8 "Validator rules", item 2: keep it. It compares the manifest entry with the `script` and the `tts_text` of the same holder (lexeme, form or example).
3. The validator rejects a second key until a later ADR allows it. Keep X2 (`maxItems: 1`) and section 4 rule 1, which say this.
4. The key tool option `--sync` (section 4, rule 2 "Key tool"): keep it. It drops a key whose entry `tts_text` differs from the `tts_text` of the holder. The recipe field is named `tts_text` (X11).
5. Cross-references: reviewer role IDs are in section 11 of this ADR, and the change rule is in section 10.
6. Audio review rows in `content/review/` follow the batch file rules 1 to 5 and 7 in section 10. PR #41 cites these rules. It finds answer cells by header, not by position. A row is frozen once any answer cell is filled. A PR that fills answers fills every answer cell of every open row of the file (batch file rule 7).
7. An audio row binds to its clip by the master SHA-256 and rendition SHA-256 cells (section 3 rule 10 "Audio batch files" and section 4 rule 8, item 15 "Review records match the batch"). ADR-0008 adds no "Audio key" column.
8. Audio batch files have the `**Batch:** A<n>` and `**Reviewer:**` lines and the row IDs `A<n>-<nnn>` (batch file rules 1 and 2). ADR-0009 section 3 rule 10 already uses this form. Keep it. The three lines `**Bars:**`, `**Pair floor:**` and `**Noise:**` are frozen header lines under batch file rule 1 (X13 in PR #41). The repair of a duplicate does not change them.
9. Every cell that the speaker fills in an audio row has a header that contains the whole word "your" (batch file rule 3). ADR-0009 section 3 rule 10 lists the four headers, and they start with "Your", so both wordings hold today. PR #41 should say "contains the whole word your" or cite rule 3, so that one wording is left. It must not add a header that contains "your" in any other column.
10. PR #41 cites batch file rule 4 for the answer test. It does not state the test again, because a copy can drift. Its own value checks (scores 1 to 5, `yes` or `no`, the row `Choices`, the approval bars) stay in PR #41.
11. X4 and section 4 rule 10 "No silent change of verified items" name both `audio` and `tts_text`.
12. The audio checks use the `--base` of section 14, rule 4.
13. X11: keep it. It cites batch file rules 1 to 5 and 7, because rule 7 holds the audio additions.
14. Section 4 rule 8 starts with "in the content CI job of bead OtherTongue-i3w.7". Bead i3w.13 adds that job. Change the bead name.
15. ADR-0009 owns the pair, set, noise and open-row rules (section 4 rule 8, item 19 "Batch files" and item 20 "Batch changes", and section 6 rule 8 "Consistent batch and rows that give a record"). Batch file rule 7 does not repeat them. If they change, rule 7 and these items change with them.
16. **The repair of a duplicate** (batch file rule 5, class 1, and rule 7 for audio). Keep it: ADR-0009 item 20 "Batch changes" and section 3 rule 10 already allow the repair in one file (the `**Batch:**` line, the `Row` cells and the `Repeat of` cells), and keep the other lines and cells frozen. Change one thing: they should point to batch file rule 5 for the limits (the later file, the unused-value test) and not repeat them, so that the two texts cannot differ. Class 2 (one row ID twice in one file) cannot happen in an audio file, so ADR-0009 needs no text for it.
17. **`-` in a `withdraw` or `reject` row.** Keep it. Section 3 rule 10 "Audio batch files" (row states) and section 6 rule 8 accept `-` in the two score cells and in the wrong sound cell of a row whose verdict is `reject` or `withdraw`. Each cell can hold `-` or a value on its own. The row is answered and gives a record. The verdict cell is never `-` in such a row. A `-` of a `reject` row is stored as `null`, and a `withdraw` record stores none.
18. **Row skipped by the repair.** The repair of the open-row conflict (batch file rule 5) fills every answer cell of every open row of one file with `-`. Item 19 "Batch files" must accept this: the rows are skipped and free their masters (row state *Skipped*). No change is needed if it already does.

**Dependencies on ADR-0006 (PR #38).** ADR-0006 D5, step 4 names the synthesis-text field `ttsText`. It becomes `tts_text` (X10 in PR #41). The allowed punctuation is the list in section 12, rule 5. ADR-0006 must cite that rule and must not state its own list.

## 7. Kin rule records

A kin rule is a record with `type` `kin-rule`, in `content/<lang>/kin/`. One rule gives a path list, conditions and an ordered term list.

**Model (question H6).** This ADR recommends model (a): **every rule is an explicit record**. This includes cousins and in-laws. The resolver in kinship spec section 6 matches stored rule paths only. It does not derive new paths. The fixture queries expect stored cousin and in-law paths, for example `M.B.D` and `W.eZ`. Model (b) adds a derivation record type and a resolver step (see "Options considered"). The human decides. Bead i3w.18 has a note about this choice.

| Field | Type | Required | Rule |
|---|---|---|---|
| `paths` | string[] | yes, 1 or more | Paths in the grammar of kinship spec section 2.2. Also required when `basis` is `open`: then the path is known and the term is open. |
| `speaker` | enum | yes | `male`, `female`, `any`. Kin validator rule 3 gives the limits for `W` and `H` steps. |
| `rel_age_to_speaker` | enum | yes | `older`, `younger`, `any`. The age of the last person on the path compared with the ego (kinship spec section 3). |
| `terms` | object[] | yes | One object for each term: `id` (a lexeme ID) and `use` (required: `reference`, `address` or `both`). The order is the speaker's everyday preference (kinship spec 4.4). Empty only if `basis` is `open`. |
| `candidates` | string[] | no | Lexeme IDs that the seed suggests but no answer confirms. Use the key only when `basis` is `open`. For every other `basis`, leave the key out or keep it empty. The validator rejects a list that is not empty when `basis` is not `open`. |
| `basis` | enum | yes | `native-answer`, `seed`, `agent-inferred`, `open`. The kinship fixture value `batch1` maps to `native-answer`. So the value works for every batch. |
| `sources`, `questions`, `note`, `superseded_by` | as in the lexeme | no | Same rules as the lexeme. |
| `verification`, `revision` | object, integer | yes | Same rules as the lexeme. |

Validator rules for kin rules:

1. Every path parses. No path has an `e` or `y` prefix on `S` or `D`. No path is `M.S` or `F.D`.
2. Every path is in normal form. It has none of the reducible patterns of kinship spec section 2.4 (`F.W`, `M.H`, `W.H`, `H.W`).
3. Each `W` step follows a male person. Each `H` step follows a female person (kinship spec section 2.3). The atom before the step gives the sex: `F`, `B`, `S` and `H` are male. `M`, `Z`, `D` and `W` are female. For the first step, `speaker` gives the sex of the ego. Then `speaker` must be `male` before `W` and `female` before `H`, not `any`.
4. A leading prefix and `rel_age_to_speaker` do not contradict. Example: `eB` with `younger` is an error. `eB` with `any` or `older` is correct.
5. `terms[].id` and `candidates` refer to lexemes of the same language.
6. **Address and reference.** Each term has `use`. Use `reference` if people do not call the relative by the term (for example భర్త and మొగుడు, see question B2-11). A call form that differs from the term goes in the lexeme `forms[]` with kind `vocative`. A lexeme that kin rules use can have a `vocative` form only if one of its kin rule terms has `use` `address` or `both`.
7. A kin path target in evidence or `reopened` must be one of the rule's `paths`.
8. **No duplicate meaning.** First, the validator rewrites a leading prefix into the age condition (kinship spec section 3). So `eB` with `any` becomes `B` with `older`. Then two rules must not have the same path with overlapping `speaker` sets and overlapping age sets. Example: `B`/`any`/`older` and `B`/`male`/`older` overlap. Give each speaker gender its own rule instead.
9. `basis` `native-answer` needs one or more evidence items (section 10). `basis` `agent-inferred` or `open` needs one or more `questions`. A rule with `basis` `agent-inferred` has no evidence that covers `kin-path`.

**Fixture join.** The kinship fixture uses term IDs such as `kin.amma`. The lexemes use IDs such as `te-amma`. The resolver test joins them by script: the fixture term `telugu` equals the lexeme `script`. The test does not depend on an ID convention. So two lexemes that kin rules use must not have the same `script` (question H11). Bead i3w.18 writes the rules from the kinship spec tables and the batch answers, not from the fixture.

**`rel_age_to_speaker` and B2-01 (question H1).** B2-01 is still open with the speaker. This ADR fixes the field names. It does not fix what `e` and `y` mean after `W` or `H`. Kinship spec section 2.1 asks for this. The recommendation:

1. Keep the field name `rel_age_to_speaker` and the meaning in kinship spec section 3. It compares the last person on the path with the ego.
2. For a sibling step directly after `W` or `H`, the meaning of `e` and `y` is **provisional**. The data uses the working choice of the kinship spec: the age is compared with the spouse.
3. Each of the 8 spouse's-sibling rules (`W.eB`, `W.yB`, `W.eZ`, `W.yZ`, `H.eB`, `H.yB`, `H.eZ`, `H.yZ`) has `basis` `agent-inferred`. The age reference is an inference for all 8.
4. Each rule lists every open question that applies to it. All 8 have `B2-01`. The fixture and kinship spec section 9 add more: `H.eB` has `B2-03`, `W.yB` has `B2-02`, `H.yZ` and `H.eZ` have `B2-12`.
5. A rule has an evidence item only for a batch row that names its path. The answer covers `kin-term` only, never `kin-path`, because the age reference is open (section 10). Do not claim that one answer covers all 8 rules.
6. The validator gives a warning for each prefix directly after `W` or `H`: "provisional prefix, see B2-01". For a `native-verified` rule, this is an error.
7. A rule with an open question cannot be `native-verified` (section 10). So no spouse's-sibling rule becomes verified before the speaker answers.
8. Every possible answer fits the schema with no schema change:
   - The age is compared with the spouse. Keep the 8 paths. The warning goes away.
   - The age is compared with the ego. Rewrite each rule to the path with no prefix, and set `rel_age_to_speaker`. Example: `W.B` with `older`. Bead i3w.22 makes this data change.
   - The term depends on both ages. Use a prefixed path and `rel_age_to_speaker` together. Example: `W.eB` with `younger`.

The other choice is to store the 8 rules with no prefix and `rel_age_to_speaker` `any`. That choice loses the age difference between బావ and బావమరిది until B2-01 is answered. So this ADR does not recommend it.

## 8. Source records and citations

A source record (`type` `source`, in `content/<lang>/sources/`) describes one work. A citation inside an item points to a source and gives the place in that work.

[Amendment 4](#amendment-4-parent-source-records-and-bylines-additive-bead-othertongue-vjtr4) (section 13) adds the fields `part_of` and `byline`. It also says how a page record takes `author` and `licence` from the record of its site, and which records a citation can name.

**Source record fields.** These are the ADR-0007 section 3 fields. ADR-0007 calls the first field `type`. Every record already uses `type` for the record type. So the source field is `source_type`.

| Field | Type | Required | Rule |
|---|---|---|---|
| `source_type` | enum | yes | `film`, `series`, `song`, `news`, `social`, `forum`, `book`, `dictionary`, `website`, `dataset`, `native-speaker`, `project`. |
| `title` | string | yes | ADR-0007 section 3. For a post, give the platform and a short description. |
| `url` | string or null | yes | `https` only. Null for these sources: a film without a legal online copy, a book, a post by a private individual, a `native-speaker` source. For Wiktionary, give the exact revision (`oldid`). So each Wiktionary page revision is its own source record. |
| `accessed` | date | yes | ISO 8601 (`2026-12-05`). For a `native-speaker` source, give the date the list arrived. |
| `published` | string | no | `YYYY`, `YYYY-MM` or `YYYY-MM-DD`. |
| `author` | string | no | Studio, publisher, outlet or organization. Never a private individual. Never set it for `native-speaker` or `social`. |
| `locator` | string | no | A place that is the same for every citation of this source. |
| `licence` | string | no | An SPDX ID, `public-domain` or `all-rights-reserved`. |
| `note` | string | no | Do not put personal data in it. |

`id`, `language` and `schema_version` follow section 2. A source has no `revision` and no `verification`. It is a reference, not taught content.

**Citation fields.** These are the items of `sources[]` in a lexeme, example or kin rule.

| Field | Type | Required | Rule |
|---|---|---|---|
| `source` | string | yes | The ID of a source record of the same language. |
| `locator` | string | no | The place for this item: a timestamp, a page or a row (`Body Parts.md, row Eye`). |
| `supports` | enum[] | no | The claims that this citation supports. Values: `existence`, `meaning`, `form`, `register`, `region`. Section 9 needs `region`. |
| `note` | string | no | For example `seed spelling: Kallu`. Do not put personal data in it. |

Validator rules for sources:

1. No `quote` key exists anywhere.
2. `author` is absent for `native-speaker` and `social`.
3. `url` is null for `native-speaker`.
4. The URL host is not on the deny list. The list holds known pirate hosts and private-message hosts. It lives in the validator. ADR-0007 section 4 gives the categories.

**Seed lists and review batches.** Each seed file in `content/seed/raw/` gets one source record with `source_type` `native-speaker`, for example `te-src-seed-body-parts`. A review batch is not a source record. It is evidence for verification (section 10).

## 9. Region claims

ADR-0007 section 5 says this: a region label comes from the linguist's cited sources. It never comes from what `ns-1` speaks. A region label is at state or zone level only.

1. `regions[]` holds controlled values only: `telangana`, `coastal-andhra`, `rayalaseema`. So no field can hold a district name. A value means "a source shows the word in use in this region". It does not mean "only in this region".
2. `region_notes` is free text for a detail, for example "rare in Telangana". It must not name a district or a town. The validator rejects the word "district" and the names on a deny list in the validator.
3. If `regions[]` or `region_notes` is not empty, `sources[]` has one or more citations with `supports` that contains `region`. Each such citation points to a source whose `source_type` is not `native-speaker`. A form has no `sources[]`. So a region claim on a form needs a region citation in the `sources[]` of its lexeme.
4. The speaker's home region is not a region claim for an entry. An entry with no cited region source has no region claim.

## 10. Verification

`verification` is an object in every lexeme, example and kin rule.

| Field | Type | Rule |
|---|---|---|
| `state` | enum | `draft`, `agent-checked` or `native-verified`. |
| `reviewer` | string or null | For `agent-checked`: the role that did the check. For `native-verified`: the native speaker role that gave the answers. Null for `draft`. |
| `promoted_by` | string or null | For `native-verified`: the maintainer role that wrote the state (question H7). Null in other states. |
| `evidence` | object[] | Native speaker answers. Evidence can exist in any state. Items are append-only (change rule). |
| `reopened` | object[] | Aspects that changed after an answer confirmed them. Items are append-only (change rule). |

Plan section 2 lists `verification` and `reviewer` as two fields. This ADR puts `reviewer` inside `verification`. Then the state, the person who set it and the proof stay together.

**Design: few machine rules, one report for the human.** The validator checks what a tool can check exactly. It cannot check that an answer is really about a given record and its current text. A long chain of binding rules for that (row-to-revision links, exceptions, correction rules) grew in review and still had gaps. So this ADR keeps a short rule set and adds a **verification report**. The validator prints the report for each PR, and the Review Packet includes it. The human reads it at merge. "Protections that depend on the human merge" (at the end of this section) lists what the human checks.

**Evidence item.**

| Field | Type | Required | Rule |
|---|---|---|---|
| `batch` | string | yes | The file name of a batch in `content/review/`, without `.md`. |
| `item` | string | yes | The row ID in the batch, for example `D8`. |
| `reviewer` | string | yes | The native speaker role that answered. It must equal the `**Reviewer:**` line of the batch file (batch file rule 1). |
| `covers` | enum[] | yes | The aspects that the answer confirms (table below). It can be empty only if the evidence item closes a question (change rule 9). If one row asks two things, the linguist decides in the PR which aspects the answer covers. The human checks it in the report. |
| `targets` | string[] | for per-target aspects | The form IDs, the lexeme ID or the kin paths that the answer confirms. When a PR adds the evidence item, each target must exist and must be valid for one or more aspects in `covers`. |
| `revision` | integer | yes | The record revision when the PR adds the item. It equals the head `revision` of that PR. |

One `batch` and `item` pair appears at most once in the `evidence` of a record. An answer covers what the linguist records when the PR adds it. A later PR cannot cite the same row again at a newer revision.

**Reopened item.** It has `aspect` (an aspect value), `targets` (for per-target aspects) and `revision` (the head revision of the PR that made the change).

**Aspects.** An answer usually confirms one part of an item. Example: batch 1 item A1 confirms the spelling of కొడుకు. It does not confirm the casual romanizations. Each aspect owns a set of fields. A native speaker does not check the fields outside all aspects.

| Aspect | Fields | Per target | Targets |
|---|---|---|---|
| `script` | lexeme `script`, `accepted_spellings` | no | none |
| `meaning` | `gloss_en`, `part_of_speech` | no | none |
| `register` | `register` of the lexeme, its forms, or the example | no | none |
| `romanization` | `romanization_casual` of the lexeme and of each form, with the order (the first item is the main display form) | yes | The lexeme ID and every form ID |
| `forms` | each form: `kind`, `features`, `script`, `accepted_spellings`, `gloss_en` | yes | Every form ID |
| `text` | an example's `script`, `romanization_casual`, `translation_en`, `literal_en` | no | none |
| `kin-term` | a kin rule's `terms`: the IDs and their order | yes | Every path in `paths` |
| `kin-use` | the `use` value of each term (address or reference) | yes | Every path in `paths` |
| `kin-path` | a kin rule's `paths`, `speaker`, `rel_age_to_speaker` (which relative the rule means) | yes | Every path in `paths` |

These fields are outside all aspects:

- `romanization_iso15919` (the validator checks it against `script`).
- `search_spellings` (search help only, never a quiz answer).
- `regions` and `region_notes` (section 9: a cited source that is not the speaker supports them, never a speaker answer).
- `examples`, `synonyms`, `tags`, `sources`, `audio`, `tts_text`, `note`, `questions`, `candidates`, `basis`, `superseded_by`.

A change to these fields needs no new answer. (Closing a question has its own rule below.)

A change to `speaker` or `rel_age_to_speaker` touches `kin-path` for every path. A change to the term IDs or their order touches `kin-term` for every path. A change to a `use` value touches `kin-use` for every path. An added path or form is a new target with no coverage. A removed path or form is no longer a target. Old evidence and reopened items that name it stay, and the validator ignores them. So bead i3w.22 can rewrite `W.eB` to `W.B` with no schema change. The new path then needs a new answer.

**Coverage.** An aspect, or one target of an aspect, is **covered** if both conditions are true:

1. An evidence item has the aspect in `covers`. For a per-target aspect, the item also has the target in `targets`.
2. The `revision` of that evidence item is the same as or higher than the `revision` of every `reopened` item for the same aspect and target.

**Who sets each state.**

| State | Who sets it | Conditions that the validator checks |
|---|---|---|
| `draft` | Any author: the corpus-collector, the linguist, a seed conversion bead or a human. New items start here. | Schema only. `reviewer` is null. |
| `agent-checked` | The linguist agent, after its checklist. A human maintainer can also set it. | `reviewer` is a role of kind `agent` or `maintainer`. A lexeme has one or more `sources`, or `evidence` from a native speaker (a demoted item keeps its evidence). A kin rule has `sources` or such `evidence`, or `basis` `agent-inferred` with `questions`. |
| `native-verified` | Recommendation (question H7): only a human maintainer writes this state, with `npm run content:promote -- <ids>`. Agents record the answer as evidence and leave the state at `agent-checked`. An agent must not run `content:promote` and must not write `native-verified` (factory hard rule 7). A reviewer reports a PR in which an agent does so as a BLOCKER. | The rules below, and change rule 8. |

**Rules for `native-verified`.**

1. `reviewer` is a role of kind `native-speaker` for the record's language.
2. `promoted_by` is a role of kind `maintainer`. The validator cannot check who made a commit. The human checks this at merge.
3. `evidence` has one or more items. Each cited row meets the batch file rules below and is answered.
4. Every required aspect and target is covered:
   - lexeme: `script`, `meaning` and `register`. Also `romanization` for the lexeme ID and every form ID, and `forms` for every form ID. Superseded forms are not required.
   - example: `text` and `register`.
   - kin rule: `kin-term`, `kin-use` and `kin-path` for every path.
5. `questions` is empty.
6. The native speaker is the source of a `native-verified` item. The evidence (rule 3) is the citation, so `sources` can be empty. If a third-party source also supports the item, `sources` lists it (question H15).
7. A kin rule has no provisional prefix (section 7, B2-01 rule 6).
8. A seed list is not evidence. The speaker wrote the seed lists, but they had errors (plan section 2). Only an answer in a review batch counts. The linguist agent also proofreads material from the speaker (seed lists and answers). A possible error is flagged for the speaker: the linguist adds a `questions` entry and a row in the next review batch. The linguist does not change the text by itself.
9. A kin rule: every lexeme in `terms[].id` is itself `native-verified`. So the validator fails a PR that lowers the state of a term lexeme until the PR also lowers the state of each `native-verified` rule that uses it.

Effect: most seed lexemes stay `agent-checked` until batch 3 (bead i3w.25). Batch 3 asks about forms, registers and casual romanizations, with the main spelling of each. Batches 2 and 3 also ask, for each kin term, if people use it to address the relative or only to refer to them (`kin-use`). This effect is intended. G1 needs the seed corpus `native-verified`. So batch 3 must ask about every seed lexeme and every form (question H2).

**Batch file rules.** The batch files in `content/review/` are the only proof behind evidence. Each rule below has its reason after the dash. Every compare in these rules trims each cell and header and collapses runs of spaces to one space first. So a change of formatting alone cannot turn CI red.

1. **Header lines.** Before its first table, each batch file has these lines, each on its own line and once: `**Batch:** <n>` and `**Reviewer:** <role ID>` (for example `**Reviewer:** ns-1`). An audio batch file has three more lines after them: `**Bars:**`, `**Pair floor:**` and `**Noise:**` (ADR-0009 section 3 rule 10 gives their form and values). A text batch number is an integer (`1`, `2`). An audio batch number is `A<n>` (`A1`). Batch numbers are unique across all batch files. A line that is in the base does not change, with one exception: the repair in rule 5 can change the `**Batch:**` line. The three audio lines are frozen header lines. The repair never changes them. A file in the base that lacks a line can get it once. Other header text, such as the `**Date:**` line, is not frozen. — The batch number makes question IDs resolvable, and the reviewer line ties evidence to a speaker role. The two text batches on `main` do not meet this rule yet. Batch 1 has no header lines. Batch 2 has no `**Batch:**` line, and its reviewer is inside the `**Date:**` line. Bead i3w.4 adds `**Batch:** 1` and `**Reviewer:** ns-1` to batch 1. It adds `**Batch:** 2` to batch 2 and moves `**Reviewer:** ns-1` out of the `**Date:**` line to its own line. Bead i3w.4 must merge before bead i3w.13 makes the `content` job required (section 14, rule 7). Each later batch bead writes the lines in its own batch file.
2. **Question rows.** A batch question is a row of a table that has an answer column. The first cell is the row ID. The header row and the separator row (`---`) are not question rows. Row IDs are unique across all batch files. A row ID has one of three forms:
   - Text batch n: `B<n>-<nn>[a-z]?` or `B<n>-<nnn>[a-z]?` (`B2-01`, `B2-01b`, `B3-107`). The number in the ID equals the batch number of its file. The letter lets one question have one row for each case. A question ID (section 3) names a row or a group of rows.
   - Audio batch A<n>: `A<n>-<nnn>` (`A1-001`).
   - Short form: `^[A-Z][0-9]{1,2}[a-z]?$` (`A1`, `D8`, `G1`, `M9b`). Only the rows of batch 1 and batch 2 that are in the base may use it. Both files were written before this ADR and keep their IDs. Their short IDs are unique already. A row that is new in a PR uses the `B<n>-` form, also in batch 1 and batch 2. The validator checks this with the base. Batch 2 has one row with no ID in the table "Note, Your answer" (the text "Other family words" is in the first cell). The one-time edit in rule 5 adds a first column `#` to that table and gives the row the ID `B2-20`.

   A question in a list, not in a table (for example Q-N1 to Q-N6 in batch 1), can never be evidence. A table row whose first cell fits no form for its file is an error. — Unique IDs let a record cite a row with no file name ambiguity. The prefix of a `B<n>-` ID makes a duplicate easy to see.
3. **Answer cells.** An answer cell is a cell in a column whose header contains the whole word "your" (any case). Examples: "Your answer" and "Correct? / Your answer" (batch 1, table D). In an audio row, every cell that the speaker fills (both scores, the wrong sound, the verdict) has such a header. A cell is empty when it holds only spaces. — A header, not a position, finds the cells.
4. **Valid answer.** Trim a cell, make it lower case and remove one trailing `.`. The cell is valid if the result is not empty and is not "not sure", "unknown", "skipped", "?" or "-". A row is **answered** when it has one or more answer cells and every answer cell is valid. Evidence needs an answered row. If the speaker gives no answer for a cell, the human writes `-` in it. If the speaker writes "skipped" (batch 2 asks for this word), the human copies it. So a row with two answer cells and one `-` is not answered, and its valid half cannot back evidence (question H16). Audio rows have one exception (rule 7). — An unsure or skipped answer must not verify anything.
5. **Change rules.** — Each part stops a later edit of the proof.
   - A row that is in the base cannot be removed. Its row ID changes only by the repair or the one-time edit below. A file that is in the base cannot be deleted.
   - A header row of a table that is in the base does not change, except in the one-time edit below. (A renamed header can unfreeze a column.) A table is found by its position among the tables of the file and by its header text. A row that is in the base stays in the same table, under the same header row. So its answer cells stay in the same columns.
   - A new row has empty answer cells. So every question is on `main` before its answer.
   - A PR that fills answer cells of a row fills every answer cell of that row. It changes no cell that is not an answer cell.
   - A row is **open** when all its answer cells are empty in the base. A row with any answer cell filled in the base is **frozen**: no PR changes a cell of it (the repair below changes only the row ID and, in an audio file, the `Repeat of` cells. The one-time edit below adds one cell at the front). A frozen row that is not answered stays as it is. To ask again, add a new row. So no filled input blocks CI for good.
   - **One-time edit of batch 2.** The last table of batch 2 has the header `Note`, `Your answer` and one row. Its first cell is `Other family words`, and it has no ID. The PR of bead i3w.4 adds a first column to this table, once. It is the only such edit. The new header cell is `#`, the separator row gets one more `---` cell, and the new first cell of the row is `B2-20`. The PR changes no other cell. So the old cells keep their text and their order, also if the answer of the speaker is already in the row. The validator accepts this change only when the base table has the header `Note`, `Your answer`, the head table has the header `#`, `Note`, `Your answer`, and the head table without its first column equals the base table. After it the row is a normal row. Bead i3w.4 merges before bead i3w.13 makes the `content` job required (section 14, rule 7). Before the edit the row fails rule 2, so the job cannot be required without it. If bead i3w.4 has not merged when the job exists, the PR that adds the batch 2 lines under section 14, rule 7 makes the same edit. The validator checks the shape, so one edit is enough, and the later head has the `#` header.
   - **Repair of a duplicate.** Two PRs can each pass alone and give a duplicate after both merge. The rules above would freeze it. So one PR can repair it. There are two classes, with their own limits.
     - **Class 1: one `**Batch:**` value in two files, or one row ID in two files.**
       - The PR changes the duplicated line or the duplicated ID in one file only. This is the later file: the file whose name sorts later (the names start with a date). If an evidence record or an audio review record (ADR-0009) in the base names the later file as `batch`, it is the other file. If both files are named by such a record, no repair is possible. A normal flow cannot make this case (a record needs green CI, and a duplicate makes CI red). Only an administrator override can, and then the human writes an amendment to this ADR.
       - No evidence record and no audio review record in the base names the changed file as `batch`.
       - A changed `**Batch:**` line also changes the batch part of every row ID in that file (rule 2). A changed row ID alone changes that ID only. In an audio file, each `Repeat of` cell of that file that names a renamed row changes with it. The repair changes no other line and no other cell.
     - **Class 2: one row ID twice in one file.** An audio file cannot have this class, because an audio row is added only in a new file, and the validator checks the whole new file in one PR. So this class is for text batch files only.
       - The PR renames one row: an open row of the duplicated ID. If both rows are open, it renames the later one, which is the row lower in the file. It changes the first cell of that row and no other cell, line or row. If no row of the ID is open, no repair is possible (a green flow cannot make this case, because a duplicate makes CI red before any answer is filled).
       - The file-level test of class 1 does not apply to this class. Other rows of the file can be cited by records. — A record can cite only an answered row, and an answered row is frozen. So a record that cites the ID always means a row that is not open, and the rename never moves a citation.
     - **Both classes.**
       - The new value is unused in `main`. A new batch number is tested only against the batch numbers of all batch files. A new row ID is tested against the row IDs of all batch files, the items in the `questions` of all records, and the planned question IDs (section 3). It is tested also if it comes from a new batch number. A new ID with no letter (`B2-05`) counts as used if any row `B2-05<letter>` exists. A new ID with a letter counts as used if the same ID without its letter is used. So `A1` as a batch number is not "used" because batch 1 has a row `A1`.
       - The same PR can replace the old ID by the new ID in the `questions` of a record (change rule 10).
       - The report lists each changed line and ID, each record on the head whose `questions` names the old ID or the new ID, and each evidence item that cites the old ID. The human checks that each such record means the right file or row.
       - This is a recovery path. Up-to-date branches, applied to administrators too (section 14, rule 6), stop a duplicate before it merges. A duplicate gets in only if an administrator merges a stale PR, or if the setting is not on yet. The duplicate is a head check, so every later PR is red until the repair merges. The repair PR itself is green, because the validator checks the head of each PR.
   - **Open-row conflict: audio rows.** Two PRs can each add a new audio batch file with an open row for the same master SHA-256 or for the same text group. Each PR passes alone. After both merge, ADR-0009 item 19 "Batch files" fails (one open row for each master, one batch for the open rows of a text group). No ID is duplicated. The repair is a PR that writes `-` in each answer cell of every open row of one of the two files (rule 7). Those rows are skipped and free their masters. A later batch asks again. The report lists the rows. Up-to-date branches stop this class too.
6. **Warning, not error.** When a PR adds evidence, the validator looks in the text of the cited row for one of these: the record's `script`, a form `script`, a kin path, or the `script` of a lexeme in `terms[].id` or `candidates`. If it finds none, the report shows a warning. — It points the human to a row that may be about another record.
7. **Audio rows** (ADR-0009, section 3 rule 10 "Audio batch files") follow rules 1 to 5, with these additions. ADR-0009 owns the pair, set, noise and open-row rules (section 4 rule 8, item 19 "Batch files" and item 20 "Batch changes", and section 6 rule 8). This rule does not repeat them.
   - An audio row is added only in a new file. A batch file that is in the base gets no new row (ADR-0009 item 4.8.20 "Batch changes"). So the rule "a new row has empty answer cells" applies to a new file.
   - A PR that fills answer cells in an audio batch file fills every answer cell of every open row of that file, in that one PR. A repeat pair is then never half answered. For a clip that the speaker did not answer, write `-` in each of the four answer cells of its row. A row whose four answer cells are all `-` is **skipped**. It gives no record, and a new row in a new file asks again. — ADR-0009 allows one open row for each master SHA-256, apart from a repeat pair, and one batch for the open rows of a text group (item 4.8.19 "Batch files"). A row left open would block the next batch.
   - **`-` in a `reject` or `withdraw` row.** Rule 4 does not apply to the two score cells and the wrong sound cell of a row whose verdict cell is `reject` or `withdraw`. Each of these three cells holds a value or `-`, on its own. The row is still answered and still gives a record (ADR-0009 section 3 rule 10 and section 6 rule 8). The verdict cell is never `-` in such a row. — A speaker who rejects or withdraws a clip may give no score, and a "no" must never be lost. For every other verdict, rule 4 and ADR-0009 section 3 rule 10 apply.
   - **Repair of a duplicate.** Rule 5, class 1, applies to an audio file. The repair changes the `**Batch:**` line, the `Row` cells and the `Repeat of` cells of that file only, and only if no manifest record (an ADR-0009 review record) and no evidence record names the file as `batch`. The `**Bars:**`, `**Pair floor:**` and `**Noise:**` lines and all other cells stay frozen. The open-row conflict (an open row twice) is in rule 5.
   - A row can have answer cells in the right form and still have no valid answer under ADR-0009. Examples: a set with two `pick` rows that meet the bars, or a noisy batch. That row gives no record. A bar miss is not such a case. It stands as a negative verdict, and the row gives a `reject` or `withdraw` record (ADR-0009 section 3 rule 10, standing verdict). A row with no valid answer is not an error, because rule 5 has frozen the row and the validator must not fail on it for good. A row with a mix of `-` and values in any other form is an error, as ADR-0009 says. It fails the PR that has it, so it never reaches `main`.
   - ADR-0009 binds an audio row to its clip by the master SHA-256 and the rendition SHA-256 cells (section 3 rule 10 "Audio batch files"). An audio row has no item ID and is never evidence for text.

**Change rule.** In CI, the validator compares each changed file with a base commit (section 14 gives the base for each event). The rules assume squash merge, so one PR is one commit on `main`. A local run without a base skips these checks and prints a notice.

1. A **content change** is a difference in the parsed JSON outside these JSON pointers: `/revision`, `/verification`, `/audio`, `/tts_text`, `/forms/*/audio`, `/forms/*/tts_text`. The validator compares `forms[]` items by `id`, not by position. A change of format only is not a content change. If the PR bumps `schema_version`, the validator first migrates the base with the forward script, then compares.
2. A new file starts at `revision` 1. A content change needs `revision` = base `revision` + 1. With no content change, `revision` stays the same.
3. `evidence` and `reopened` are append-only. The head keeps every base item unchanged.
4. **Reopen on every change.** For a file that is in the base, each change to a field of an aspect adds a `reopened` item for that aspect (and for each changed target that still exists), with `revision` = head `revision`. A target that is in the head but not in the base (a new or re-added path or form) gets a `reopened` item for each of its per-target aspects. This applies in every state. So edits of a draft also add `reopened` items. This noise is accepted, because one simple rule is easier to check. — Without it, a removed and re-added target would reuse its old evidence.
5. **Changes to a verified item.** Take a base state of `native-verified`. If the PR adds a `reopened` item, the PR lowers the state to `agent-checked` or `draft` (rule 7 limits shipped IDs).
   - A demotion to `agent-checked` sets `reviewer` to the agent or maintainer role of the PR.
   - A demotion to `draft` sets `reviewer` to null.
   - Both set `promoted_by` to null.
   - The same applies to each kin rule that rule 9 of "Rules for `native-verified`" lowers.
   - To verify the item again, a maintainer makes a separate promotion PR (rule 8).
   - While the state stays `native-verified`, `verification.reviewer` and `verification.promoted_by` do not change.
6. **New evidence, in every state.** The batch file and the cited row exist in the base, and the row is answered (batch file rule 4). — So an answer and the evidence that cites it are never in one PR, and the report shows the answer before any record uses it.
7. **Shipped items.** An ID in `content/shipped-ids.json` can drop to `agent-checked`, but not to `draft`, unless it gets `superseded_by`.
8. **Promotion.** If the head state is `native-verified` and the base file is missing or not `native-verified`, then only `/verification/state`, `/verification/reviewer` and `/verification/promoted_by` can differ from the base. So a promotion is its own PR. It cannot create a file, add evidence or change content in the same PR. This also applies to a re-promotion after rule 5.
9. **Closing a question.** A PR that removes a batch question ID (section 3) from `questions` must meet two conditions. First, every row that the ID names is answered (batch file rule 4). A group ID names every row of its group, so `B2-01` closes only when all of `B2-01a` to `B2-01i` are answered. Second, the record has an evidence item whose `item` is a row that the ID names. For an ID with a letter, that is the row itself. — A group stays open until every case has an answer, so one answered case cannot close the question.
10. **Replacing a question.** A PR can replace a batch question ID with another batch question ID or a `pending-*` ID, if the ID names no row, or one or more rows that it names are not answered. The repair of a duplicate (batch file rule 5) can also replace an old row ID by its new ID. — Otherwise a question left out of a batch, or answered "not sure" or "skipped", blocks the record forever. Batch 2 (bead i3w.20, merged) keeps the planned IDs `B2-01` to `B2-19` as groups. It gives one row to each case, with a letter (`B2-01a`). The replacement by a `pending-*` ID has a bounded cost: the ID is removed later by one more edit, and nothing blocks it for good.
11. After these steps, the coverage rules apply. A `native-verified` item whose coverage fails is an error. The PR must lower the state (rule 7 limits shipped IDs). So no verified content can change silently.
12. A record with `superseded_by` keeps its last state.

**Verification report.** With a base, the validator prints these lists. The Review Packet includes them (question H10).

1. **Anomalies first**, as one short list. It holds these items:
   - warnings from batch file rule 6.
   - evidence added in the same PR that changes a covered aspect field of that record ("answer applied as a correction"), with the field diff.
   - demotions from `native-verified`.
   - targets removed from a `native-verified` record.
   - question IDs replaced (change rule 10).
   - each batch `**Batch:**` line or row ID changed by the repair of a duplicate (batch file rule 5), and each record on the head whose `questions` names the old ID or the new ID.
   - the one-time edit of batch 2 (batch file rule 5), if the PR makes it.
   - each audio file whose open rows a PR filled with `-` for the open-row conflict (batch file rule 5).
   - the git-history warnings of question H13, if the human accepts it.
2. Each answer cell filled in the PR: file, row ID, the question cells and the answer.
3. Each evidence item added, grouped by batch row: the question and answer text once, then each record ID with `covers` and `targets`.
4. Each `reopened` item added.
5. Each promotion and re-promotion to `native-verified`: for each required aspect and target, the evidence item that covers it. For a re-promotion, also the evidence and `reopened` items added since the record was last `native-verified`.
6. Each question ID removed from `questions` (batch, spec and `pending-*` IDs).

**Protections that depend on the human merge.** The validator cannot check these. The human checks them with the report and the diff:

1. The answer in a batch file is the speaker's real answer, transcribed without change (question H12).
2. A cited row asks about this record, and the answer covers the listed aspects and targets. A record cannot cite the same answer twice. But an old answer that the record has not cited yet can back changed text. The report (lists 1 and 3) and batch file rule 6 show this case.
3. A correction applies exactly what the answer says.
4. A promotion PR comes from a maintainer, not an agent (H7). The commit author is not checked.
5. A spec question ID or a `pending-*` ID is really answered when an agent removes it.
6. Entries in `content/reviewers.json` of kind `native-speaker` or `maintainer` are correct (section 11).
7. A cited row is not an old row with a wrongly transcribed answer (question H17).

**What ships.** These rules are for the content pack bead:

- `native-verified` items go into built-in lessons.
- `agent-checked` items can go into the dictionary with an "unverified" badge (plan section 3.4).
- `draft` items never ship.
- The pack does not ship `note` or `questions`.
- Alpha packs: [ADR-0012](0012-alpha-mode-draft-lessons-and-draft-audio.md) section 10, row A6 lets `agent-checked` items go into lessons with a draft flag. Strict mode keeps the first rule.

## 11. Reviewer role IDs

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
3. The bead text gives `native-1` as an example. ADR-0007 is accepted and uses `ns-1`. So this ADR uses `ns-1`.
4. Only the human adds or changes an entry of kind `native-speaker` or `maintainer`. The validator cannot check who made a change. The human checks it at merge.
5. A role ID never changes. Do not use it again for another person.

## 12. Telugu text rules

These rules apply to every Telugu-script string: `script`, `tts_text`, `accepted_spellings`, the Telugu items in `search_spellings`, and the same fields in forms and examples. They follow keyboard spec section 6.1. The checks live in `@othertongue/lang-te/text`, the same package that the app uses.

1. The string is NFC.
2. The string has none of these characters: U+200B, U+FEFF, U+200E, U+200F, U+00AD. Each is an error.
3. U+200C (ZWNJ) and U+200D (ZWJ) give a warning, not an error. Keyboard spec 6.1 step 2 removes them in the compare.
4. The string has no space at the start or the end. It has no run of two or more spaces.
5. **Allowed characters.** A lexeme `script` or a form `script` has only Telugu block characters (U+0C00 to U+0C7F), U+200C, U+200D and spaces. An example `script` and a `phrase` lexeme can also have `.`, `,`, `?` and `!`. `tts_text` can have the same characters as an example `script`, and also `-`. This is the one list of allowed punctuation. Section 6, rule 3 uses it.
6. Romanization strings are NFC. `romanization_casual` and Latin `search_spellings` use only lower-case ASCII letters, space, hyphen and apostrophe. Two casual spellings of one item must not be equal after `normalizeLatin` (keyboard spec 6.4).
7. A casual spelling of one lexeme or form can equal a casual spelling of another lexeme or form after `normalizeLatin`. Then the validator gives a warning (romanization spec section 5, rule 3). Example: `kallu` for కళ్ళు (eyes) and for కల్లు (toddy). It stays a warning. The human chose design A (bead mny): a quiz accepts listed spellings only, and no pattern matcher adds more. Bead aev changes the romanization spec, and the quiz pool rule there says what a quiz does when two words share a spelling. There is no warning between a lexeme and its own form, or between two forms of one lexeme, if their `script` is the same (for example the imperative తిను and the headword తిను). These rules apply to `tts_text` and the spelling lists of forms in the same way as to the lexeme.

## 13. Schema version and schema changes

1. One integer version applies to all source content files: `schema_version`. Now `1`. The JSON Schema files are in `content/schema/v<N>/`.
2. All files in the repository have the same version. The validator rejects a mixed set.
3. **Enums are closed in the source.** The validator rejects an unknown enum value.
4. **Additive change.** Examples: a new optional field, a new enum value, a new form kind. Do not bump the version. Update the schema files, the validator and an amendment note in this ADR (or its successor) in one PR.
5. **Breaking change.** Examples: a removed or renamed field, a changed meaning, a new required field. Bump the version. The PR has these parts:
   - a forward migration script in `packages/content-tools/migrations/` (for example `0001-to-0002.ts`).
   - a backward script (`0002-to-0001.ts`) if the change loses no data, with a test that runs forward, then backward, and gets the same files. If the change loses data, the PR says so and has no backward script. Git keeps the old files.
   - the changed files, made by the script in the same PR.
   - a new ADR that replaces the changed part of this ADR.

   An open PR that has content files must run the migration script again after a rebase onto the change.

6. **Pack version is separate.** The content pack manifest field `schemaVersion` (ADR-0002) is the version of the **pack** format. The pack bead owns it. A change to the source schema changes the pack version only if the shipped fields change. So a change to a field that never ships (for example `note`) cannot make installed apps refuse new packs.
7. **The app tolerates unknown values.** An additive enum value can ship with no pack version bump. So the app must accept an unknown enum value in a pack. It shows a neutral fallback, for example no register label.
8. Content lives in git. A migration is a normal PR, and git keeps the old files. No backup step is needed beyond git. Later, the API can store content in PostgreSQL. That database migration then needs its own runbook step.

### Amendment 1: lesson records (additive, bead OtherTongue-6l7.48)

[ADR-0010](0010-lesson-and-quiz-format.md) makes these additive changes. `schema_version` stays `1`. [docs/specs/lessons.md](../specs/lessons.md) gives the fields and the checks.

| Section | Change |
|---|---|
| 1 and 2 | New record types `track`, `unit`, `lesson` and `note`, in the folders `tracks/`, `units/`, `lessons/` and `notes/`. New ID prefixes `te-track-`, `te-unit-`, `te-lesson-` and `te-note-`. A lexeme ID must not start with one of them. `track`, `unit` and `lesson` records have no `revision` and no `verification`. |
| 3 | New `part_of_speech` value `akshara`. New lexeme field `akshara_kind`, required for `akshara` and not allowed otherwise. The pack ships it. An `akshara` lexeme has no `forms`. |
| 6, rule 3 | The letter rule of `tts_text` does not apply to an `akshara` lexeme, because its clip says the unit and then a word (ADR-0010 section 4). In its place, `tts_text` starts with the unit, followed by the end of the text, a space, a comma or a full stop (spec section 3). A `virama` item has no such rule. The human confirmed the exception on 2026-12-09 (bead OtherTongue-641). |
| 10 | New aspect `note`: the fields `text_en` and `items` of a `note` record, with the order of `items`. It is not per target. A `note` record has `verification`, and the rules of this section apply to it. `native-verified` needs coverage of `note`. |
| 12, rules 3 and 7 | In an `akshara` `script`, U+200C and U+200D are an error. An `akshara` lexeme gives no shared-spelling warning. |
| 14 | The validator also runs the lesson checks of the spec, section 6, and prints the lesson report. |

### Amendment 2: portal batch tables (additive, bead OtherTongue-fx8t.7)

[ADR-0016](0016-native-speaker-review-portal.md) (native speaker review portal) makes these additive changes to the batch file rules of section 10. They apply to text batch files only. Audio batch files do not change. Batch files are not JSON records, so `schema_version` stays `1`. Bead OtherTongue-fx8t.14 adds the checks to the validator. No batch file uses the new columns before that bead merges. The spec [docs/specs/review-portal.md](../specs/review-portal.md) gives the review set and export formats.

The rules of section 10 stay. In particular:

- The batch files are the only proof behind evidence.
- A question is on `main` before its answer (batch file rule 5).
- Only the human writes answer cells (question H12).
- Answer and evidence are never in one PR (change rule 6).

**Rule P1. Portal tables.** A question table can have two more columns, with the exact header text `Category` and `Choices`. A table has both columns or neither. A table with them has exactly one answer column (batch file rule 3). Neither header contains the word "your", so neither column is an answer column. A table with neither column is an **old-style table**. It stays valid. The portal shows each open row of an old-style table as an open question (ADR-0016 section 11).

**Rule P2. Category values.** A `Category` cell holds one value of the table below. The enum is closed (section 13, rule 3). It has every planned value now, so the API enum needs no new value later (ADR-0015 section 2, rule 2). The "may cover" column lists the aspects that the linguist can put in `covers` for an answer to the row. An evidence item can cite a row with a `Category` and have an aspect in `covers` outside this list. Then the validator adds a warning to the anomalies list of the verification report. It is not an error: the human checks it at merge.

| Value | The row asks | May cover |
|---|---|---|
| `romanization` | Is this one casual spelling right? | `romanization` (the target is the lexeme or the form) |
| `main-spelling` | Which spelling do you type most often? | `romanization` (the order) |
| `script` | Is this Telugu spelling right? | `script` |
| `meaning` | Is this English meaning right? | `meaning` |
| `register` | How formal or casual is this? | `register` |
| `alt-word` | Which word do you use for this English word? | none (it can close a question, change rule 9) |
| `phrase` | Is this phrase or lesson line natural and common? | `text`, `register` |
| `confirm-list` | Is each item of this list right? | the aspects that the row names |
| `kin` | A kin term, its use or its path | `kin-term`, `kin-use`, `kin-path` |
| `forms` | Is this form right? | `forms` |
| `open-question` | A free question | none (it can close a question, change rule 9) |
| `audio` | Planned (epic OtherTongue-kd8s). Not allowed in a text batch file: audio rows are in audio batch files (batch file rule 7). | none |
| `vulgar` | Planned (epic OtherTongue-kd8s): a word that only an opted-in reviewer sees | `script`, `meaning`, `register` |

The review tools refuse a row with `audio` or `vulgar` until epic OtherTongue-kd8s adds their rules.

[ADR-0019](0019-blind-audio-review-in-the-portal.md) section 8 (C8): audio rows stay in audio batch files. The portal loads them as audio sets.

**Rule P3. Choices cell and shown values.** The choices are separated by `;`. The validator trims each choice and collapses runs of spaces. A `Choices` cell is empty for `alt-word` and `open-question`. It has two or more choices for every other value. Choices in one cell are unique after the compare of section 10 (trim, collapse spaces, lower case). Each choice must pass the valid-answer test of batch file rule 4. So `Not sure.`, `?` and `-` are errors. A choice must not start with `other:` or `no:`, and has no `|`.

Each value that a row asks the reviewer to confirm is in its question cells. Examples: the spelling, the meaning or the form. The current value of the record, if the row asks about it, is one of the choices. The validator does not check these two linguist rules. The portal can also show context from the records, but the context is display-only. `covers` never rests on a value that is only in the context (ADR-0016 section 2).

**Rule P4. One row for each sub-answer.** Each row asks for one answer. A question with parts gets one row for each part, with a letter suffix (batch file rule 2). Example: `B3-107a` to `B3-107d` for four casual spellings, and `B3-107e` for the main spelling. The group ID `B3-107` names all of them (change rule 9). Reason: a `-` in one cell of a row with two answers voids the valid part (batch file rule 4, question H16). Also, an evidence item cites one row with one `covers` set.

**Rule P5. Canonical answer cells.** In a row whose `Choices` cell is not empty, a filled answer cell holds exactly one of these texts. In a row with an empty `Choices` cell, it holds free text, `not sure`, `skipped` or `-`.

| The reviewer | Answer cell |
|---|---|
| picks a choice | the choice, as in the `Choices` cell |
| picks the choice `no` and writes a reason | `no: <text>` (only when `no` is a choice) |
| picks Other and writes text | `other: <text>` |
| writes free text in a row with no choices | the text |
| taps Not sure | `not sure` |
| taps Skip | `skipped` |
| gives no answer (email path, the human writes it, batch file rule 4) | `-` |

The validator checks this form for each answer cell that a PR fills in a row with choices. A cell in another form is an error. The check looks only at the cells that the PR fills. So a frozen row never fails CI later (batch file rule 5). The form check accepts `not sure` and `skipped` in any case, with or without one trailing `.`, as batch file rule 4 does. So `Not sure.` passes as `not sure`. It accepts no other variant. The apply tool writes the exact text of the table. Such a cell and `-` are not valid answers, so the row is not answered and backs no evidence. The text after `no: ` or `other: ` is the reviewer's text. It must pass the test of batch file rule 4. So `other: ?` and `no: -` are errors. The apply tool writes `|` as `\|` and a line break as `<br>`, so that the text cannot break the table row. The API refuses line breaks (ADR-0016 section 6), so the second case is a defense only.

**Rule P6. Frozen cells and the apply check.** `Category` and `Choices` cells are question cells. Batch file rule 5 treats them as other question cells. A PR can change them while the row is open, and they are frozen with the row. A header row in the base does not change, so an old-style table cannot get the new columns. A new question goes in a new table or a new batch file. Each batch file goes into the portal once (ADR-0016 section 2). So after `review load`, a new question goes in a new batch file. The apply tool compares the question cells of a row with the batch file commit of the review set. It fills the row only if they are the same. If they differ, the tool does not fill the row and lists it. So an answer never lands in a row whose question changed after the reviewer saw it.

**Rule P7. A portal export is the reviewer's reply (question H12).** An export from the portal counts as the reviewer's reply, as an email reply does. The apply tool (`npm run review:apply`, bead OtherTongue-fx8t.16) writes each canonical cell without change, except the escapes of rule P5. It fills open rows only. Only the human runs it with `--write`. It refuses to write if the environment variable `CLAUDECODE` is set. It also refuses if the batch file has uncommitted changes, or if the export file is inside any git work tree. The human reads the result, also each free text (it can name a person or a place), and commits it. An agent PR that fills an answer cell stays a BLOCKER. The human merge protection 1 of section 10 now reads: "The answer in a batch file is the speaker's real answer. It is transcribed without change from the reply or from the portal export."

**Rule P8. Comments.** A comment that the reviewer writes after export is not an answer. The apply tool lists each comment for the linguist. It never writes a comment into a cell. The linguist can ask again in a new row of a later batch.

**Rule P9. One reviewer for each batch file.** Evidence `reviewer` equals the `**Reviewer:**` line (batch file rule 1). So the apply tool fills cells only with answers whose role ID equals that line. It lists the answers of another role ID and does not write them. For a second reviewer, the linguist writes a batch file with that reviewer's role ID.

**Rule P10. Email.** The email tools of [docs/review-email.md](../review-email.md) accept portal tables. `review:email` shows the choices as numbered options. A row stays open until the first reply that the human applies, from email or from the portal. Each tool lists an answer for a row that is already filled and does not write it.

### Amendment 3: `verification.reviewer` with several reviewers (additive, bead OtherTongue-fx8t.49)

[ADR-0016](0016-native-speaker-review-portal.md) Amendment 1 splits the rows of a round between several native speaker reviewers. Each reviewer gets one batch file (rule P9 does not change). So the evidence of one record can have more than one `reviewer`. This amendment says which role ID `verification.reviewer` holds. The schema, the validator and `schema_version` do not change.

1. For `native-verified`, `verification.reviewer` is the role ID of one native speaker whose evidence the record cites. This replaces "the native speaker role that gave the answers" in the field table of section 10.
2. If the evidence items of the record have more than one `reviewer` at the promotion, it is the `reviewer` of the newest item. The newest item is the item with the highest `revision`. For a tie, it is the last item with the highest `revision` in `evidence`.
3. The maintainer writes it in the promotion PR (change rule 8). While the state stays `native-verified`, it does not change (change rule 5), also when a later PR adds evidence of another reviewer.
4. `evidence[].reviewer` gives the credit for each answer. It already must equal the `**Reviewer:**` line (evidence item table and rule P9).
5. The validator does not check points 1 and 2 of this amendment. It checks only that the role is of kind `native-speaker` for the record's language (rule 1 of "Rules for `native-verified`"). The human checks points 1 and 2 at merge. The human uses list 5 of the verification report and the record's `evidence` list in the diff. List 5 shows only the evidence item that covers each required aspect and target, not every item.
6. This is not a breaking change (section 13, rule 5). With one reviewer, the meaning is the same as before. On 2026-12-14 no record is `native-verified`, and each evidence item and batch file on `main` has `ns-1`. So no stored value changes.

### Amendment 4: parent source records and bylines (additive, bead OtherTongue-vjtr.4)

- **Status:** Proposed (2026-12-19).
- **Human answers (chat, 2026-12-11):** "1: B" (parent records with `part_of`, bead OtherTongue-vjtr.1) and "2: A" (a `byline` field, bead OtherTongue-vjtr.2).
- **Same PR:** [ADR-0007](0007-content-licence-and-source-use.md) section 3 gives the minimum content, the display line and the credits list. It also records the human decision that `author` is the publisher (bead OtherTongue-7la).

This amendment adds two optional fields to source records (section 8). The change is additive (rule 4), so `schema_version` stays `1`.

**Exception to rule 4.** Rule 4 puts the schema files, the validator and the amendment note in one PR. This PR has only doc changes: the amendment note, the ADR-0007 change, the ADR-0006 D10 change and the dictionary spec update. Bead OtherTongue-vjtr.5 adds the fields to `content/schema/v1/source.json` and adds the checks below to the validator. Reason: the epic splits the decision (this bead) from the code (bead vjtr.5). So the panel and the human review the rules before code is written. Until bead vjtr.5 merges, the schema rejects both fields (`additionalProperties: false`). So no record uses them before the validator checks them. Amendment 1 did not use such an exception: its PR changed the schema files. Amendment 2 put its checks in a later bead, but it changed batch files, not JSON records.

| Field | Type | Required | Rule |
|---|---|---|---|
| `part_of` | string | no | The ID of the parent source record. Rules S1 to S4. |
| `byline` | string | no | The credit name of the writer, exactly as the work prints it. Rule S5. |

**Rule S1. One level of parents.** `part_of` holds the ID of a source record of the same language. That record is the **parent**, and the record that names it is a **child**. A parent has no `part_of`, so chains and cycles are not possible. A parent is a normal source record for a site or a whole work:

- `author`: the publisher (ADR-0007 section 3).
- `licence`: the licence of the site or the work, if one licence applies to all its pages.
- `url`: the home URL of the site or the work.
- `accessed`: the date that someone read the terms of the site.
- `note`: the access rules, for example the result of the `robots.txt` check of ADR-0007 section 4, item 5.

One parent is for one site or one work. English Wiktionary (`en.wiktionary.org`) and Telugu Wiktionary (`te.wiktionary.org`) are different sites, so each has its own parent. Ling and Omniglot get no parent record: ADR-0007 section 4, items 5b and 5d, forbid a new Ling source record and a new fetch of either site.

**Rule S2. Inheritance of two fields.** The **resolved record** of a child is the child with two fields added from its parent: `author` and `licence`, each only when the child omits it. A value on the child wins. The child inherits no other field. It keeps its own `id`, `title`, `url`, `accessed`, `source_type`, `published`, `locator`, `byline` and `note`. A record with no `part_of` resolves to itself. Every reader of `author` and `licence` uses the resolved record. The readers are the validator, the display line and the credits list (ADR-0007 section 3), and each later tool, for example the review portal.

- If a child has a `licence` that differs from the `licence` of its parent, the validator gives a warning. The child value still wins.
- If the resolved record has no `licence`, the display line and the credits list treat it as `all-rights-reserved`. The stored record does not change.

**Rule S3. Wiktionary pages.** Each Wiktionary page revision stays its own source record (section 8, the `url` row). It is now a child. The child `url` gives the exact revision (`oldid`). The parent `url` is the home URL of the wiki, with no `oldid`. A record keeps its ID when it gets `part_of` (section 2, item ID rule 5), so no citation in an item changes.

**Rule S4. Citations name children, not parents.** `sources[].source` (section 8, citation fields) must not name a parent. A record that no other record names in `part_of` stays citable as before. So each citation keeps a page URL and the access date of that page. A whole work with no page records (for example a book) has no children, and items cite it as before. If a cited record gets its first child later, check V3 makes its old citations errors. So the PR that adds the child also moves each of those citations to a child.

**Rule S5. `byline`.** It holds the credit name of the writer exactly as the published work prints it, pen names and initials included. `author` holds the publisher, never the writer (ADR-0007 section 3).

- `byline` is not allowed when `source_type` is `native-speaker`, `social` or `forum`.
- A child does not inherit `byline` (rule S2).
- When the writer asks, a PR removes the byline from the record. Each place that shows the credits list or the display line then drops it at its next build. These places are the content pack credits file, the About screen and the landing site. A rewrite of git history is not part of this rule. It stays a separate human decision, as ADR-0007 Q4 was.

**Rule S6. Privacy rules on the resolved record.** Validator rule 2 of section 8 (`author` is absent for `native-speaker` and `social`) runs on the resolved record. So a `native-speaker` or `social` child cannot name a parent that has an `author`. The rule "never a private individual" (section 8, the `author` row) also applies to the resolved value. The validator cannot tell a person from a publisher, so the human checks this at merge. Validator rule 4 (the deny list) checks the own `url` of each record, parent or child.

**Validator checks.** Bead OtherTongue-vjtr.5 adds them to checks 4 and 8 of section 14.

| # | Check | Result |
|---|---|---|
| V1 | `part_of` names a source record of the same language. | error |
| V2 | The parent has no `part_of` (rule S1). | error |
| V3 | No citation names a parent (rule S4). | error |
| V4 | A child `licence` differs from the parent `licence` (rule S2). | warning |
| V5 | `byline` is present and `source_type` is `native-speaker`, `social` or `forum` (rule S5). | error |
| V6 | The resolved record has `author` and `source_type` `native-speaker` or `social` (rule S6). | error |

**Example.** A parent for English Wiktionary and one child. The child omits `author` and `licence`, so its resolved record has `Wiktionary contributors` and `CC-BY-SA-4.0`. The parent ID is an example: bead OtherTongue-vjtr.10 chooses the real IDs. The values in angle brackets are placeholders.

```json
{
  "schema_version": 1,
  "type": "source",
  "id": "te-src-wiktionary-en",
  "language": "te",
  "source_type": "dictionary",
  "title": "Wiktionary, English edition",
  "url": "https://en.wiktionary.org/",
  "accessed": "<date the terms were read>",
  "author": "Wiktionary contributors",
  "licence": "CC-BY-SA-4.0",
  "note": "<access rules>"
}
```

```json
{
  "schema_version": 1,
  "type": "source",
  "id": "te-src-wikt-aadu",
  "language": "te",
  "source_type": "dictionary",
  "title": "Wiktionary: ఆడు, Telugu entry",
  "url": "https://en.wiktionary.org/w/index.php?title=%E0%B0%86%E0%B0%A1%E0%B1%81&oldid=85075653",
  "accessed": "2026-12-18",
  "part_of": "te-src-wiktionary-en",
  "note": "Read from the article page on 2026-12-18. No quotation or usage example is imported."
}
```

**Data changes and order.** Each existing record stays valid with no change.

1. Bead OtherTongue-vjtr.5 (schema and validator) merges first.
2. Bead OtherTongue-vjtr.6 moves each writer name from `author` to `byline` and puts the publisher in `author`, with a before and after test. **Interim exception:** until it merges, some records on `main` have a writer in `author` (for example the Eemaata records). This goes against the `author` row of section 8 and ADR-0007 section 3. These records stay valid, because the validator cannot tell a writer from a publisher. No new record puts a writer in `author`.
3. Bead OtherTongue-vjtr.10 adds the parents and `part_of`. It removes a child `author` or `licence` only when the parent has the same value. Its test compares the resolved `author` and `licence` of each record before and after. A changed value fails the test. One case is not a failure: a child that had no `author` or `licence` and now takes the parent value. The test lists each such child, and the PR shows the list for review.
4. The content pack does not ship `sources` (dictionary spec section 11.5). The credits file uses the resolved records (ADR-0007 section 3). So the pack format version does not change (rule 6).
5. To go back, revert the PRs of beads vjtr.10 and vjtr.6. Git keeps the old files (rule 8).

### Amendment 5: festival records (additive, bead OtherTongue-cdta.31)

- **Status:** Proposed (2026-12-25). The human approves this amendment at the merge of its PR.
- **Spec:** [docs/specs/festivals.md](../specs/festivals.md), sections 3, 4, 5 and 7, gives the fields and the checks. This amendment records the changes to this ADR. In 4 points it says more than the words of the spec, and it names each of them as a choice of its author: when the festival report prints, a pack with no festival row, the field `culture_note` outside all aspects (point 3 below), and one culture note for one festival (row F9). The header of the spec says that an accepted ADR wins if the spec and the ADR disagree. Thus, after the human approves this amendment, this amendment applies where the 2 documents disagree, and a PR corrects the spec.
- **Human answers (2026-12-23):** Q1 to Q10 of the spec, section 16. They decide the list, the date rules and what ships.
- **Same PR:** the schema file `content/schema/v1/festival.json`, the 2 new aspect values in `content/schema/v1/common.json`, the validator checks, the festival report, the pack rows and their tests (rule 4).

This amendment adds one record type. The change is additive (rule 4), so `schema_version` stays `1`. On the date of this amendment, `content/` has no festival record. Thus no stored record changes.

**Points that the human approves with this amendment.** They are not answers of the human. Points 1 and 2 come from the answers (spec section 16, open point 3). Point 3 does not come from an answer.

1. **The field `list_order`.** The human decided the rule for 2 festivals on one day on 2026-12-23 (Q6): the shorter row wins, then the order of the list. The answer does not say how a record holds that order. This amendment adds the field `list_order` for it: an integer from 1 to 999, required for the kind `decorate`, not allowed for the kind `note-only`, and unique in a language (spec section 3, the field table and rule 13).
2. **The number 8 for New Year's Day.** The human added New Year's Day with the answer "Add as decorated" (Q2). The answer gives no place in the list. The plan then put the festival last in group A (row A8), so its `list_order` is 8. This number is a choice of the author of the spec. The human can give the festival another number. No record holds the number yet: bead OtherTongue-cdta.33 writes the festival records.
3. **The field `culture_note` is outside all aspects.** The spec, section 3, rule 8, names the field in no aspect. Its list of the fields outside all aspects does not have the field either. This amendment puts the field outside all aspects. Thus a PR that makes a festival record name another note needs a new `revision` and no new answer of a reader. Reason: the text of a note has its own aspect `note` on the note record (Amendment 1), and the state of the note record decides `state` and `decoration` of the pack row (spec section 5, rule 2). The other choice: the field is in the aspect `festival`. A change of the field then needs a `reopened` item for `festival`, and a `native-verified` festival record loses its state. This is a choice of the author of this amendment.

| Section | Change |
|---|---|
| 1 and 2 | New record type `festival`, in the folder `festivals/`. New ID prefix `<lang>-fest-` (`te-fest-`). A lexeme ID must not start with it. The schema is closed. A `festival` record has `revision` and `verification`. |
| 2, "Retired items", rule 9 | **One exception.** A festival ID is not in `content/shipped-ids.json`. The validator gives an error if the file has one. The record has no `superseded_by`, and a person can delete it. Reason: no event names a festival, and the human can remove a festival for a reason of respect (spec section 3, rule 11). The note record of a festival obeys rule 9, as each note does. |
| 8 | A date row of a festival record has `sources`: citations with the citation fields of this section. Rule S4 of Amendment 4 applies to them: a citation of a date row does not name a parent. A row with the certainty `official` or `expected` has 1 or more citations. |
| 10, "Aspects" | 2 new aspects. They are not per target. `festival`: the fields `name_en`, `name`, `kind`, `summary_en`, `when_en`, `greetings` with their order, `notice_en` and `look_en`. `drawing`: the field `skin`, with the 3 drawings and the 3 colors of that skin as the batch row shows them. A change of a field of `drawing` counts only when the changed record has a `skin`. |
| 10, fields outside all aspects | For a festival record: `dates`, `yearly`, `list_order`, `culture_note`, `tags`, `sources`, `questions` and `note`. A change to them needs a new `revision` and no new answer. A person checks a date against its source (spec section 4, rule 10). The human decides `list_order`. The spec, section 3, rule 8, does not name `culture_note`, so this amendment puts it outside all aspects, and the human approves that (point 3 above). The text of the note record has its own aspect `note` (Amendment 1). |
| 10, coverage | `native-verified` needs coverage of `festival`. For the kind `decorate` it also needs coverage of `drawing`. The other rules of section 10 apply to a festival record with no change: the states, the evidence, the change rules and the promotion PR. |
| 10, batch file rule 6 | For new evidence of a festival record, the validator looks in the text of the cited row for the `script` of the `name` lexeme. A festival record has no `script` of its own. If the row does not have it, the report shows the warning of that rule. |
| 10, `reopened` items | A PR that changes a drawing or a color of a festival skin adds a `reopened` item for `drawing` to the festival record. No tool checks this (spec section 3, rule 9). |
| 13, rule 6 | The pack gets the list `festivals` (spec section 5). The pack format version stays `1`. See "The pack" below. |
| 14, check 4 | The references of a festival record resolve to the right type and language, and to no superseded item: `name` (a lexeme, not a form), `culture_note` (a note) and `greetings` (examples). |
| 14 | The validator also runs the festival checks of the spec, sections 3, 4 and 7, and prints the festival report (spec section 2, rule 6). The summary counts festival records by type and by state. The ready list has a festival record with full coverage. |

**The checks of the validator.** The spec gives each rule. This table says how the validator reads a rule where the spec leaves a choice. Each row is a choice of the author of this amendment.

| # | Spec rule | How the validator reads it |
|---|---|---|
| F1 | Section 3, rule 6: `notice_en` and `look_en` do not have the word "Happy" | The whole word, in upper case or lower case: "Happy", "happy" and "HAPPY" are errors, and "unhappy" is not |
| F2 | Section 7, rule 6: the warning for the word "today" | The whole word, in upper case or lower case, in `notice_en` of a festival that has 1 or more `expected` rows |
| F3 | Section 3, rule 3: `text_en` of a culture note has 1 to 3 paragraphs | The validator splits the text at each line feed. More than 3 parts are an error. An empty part is also an error: a text that starts or ends with a line feed, or that has 2 line feeds in sequence. The error is on the note record, and it names the festival |
| F4 | Section 4, rule 9: the warning from 1 December | The validator uses the local calendar date of the machine that runs it. In CI, that is the UTC date. The warning is for each festival with 1 or more rows, without `yearly: false`, and with no row whose `start` is in the next calendar year |
| F5 | Section 4, rule 7: the rows are in the order of `start`, and they do not overlap | 2 rows overlap if they hold the same day. A row that starts on the `end` of an earlier row is an error |
| F6 | Section 4, rule 3: all `fixed` rows have the same month and day | The validator compares `start` and `end` of each `fixed` row with the first `fixed` row |
| F7 | Section 4, the field table: `start` and `end` are calendar dates | A date that the calendar does not have (`2027-02-29`) is an error |
| F8 | Section 4, rule 8: 2 `decorate` festivals on one day | No error and no warning |
| F9 | Section 3, the field table: `culture_note` is the note record of the festival | A note is the culture note of 1 festival. 2 festival records of one language that name the same note are an error. The spec does not say this. Reason: the text "What it is" of a note is about 1 festival |

The validator does not check 2 rules of the spec, section 4. A person checks them at merge, with list 2 of the festival report. Rule 5: an `expected` row holds the expected day and 1 day on each side. The validator checks only the limit of 3 days. Rule 4: the `title` of the source record names the body, the number and the date of the order.

**The festival report.** The validator prints it after the verification report, only with `--base`. It has 2 lists (spec section 2, rule 6). It prints no reader role and no count of readers. It gives the state of each record and no reason for that state ([docs/legal/festival-sources-and-readers.md](../legal/festival-sources-and-readers.md), rule R6).

1. List 1 has each festival record: its kind, its state in the pack (`agent-checked`, `native-verified` or "not in the pack") and if it gets the decoration. For a festival that is not in the pack, it names each record that keeps it out. For a `decorate` festival with no decoration, it names each record that blocks the decoration, with the state of that record.
2. List 2 has each date row that the change adds, changes or removes, with the title and the ID of each source. It also has each festival record that the change removes.
3. **When it prints.** The spec says "a PR that changes a festival record". The validator also prints the report when a PR changes a record that a festival names in `name`, `culture_note` or `greetings`. Reason: a promotion PR changes only `verification` fields, and a promotion of a note, a name or a greeting can start a decoration. This is a choice of the author of this amendment.

**The pack** (spec section 5). `docs/building.md` gives the rows.

1. The pack build makes `decoration` and `state` of each row from the states of the records, as the table of the spec, section 5, rule 2, says. The validator and the pack build use the same code for this, so the festival report shows what the pack gets.
2. The row of a `decorate` festival has `list_order`. The row of a `note-only` festival has no `skin`, no `list_order`, no `notice_en` and no `look_en`.
3. A pack with no festival row has no key `festivals`. Thus the bytes and the version of the pack on `main` do not change with this amendment. This is a choice of the author of this amendment: the spec says that the pack "gets a list `festivals`". An app reads an absent list as an empty list.
4. The pack ships the note record that a shipped festival names, also when no lesson names the note.
5. **The pack format version stays `1`** (rule 6). A test installs a pack that has the list `festivals` with the pack installer of the last release tag (`v0.1.0-alpha.2` on the date of this amendment). The test is `apps/web/src/lib/packs/last-release.test.ts`. That installer accepts the pack, and it stores the items and the lists that it knows. It does not store the list `festivals`: it drops the list. If a later change makes the test fail, the PR of that change raises `PACK_SCHEMA_VERSION`.
6. **A gap, closed on 2026-12-27 (see the last line of this point): an old app drops the list, and the same pack version does not install again.** The test of point 5 shows only that an old app does not refuse the pack. It does not show that the learner gets the festivals. An app does not install a pack version that is already the active version ([ADR-0002](0002-offline-storage-and-sync.md), "Content packs", rule 14). Thus, if an old app installs a pack version that has festival rows, a newer app on that device does not get the rows of that version. The culture notes and the decorations stay absent on that device until a later pack version comes. This amendment does not close the gap, and it does not select the mechanism. Bead OtherTongue-cdta.80 holds the mechanism. That bead must be done before bead OtherTongue-cdta.35 (the culture notes in the app) and before the release that ships the first festival row. Until then, a new key that an old installer drops is not a safe way to add a part to the pack.
   - Closed 2026-12-27 (bead OtherTongue-cdta.80): [ADR-0002](0002-offline-storage-and-sync.md), "Content packs", rule 14, installs the same version again when an older app stored fewer lists. This covers a new list next to `items`. It does not cover a new top-level key of the pack that is not a list of records.
7. The app ignores a date row with an unknown `certainty` (rule 7; spec section 5, rule 7). The beads of the app build this. This amendment adds no code to the app.

**`content:promote` does not exist.** Sections 10 and 14 name the command `npm run content:promote`. No bead built it, and this amendment does not add it. Bead OtherTongue-79cj asks the human to decide: build the command, or remove its name from this ADR. Until then, a human maintainer promotes a festival record by hand, in a promotion PR of its own (change rule 8). The validator checks the result as it does for each record.

**To go back.** Revert the PR of this amendment. A festival record that a later PR added is then an error (unknown type), so that revert also removes each festival record. Git keeps the old files (rule 8).

## 14. The validator

**Tool.** The validator is TypeScript on Node, in a new npm workspace `packages/content-tools`. Ajv validates the JSON Schema (draft 2020-12) files. TypeScript code runs the checks that JSON Schema cannot express. Node runs the `.ts` files directly with its built-in type stripping, so there is no build step. The code uses erasable TypeScript syntax only. The Telugu checks, `normalizeTelugu`, `normalizeLatin` and the transliteration come from the subpath `@othertongue/lang-te/text` (keyboard spec section 6). They do not live in `content-tools`.

**Reason.** The validator and the app must agree on Telugu text. One implementation of the text rules, used in both places, removes the risk that two codebases disagree. The repository already runs Node in CI and pre-commit. The JSON Schema files also give editor checks while an author writes JSON.

**Commands.**

- `npm run content:validate` checks all content. The option `--base <ref>` turns on the change rule (section 10). With a base, the validator also prints each item whose state becomes `native-verified`, also after a re-promotion (question H10). Each error gives the file, the item ID, the field and the problem. At the end, the validator prints the count of items by state, by type and by tag. The G1 report uses this output (bead i3w.12). The validator also lists the items that are ready for `native-verified`.
- `npm run content:promote -- <ids>` writes `native-verified` for ready items (section 10, question H7).

**CI job.**

1. Job ID `content`, name **Content (schema, validate)**, in `.github/workflows/ci.yml`.
2. It runs on every pull request and on every push to `main`, with no path filter. `content` is a required check in branch protection once rule 7 is met.
3. It uses `fetch-depth: 0`. It installs only the needed workspaces (`npm ci --workspace packages/content-tools --workspace packages/lang-te --include-workspace-root`).
4. The base for the change rule depends on the event:
   - `pull_request`: the checkout is the test merge commit of the PR and `main`. The base is its first parent (`--base HEAD^1`), the tip of `main` when GitHub made the merge commit.
   - `push` to `main`: `--base ${{ github.event.before }}`, the commit before the push. (`origin/main` is the head itself on a push, so it is not a base.)
     - The job fails closed if `before` is all zeros (a first push).
     - It also fails closed if `git merge-base --is-ancestor $before HEAD` fails (for example after a force push). It does not skip the change rule.
     - Recovery: the human runs the validator with `--base <last good SHA>` and records that SHA in the commit or the PR.
5. Concurrency: cancel an older run only for pull requests (`cancel-in-progress: ${{ github.event_name == 'pull_request' }}`). Every push to `main` runs to the end. For this, a push run has its own group, `ci-${{ github.sha }}`, and a pull request run has the group `ci-${{ github.ref }}`. GitHub keeps only one pending run for each group, so one shared group would let a later push replace a pending push run (ADR-0009 section 5 rule 1 and section 7 rule 3).
   - Amended 2026-12-21 (fkm). The human approved this in chat on 2026-12-21. The amendment adds the two group expressions and the reason. The decision does not change. PR #48 already used these groups.
6. Stale base: two PRs can each pass and still conflict after both merge. Examples: two edits of one record that both add 1 to `revision`, two batch files with the same `**Batch:**` number, two rows with the same row ID, and two audio batch files with an open row for one master or text group. The push run on `main` then fails, but the bad commit is already on `main`. To stop this before merge, the repository needs one setting: branch protection **requires up-to-date branches, and the rule applies to administrators too** (do not allow bypass of the setting). This setting is a **condition** of making `content` a required check (rule 7). `main` has no branch protection today, and the up-to-date option exists only under "require status checks". So the order is: first require the existing CI jobs, with up-to-date branches and administrators included, then add `content` when rule 7 holds. The repository belongs to a user account, so GitHub's merge queue is not available, and this ADR does not use one. Without the rule for administrators, an administrator can merge a stale PR and bring in a duplicate. Question H9 asks the human to confirm the setting.
   - **If a duplicate gets in anyway** (the setting is not on yet, or an administrator overrides it): a duplicate batch number or row ID is a head check. Every later PR is red until a repair PR merges (batch file rule 5, the repair of a duplicate or the fill with `-`). The repair PR is green, because the validator checks the head of each PR. So the repair is a recovery path, not a normal step.
   - **After an administrator override**: the administrator runs `npm run content:validate --base <commit before the merge>` on the merge result at once, and opens the repair PR the same day if it finds a duplicate. Another stale conflict is fixed by a normal PR. The report of the repair PR lists it for the human.
   - Other duplicates, such as two kin-term lexemes with one `script`, are fixed by a normal PR.
7. Bead i3w.13 adds the job and a pre-commit hook `content-validate` for files under `content/`. That bead also updates `docs/building.md`. It does not make the job required until three things are true. First, the setting of rule 6 is on (up-to-date branches, applied to administrators too). The validator cannot see settings, so the human confirms this in question H9. Second, batch 1 and batch 2 have their `**Batch:**` and `**Reviewer:**` lines (batch file rule 1), and batch 2 has the row ID `B2-20` (batch file rule 2, made by the one-time edit in rule 5). Bead i3w.4 adds them. If bead i3w.4 has not merged, bead i3w.12 adds them. Third, the validator runs green on `main`. The batch 2 answers can arrive before the job is required. The checks look at the state of each row, so a filled row never fails the head check. Until the job is required, the human reads each answer PR by eye (question H12).

**Notes for beads i3w.11 and i3w.12.** Add `packages/content-tools` and `packages/lang-te` to the root `workspaces` in `package.json`. Node type stripping needs the `.ts` extension in each relative import (`import { x } from './rules.ts'`). Set `allowImportingTsExtensions`, `erasableSyntaxOnly` and `noEmit` in the TypeScript configuration for type checks.

**Checks.**

| # | Check | Bead |
|---|---|---|
| 1 | JSON Schema for each record type. Unknown fields are errors (`additionalProperties: false`). | i3w.11 |
| 2 | Folder layout and skip list (section 1). The file name equals the ID (except `language.json`). The folder matches the type. `language` equals the folder. | i3w.11 |
| 3 | ID pattern, language prefix, type prefix, form ID prefix, unique across the repository (forms included). | i3w.12 |
| 4 | References resolve to the right type and language: `examples`, `synonyms` (both ways), `terms`, `candidates`, `sources[].source`, `tags`, `reviewer`, `promoted_by`, evidence `reviewer`, `superseded_by`. No reference to a superseded item. No chains. A `superseded_by` target is in a state that ships (checked on every run). | i3w.12 |
| 5 | Telugu and romanization text rules (section 12), and the `tts_text` letter rule (section 6). | i3w.12 |
| 6 | Kin path grammar and the kin rule rules (section 7). Kin-term lexemes have unique scripts (H11). | i3w.12 |
| 7 | Verification, coverage, evidence and the batch file rules (section 10). | i3w.12 |
| 8 | No `quote` key anywhere. Source rules (section 8). Region rules (section 9). | i3w.12 |
| 9 | Change rule against the base (section 10), for content files, batch files and `content/shipped-ids.json` (section 2). Question ID kinds (section 3). The verification report. | i3w.12 or a child bead |
| 10 | The ISO 15919 form equals the transliteration of `script`. | i3w.14 |
| 11 | Raw files have no `\u` escapes above U+007F (section 1). | i3w.11 |
| 12 | All files have the same `schema_version` (section 13). | i3w.11 |
| 13 | Audio checks of ADR-0009 ("From content to audio", validator rules: keys in the manifest, same text, key hash, status rules). The audio key list has at most one key. Audio rows bind by the master and rendition SHA-256 cells and follow ADR-0009 items 4.8.19 and 4.8.20 (batch file rule 7). | The ADR-0009 beads |

## 15. Full examples

These examples show the format. They are not content. Their verification states are what the data supports today. No example is `native-verified`. The verb forms and the oblique noun form are agent knowledge with no source check.

### 15.1 Noun: కన్ను (eye), with the seed plural

The seed list gives కళ్ళు for "Eye". Batch 1 item B1 confirms that కళ్ళు is "eyes" and కన్ను is "eye". B1 does not confirm the register, the casual romanizations or the oblique form. So the state stays `agent-checked`. An open question also blocks `native-verified`: the linguist asks about కండ్లు. Is it a variant or another plural? Is it a matter of region or of register? Also, కన్నులు can be a literary plural. No region goes into the data without a cited source (section 9).

The casual list has no `kanu`. It is also a spelling of the verb root కను, so it would collide. So `kanu` is in `search_spellings`. The plural oblique కళ్ళ is not in the list yet. The validator gives a warning for `kallu`, because కల్లు (toddy) has the same casual spelling. The learner sees the first casual item as the main form: `kannu`, and `kallu` for the plural. The learner does not see the ISO form `kaḷḷu` as the main form.

`content/te/lexemes/te-kannu.json`:

```json
{
  "schema_version": 1,
  "type": "lexeme",
  "id": "te-kannu",
  "language": "te",
  "script": "కన్ను",
  "romanization_iso15919": "kannu",
  "romanization_casual": ["kannu"],
  "search_spellings": ["kanu"],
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
      "gloss_en": ["eyes"]
    },
    {
      "id": "te-kannu-oblique",
      "kind": "oblique",
      "features": { "number": "sg", "case": "obl" },
      "script": "కంటి",
      "romanization_iso15919": "kaṁṭi",
      "romanization_casual": ["kanti"],
      "gloss_en": ["eye (before another noun, as in eye doctor)"],
      "note": "Singular oblique. The plural oblique కళ్ళ is not listed yet."
    }
  ],
  "register": "neutral",
  "regions": [],
  "region_notes": null,
  "examples": [],
  "synonyms": [],
  "audio": [],
  "tts_text": null,
  "tags": ["body"],
  "sources": [
    {
      "source": "te-src-seed-body-parts",
      "locator": "Body Parts.md, row Eye",
      "supports": ["existence", "form"],
      "note": "The seed gives the plural కళ్ళు for Eye. Seed spelling: Kallu."
    }
  ],
  "questions": ["pending-kandlu"],
  "verification": {
    "state": "agent-checked",
    "reviewer": "linguist",
    "promoted_by": null,
    "evidence": [
      {
        "batch": "2026-12-05-seed-batch",
        "item": "B1",
        "reviewer": "ns-1",
        "covers": ["script", "meaning", "forms"],
        "targets": ["te-kannu-plural"],
        "revision": 1
      }
    ],
    "reopened": []
  },
  "revision": 1
}
```

### 15.2 Verb: తిను (to eat)

The core entry list has తిను as VRB-05. No batch has asked about it. The state is `draft`. The imperative singular has the same script as the headword. It is still a separate form, because a quiz can ask for the command form. The first casual item is the main form that the learner sees (`tinu`). A learner who types `thinu`, the second item, is correct, and the app then shows the other forms.

Note: the negative `tinanu` and the past `tinnanu` differ only by a double letter. They do not collide, because a quiz accepts listed forms only (design A).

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
      "kind": "finite",
      "features": { "person": "1", "number": "sg", "tense": "past", "polarity": "pos" },
      "script": "తిన్నాను",
      "romanization_iso15919": "tinnānu",
      "romanization_casual": ["tinnanu", "thinnanu"],
      "gloss_en": ["I ate"]
    },
    {
      "id": "te-tinu-past-3sg-m",
      "kind": "finite",
      "features": { "person": "3", "number": "sg", "gender": "m", "tense": "past", "polarity": "pos" },
      "script": "తిన్నాడు",
      "romanization_iso15919": "tinnāḍu",
      "romanization_casual": ["tinnadu", "thinnadu"],
      "gloss_en": ["he ate"]
    },
    {
      "id": "te-tinu-nonpast-1sg",
      "kind": "finite",
      "features": { "person": "1", "number": "sg", "tense": "non-past", "polarity": "pos" },
      "script": "తింటాను",
      "romanization_iso15919": "tiṁṭānu",
      "romanization_casual": ["tintanu", "thintanu"],
      "gloss_en": ["I eat", "I will eat"]
    },
    {
      "id": "te-tinu-prog-1sg",
      "kind": "finite",
      "features": { "person": "1", "number": "sg", "tense": "non-past", "aspect": "progressive", "polarity": "pos" },
      "script": "తింటున్నాను",
      "romanization_iso15919": "tiṁṭunnānu",
      "romanization_casual": ["tintunnanu", "thintunnanu"],
      "gloss_en": ["I am eating"]
    },
    {
      "id": "te-tinu-neg-1sg",
      "kind": "negative",
      "features": { "person": "1", "number": "sg", "polarity": "neg" },
      "script": "తినను",
      "romanization_iso15919": "tinanu",
      "romanization_casual": ["tinanu", "thinanu"],
      "gloss_en": ["I do not eat", "I will not eat"]
    },
    {
      "id": "te-tinu-proh-sg",
      "kind": "imperative",
      "features": { "person": "2", "number": "sg", "mood": "prohibitive", "polarity": "neg", "politeness": "plain" },
      "script": "తినకు",
      "romanization_iso15919": "tinaku",
      "romanization_casual": ["tinaku", "thinaku"],
      "gloss_en": ["do not eat! (to one person, informal)"]
    },
    {
      "id": "te-tinu-imp-sg",
      "kind": "imperative",
      "features": { "person": "2", "number": "sg", "mood": "imperative", "politeness": "plain" },
      "script": "తిను",
      "romanization_iso15919": "tinu",
      "romanization_casual": ["tinu", "thinu"],
      "gloss_en": ["eat! (to one person, informal)"]
    },
    {
      "id": "te-tinu-imp-pl",
      "kind": "imperative",
      "features": { "person": "2", "number": "pl", "mood": "imperative", "politeness": "polite" },
      "script": "తినండి",
      "romanization_iso15919": "tinaṁḍi",
      "romanization_casual": ["tinandi", "thinandi"],
      "gloss_en": ["eat! (polite, or to more than one person)"]
    },
    {
      "id": "te-tinu-infinitive",
      "kind": "infinitive",
      "script": "తిన",
      "romanization_iso15919": "tina",
      "romanization_casual": ["tina", "thina"],
      "register": "formal",
      "gloss_en": ["infinitive stem; used in తినాలి, తినవచ్చు, తినలేను"],
      "note": "Standalone use is formal or written. The stem is common in speech with modals."
    },
    {
      "id": "te-tinu-conj-participle",
      "kind": "conjunctive-participle",
      "script": "తిని",
      "romanization_iso15919": "tini",
      "romanization_casual": ["tini", "thini"],
      "gloss_en": ["having eaten"]
    },
    {
      "id": "te-tinu-verbal-noun",
      "kind": "verbal-noun",
      "script": "తినడం",
      "romanization_iso15919": "tinaḍaṁ",
      "romanization_casual": ["tinadam", "thinadam"],
      "accepted_spellings": ["తినటం"],
      "gloss_en": ["eating"]
    },
    {
      "id": "te-tinu-purposive",
      "kind": "purposive",
      "script": "తినడానికి",
      "romanization_iso15919": "tinaḍāniki",
      "romanization_casual": ["tinadaniki", "thinadaniki"],
      "accepted_spellings": ["తినటానికి"],
      "gloss_en": ["to eat (in order to eat)"]
    }
  ],
  "register": "neutral",
  "regions": [],
  "region_notes": null,
  "examples": ["te-ex-nenu-annam-tinnanu"],
  "synonyms": [],
  "audio": [],
  "tts_text": null,
  "tags": ["verbs", "food"],
  "sources": [],
  "questions": [],
  "note": "Forms are agent knowledge. The collector bead adds sources.",
  "verification": { "state": "draft", "reviewer": null, "promoted_by": null, "evidence": [], "reopened": [] },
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
  "tts_text": null,
  "tags": ["food"],
  "sources": [],
  "questions": [],
  "verification": { "state": "draft", "reviewer": null, "promoted_by": null, "evidence": [], "reopened": [] },
  "revision": 1
}
```

### 15.3 Kin rule: బావ for a man's wife's older brother

Batch 1 item D8 confirms the term: "always wife's older brother for man". D8 does not say if the brother is older than the wife or older than the man. So the age reference is an inference (`agent-inferred`), and B2-01 blocks `native-verified`. The evidence covers `kin-term` only, not `kin-path` or `kin-use`. The lexeme `te-bava` is not shown.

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
  "terms": [{ "id": "te-bava", "use": "both" }],
  "basis": "agent-inferred",
  "sources": [{ "source": "te-src-seed-relationships", "locator": "Relationships.md, row Bava" }],
  "questions": ["B2-01", "B2-16"],
  "note": "D8 confirms the term only. No batch has asked about use yet, so no evidence covers kin-use. The call form బావా waits for B2-16. The prefix e is provisional: older than the wife or older than the man is open (B2-01).",
  "verification": {
    "state": "agent-checked",
    "reviewer": "linguist",
    "promoted_by": null,
    "evidence": [
      {
        "batch": "2026-12-05-seed-batch",
        "item": "D8",
        "reviewer": "ns-1",
        "covers": ["kin-term"],
        "targets": ["W.eB"],
        "revision": 1
      }
    ],
    "reopened": []
  },
  "revision": 1
}
```

### 15.4 Source record: a seed list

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
  "note": "Raw list as received. Licensed under CC BY-SA 4.0. The speaker gave written permission (ADR-0007, Q3)."
}
```

### 15.5 The shape of a `native-verified` block

This block shows the shape only. The batch 3 names are placeholders. Do not copy this block into `content/`. It is for a lexeme with no forms, at revision 2. The PR that recorded A1 also applied the corrected spelling and made revision 2. So the A1 evidence has revision 2, and change rule 4 added a `reopened` item for `script` at revision 2. The A1 evidence still covers `script`, because coverage needs an evidence revision that is the same as or higher than the reopened revision. The batch 3 evidence came later, with no content change.

```json
{
  "verification": {
    "state": "native-verified",
    "reviewer": "ns-1",
    "promoted_by": "maintainer-1",
    "evidence": [
      {
        "batch": "2026-12-05-seed-batch",
        "item": "A1",
        "reviewer": "ns-1",
        "covers": ["script", "meaning"],
        "revision": 2
      },
      {
        "batch": "<batch-3-file>",
        "item": "<row>",
        "reviewer": "ns-1",
        "covers": ["register", "romanization"],
        "targets": ["te-koduku"],
        "revision": 2
      }
    ],
    "reopened": [{ "aspect": "script", "revision": 2 }]
  }
}
```

## Options considered

**File format and granularity**

| Option | Advantages | Disadvantages |
|---|---|---|
| **A. JSON, one file for each item (chosen)** | No merge conflicts between parallel agent PRs. Small diffs. Git history for each item. Prettier and JSON Schema already work. The kinship fixture is JSON. Same format as content packs. | Many small files (about 1 000 at G1). No comments, so authors use `note`. The validator must resolve references across files. |
| B. YAML, one file for each item | Comments. Less punctuation, so easier for a human to write. | Implicit typing (`no`, `on`, `1e3` change type). Two YAML parsers can disagree. A second format next to packs. Indentation errors in long Telugu lines are hard to see. |
| C. JSON, one file for each topic (an array) | Fewer files. A topic reads as one list. | Parallel collector beads edit the same file and conflict. A large diff hides one changed entry. |
| D. A database (SQLite or PostgreSQL) as source of truth, with an export | Real foreign keys. Queries. | People no longer review content like code in PRs. Agents need a database in each worktree. Against ADR-0001 (content as data in git). |

**Validator**

| Option | Advantages | Disadvantages |
|---|---|---|
| **A. TypeScript on Node with Ajv (chosen)** | Uses the same `normalizeTelugu`, `normalizeLatin` and transliteration as the app, so they cannot disagree. Node is already in CI and pre-commit. Easy to change for agents that write content. | Adds Ajv as a dependency. The Rust API does not use the checks. If the API later reads raw content, it needs its own types. |
| B. Rust binary with serde and the `jsonschema` crate | The API can use the same types. Strong typing. | A second Telugu normalizer in Rust that must match the TypeScript one byte for byte. Slower compile in pre-commit. The API reads content packs, not raw content, so shared types give little. |
| C. Python with `jsonschema` | Short scripts. | A third language and toolchain in CI and on every dev machine. A third normalizer. |

**Where verification lives**

| Option | Advantages | Disadvantages |
|---|---|---|
| **A. An object in each item, with evidence, aspects, targets and reopened items (chosen)** | The state and its proof are in the item. The validator checks the proof. A partial answer is recorded with no false `native-verified`. A record cannot cite the same answer twice. An old answer that the record has not cited yet can back changed text. The report and batch file rule 6 show it. | More fields. Authors must choose `covers` and `targets`. Seed items stay `agent-checked` until batch 3. |
| B. Flat `verification` and `reviewer` fields as in plan section 2 | Simple. Matches the plan words. | No link from a verified item to the answer. Nobody can check hard rule 7. A partial answer marks the whole item as verified. |
| C. A ledger in each review batch (a JSON list of item IDs and states) | One place for each batch. | Two sources of truth for the state. The app and the pack build must join two files. An item can change after the ledger and still look verified. |

**Search-only and accepted spellings**

| Option | Advantages | Disadvantages |
|---|---|---|
| **A. Three lists: `romanization_casual`, `search_spellings`, `accepted_spellings` (chosen)** | Each list has one use. Keyboard spec 6.4 rule 4 stays true as written. | Three lists to explain. An author can put a form in the wrong list. The validator finds duplicates, not intent. |
| B. Objects in `romanization_casual` with a `search_only` flag | One list. | Every reader must check the flag. A reader that forgets it accepts a wrong spelling in a quiz. |

**Kin rule model (question H6)**

| Option | Advantages | Disadvantages |
|---|---|---|
| **(a) Every rule is an explicit record, cousins and in-laws included (recommended)** | Matches the resolver in kinship spec section 6 and the fixture queries. Each rule has its own verification and its own answer. Simple resolver. | About 60 records for Telugu now, more later. The fixture check tests the transcription and the lookup, not a derivation. The fixture and the data come from the same spec tables, so the check is less independent. |
| (b) A derivation record type plus a resolver step. Example: rule P2 says that the spouse of a parent's sibling takes the term of the matching relative. | Fewer records. The rules P1 to P6 of the kinship spec become data. | A new record type, a rule engine and its tests. A derivation can be wrong for one path and correct for others. One answer cannot verify a derivation. More code before G1. |

**Spouse-path ages (question H1)**

| Option | Advantages | Disadvantages |
|---|---|---|
| **A. Prefixed paths as in the fixture, marked provisional, `agent-inferred`, `questions: ["B2-01"]` (recommended)** | Keeps the age difference between బావ and బావమరిది. Does not freeze the meaning before B2-01 (kinship spec section 2.1). Every answer fits with a data change only. | If the answer is "compared with the ego", bead i3w.22 rewrites 8 rules. |
| B. Freeze `e` and `y` as "compared with the previous person" for all paths | One fixed rule for the resolver. | Against the kinship spec recommendation. It looks like a fact about Telugu before the speaker answers. |
| C. Paths with no prefix and `rel_age_to_speaker` `any` until B2-01 | No guess in the data. | Loses the age difference. బావ and బావమరిది then match the same query. |

## Consequences

- **Good:**
  - Builders can write the schema files and the validator from this ADR (beads i3w.11, i3w.12, i3w.13, i3w.14).
  - A `native-verified` item always points to recorded answers that cover each aspect and each form or path. The validator checks hard rule 7 as far as a tool can.
  - A verified item cannot change silently. A change reopens the aspect and lowers the state. Audio changes do not affect it.
  - Parallel content PRs do not conflict, because each item is one file.
  - A new language is a new folder and a language module. IDs stay unique.
  - ADR-0006 and ADR-0009 get the fields they need: `audio[]`, `tts_text` and the `content/audio/` skip.
- **Bad:**
  - Most seed lexemes stay `agent-checked` until batch 3. G1 needs batch 3 to cover every seed lexeme and every form.
  - Many small files. A reader needs the validator summary to see the whole corpus.
  - The `covers` and `targets` choice is a judgment call. The linguist makes it. The human checks it in the PR.
  - Several protections depend on the human merge, not on the validator (section 10 lists them). The human must read the verification report of each content PR.
  - The human runs `content:promote` and merges one promotion PR for each verified batch (if H7 is accepted).
  - The validator depends on `@othertongue/lang-te/text`, which does not exist yet. Bead i3w.12 must build the normalizer first or at the same time.
- **Follow-up:**
  - Keyboard spec 6.3 rule 3: accepted forms come from `accepted_spellings[]` (and the form kinds of H8). Change after acceptance.
  - Plan section 2: add `search_spellings`, `accepted_spellings`, `regions`, `questions`, `audio` and `tts_text`. Say that `reviewer` is inside `verification`. Change after acceptance.
  - Kinship spec sections 5 and 6: the fixture value `batch1` maps to `native-answer`. The final field names are in this ADR.
  - Beads i3w.4 and i3w.23 tell agents to write "Krishna District, Andhra Pradesh" as the region. Under section 9 and ADR-0007, they drop the region (question H4).
  - Bead i3w.4 tells agents to mark `native-verified`. Under H7, agents record evidence and the human promotes. Bead i3w.4 also adds the `**Batch:**` and `**Reviewer:**` lines to batch 1. It adds `**Batch:** 2` and its own `**Reviewer:**` line to batch 2, and the row ID `B2-20` to the last row of batch 2. It merges before the `content` job is required (section 14, rule 7).
  - The `/review-packet` skill adds the verification report to the packet of each content PR (H10).
  - The content pack bead adds the list of shipped IDs, the alias stubs and the pack format with its own `schemaVersion`.
  - Bead mny is closed: the human chose design A (listed spellings only) and the casual spelling as the main display form (section 3). The first item of `romanization_casual[]` is that form. Bead aev changes the romanization spec (remove design B, define the main form and the other forms shown after an alternative), plan section 2, keyboard spec 6.3 and 6.4, and the curriculum. The `questions` field in this ADR answers the other part of mny.

## Questions for the human

| # | Question | Recommendation | Human decision (2026-12-06) |
|---|---|---|---|
| H1 | B2-01 is open. How do the 8 spouse's-sibling rules store the age (section 7)? | Option A: prefixed paths as in the fixture, marked provisional, with `basis` `agent-inferred` and `questions: ["B2-01"]`. Do not freeze the meaning of `e` and `y` after `W` or `H`. | **A.** |
| H2 | Aspect coverage (section 10): a lexeme is `native-verified` only when answers cover spelling, meaning, register, and the casual romanization and form details of every form. Accept that seed items stay `agent-checked` until batch 3? | Yes. Correctness comes first. The other choice (one answer verifies the whole item) marks unchecked forms as verified. | Agreed. |
| H3 | Add `questions` to the content model (bead mny asks this too)? | Yes. It blocks `native-verified` while a question is open. | Agreed. |
| H4 | Region labels: beads i3w.4 and i3w.23 say "Krishna District". ADR-0007 section 5 says region labels come from cited sources, never from what `ns-1` speaks. | Infer no region from the speaker. Beads i3w.4 and i3w.23 drop the region. A region claim needs a cited source that is not the native speaker (section 9). | Agreed. Use a region tag only when a source that is not the speaker supports it. |
| H5 | Respect forms (మామగారు, the గారు suffix from C6) are not a register value. Add a `politeness` field on the lexeme now? | Wait. Use `forms[]` with `features.politeness` and `note` until then. A new field later is an additive change. | Agreed. Use `forms[]` with `features` and `note` for now. |
| H6 | Kin rule model: (a) every rule is an explicit record, or (b) a derivation record type and a resolver step (section 7)? | (a). It is the simplest model. It matches the resolver and the fixture queries. Each rule gets its own answer. | **(a).** |
| H7 | Who writes `native-verified`? Hard rule 7 says agents do not mark content `native-verified`. (a) Only a human maintainer writes it, with `content:promote`. (b) Change hard rule 7 so that an agent can write it when it records an answer. | (a). It meets hard rule 7, with a human step added. The cost is one command and one promotion PR for each batch (change rule 8). | **(a).** |
| H8 | Form kinds and `compareAnswer`: which forms count as a correct answer for the headword? | `accepted_spellings[]` and forms of kind `short` and `colloquial`. Not `plural`, `finite`, `negative` or other verb forms. Ask the linguist about `vocative`. Accept the first list of form kinds in section 4. | Agreed. |
| H9 | Do you set branch protection to require up-to-date branches, applied to administrators too (section 14, rule 6)? Your yes is the human check of condition 1 in section 14, rule 7, because the validator cannot see settings. It is a condition of making `content` required. The repository belongs to a user account, so a merge queue is not available. | Yes. Set it first for the existing CI jobs (`main` has no protection today), then add `content` when rule 7 holds. It is a setting with no new tool. Cost: many agent PRs run in parallel, so each merge makes the other open PRs out of date. Each must update and run CI again before it can merge. You also cannot skip this rule as an administrator. If the churn costs too much, the other choice is to leave `content` not required and to read each content PR by eye. That choice loses the stop for duplicates. | Yes. Branch protection requires up-to-date branches for everyone. |
| H10 | Should every Review Packet of a content PR include the verification report (section 10): answers filled, evidence added, corrections, reopened items, demotions, promotions and re-promotions, removed questions? | Yes. It replaces several machine guards that could not be made exact. The human then sees each of these at merge. | Yes. |
| H11 | Must the scripts of kin-term lexemes be unique? The resolver test joins fixture terms to lexemes by script (section 7). | Yes, among lexemes that kin rules use. The validator reports two such lexemes with the same `script` as an error. | Yes. |
| H12 | Who transcribes the speaker's answers into the batch files: the human or an agent? If an agent does, hard rule 7 depends on trust at that step. | The human, as ADR-0007 section 5 already says ("the project owner commits the speaker's answers"). An agent PR that fills an answer cell is a BLOCKER. The report (list 2) shows every filled answer, so the human can check this at merge. | Yes. A human is responsible for collection and transcription. |
| H13 | Should the validator use git history (the CI job has `fetch-depth: 0`) to warn when a PR cites a row that was answered before the last `reopened` item that is already in the base, for an aspect and target that the evidence covers? A `reopened` item that the same PR adds does not count. So a correction in one PR gives no warning. | Yes, as a warning in the anomaly list, not an error. The validator compares the first-parent commit that made the row answered with the first-parent commit that added the `reopened` item. It finds the main gap of the simplified rules (an old answer backing changed text) at low cost. It needs no new field. In a shallow checkout the check is skipped with a notice. | Yes. |
| H15 | Does a `native-verified` kin rule need `sources`, as a lexeme does (native-verified rule 6)? | Yes. Then a rule that drops to `agent-checked` after a demotion still meets that row of the state table (it has `sources`). Most rules come from a seed list or a table of the kinship spec, so a source record exists. A rule with neither cites its own source in `sources`. The other choice lets a verified rule fall below the `agent-checked` conditions on demotion. | Changed. The source of a `native-verified` item is the native speaker. If a third-party source also exists, list it. |
| H16 | A row with two answer cells is not answered if one cell is `-` (batch file rule 4). So a valid answer in the other cell cannot back evidence. Is this intended? | Yes. It is the safe choice, because half an answer can mislead. The linguist asks one thing in each row, so the case is rare. If a row asks two things, split it into two rows in the next batch. | Agreed. |
| H17 | A wrongly transcribed answer is frozen in the batch file (batch file rule 5). Should a later PR be able to void it? | No. Add a new row and do not cite the old one. A void rule needs more machine rules, and the report already shows each answer for the human. The old row stays citable, so the human checks each citation in the report. | Agreed. |

H14 is decided, so it is not a question. The `reviewer` of an audio review record equals the `**Reviewer:**` line of its audio batch file (ADR-0009 section 3 rule 10). It is the same rule as for text evidence, so one check covers both. The numbers of the other questions stay as they are.

## Revisit when

- The native speaker answers B2-01 in a way that the three cases in section 7 do not cover.
- A second language needs a canonical romanization that is not ISO 15919, or a script field that is not one string.
- The speaker reviews in the app (ADR-0007 Q8). Then evidence needs a second kind next to review batch files.
- The corpus grows past about 20 000 files, or validation takes more than 30 seconds in pre-commit.
- The API needs to read raw content instead of content packs.
- The number of kin rules grows so large that model (a) is hard to review.
- A cited source shows a word that is specific to north coastal Andhra (Uttarandhra). Then add a `regions[]` value for it.
