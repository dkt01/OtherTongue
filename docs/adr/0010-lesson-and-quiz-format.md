# ADR-0010: Lesson and quiz format, and the lesson engine

- **Status:** Proposed
- **Date:** 2026-12-06
- **Deciders:** Project owner (human approver); architect-frontend
- **Bead:** OtherTongue-6l7.24
- **Decision record:** in the `--design` field of the bead. The human accepted the skeptic's cuts on 2026-12-06 (section 13). Q1 to Q5 are open. At the human's request, this text is written before the record is accepted.
- **Spec:** [docs/specs/lessons.md](../specs/lessons.md) (stub, to be completed in bead OtherTongue-6l7.48)

## Context

Phase 3 needs lessons, quizzes and a lesson player ([plan](../plan.md) Phase 3). The content of a lesson is Telugu text, audio and English teaching text. The schema for words, forms and example sentences exists ([ADR-0008](0008-content-schema.md)). It has no record for a lesson, a unit or a quiz.

These inputs give the requirements and the limits:

1. [curriculum.md](../curriculum.md) section 3: the Core track has units. Each unit has a speech strand and a script strand. The separate script path is a view of the script strands (section 4, A10). It needs no separate content.
2. [curriculum.md](../curriculum.md) section 5: the quiz types are recognition, recall, listening, typing, matching, order and tracing (A13).
3. [keyboard.md](../specs/keyboard.md) section 6.4: each quiz type sets `allowRomanized`. Recall accepts casual romanized answers for the whole Core track (curriculum A8, curriculum H2).
4. [keyboard.md](../specs/keyboard.md) 6.4 rule 8 and [romanization.md](../specs/romanization.md) section 4.1: the answer-conflict pool is the lexemes of the current quiz session. A refresher quiz is its own session.
5. [plan](../plan.md) section 3.4 and ADR-0008 section 10 ("What ships"): only `native-verified` items go into built-in lessons.
6. Curriculum A15: a lesson that has due reviews carries at most 3 new items. Each lesson with its reviews takes about 15 minutes or less.
7. [ADR-0003](0003-telugu-fonts.md): real-world fonts appear in lesson examples only. They ship in the content pack of the lesson that uses them.
8. [ADR-0002](0002-offline-storage-and-sync.md): content packs are read-only and versioned. Events refer to content by stable item ID. The UI works with no network.

Human decisions that this ADR applies. Do not change them here.

| # | Decision | Source |
|---|---|---|
| ADR-H1 | The alpha can ship draft lessons with a banner. Gate G3 still needs speaker approval. Bead OtherTongue-6l7.157 designs the alpha mode. | Human, 2026-12-06 (bead OtherTongue-6l7.157) |
| ADR-H2 | Refresher quizzes combine past lessons. Each refresher is its own quiz session for the answer-conflict pool. | Human, 2026-12-06 (bead OtherTongue-6l7.153) |
| ADR-H3 | Gate G3 covers Core units 1 to 9. | Human (bead OtherTongue-6l7.29, closed) |
| ADR-H4 | Alpha 0 is local only: no accounts, no sync, device text-to-speech, romanized recall, no on-screen keyboard. | Human, 2026-12-06 (bead OtherTongue-6l7.161) |
| ADR-H5 | Each lesson takes about 15 minutes or less, with its reviews. | Human, 2026-12-06 (curriculum A15) |
| ADR-H6 | "I accept all the skeptic's recommended simplification cuts" (section 13). | Human, 2026-12-06 (bead OtherTongue-6l7.24 notes) |

## Decision

Store the course as JSON records in `content/<lang>/`: one track record, one record for each unit and one record for each lesson. A lesson holds only structure and item IDs. All Telugu text, and all English text that makes a claim about Telugu, lives in records that carry an ADR-0008 `verification` object. A pure TypeScript state machine runs a lesson. It needs no server.

