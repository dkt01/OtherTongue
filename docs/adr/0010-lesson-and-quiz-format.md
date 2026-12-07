# ADR-0010: Lesson and quiz format, and the lesson engine

- **Status:** Proposed
- **Date:** 2026-12-06
- **Deciders:** Project owner (human approver); architect-frontend
- **Bead:** OtherTongue-6l7.24
- **Decision record:** not accepted yet. It is in the `--design` field of the bead. The skeptic answer and the human scope answer are open.
- **Spec:** [docs/specs/lessons.md](../specs/lessons.md) (stub, to be completed in bead OtherTongue-6l7.48)

## Context

Phase 3 needs lessons, quizzes and a lesson player ([plan](../plan.md) Phase 3). The content of a lesson is Telugu text, audio and English teaching text. The schema for words, forms and example sentences exists ([ADR-0008](0008-content-schema.md)). It has no record for a lesson, a unit or a quiz.

These inputs give the requirements and the limits:

1. [curriculum.md](../curriculum.md) section 3: the Core track has units. Each unit has a speech strand and a script strand. The separate script path is a view of the script strands (section 4). It needs no separate content.
2. [curriculum.md](../curriculum.md) section 5: the quiz types are recognition, recall, listening, typing, matching, order and tracing. Tracing always has a non-gesture alternative (A13).
3. [keyboard.md](../specs/keyboard.md) section 6.4: each quiz type sets `allowRomanized`. Recall accepts casual romanized answers for the whole Core track (curriculum A8, H2).
4. [keyboard.md](../specs/keyboard.md) 6.4 rule 8 and [romanization.md](../specs/romanization.md) section 4.1: the answer-conflict pool is the lexemes of the current quiz session. A refresher quiz is its own session.
5. [plan](../plan.md) section 3.4 and ADR-0008 section 10 ("What ships"): only `native-verified` items go into built-in lessons.
6. Curriculum A15: a lesson that has due reviews carries at most 3 new items. Each lesson with its reviews takes about 15 minutes or less.
7. [ADR-0003](0003-telugu-fonts.md): real-world fonts appear in lesson examples only. They ship in the content pack of the lesson that uses them.
8. [ADR-0002](0002-offline-storage-and-sync.md): content packs are read-only and versioned. Events refer to content by stable item ID. The UI works with no network.

Human decisions that this ADR applies. Do not change them here.

| # | Decision | Source |
|---|---|---|
| H1 | The alpha can ship lessons without native speaker approval if each draft lesson shows a clear notice (a banner for each lesson). The banner goes when the speaker approves. Gate G3 still needs speaker approval. | Human, 2026-12-06 (project memory `draft-lessons-alpha-human-2026-12-06`) |
| H2 | Refresher quizzes combine past lessons. Each refresher is its own quiz session for the answer-conflict pool. | Human, 2026-12-06 (bead OtherTongue-6l7.153) |
| H3 | Gate G3 covers Core units 1 to 9. | Human (bead OtherTongue-6l7.29, closed) |
| H4 | Alpha 0 is local only: no accounts, no sync, device text-to-speech, romanized recall, no on-screen keyboard. Alpha 1 adds accounts, sync, the keyboard and Parler audio. | Human, 2026-12-06 (same memory as H1) |
| H5 | Each lesson takes about 15 minutes or less, with its reviews. | Human, 2026-12-06 (project memory `lesson-length-human-2026-12-06`) |

## Decision

Store the course as JSON records in `content/<lang>/`: one track record, one record for each unit and one record for each lesson. A lesson holds only structure and item IDs. All Telugu text, and all English text that makes a claim about Telugu, lives in records that carry an ADR-0008 `verification` object. A pure TypeScript state machine runs a lesson. It needs no server.