| # | Decision | Section |
|---|---|---|
| D1 | New record types `track`, `unit`, `lesson` and `note`. New `part_of_speech` value `akshara` for script items. New aspect `note`. All are additive changes to ADR-0008. | 1, 4 |
| D2 | A lesson file has no Telugu text and no free text about Telugu. It refers to lexeme, form, example and note IDs. | 3 |
| D3 | v1 quiz types: recognition, recall, listening and matching. Typing, order and tracing are not in v1. A later ADR decides them. | 5 |
| D4 | The verified state of a lesson is derived from its records and clips. It is not a stored field. | 6 |
| D5 | Strict mode: the pack holds only verified lessons. The build leaves out the other lessons and reports them. Bead OtherTongue-6l7.157 designs the alpha mode. | 6 |
| D6 | A lesson lists its `new_items`. More than 3 (more than 5 in the first lesson of the track) is a validator warning. | 7 |
| D7 | A refresher is an ordinary lesson with no new items and quiz steps that the author picks. | 8 |
| D8 | The lesson engine is a pure function of its input and the learner's actions. | 10 |

## 1. Files and records

```
content/te/
  tracks/<id>.json     Track: title and the ordered unit IDs
  units/<id>.json      Unit: title and the ordered lesson IDs
  lessons/<id>.json    Lesson (a refresher is a lesson too)
  notes/<id>.json      English teaching note, with verification
```

Rules:

1. ADR-0008 sections 1 and 2 apply: one record in one file, the file name is the ID, the folder matches `type`, every record has `language`.
2. ID prefixes: `te-track-`, `te-unit-`, `te-lesson-` and `te-note-`. A lexeme ID must not start with one of them (ADR-0008 section 2, item ID rule 4).
3. Lesson and unit IDs are stable, like item IDs. Progress events refer to them (ADR-0002, content packs, rule 15). After a lesson ships, keep its ID. A retired lesson stays in `content/shipped-ids.json` (ADR-0008 section 2).
4. `track`, `unit` and `lesson` records have no `revision` and no `verification`. They hold no text that needs a native speaker (section 3). A `note` record has both (section 4).
5. A unit belongs to one track. A lesson belongs to one unit. The validator reports an ID that is listed twice or not listed.

## 2. Track and unit records

| Record | Fields |
|---|---|
| `track` | `schema_version`, `type`, `id`, `language`, `title_en`, `units` (unit IDs in order) |
| `unit` | `schema_version`, `type`, `id`, `language`, `title_en`, `lessons` (lesson IDs in order) |

1. **Track order.** The track order is the order of `units`, then the order of `lessons` in each unit. "Earlier" in this ADR means earlier in track order.
2. v1 has one track: `te-track-core`. The Applied, Advanced and Digital-writing tracks are later work.
3. The separate script path is a filter: the lessons of the track with `strand` `script`, in track order (curriculum section 4). It has no record.
4. Unlock rules and the learning path screen belong to bead OtherTongue-6l7.68. The format does not lock lessons.

## 3. Lesson records and steps

| Field | Type | Rule |
|---|---|---|
| `schema_version`, `type`, `id`, `language` | | ADR-0008 section 2. `type` is `lesson`. |
| `strand` | enum | `speech` or `script` (curriculum section 3). |
| `title_en` | string | A short topic title, for example "Hello and my name". No claim about Telugu. |
| `new_items` | ref[] | The items that this lesson teaches for the first time. Empty for a refresher. |
| `steps` | step[] | The steps in order. 1 or more. |

A **ref** is the ID of a lexeme, a form or an example. ADR-0008 IDs are unique in the whole repository, so a plain ID string resolves with no type tag. A step of kind `note` refers to a note ID.

**Step kinds.**

| Kind | Fields | What the learner does |
|---|---|---|
| `present` | `items` (1 to 5 refs), `say_aloud` (boolean), `fonts` (font IDs, section 11) | Sees each item in script with its main casual romanization and meaning. Plays the audio. If `say_aloud` is true, says it aloud (not scored, curriculum section 3, rule 3). A dialogue is a `present` step with example refs in order. |
| `note` | `note` (a note ID) | Reads an English teaching note (section 4). |
| `quiz` | `quiz` (section 5) | Answers one quiz item. |

An item is **met** in a lesson if a `present` step of that lesson lists it. A form is met only if the step lists the form itself.

Rules:

1. **No Telugu in a lesson file.** The validator rejects any character of the Telugu block (U+0C00 to U+0C7F) in a `track`, `unit` or `lesson` file. So every Telugu string that a lesson shows comes from a record with `verification`.
2. **No free text about Telugu in a lesson file.** The only free text is `title_en`. Instructions such as "Listen and repeat" come from the UI message catalog, keyed by step kind and quiz type. They are not content.
3. Each item in `new_items` is met in the same lesson, before the first quiz step that refers to it.
4. **Earlier, in the same strand.** A quiz step refers only to items that are met in an earlier lesson of the same strand, or in an earlier step of the same lesson. This applies to targets, `choices`, `pairs` and `accepts`. The script path (curriculum A10) has only script lessons, so a script lesson cannot need a speech lesson. The reverse is also true.
5. An item is in `new_items` of at most one lesson in the track. A word that a script lesson reads after a speech lesson taught it is reading practice, not a new item (curriculum A15).
6. A superseded item is not a ref (ADR-0008 section 2, retired items, rule 7).
7. A lesson is linear. v1 has no branches and no optional steps.

## 4. Note records and script items

**Note record.** A note holds English teaching text: a grammar rule after examples (curriculum A12), a register or politeness note, or a culture note ([pedagogy.md](../pedagogy.md) principle P12).

| Field | Rule |
|---|---|
| `schema_version`, `type`, `id`, `language`, `revision` | ADR-0008 section 2. `type` is `note`. |
| `text_en` | English text. No Telugu block characters. No placeholders. |
| `items` | Refs that the note talks about, in order. The player shows them as a list under the text: script in a `lang="te"` span, the main casual romanization and the meaning. |
| `tags`, `sources`, `questions`, `note`, `superseded_by` | As in an ADR-0008 example record. |
| `verification` | ADR-0008 section 10. The required aspect is the new aspect `note`: fields `text_en` and `items`, with the order of `items` (Q5). |

The validator warns if an item of a note is not met before the `note` step (section 3).

**Script items.** A script lesson teaches script units as lexemes with `part_of_speech` `akshara` (Q3). Two new lexeme fields apply only to them: `akshara_kind` and `parts`.

| `akshara_kind` | What `script` holds | Example |
|---|---|---|
| `vowel` | The vowel letter | అ |
| `consonant` | The consonant with its inherent vowel | క |
| `syllable` | A consonant with a vowel sign (guninthalu) | మా |
| `vowel-sign` | The dependent sign on the carrier క | కా (teaches ా) |
| `anusvara` | ం on the carrier అ | అం |
| `visarga` | ః on the carrier అ | అః |
| `virama` | The visible virama on the carrier క | క్ |
| `doubled` | A consonant, virama and the same consonant | క్క |
| `conjunct` | A consonant, virama and another consonant (more for a stack) | స్త |

Rules:

1. **Carriers.** అ carries ం and ః, as in the letter chart. క carries the dependent vowel signs and the virama. The linguist bead confirms both carriers with the speaker.
2. **Parts.** A `doubled` or `conjunct` item has `parts`: the akshara IDs of its consonants, in written order. The validator checks that `script` is the parts joined with the virama U+0C4D. The other kinds have no `parts`.
3. **ID.** The ID is `te-akshara-` and the ISO 15919 form of the taught unit, folded to ASCII, for example `te-akshara-ta-retroflex` for ట. A sign item names the sign, not the carrier, for example `te-akshara-sign-aa`. Never make the ID from the casual form, because casual forms merge sounds. The ID matches ADR-0008 item ID rule 1 (`^[a-z0-9-]{1,64}$`). The spec gives the fold table.
4. **Text.** ADR-0008 D11 applies: NFC and no invisible format characters. U+200C and U+200D are an error in an akshara `script`, not a warning.
5. **Audio.** A letter clip says the syllable inside a carrier word frame, from `tts_text`. A TTS model says a lone syllable badly. The spec gives the frame. Every letter clip needs native listening (ADR-0006 D4) before strict mode uses it.
6. **Quizzes (Q3).** An akshara is tested only by recognition, listening and matching. The validator rejects a `recall` step with an akshara target or an akshara in `accepts`. It rejects a `gloss` prompt on an akshara target, because the gloss names the sound.
7. **Romanization.** Romanized recall never asks for an akshara. So akshara are exempt from the sibling rule (romanization.md section 5, rule 3) and from the warning of ADR-0008 section 12, rule 7.
8. The dictionary and search do not show akshara.
9. **Visarga.** ః is recognition only. It joins the curriculum S5 rare letters in unit 9. ఋ, ృ, ఘ, ఝ, ఠ, ఢ, ఙ and ఞ stay recognition only (curriculum A5).
10. Telugu digits use `numeral`, as now. The spec gives the gloss wording (for example "the letter ka").