| # | Decision | Section |
|---|---|---|
| D1 | New record types `track`, `unit`, `lesson` and `note`. New `part_of_speech` value `akshara` for script items. All are additive changes to ADR-0008. | 1, 4 |
| D2 | A lesson file has no Telugu text and no free text about Telugu. It refers to lexeme, form, example and note IDs. | 3 |
| D3 | v1 quiz types: recognition, recall, listening and matching. Typing, order and tracing are reserved, with fixed rules. | 5 |
| D4 | The verified state of a lesson is derived from its records and clips. It is not a stored field. | 6 |
| D5 | The pack build and the validator have two lesson modes: `strict` (gate G3 and later) and `alpha` (draft lessons with a banner). | 6 |
| D6 | A lesson lists its `new_items`. More than 3 (more than 5 in the first lesson of the track) is a validator warning. | 7 |
| D7 | A refresher is a lesson of kind `refresher`. It draws a sample of authored quiz steps from earlier lessons. | 8 |
| D8 | The lesson engine is a pure function of its input and the learner's actions. | 10 |

## 1. Files and records

```
content/te/
  tracks/<id>.json     Track: title and the ordered unit IDs
  units/<id>.json      Unit: title and the ordered lesson IDs
  lessons/<id>.json    Lesson or refresher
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
| `kind` | enum | `lesson` or `refresher` (section 8). |
| `strand` | enum | `speech` or `script` (curriculum section 3). |
| `title_en` | string | A short topic title, for example "Hello and my name". No claim about Telugu. |
| `new_items` | ref[] | The items that this lesson teaches for the first time. Empty for a refresher. |
| `steps` | step[] | The steps in order. Required for kind `lesson`. Not allowed for kind `refresher`. |
| `draws_from`, `size` | | Kind `refresher` only (section 8). |

A **ref** is the ID of a lexeme, a form or an example. ADR-0008 IDs are unique in the whole repository, so a plain ID string resolves with no type tag. A step of kind `note` refers to a note ID.

**Step kinds.**

| Kind | Fields | What the learner does |
|---|---|---|
| `present` | `items` (1 to 5 refs), `say_aloud` (boolean), `fonts` (font IDs, section 11) | Sees each item in script with its main casual romanization and meaning. Plays the audio. If `say_aloud` is true, says it aloud (not scored, curriculum section 3, rule 3). A dialogue is a `present` step with example refs in order. |
| `note` | `note` (a note ID) | Reads an English teaching note (section 4). |
| `quiz` | `quiz` (section 5) | Answers one quiz item. |

Rules:

1. **No Telugu in a lesson file.** The validator rejects any character of the Telugu block (U+0C00 to U+0C7F) in a `track`, `unit` or `lesson` file. So every Telugu string that a lesson shows comes from a record with `verification`.
2. **No free text about Telugu in a lesson file.** The only free text is `title_en`. Instructions such as "Listen and repeat" come from the UI message catalog, keyed by step kind and quiz type. They are not content.
3. Each item in `new_items` appears in a `present` step of the same lesson, before the first quiz step that asks for it.
4. A quiz step asks only for items that are in `new_items` of this lesson or of an earlier lesson.
5. An item is in `new_items` of at most one lesson in the track.
6. A superseded item is not a ref (ADR-0008 section 2, retired items, rule 7).
7. A lesson is linear. v1 has no branches and no optional steps.

## 4. Note records and script items

**Note record.** A note holds English teaching text: a grammar rule after examples (curriculum A12), a register or politeness note, or a culture note ([pedagogy.md](../pedagogy.md) principle P12).

| Field | Rule |
|---|---|
| `schema_version`, `type`, `id`, `language`, `revision` | ADR-0008 section 2. `type` is `note`. |
| `text_en` | English text. No Telugu block characters. A placeholder `{n}` shows item `n` of `items` (1-based) in script, with its main casual romanization, in a `lang="te"` span. |
| `items` | Refs that the note talks about, in placeholder order. |
| `tags`, `sources`, `questions`, `note`, `superseded_by` | As in an ADR-0008 example record. |
| `verification` | ADR-0008 section 10. The required aspect is `text`, which covers `text_en` and `items` for a note. |

**Script items.** Script lessons teach letters, vowel signs on a carrier consonant, the anusvara and doubled consonants. Each such item is a lexeme with `part_of_speech` `akshara`. Examples: the letter క, the syllable కా that teaches the sign ా. The lexeme fields of ADR-0008 apply with no change: `script`, `romanization_iso15919`, `romanization_casual`, `gloss_en` (for example "the letter ka"), `register` `neutral`, `audio` and `verification`. Telugu digits use `numeral`, as now. The spec gives the ID convention and the gloss wording.

## 5. Quiz types

A quiz step has a `type` and the fields of that type. A **facet** is one side of an item: `script`, `audio`, `gloss` or `romanization` (the main casual form).

| Type | v1 | Fields | Answer | `allowRomanized` |
|---|---|---|---|---|
| `recognition` | yes | `target`, `prompt` facet, `answer` facet, `choices` (2 or 3 other refs) | Pick one choice | Not used (no typed answer). The type passes `false`. |
| `recall` | yes | `target`, `prompt` facet (`gloss` or `audio`) | Type the word | `true` in the Core track (curriculum A8, H2). Script answers also count (keyboard.md 6.3). |
| `listening` | yes | `target`, `answer` facet, `choices` (2 or 3 other refs) | Hear the audio, pick one choice | Not used. The type passes `false`. |
| `matching` | yes | `pairs` (2 to 5 refs), `left` facet, `right` facet | Pair each left side with its right side | Not used. The type passes `false`. |
| `typing` | reserved | (spec, later) | Type Telugu with the on-screen keyboard | `false` (keyboard.md section 13, Q2) |
| `order` | reserved | (spec, later) | Put words or letters in order | Not used (no typed answer) |
| `tracing` | reserved | (spec, later) | Trace a letter with a finger | Not used. Must name an `alternative` quiz step of type `matching` or `recognition` with the same target (curriculum A13). |

Rules:

1. `allowRomanized` comes from the quiz type and the track. It is not a field in a lesson. The engine reads it from one table in code. A later track can set its own value (for example script only in the Digital-writing track).
2. `prompt` and `answer` are different facets. A `listening` prompt is always `audio`.
3. The answer choices are authored refs, not generated. So the native speaker sees every choice in its own record. The engine shuffles the order with a seed (section 10).
4. If the learner cannot use audio, a step with an `audio` facet offers a skip with no penalty ([ADR-0006](0006-tts-model-credits-and-clip-replacement.md) D12, rule 1).
5. A reserved type is not in the v1 schema enum. The validator rejects it. The bead that builds the type adds it as an additive change. Units 1 to 9 do not use typing or order (curriculum section 5).
6. Speaking is not a quiz type. `say_aloud` steps are not scored.

## 6. Verified state, strict mode and alpha mode

**Derived verified state.** The pack build computes the state of each lesson. A lesson is **verified** if all of these are true:

1. Every record that the lesson refers to is `native-verified`. This covers `new_items`, `present` items, notes and their `items`, quiz targets, `choices` and `pairs`. A form counts by the state of its lexeme (ADR-0008 section 4).
2. Every clip that the lesson plays is `approved` (ADR-0006 D4).

Otherwise the lesson is **draft**. A refresher is draft if one of its `draws_from` lessons is draft. The state is not a field in the lesson file, because a stored value goes stale when an item is demoted.

**Modes.** The validator (`npm run content:validate`) and the pack build take `--lessons strict` or `--lessons alpha`. The default is `strict`.

| Rule | `strict` | `alpha` |
|---|---|---|
| A ref to a `draft` record | Error | Error |
| A ref to an `agent-checked` record | Error | Allowed. The lesson is draft. |
| A clip in state `screened` | Error | Allowed in a draft lesson |
| A pack item with no clip, spoken by the device voice | Not allowed | Allowed in a draft lesson, if the device has a Telugu voice (ADR-0006 D9 rules 1 to 5) |
| Pack field `draft` on the lesson | Always `false` | `true` for a draft lesson |
| Who uses it | The gate G3 build and every build after G3 | Alpha 0 and Alpha 1 builds, and the CI `content` job before G3 |

Rules:

1. In strict mode, the validator rejects a built-in lesson that refers to a record that is not `native-verified`. The pack build stops.
2. The pack manifest records the mode (field name in the spec). A strict pack never has a draft lesson.
3. The lesson player shows a draft banner on every draft lesson. The banner is visible text, not color alone ([ADR-0006](0006-tts-model-credits-and-clip-replacement.md) D10, rule 6). It says that a native speaker has not checked the lesson yet. The ux-designer writes the wording.
4. The banner goes when a new pack has the lesson as verified. The speaker approves items through ADR-0008 evidence and promotion. No lesson-level approval exists.
5. The validator prints the list of draft lessons with the refs that make each one draft. The native speaker batch beads use it, lowest confidence first (project memory `native-review-priority-2026-12-06`).
6. Before G3, the human runs the strict build. If it fails, G3 is not ready.

## 7. New-item budget and lesson length

1. A lesson has at most 3 entries in `new_items` (curriculum A15). The first lesson of the track has no due reviews, so it has at most 5. More is a validator warning, not an error, because the numbers are estimates (bead OtherTongue-6l7.48).
2. A lesson has at most 30 steps. More is a warning. This number is a design guess. The alpha checks the real time.
3. Due reviews do not appear in the lesson file. The SRS ADR (bead OtherTongue-6l7.25) decides how many go into a lesson. Bead OtherTongue-6l7.66 adds them. The engine puts them at the start (section 10).
4. A refresher gets no extra due reviews. Its steps are reviews already.

## 8. Refresher quizzes

| Field | Rule |
|---|---|
| `kind` | `refresher` |
| `new_items` | Empty. |
| `draws_from` | 1 or more lesson IDs of kind `lesson`, all earlier in track order. |
| `size` | The number of quiz steps to ask, 5 to 20. |

Rules:

1. **Steps.** The engine takes the quiz steps of the `draws_from` lessons. It takes a seeded sample of `size` steps, at most one step for each target. If fewer steps exist, it uses all of them. The caller can pass an order of preference (for example from the SRS scheduler). With no order, the sample is uniform.
2. **Placement.** The author puts a refresher in the `lessons` list of a unit, like any lesson. The spec gives the default pattern: the last lesson of each unit is a refresher that draws from the lessons of that unit.
3. A `script` refresher draws only from `script` lessons. A `speech` refresher can draw from both strands.
4. A refresher is one quiz session (section 9). Its pool is the targets of the steps it asks.
5. Each answer in a refresher gives the same review record as any quiz answer. The SRS ADR decides how it changes the schedule.
6. Items in a refresher follow section 6. In strict mode they are `native-verified` (bead OtherTongue-6l7.153).

## 9. Quiz session and answer-conflict pool

1. **Session.** One run of one lesson or one refresher is one quiz session. Due reviews that the engine adds to a lesson are part of its session. A review session outside lessons (bead OtherTongue-6l7.67) is its own session.
2. **Pool.** The pool is the set of items that the quiz steps of the session ask for: each `target` and each item of `pairs`. A form counts as its lexeme. An example counts as itself. `choices` are not in the pool ([romanization.md](../specs/romanization.md) section 4.1).
3. For a recall answer, the engine passes the accept sets of the other pool entries as `otherAcceptSets` ([keyboard.md](../specs/keyboard.md) 6.3). Scoring of `ambiguous` follows keyboard.md 6.4 rule 8.

## 10. Lesson engine

The engine is a TypeScript module in `apps/web` with no UI and no I/O. The spec gives the API. The shape:

```ts
startLesson(input: LessonInput): EngineState;
advance(state: EngineState, action: Action): { state: EngineState; events: EngineEvent[] };
// Action: continue | answer(value) | skip | reveal
```

Rules:

1. **Pure.** No clock, no network, no storage, no `Math.random`. A seeded generator makes the choice order and the refresher sample. The caller passes the seed, the pack data, the due review steps and the language module.
2. **Same input, same result.** The same input and the same actions give the same state and the same events. Property tests check this (bead OtherTongue-6l7.54).
3. **Plain data.** The state is plain JSON. The player saves it after each step and resumes from it (bead OtherTongue-6l7.55).
4. **Language module.** The engine gets `compareAnswer` and the text rules from the language module. It does not import `lang-te` directly. A new language adds a module, not engine code.
5. **Outcomes.** Each scored step ends with one outcome: `correct` (`exact` or `variant`), `wrong` (`near`, `wrong`), `hint` (two `ambiguous` answers, or `reveal`) or `skipped`. One `ambiguous` answer or one `wrong-script` answer asks again with no outcome.
6. **Events.** The engine returns event intents. It does not store them. The caller stamps `occurredAt` and appends them ([ADR-0002](0002-offline-storage-and-sync.md), user event log). Intents: `lesson.started`, one review record for each scored outcome except `skipped`, and `lesson.completed`. Bead OtherTongue-6l7.26 gives the payloads: IDs, numbers and enum values only.
7. **Completion.** A lesson is complete when the learner reaches the last step. v1 has no pass mark. A learner can redo any lesson (bead OtherTongue-6l7.70).
8. The engine does not know about draft state. The player reads `draft` from the pack.

## 11. Fonts

1. A `present` step can list `fonts`: real-world font IDs from [ADR-0003](0003-telugu-fonts.md) ("Real-world lesson fonts"). The step shows each item in the primary font, then in each listed font.
2. The spec gives the closed list of font IDs. The validator rejects an unknown ID.
3. The pack build adds each font file that a lesson in the pack names (bead OtherTongue-6l7.51). ADR-0003 rules 1 to 4 apply, including the fallback to the primary font.
4. v1 uses real-world fonts in `present` steps only. Quiz steps use the primary font.

## 12. Offline and Alpha 0

1. The format needs no server. A lesson, its records and its fonts are all in the content pack. The engine runs on the device.
2. Alpha 0 has no sync and no accounts. The caller appends the engine events to the local event log only.
3. Alpha 0 has no on-screen keyboard. Recall accepts casual romanized answers and Telugu typed with the system keyboard (keyboard.md 6.3 and 6.4).
4. Alpha 0 has no Parler clips. Draft lessons use the device voice, under the alpha rule in section 6.
5. How Alpha 0 delivers the pack file (for example as a precached file of the app build) belongs to the pack build bead. The lesson format does not change.

## 13. What v1 cuts

| Cut | Why it is safe | Later |
|---|---|---|
| Tracing quizzes | Each tracing item needs a non-gesture alternative anyway, so the units stay complete. Saves stroke data for each letter and a gesture component. | Scope question for the human |
| Typing and order quizzes | Units 1 to 9 do not use them. The rules are fixed in section 5. | Units 10 to 17 |
| Typed listening (dictation) | Listening uses choices. Recall with an `audio` prompt covers typed answers. | Additive |
| Generated distractors | Authored choices are reviewed. Generated ones are not. | Additive |
| Real-world fonts in quiz steps | `present` steps meet curriculum section 3, rule 7. | Additive |
| Matching a kin term to a kin path | Unit 8 matches terms to meanings. | Phase 4 |
| Pass mark, retry queue, branches | Redo and the SRS schedule cover practice. | Revisit after the alpha |
| A stored `verified` field on a lesson | The derived state cannot go stale. | None |
| Refresher order by SRS weakness | The engine takes an optional order. The SRS ADR can supply it. | SRS ADR |

## Options considered

| Option | Advantages | Disadvantages |
|---|---|---|
| A. Lessons refer to verified records; notes are records (chosen) | One verification path for all Telugu. Lesson files need no native review. Small diffs. | A new `note` record type. Each note needs a batch row. |
| B. Telugu text and notes inside lesson files | Fewer files. | A second verification path with its own evidence rules. |
| C. A stored `verified` or `approved_by` field on each lesson | Simple to read. | Goes stale when an item is demoted. A second approval step for the speaker. |
| D. One course file | One place to read the order. | Merge conflicts between parallel content beads. |
| E. A new `letter` record type | Exact field names for letters. | Duplicates IDs, audio, romanization and verification rules. `akshara` reuses them. |
| F. Generated quizzes from item data | Less authoring. | The speaker does not see the choices. Harder to test. |

## Consequences

- **Good:**
  - Every Telugu string in a lesson has ADR-0008 verification. One validator and one review flow cover lessons.
  - The draft state follows the items with no extra work. A promotion removes the banner at the next pack.
  - The engine is easy to test and runs offline on every target.
  - Alpha 0 and Alpha 1 can ship before G3 with a clear draft notice. The G3 build stays strict.
- **Bad:**
  - Authors write choices and notes as records. This is more files than inline text.
  - Notes add rows to native speaker batches.
  - Alpha builds show unchecked Telugu and, in Alpha 0, device speech. The banner is the only guard.
- **Amendments that other ADRs need** (not made in this PR; ADR rule 3):
  - [ADR-0006](0006-tts-model-credits-and-clip-replacement.md) D4 rule 6 ("Lesson audio ships only in state `approved`"): add the alpha exception of section 6 (`screened` clips in draft lessons of an alpha pack).
  - ADR-0006 D9 rule 6 ("Pack items never use the device voice"): add the alpha exception of section 6 (device voice for a pack item with no clip, in a draft lesson of an alpha pack).
  - ADR-0006 D10 rule 6 (labels): add the draft banner.
  - [ADR-0009](0009-generated-audio-build-storage-and-pinning.md) status table, row `screened` ("never in a lesson"): the same alpha exception.
  - [ADR-0008](0008-content-schema.md) sections 1, 2, 3 and 13: the additive changes of D1. Section 10 "What ships": the alpha exception. Bead OtherTongue-6l7.48 writes the additive amendment note (ADR-0008 section 13, rule 4). The "What ships" change needs the human.
  - [plan](../plan.md) section 3.4: the alpha exception to "Only `native-verified` content goes into built-in lessons".
- **Follow-up:**
  - Bead OtherTongue-6l7.48 completes [docs/specs/lessons.md](../specs/lessons.md) and adds the checks.
  - Bead OtherTongue-6l7.49: the pack build modes, the `draft` field and the mode field in the manifest.
  - Bead OtherTongue-6l7.54: the engine. Bead OtherTongue-6l7.25: the SRS ADR uses sections 7 to 9.
  - New bead: update the sentence "Refresher quizzes are not designed yet" in keyboard.md 6.4 rule 8 and romanization.md section 4.1 to link here.
  - New bead (human): the ADR-0006, ADR-0008, ADR-0009 and plan amendments above.

## Questions for the human

| # | Question | Recommendation |
|---|---|---|
| Q1 | Cut tracing from v1 (section 13)? | Cut. Matching covers the skill. |
| Q2 | Is the default refresher pattern right: the last lesson of each unit is a refresher (section 8)? It adds 9 lessons to units 1 to 9. | Yes. |
| Q3 | Script items as lexemes with `part_of_speech` `akshara` (section 4)? | Yes. |
| Q4 | The CI `content` job checks lessons in alpha mode until G3, so lessons with `agent-checked` items can merge (section 6). | Yes. Switch CI to strict at G3. |
| Q5 | Notes are records that the speaker verifies (section 4). Each note adds a batch row. | Yes. |
| Q6 | Approve the amendments to ADR-0006, ADR-0008, ADR-0009 and the plan for the alpha exception. | Yes, as one follow-up PR. |

## Revisit when

- The alpha shows that lessons take much more or less than 15 minutes.
- Authors need branches or adaptive steps.
- A second language needs a quiz type that the four v1 types cannot express.

## Links

- Spec: [docs/specs/lessons.md](../specs/lessons.md)
- [curriculum.md](../curriculum.md), [keyboard.md](../specs/keyboard.md), [romanization.md](../specs/romanization.md)
- [ADR-0002](0002-offline-storage-and-sync.md), [ADR-0003](0003-telugu-fonts.md), [ADR-0006](0006-tts-model-credits-and-clip-replacement.md), [ADR-0008](0008-content-schema.md), [ADR-0009](0009-generated-audio-build-storage-and-pinning.md)