## 5. Quiz types

A quiz step has a `type` and the fields of that type. A **facet** is one side of an item: `script`, `audio`, `gloss` or `romanization` (the main casual form).

| Type | v1 | Fields | Answer | `allowRomanized` |
|---|---|---|---|---|
| `recognition` | yes | `target`, `prompt` facet, `answer` facet, `choices` (2 or 3 other refs) | Pick one choice | `false` (no typed answer) |
| `recall` | yes | `target` (a lexeme or a form), `prompt` facet (`gloss`, `audio` or `script`), `accepts` (optional refs) | Type the word | `true` (curriculum A8). Script answers also count (keyboard.md 6.3). |
| `listening` | yes | `target`, `answer` facet, `choices` (2 or 3 other refs) | Hear the audio, pick one choice | `false` (no typed answer) |
| `matching` | yes | `pairs` (2 to 5 refs), `left` facet, `right` facet | Pair each left side with its right side | `false` (no typed answer) |
| `typing`, `order`, `tracing` | no | Not in v1. A later ADR decides. | | A later ADR decides. |

Rules:

1. `allowRomanized` is one constant for each quiz type, in one table in code. It is not a field in a lesson. v1 has no key for each track.
2. `prompt` and `answer` are different facets. A `listening` prompt is always `audio`. In v1 a listening step is answered by a pick only.
3. **Recall targets.** A recall target is a lexeme or a form, never an example. A `script` prompt is allowed only in a `script` lesson, and never with an akshara target (section 4).
4. **Gloss prompts.** A step with a `gloss` prompt shows a disambiguator from the record beside the gloss: the register and, for a kin term, the kin path from its kin rule. The validator warns when two lexemes in the same track have the same `gloss_en`.
5. **Accepts.** A recall step can list other refs whose answers also count, for example a synonym. The engine adds their accept sets to the target's accept set.
6. The answer choices are authored refs, not generated. So the native speaker sees every choice in its own record. The engine shuffles the order with a seed (section 10).
7. **Distinct choices.** In one step, the facet values on the screen are all different: the target and its `choices` on the `answer` facet, and the `pairs` on each side. The validator rejects a step that breaks this.
8. If the learner cannot use audio, a step with an `audio` facet offers a skip with no penalty ([ADR-0006](0006-tts-model-credits-and-clip-replacement.md) D12, rule 1).
9. A type that is not in v1 is not in the schema enum. The validator rejects it.
10. Speaking is not a quiz type. `say_aloud` steps are not scored.

## 6. Verified state and strict mode

**Derived verified state.** The pack build computes the state of each lesson. A lesson is **verified** if both are true:

1. Every record that the lesson refers to is `native-verified`. This covers `new_items`, `present` items, notes and their `items`, quiz targets, `choices`, `pairs` and `accepts`. A form counts by the state of its lexeme (ADR-0008 section 4).
2. Every clip that the lesson plays is `approved` (ADR-0006 D4).

Otherwise the lesson is **draft**. The state is not a field in the lesson file, because a stored value goes stale when an item is demoted. The speaker approves items through ADR-0008 evidence and promotion. No lesson-level approval exists.

**Strict mode (Q4).** Strict mode rules the gate G3 build and every build after G3.

1. A ref to a `draft` record is a validator error.
2. The pack build leaves out each lesson that is not verified. It also leaves out a lesson that needs an item that is met only in left-out lessons. It repeats this until nothing changes. So strict mode never ships a built-in lesson with an item that is not `native-verified`.
3. The validator (`npm run content:validate`) and the pack build print each left-out lesson, with the refs and clips that make it draft. This is a report, not a failure, so lessons with `agent-checked` items can merge. Native speaker batch beads use the list, lowest confidence first ([factory.md](../factory.md) section 5, human decision 2026-12-06).
4. The pack manifest records the mode (field name in the spec). The release workflow refuses a manifest whose mode is `alpha`.
5. Before G3, the human checks that the strict build leaves out no lesson of units 1 to 9 (ADR-H3).

**Alpha mode.** Bead OtherTongue-6l7.157 designs it: the draft flag for each lesson and each clip, the banner "Draft lesson, not yet checked by a native speaker", how the build selects the mode, and the label rule of [factory.md](../factory.md) section 5. This ADR does not decide them.

Question for bead OtherTongue-6l7.157: in an alpha pack, a draft lesson can have items with no clip. On a device with no Telugu voice, this ADR proposes that listening steps use the skip of ADR-0006 D12, rule 1. That conflicts with D12 rule 4 (see Consequences).

## 7. New-item budget and lesson length

1. A lesson has at most 3 entries in `new_items` (curriculum A15). The first lesson of the track has no due reviews, so it has at most 5. More is a validator warning, not an error, because the numbers are estimates (bead OtherTongue-6l7.48).
2. Due reviews do not appear in the lesson file. The SRS ADR (bead OtherTongue-6l7.25) decides how many go into a lesson. Bead OtherTongue-6l7.66 adds them. The engine puts them at the start (section 10).
3. The 15-minute limit is a design guess. The alpha test measures the real time.

## 8. Refresher quizzes

1. A refresher is an ordinary lesson. Its `new_items` is empty. The author picks its quiz steps from items met in earlier lessons of the same strand (section 3, rule 4). The author can copy quiz steps from those lessons.
2. **Placement (Q2).** The author puts a refresher at the end of each stage (curriculum section 3), one for each strand that the stage has.
3. A refresher is one quiz session, like any lesson (section 9). Its pool is the targets of its steps.
4. Its verified state follows section 6, like any lesson.

## 9. Quiz session and answer-conflict pool

1. **Session.** One run of one lesson is one quiz session. Due reviews that the engine adds to a lesson are part of its session. A review session outside lessons (bead OtherTongue-6l7.67) is its own session.
2. **Pool.** The pool has one entry for each item that the quiz steps of the session ask for: each `target` and each item of `pairs`. A form counts as its lexeme. An example counts as itself. `choices` are not in the pool ([romanization.md](../specs/romanization.md) section 4.1).
3. **Accept set of an entry.** The accept set of a lexeme entry is the union of the lexeme's set and the sets of the forms of that lexeme that the session asks for (romanization.md section 4.1).
4. For a recall answer, the engine passes the accept sets of the other pool entries as `otherAcceptSets` ([keyboard.md](../specs/keyboard.md) 6.3). Scoring of `ambiguous` follows keyboard.md 6.4 rule 8.

## 10. Lesson engine

The engine is a TypeScript module in `apps/web` with no UI and no I/O. The spec gives the API. The shape:

```ts
startLesson(input: LessonInput): EngineState;
advance(state: EngineState, action: Action): { state: EngineState; events: EngineEvent[] };
// Action: continue | answer(value) | skip | reveal
```

Rules:

1. **Pure.** No clock, no network, no storage, no `Math.random`. A seeded generator makes the choice order. The caller passes the seed, the pack data, the due review steps and `compareAnswer`.
2. **Injected compare.** The engine does not import `lang-te`. The caller injects `compareAnswer`, so tests can use a stub.
3. **Same input, same result.** The same input and the same actions give the same state and the same events. Property tests check this (bead OtherTongue-6l7.54).
4. **No resume in v1.** The state is plain JSON, but the player does not save it. If the learner leaves a lesson, the lesson starts again next time.
5. **Outcomes.** Each scored step ends with one outcome: `correct` (`exact` or `variant`), `wrong` (`near`, `wrong`), `hint` (two `ambiguous` answers, or `reveal`) or `skipped`. One `ambiguous` answer or one `wrong-script` answer asks again with no outcome.
6. **Events.** The engine returns event intents. It does not store them. The caller stamps `occurredAt` and appends them ([ADR-0002](0002-offline-storage-and-sync.md), user event log). Intents: `lesson.started`, one review record for each scored outcome except `skipped`, and `lesson.completed`.
7. **Review records.** Each review record carries the item ref, the quiz type, the prompt facet and the answer facet. So the SRS can schedule each item and facet. Bead OtherTongue-6l7.26 gives the payloads: IDs, numbers and enum values only.
8. **Completion.** A lesson is complete when the learner reaches the last step. v1 has no pass mark. A learner can redo any lesson (bead OtherTongue-6l7.70).
9. The engine does not know about draft state.

## 11. Fonts

1. A `present` step can list `fonts`: real-world font IDs from [ADR-0003](0003-telugu-fonts.md) ("Real-world lesson fonts"). The step shows each item in the primary font, then in each listed font.
2. The spec gives the closed list of font IDs. The validator rejects an unknown ID.
3. The pack build adds each font file that a lesson in the pack names (bead OtherTongue-6l7.51). ADR-0003 rules 1 to 4 apply, including the fallback to the primary font.
4. v1 uses real-world fonts in `present` steps only. Quiz steps use the primary font.

## 12. Offline and Alpha 0

1. The format needs no server. A lesson, its records and its fonts are all in the content pack. The engine runs on the device.
2. Alpha 0 has no sync and no accounts. The caller appends the engine events to the local event log only.
3. Alpha 0 has no on-screen keyboard. Recall accepts casual romanized answers and Telugu typed with the system keyboard (keyboard.md 6.3 and 6.4).
4. Alpha 0 audio (the device voice) belongs to beads OtherTongue-6l7.157 and OtherTongue-6l7.158.
5. How Alpha 0 delivers the pack file belongs to the pack build bead. The lesson format does not change.

## 13. What v1 cuts

**Cuts the human accepted** (ADR-H6, 2026-12-06):

1. No refresher sampling at run time. A refresher is an ordinary lesson with quiz steps that the author picks (section 8). No `kind`, `draws_from`, `size`, seeded sample or inherited draft state.
2. No `{n}` placeholder in notes. A note shows its `items` as a list under the text (section 4).
3. No key for each track for `allowRomanized`. One constant for each quiz type (section 5).
4. No fixed rules for typing, order and tracing. They are not in v1. A later ADR decides.
5. No 30-step warning.
6. No promise that a new language adds only a module. `compareAnswer` stays injected for tests.
7. Alpha mode moves to bead OtherTongue-6l7.157. This ADR keeps the derived verified state and strict mode (section 6).
8. No mid-lesson resume. A restart is fine (section 10).

**Other cuts:**

| Cut | Why it is safe | Later |
|---|---|---|
| Tracing quizzes (Q1) | Curriculum units 3, 4, 5 and 6 list tracing. Matching and recognition cover the skill (curriculum A13 alternatives). The curriculum changes. | A later ADR |
| Typing and order quizzes | Order is in units 11 to 17. Typing is a preview in units 13 and 17. Units 1 to 9 use neither. | A later ADR |
| Typed listening (dictation) | Listening is a pick only in v1. Recall with an `audio` prompt covers typed answers. | Additive |
| Generated distractors | Authored choices are reviewed. Generated ones are not. | Additive |
| Real-world fonts in quiz steps | `present` steps meet curriculum section 3, rule 7. | Additive |
| Matching a kin term to a kin path | Unit 8 ([curriculum.md](../curriculum.md) section 6, unit 8 quiz types) matches terms to meanings instead. A gloss prompt shows the kin path (section 5, rule 4). The curriculum changes. | A later ADR |
| Pass mark, retry queue, branches | Redo and the SRS schedule cover practice. | Revisit after the alpha |
| A stored `verified` field on a lesson | The derived state cannot go stale. | None |

## Options considered

| Option | Advantages | Disadvantages |
|---|---|---|
| A. Lessons refer to verified records; notes are records (chosen) | One verification path for all Telugu. Lesson files need no native review. Small diffs. | A new `note` record type. Each note needs a batch row. |
| B. Telugu text and notes inside lesson files | Fewer files. | A second verification path with its own evidence rules. |
| C. A stored `verified` or `approved_by` field on each lesson | Simple to read. | Goes stale when an item is demoted. A second approval step for the speaker. |
| D. One course file | One place to read the order. | Merge conflicts between parallel content beads. |
| E. A new `letter` record type | Exact field names for letters. | Duplicates IDs, audio, romanization and verification rules. `akshara` reuses them. |
| F. Generated quizzes from item data | Less authoring. | The speaker does not see the choices. Harder to test. |
| G. Refreshers sampled at run time | Less authoring for refreshers. | A sample rule, a seed and an inherited draft state. The human cut it (ADR-H6). |

## Consequences

- **Good:**
  - Every Telugu string in a lesson has ADR-0008 verification. One validator and one review flow cover lessons.
  - The verified state follows the items with no extra work. A promotion adds the lesson to the next strict pack.
  - The engine is easy to test and runs offline on every target.
  - Agent-checked lessons can merge. The strict pack still ships only verified lessons.
- **Bad:**
  - Authors write choices and notes as records. This is more files than inline text.
  - Notes add rows to native speaker batches (Q5).
  - A strict pack can have gaps until the speaker verifies the items.
- **Amendments that other documents need** (not made in this PR; ADR rule 3):
  - [ADR-0008](0008-content-schema.md) sections 1, 2, 3, 10 and 13: the additive changes of D1, the `akshara_kind` and `parts` fields, and a `note` aspect row in section 10 (fields `text_en` and `items`, order included). Bead OtherTongue-6l7.48 writes the additive amendment note (ADR-0008 section 13, rule 4).
  - [curriculum.md](../curriculum.md): tracing out of units 3 to 6 (Q1); unit 8 matches terms to meanings; refreshers and lesson counts (Q2); ః in S5 and unit 9.
  - [plan](../plan.md) Phase 3: the quiz list "recognition, recall, listening, typing" defers typing (and order).
  - [romanization.md](../specs/romanization.md) section 5, rule 3: the akshara exemption. Section 4.1 and [keyboard.md](../specs/keyboard.md) 6.4 rule 8: replace "Refresher quizzes are not designed yet" with a link here.
  - Bead OtherTongue-6l7.161 (Alpha 0 milestone) lists order quizzes. Order is not in v1.
- **Amendments for the alpha case** (bead OtherTongue-6l7.157 decides and makes them):
  - [ADR-0006](0006-tts-model-credits-and-clip-replacement.md) D4 rule 6 (approved clips only), D9 rule 6 (no device voice for pack items), D10 rule 6 (labels: the draft banner) and D12 rule 4 (no listening-only exercise without a clip).
  - [ADR-0009](0009-generated-audio-build-storage-and-pinning.md) status table, row `screened`.
  - ADR-0008 section 10 "What ships" and [plan](../plan.md) section 3.4.
- **Follow-up:**
  - Bead OtherTongue-6l7.48 completes [docs/specs/lessons.md](../specs/lessons.md) and adds the checks.
  - Bead OtherTongue-6l7.49: strict mode in the pack build, the mode field in the manifest and the release check.
  - Bead OtherTongue-6l7.54: the engine. Beads OtherTongue-6l7.25 and OtherTongue-6l7.26: the SRS ADR and the event payloads (sections 7, 9 and 10).
  - Bead OtherTongue-6l7.157: the alpha mode and the alpha-case amendments.
  - New bead: the curriculum, plan, romanization and keyboard amendments above, after the human answers Q1 to Q5.

## Questions for the human

These are orchestrator defaults. The human has not confirmed them.

| # | Question | Default |
|---|---|---|
| Q1 | Cut tracing from v1? Curriculum units 3 to 6 list it, so the curriculum changes. | Cut. Matching and recognition cover the skill. |
| Q2 | One refresher for each stage instead of one for each unit (section 8)? Section 3 rule 4 keeps a lesson in one strand, so a stage needs one refresher for each strand. That gives 4 for units 1 to 9, not 2. | Yes, one for each stage and strand. |
| Q3 | Script items as `akshara` lexemes, tested only by recognition, listening and matching, never by romanized recall (section 4)? | Yes. |
| Q4 | Strict mode leaves out lessons that are not verified and reports them, instead of failing the build. The release workflow refuses an alpha manifest (section 6). | Yes. Agent-checked lessons can then merge. |
| Q5 | Notes are records that the speaker verifies, with a `note` aspect row in each batch (section 4)? | Yes. |

## Revisit when

- The alpha shows that lessons take much more or less than 15 minutes.
- Authors need branches or adaptive steps.
- A second language needs a quiz type that the four v1 types cannot express.

## Links

- Spec: [docs/specs/lessons.md](../specs/lessons.md)
- [curriculum.md](../curriculum.md), [keyboard.md](../specs/keyboard.md), [romanization.md](../specs/romanization.md)
- [ADR-0002](0002-offline-storage-and-sync.md), [ADR-0003](0003-telugu-fonts.md), [ADR-0006](0006-tts-model-credits-and-clip-replacement.md), [ADR-0008](0008-content-schema.md), [ADR-0009](0009-generated-audio-build-storage-and-pinning.md)
