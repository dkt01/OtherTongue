# ADR-0010: Lesson and quiz format, and the lesson engine

- **Status:** Accepted (2026-12-06). The human approved this ADR in chat ("I approve ADR 0010").
- **Date:** 2026-12-06
- **Deciders:** Project owner (human approver); architect-frontend
- **Bead:** OtherTongue-6l7.24
- **Decision record:** in the `--design` field of the bead. The human accepted the skeptic's cuts and answered Q1 to Q7 on 2026-12-06 (section 13, "Human answers"). The human accepted the ADR on 2026-12-06.
- **Spec:** [docs/specs/lessons.md](../specs/lessons.md) (completed in bead OtherTongue-6l7.48)
- **Amended 2026-12-16** (bead OtherTongue-luy): letter names for learners who cannot see the script (section 5, rule 13).
- **Amended 2026-12-19** (bead OtherTongue-6l7.213): the typing quiz type (D3; section 3, rules 3 and 5; section 4, rule 9; section 5, the table and rules 10 and 14; section 10, rules 5, 6 and 8; section 13). The decision record is in the bead. The human chose scope option A on 2026-12-19. The human accepted this amendment on 2026-12-20 in chat ("I accept ADR 0010").
- **Amended 2026-12-24** (bead OtherTongue-cdta.55): the learner types the right answer after a miss (section 5, rule 14; section 10, rules 5 and 8). The decision record is in the bead, and `pm` accepted the record on 2026-12-24. The human accepted this amendment on 2026-12-24 in chat ("I accept ADR 0010").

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
| ADR-H3 | Gate G3 covers Core units 1 to 9. | Human, 2026-12-06 (bead OtherTongue-6l7.29, closed) |
| ADR-H4 | Alpha 0 is local only: no accounts, no sync, device text-to-speech, romanized recall, no on-screen keyboard. | Human, 2026-12-06 (bead OtherTongue-6l7.161) |
| ADR-H5 | Each lesson takes about 15 minutes or less, with its reviews. | Human, 2026-12-06 (curriculum A15) |
| ADR-H6 | "I accept all the skeptic's recommended simplification cuts" (section 13). | Human, 2026-12-06 (bead OtherTongue-6l7.24 notes) |
| ADR-H7 | Answers to Q1 to Q7, and the unscored tracing step (section 13, "Human answers"). | Human, 2026-12-06 (bead OtherTongue-6l7.24 notes) |

## Decision

Store the course as JSON records in `content/<lang>/`: one track record, one record for each unit and one record for each lesson. A lesson holds only structure and item IDs. All Telugu text, and all English text that makes a claim about Telugu, lives in records that carry an ADR-0008 `verification` object. A pure TypeScript state machine runs a lesson. It needs no server.

| # | Decision | Section |
|---|---|---|
| D1 | New record types `track`, `unit`, `lesson` and `note`. New `part_of_speech` value `akshara` for script items. New aspect `note`. All are additive changes to ADR-0008. | 1, 4 |
| D2 | A lesson file has no Telugu text and no free text about Telugu. It refers to lexeme, form, example and note IDs. | 3 |
| D3 | v1 quiz types: recognition, recall, listening, matching and unscored tracing. Typing and order are not in v1. A later ADR decides them. Amended 2026-12-19: `typing` is in v1 as a checked practice step in script lessons. It gives no review record (section 5, rule 14). Order stays out of v1. | 5 |
| D4 | The pack build derives the verified state of a lesson from its records and clips. The lesson file does not store it. | 6 |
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

1. ADR-0008 sections 1 and 2 apply. One file holds one record, named by its ID, in the folder of its `type`.
2. ID prefixes: `te-track-`, `te-unit-`, `te-lesson-` and `te-note-`. A lexeme ID must not start with one of them (ADR-0008 section 2, item ID rule 4).
3. Lesson and unit IDs are stable, like item IDs. Progress events refer to them (ADR-0002, content packs, rule 15). After a lesson ships, keep its ID. A **retired** lesson keeps its file and is listed in no unit. It stays in `content/shipped-ids.json` (ADR-0008 section 2).
4. `track`, `unit` and `lesson` records have no `revision` and no `verification`. They hold no text that needs a native speaker (section 3). A `note` record has both (section 4).
5. A unit belongs to one track. A lesson belongs to one unit. The validator reports an ID that is listed twice, or not listed and not retired.

## 2. Track and unit records

| Record | Fields |
|---|---|
| `track` | `schema_version`, `type`, `id`, `language`, `title_en`, `units` (unit IDs in order) |
| `unit` | `schema_version`, `type`, `id`, `language`, `title_en`, `lessons` (lesson IDs in order) |

1. **Track order.** The track order is the order of `units`, then the order of `lessons` in each unit. "Earlier" in this ADR means earlier in track order.
2. v1 has one track: `te-track-core`. The Applied, Advanced and Digital-writing tracks are later work.
3. The separate script path is a filter: the lessons of the track with `strand` `script`, in track order (curriculum section 4). It has no record.
4. Unlock rules and the learning path screen belong to bead OtherTongue-6l7.68. The format does not lock lessons. The path screen ignores events for lesson IDs that are not in the active pack.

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
| `present` | `items` (1 to 5 refs), `say_aloud` (boolean), `romanization` (rule 9), `fonts` (section 11) | Sees each item in script, with meaning and audio. Says it aloud if `say_aloud` is true (not scored). A dialogue lists example refs in order. |
| `note` | `note` (a note ID) | Reads an English teaching note (section 4). |
| `quiz` | `quiz` (section 5) | Answers one quiz item. |

An item is **met** in a lesson if a `present` step of that lesson lists it. A form is met only if the step lists the form itself.

Rules:

1. **No Telugu in a lesson file.** The validator rejects any character of the Telugu block (U+0C00 to U+0C7F) in a `track`, `unit` or `lesson` file. So every Telugu string that a lesson shows comes from a record with `verification`.
2. **No free text about Telugu in a lesson file.** The only free text is `title_en`. Instructions such as "Listen and repeat" come from the UI message catalog, keyed by step kind and quiz type. They are not content.
3. Each item in `new_items` is met in the same lesson, before the first quiz step that refers to it. The validator warns if no scored quiz step of the lesson has it as a target. Tracing does not count. Typing does not count (section 5, rule 14). Virama, doubled and conjunct items are exempt.
4. **Earlier, in the same strand.** A quiz step refers only to items met earlier in the same strand. Earlier means in an earlier lesson, or in an earlier step of this lesson. This applies to targets, `choices`, `pairs` and `accepts`. The script path (curriculum A10) has only script lessons, so a script lesson cannot need a speech lesson. The reverse is also true.
5. **Decodable words (Q6).** A script lesson can also quiz a word whose akshara are all met earlier in the script strand. No `present` step needs to show the word. Such a word can appear only in `recognition`, `listening` and `matching` steps. It can appear only on the `script`, `audio` and `romanization` facets, never `gloss`. The validator rejects other uses. The spec gives the check.
   - Amended 2026-12-19 (bead OtherTongue-6l7.213): such a word can also be the target of a `typing` step with an `audio` prompt. It is never the target of a `typing` step with a `gloss` prompt, and never in its `accepts` (section 5, rule 14).
6. An item is in `new_items` of at most one lesson in the track. A word that a script lesson reads after a speech lesson taught it is reading practice, not a new item (curriculum A15).
7. A superseded item is not a ref (ADR-0008 section 2, retired items, rule 7).
8. A lesson is linear. v1 has no branches and no optional steps.
9. **Romanization fade (Q7).** The field `romanization` is `show` (the default), `fade` or `hide`. The author sets it by lesson position (curriculum section 3, rule 2). The validator warns on `fade` or `hide` in a speech lesson. The field also covers the ISO form of an akshara. Note item lists always show romanization.
   - `fade` is a collapsed reveal control, not dimmed text, so it meets contrast. The ux-designer gives its look.
   - The learner can always reveal the romanization in one action. The reveal applies to `present` steps only. `hide` shows no inline control; the reveal is in the step menu. This is player-local UI state, not the engine `reveal` action, and gives no event.
   - v1 always shows script. The curriculum reading plan's "audio plus romanization only" display is a later ADR.

## 4. Note records and script items

**Note record.** A note holds English teaching text. It can be a grammar rule after examples (curriculum A12), a register or politeness note, or a culture note ([pedagogy.md](../pedagogy.md) section 9, principle 12).

| Field | Rule |
|---|---|
| `schema_version`, `type`, `id`, `language`, `revision` | ADR-0008 section 2. `type` is `note`. |
| `text_en` | English text. No Telugu block characters. No placeholders. |
| `items` | Refs that the note talks about, in order. The player lists them under the text: script (`lang="te"`), romanization and meaning. |
| `tags`, `sources`, `questions`, `note`, `superseded_by` | As in an ADR-0008 example record. |
| `verification` | ADR-0008 section 10. The required aspect is the new aspect `note`: fields `text_en` and `items`, with the order of `items` (Q5). |

Note rules:

1. The validator warns if an item of a note is not met before the `note` step (section 3).
2. The validator warns on a Latin-letter Telugu word in `text_en` that it cannot link to an item in `items`. The spec gives the detection.
3. The first notes that the speaker verifies include one on the anusvara: it sounds as m or n, by position.
4. Question for the native speaker (spec, batch row): are suffixes such as ని, కి, లో and గారు particle lexemes or forms? This ADR does not decide it.

**Script items.** A script lesson teaches script units as lexemes with `part_of_speech` `akshara` (Q3). A new lexeme field `akshara_kind` applies only to them.

In the table, W is a `native-verified` word that the author picks. W is met earlier in the same strand, or shown by a `present` step in the same lesson, or decodable (section 3, rule 5).

| `akshara_kind` | What `script` holds | Clip text (`tts_text`) | v1 quiz types |
|---|---|---|---|
| `vowel` | The vowel letter (అ) | The vowel, then W that starts with it: `అ, W` | Recognition, listening, matching, tracing |
| `consonant` | The consonant with its inherent vowel (క) | The consonant, then W that contains it | Recognition, listening, matching, tracing |
| `syllable` | A consonant with a vowel sign (మా, guninthalu) | The syllable, then W that contains it | Recognition, listening, matching, tracing |
| `vowel-sign` | The sign on the carrier క (కా teaches ా) | The carrier syllable, then W that has the sign | Recognition, listening, matching, tracing |
| `anusvara` | ం on the carrier అ (అం) | `అం` said at the end of a word, then W that has ం | Recognition, listening, matching |
| `visarga` | ః on the carrier అ (అః) | `అః` said at the end of a word | Recognition only |
| `virama` | The visible virama on the carrier క (క్) | W only: a loan word that ends in a visible virama | None (tested through words) |
| `doubled` | A consonant, virama and the same consonant (క్క) | అ before the unit, then W: `అక్క, W` | None (tested through words) |
| `conjunct` | A consonant, virama and another consonant, more for a stack (స్త) | అ before the unit, then W: `అస్త, W` | None (tested through words) |

Rules:

1. **Position in W.** "Contains it" means word-initial if such a word exists. The spec lists the allowed positions. No Telugu word starts with ళ or ణ, for example.
2. **Recognition-only letters.** For these letters, W is shown by a `present` step in the same lesson. No earlier lesson needs to teach it. No core-list word has ఘ, ఝ, ఠ or ఢ (curriculum A5), and `content/` has none.
3. **Carriers.** అ carries ం and ః, as in the letter chart. క carries the dependent vowel signs and the virama. The linguist bead confirms both carriers with the speaker. It also confirms that క shows every sign in its common shape.
4. **ID.** A letter, syllable, doubled or conjunct ID is `te-akshara-` and the folded ISO 15919 form of `script`. A sign ID is `te-akshara-sign-` and the folded ISO form of the sign alone: ం `te-akshara-sign-mz`, ః `te-akshara-sign-hx`. The virama ID is `te-akshara-sign-virama`. Never make the ID from the casual form, because casual forms merge sounds.
5. **Fold.** Telugu ISO 15919 does not use f, q, w, x or z, so the fold is reversible. Other ISO letters stay the same. The spec gives the full table.
   - A dot below adds `x` (ṭ `tx`, ḥ `hx`). A dot above adds `z` (ṁ `mz`). An acute adds `q` (ś `sq`). A tilde adds `f` (ñ `nf`).
   - A ring below adds `w` (r̥ `rw`, l̥ `lw`). A macron repeats the last letter of the folded vowel (ā `aa`, r̥̄ `rww`, l̥̄ `lww`).
   - The ISO form can use a colon as a separator (romanization.md 2.1, rule 9). An ID never has one. So the validator rejects an akshara item whose ISO form needs a colon. Stop-plus-h conjuncts such as క్హ are not taught in v1.
   - Any other mark (for example ṟ) is an error.
   - The validator computes each akshara ID from `script` and `akshara_kind` and rejects a mismatch. It rejects two akshara items with the same ID. Each ID matches ADR-0008 item ID rule 1.
6. **Same script.** A syllable item and a vowel-sign item never have the same script. They do not appear in one quiz step.
7. **Text.** ADR-0008 D11 applies: NFC and no invisible format characters. U+200C and U+200D are an error in an akshara `script`, not a warning.
8. **Audio.** A TTS model says a lone syllable badly, so the clip text follows the table. Every frame needs native listening (ADR-0006 D4) before strict mode uses the clip. The spec lists the frame options for the linguist to confirm.
9. **Quizzes (Q3).** The table gives the quiz types for each kind. The spec gives the closed list of rare letters; they are recognition only. The quiz facets of an akshara are `script` and `audio` only. A letter name (section 5, rule 13) is a way to show the `script` facet. It is not the `romanization` facet. So the validator rejects these steps:
   - a `recall` or `typing` step with an akshara target or an akshara in `accepts` (`typing`: section 5, rule 14);
   - a `gloss` or `romanization` facet on an akshara, in any quiz type (prompt, answer or a matching side);
   - a `virama`, `doubled` or `conjunct` item in a quiz step.
10. **Through words.** v1 tests virama, doubled and conjunct items only through words that contain them. These items get no review records, so they are outside the SRS in v1. The validator warns when no quiz target of the lesson contains a `doubled` or `conjunct` item of that lesson. A later ADR adds conjunct quizzes.
11. **Display.** A `present` step shows an akshara with its ISO 15919 form beside the casual form.
12. **Romanization.** Romanized recall never asks for an akshara. So akshara are exempt from the sibling rule (romanization.md section 5, rule 3). They are also exempt from the warning of ADR-0008 section 12, rule 7.
13. The dictionary and search do not show akshara. Telugu digits use `numeral`, as now. The spec gives the gloss wording (for example "the letter ka").
14. **Visarga and rare letters.** Curriculum A5 proposes recognition only for ఋ, ృ, ఘ, ఝ, ఠ, ఢ, ఙ and ఞ. Curriculum A5 says ఌ ౡ ౘ ౙ ౚ ఀ and ఱ are not taught (keyboard.md Q-N1), and ఋ and ౠ are Sanskrit-only. The speaker has not answered for ఋ, ౠ and ృ (A5). keyboard.md Q-N6 asks only about ృ. The curriculum does not list ః yet. This ADR proposes ః as recognition only, in unit 9 and script path step S5 (curriculum section 4).

## 5. Quiz types

A quiz step has a `type` and the fields of that type. A **facet** is one side of an item: `script`, `audio`, `gloss` or `romanization` (the main casual form).

| Type | v1 | Fields | Answer | `allowRomanized` |
|---|---|---|---|---|
| `recognition` | yes | `target`, `prompt` facet, `answer` facet, `choices` (2 or 3 other refs) | Pick one choice | `false` (no typed answer) |
| `recall` | yes | `target` (a lexeme or a form), `prompt` facet (`gloss` or `audio`), `accepts` (optional refs) | Type the word | `true` (curriculum A8). Script answers also count (keyboard.md 6.3). |
| `listening` | yes | `target`, `answer` facet, `choices` (2 or 3 other refs) | Hear the audio, pick one choice | `false` (no typed answer) |
| `matching` | yes | `pairs` (2 to 5 refs), `left` facet, `right` facet | Pair each left side with its right side | `false` (no typed answer) |
| `tracing` | yes, unscored | `target` (an akshara, kinds in section 4) | Trace over a guide, then tap "Done" | `false` (no typed answer) |
| `typing` | yes, outcome only, no review record (amended 2026-12-19, rule 14) | `target` (a lexeme or a form), `prompt` facet (`audio` or `gloss`), `accepts` (optional refs) | Type the word in Telugu script | `false` ([keyboard.md](../specs/keyboard.md) 6.4 rule 2 and Q2) |
| `order` | no | Not in v1. A later ADR decides. | | A later ADR decides. |

Rules:

1. `allowRomanized` is one constant for each quiz type, in one table in code. It is not a field in a lesson. v1 has no key for each track.
2. `prompt` and `answer` are different facets. A `listening` prompt is always `audio`. In v1 a listening step is answered by a pick only. The `left` and `right` facets of a matching step are different, and at most one is `audio`.
3. **Recall.** A recall target is a lexeme or a form, never an example. v1 has no `script` prompt for recall; recognition covers script to meaning. The answer facet is `script` (section 10, rule 7).
4. **Gloss prompts.** A step with a `gloss` prompt shows a disambiguator beside the gloss. The disambiguator comes from the record: the register and, for a kin term, the kin path from its kin rule. The validator warns when two lexemes in the same track have the same `gloss_en`.
5. **Accepts.** A recall step can list other refs whose answers also count, for example a synonym. The engine adds their accept sets to the target's accept set. It leaves them out of `otherAcceptSets` for that step, so typing one of them does not give `ambiguous` (section 9).
6. The answer choices are authored refs, not generated. So the native speaker sees every choice in its own record. The engine shuffles the order with a seed (section 10).
7. **Distinct choices.** In one step, all facet values on the screen are different. For `recognition` and `listening`, this applies to the target and its `choices` on the `answer` facet. For `matching`, it applies to the `pairs` on each side. The validator rejects a step that breaks this.
8. A step with an `audio` facet offers a skip with no penalty. It is for a learner who cannot use audio ([ADR-0006](0006-tts-model-credits-and-clip-replacement.md) D12, rule 1).
9. **Tracing (Q1).** The player shows the letter in the primary font as a guide and owns the drawing canvas. For a vowel-sign item, the guide is the whole carrier syllable. v1 has no stroke check, no score, no review record and no SRS entry. "Done" works with no tracing, so a learner who cannot trace is not blocked (curriculum A13). A later ADR adds stroke grading.
10. A type that is not in v1 is not in the schema enum. The validator rejects it. Since the amendment of rule 14, this rule applies to `order` only.
11. Speaking is not a quiz type. `say_aloud` steps are not scored.
12. **Listen first.** The player applies this rule to audio choices and to audio tiles. A tile is one side of one pair on the screen of a `matching` step.
    - **Audio choices.** In a `recognition` step with an `audio` answer facet, a choice is the learner's answer only after the learner listened to it. The learner does not need to listen to the other choices (bead OtherTongue-6l7.56). Added 2026-12-08. The human's words (PR #96): "OQ2 - No, the user must listen to the option they choose, but if they decide that's the answer they do not need to continue listening to options".
    - **Matching tiles.** In a `matching` step, the learner must listen to an audio-only tile before they can select it. A tile with both written and spoken parts needs no listening. v1 cannot make a tile with both parts: a tile shows one facet, so only a tile of an `audio` side is audio-only (bead OtherTongue-6l7.60). Added 2026-12-10. The human's words, in chat: "if the tile has both written and spoken components, the user does not have to listen to the audio to choose it" (2026-12-09) and "yes, user must listen to audio before selecting" (2026-12-10).
    - **Audio tile on the left side.** This is the agent's reading of those answers, not the human's words. The learner does not select a left tile: they choose a match in its row. So the player disables the select of that row until the learner plays the sound. For an audio tile on the right side, the player disables its option in each select.
13. **Letter names** (added 2026-12-16, bead OtherTongue-luy). A screen reader with a Telugu voice says a Telugu letter aloud. So on a script quiz it gives the answer. A device setting, "Quiz letters as names", replaces what assistive technology gets for the `script` facet. The design is option A in [design/OtherTongue-luy](../../design/OtherTongue-luy/README.md).
    - **Scope.** `recognition`, `listening` and `matching` steps with a `script` facet, and `typing` steps after the result only (rule 14). A `recall` step has no script prompt (rule 3), so it does not change. The typing amendment does not change `recall` results; bead OtherTongue-l49e asks if they give the names too. A `tracing` step has no score; the player adds only a text that says to press "Done".
    - **Setting.** The player shows a notice once, before the first step of a lesson that shows a `script` facet. A `present` step counts, so the learner can turn the setting on before the names are taught. The setting is off until the learner turns it on. It is local to the device. It is not an event and does not sync. Each script quiz step has a button that changes it. The setting adds no skip; the skip of rule 8 does not change.
    - **Turned on late.** If the learner turns the setting on after a `present` step of the lesson, the player offers, once in that lesson, the names and sounds of the items that the lesson has already presented. Opening it is not a look-back (section 10, rule 5). It changes no outcome.
    - **Names.** One English name for each code point of the item, in order ([keyboard.md](../specs/keyboard.md) section 8.2). A code point with a key has the name of that key, so the learner learns one set of names. A space is "space". A word is a list of names and is never one text. Names are draft until the native speaker verifies them. A test fails if an item of a script quiz step has a code point with no name.
    - **Before the result.** No Telugu text of a script facet is in the accessibility tree. This includes the legend, the choices, the tiles and the select options. The names are the accessible text, with `lang="en"`. The player can keep the glyph on screen for a learner with low vision; then the glyph is `aria-hidden`. A control that shows the glyph also shows the names as visible text, and its accessible name contains them (WCAG 2.5.3, Label in Name).
    - **After the result.** The glyph shows with `lang="te"`, as without the setting. The result text of each choice and of each `matching` pair also gives the names, with `lang="en"`, beside the glyph. So a learner with no Telugu voice and no Telugu braille table can tell the right answer.
    - **Present steps.** With the setting on, a `present` step also shows the names of each item, so that the learner can learn them. The Telugu text stays.
    - **Same quiz.** The lesson files, the facets, the choices, the outcomes and rule 12 do not change. No sound plays by itself. The review record carries a `variant` field ([ADR-0011](0011-spaced-repetition-scheduler.md) section 4). It schedules the card the same.
    - **Counted separately.** A step answered with names does not count in the `readingScript` skill total ([progress.md](../specs/progress.md) section 3.2), because the learner did not read the script. It still counts in the other rows, for example `listening`. The record keeps `variant`, so a later view can show a separate count. The human decided this on 2026-12-16: "Count it separately".
    - **Not romanization.** Section 4, rules 9 and 12 still apply. A name says which written symbol is on the screen. It keeps apart letters that a casual spelling merges, for example "short a" and "long aa". Some names are spelled the same as the casual form, for example "ka". The learner must still link the name to the sound and, in a word, join the sounds. The human accepted this on 2026-12-15.
    - **Limit.** The sound side is audio only, so a deaf-blind learner has no path in v1. The human accepted this on 2026-12-15. Bead OtherTongue-2ifd tracks it.
    - **Limit.** A word step whose other facet is `romanization` tests little with names. The names of the letters and the casual form are close, so the learner can match them without the sounds. Bead OtherTongue-6rtk makes the content validator warn on such a step.
14. **Typing** (amendment of 2026-12-19, bead OtherTongue-6l7.213; the decision record is in the bead). The learner hears a word or reads its meaning, then types the word in Telugu script. Any Telugu input counts: the on-screen keyboard, the system keyboard or paste.
    - **Scope.** The human chose option A of the scope question on 2026-12-19: "Also nothing saved, but a step can show the English meaning instead of audio, accept a second spelling and use word forms."
    - **Fields.** `target`, `prompt` and optional `accepts`, as for recall (rules 3 and 5). The target is a lexeme or a form, never an example or an akshara. The prompt is `audio` or `gloss`, never `script` or `romanization`, because the learner could copy it ([curriculum.md](../curriculum.md) section 13, "Defaults for the track"). The answer facet is `script`. The step names no key list.
    - **Script only.** `allowRomanized` is `false` (keyboard.md 6.4 rule 2 and Q2; curriculum section 13). In the Core track, recall takes the romanized answers (curriculum A8), and typing is the optional script-input preview (curriculum H6). A romanized answer gives `wrong-script`. The player tells the learner to use Telugu script and asks again, with no outcome. Script answers skip the pool check (keyboard.md 6.4 rule 8), so a typing answer is never `ambiguous`. The target is still a pool entry (section 9, rule 2).
    - **Where.** Only in a lesson with `strand` `script`, because a speech lesson cannot need the script strand (section 3, rule 4). The target and each `accepts` ref are met earlier in the script strand. A target that is not met can be decodable, with an `audio` prompt only (section 3, rule 5). The curriculum uses typing only as an optional preview in units 13 and 17 (curriculum section 5 and H6). The validator does not check the unit. This rule covers the typing steps of Core script lessons only. The Digital-writing track (curriculum section 13) has no lessons yet; a later ADR decides its typing counts.
    - **Outcome.** Section 10, rule 5 gives the outcome, as for recall: `exact` or `variant` is `correct`, `near` or `wrong` is `wrong`, and `reveal` or `look-back` is `hint`. The player shows the result and the akshara diff (keyboard.md 6.3, rules 6 and 7). With the setting of rule 13 on, the result also gives the names of the target, with `lang="en"`, beside the glyph (rule 13, "After the result").
    - **No record.** The outcome makes no review record (section 10, rule 6). So a typing step makes no SRS card and no progress count. It is never a source step for due reviews (section 7, rule 2). It is practice, like tracing and `say_aloud` (section 10, rule 8). Where a rule names a scored quiz step, a typing step does not count (section 3, rule 3).
    - **No new skip.** A learner who cannot type uses "Show answer" (`reveal`). The step then asks for the retype of section 10, rule 5, and the learner can go on without it (amended 2026-12-24). A step with an `audio` prompt also has the skip of rule 8 and the reading version of [ADR-0012](0012-alpha-mode-draft-lessons-and-draft-audio.md) section 6, rule 7. Before the answer, a typing step shows no `script` facet, so rule 13 changes nothing there.
    - **Due cards.** A typing target is not a quiz target for [ADR-0011](0011-spaced-repetition-scheduler.md) section 5, step 3, because a typing step reviews nothing. So a due card of that item stays in the due reviews of the lesson and gets its normal review.
    - **Letter lock.** The lock disables the keys of letters that the learner has not met. The locked keys come from the lesson order, not from a field (bead OtherTongue-6l7.212.1, Q3). This ADR does not decide the lock rules. Bead OtherTongue-6l7.212.2 writes them in keyboard.md and lessons.md.
    - **Lock check.** Bead OtherTongue-6l7.212.4 adds the validator check that each typing target can be typed with the unlocked keys. That check also finds a character with no key. A review of a typing step (bead OtherTongue-6l7.212.1, Q1) does not occur in v1, because a typing step makes no review record.
    - **Later.** A review record for typing needs a new `quizType` value in `srs.reviewed` ([ADR-0011](0011-spaced-repetition-scheduler.md) section 4), so a new `v` ([progress.md](../specs/progress.md) section 2, rule 7), and a new progress row. It is additive: no stored data changes.
    - **Beads.** Bead OtherTongue-6l7.226 changes the schema and the validator. Bead OtherTongue-6l7.59 adds the engine branch and the player UI.

## 6. Verified state and strict mode

**Derived verified state.** The pack build computes the state of each lesson. A lesson is **verified** if both are true:

1. Every record that the lesson refers to is `native-verified`. This covers `new_items`, `present` items, notes and their `items`, quiz targets, `choices`, `pairs` and `accepts`. A form counts by the state of its lexeme (ADR-0008 section 4).
2. Every clip that the lesson plays is `approved` (ADR-0006 D4).

Otherwise the lesson is **draft**. The state is not a field in the lesson file, because a stored value goes stale when an item is demoted. The speaker approves items through ADR-0008 evidence and promotion. No lesson-level approval exists.

**Strict mode (Q4).** Strict mode applies to the G3 build and to every build after G3. v1 ships one pack for each language, and refs resolve inside it (beads OtherTongue-6l7.49 and OtherTongue-6l7.51).

1. A lesson with a ref to a `draft` record is draft (verified state, item 1). The validator reports it (rule 4) and does not fail.
2. The pack build leaves out each lesson that is not verified. The other lessons are **kept**. Then the build checks each item that a quiz step of a kept lesson refers to. The item must be met in a kept earlier lesson of the same strand. Or it must be met in an earlier step of the same lesson. For a decodable word, the build checks that its akshara are met in kept earlier script lessons, or in an earlier step of the same lesson (section 3, rule 5). If not, the build leaves out that lesson. It repeats this until nothing changes. So strict mode never quizzes an item whose teaching lesson was left out.
3. The pack build removes the IDs of left-out lessons from `unit.lessons` in the pack. It removes a unit with no lessons from `track.units`.
4. The validator (`npm run content:validate`) and the pack build print each left-out lesson, with the refs and clips that make it draft. This is a report, not a failure, so lessons with `agent-checked` items can merge. Native speaker batch beads use the list, lowest confidence first ([factory.md](../factory.md) section 5, human decision 2026-12-06).
5. The pack manifest records the mode (field name in the spec). The release workflow refuses a manifest whose mode is `alpha`.
6. The release workflow fails when strict mode leaves out a lesson of the last released manifest. After G3, it also fails when strict mode leaves out any lesson of units 1 to 9. A shipped lesson ID that no unit lists is retired and does not count. The human can override with a workflow input that names the lesson IDs. The workflow log and the release manifest record the override. Bead OtherTongue-6l7.49 builds it.
   - [ADR-0014](0014-publish-only-from-a-github-release.md) section 8: v1 has no override and no workflow input. The human fixes or removes the lesson in a PR and publishes a new version. Version order compares with the last release of either mode; lesson coverage compares with the last strict release.
7. Before G3, the human checks that the strict build leaves out no lesson of units 1 to 9 (ADR-H3).

**Alpha mode.** Bead OtherTongue-6l7.157 designs the alpha mode. It decides the draft flag for each lesson and each clip. It decides the banner "Draft lesson, not yet checked by a native speaker". It also decides how the build selects the mode, the alpha release path and the label rule of [factory.md](../factory.md) section 5. Alpha 0 does not use the strict release workflow.

[ADR-0014](0014-publish-only-from-a-github-release.md) section 3: alpha and strict releases use one release workflow. The tag suffix and the pre-release flag select the mode.

[ADR-0012](0012-alpha-mode-draft-lessons-and-draft-audio.md) gives the alpha mode and answers the question below (section 10, row A8).

Question for bead OtherTongue-6l7.157: in an alpha pack, a draft lesson can have items with no clip. On a device with no Telugu voice, this ADR proposes that listening steps use the skip of ADR-0006 D12, rule 1. This conflicts with ADR-0006 D12 rule 4. Consequences lists the amendment.

## 7. New-item budget and lesson length

1. A lesson has at most 3 entries in `new_items` (curriculum A15). The first lesson of the track has no due reviews, so it has at most 5. More is a validator warning, not an error, because the numbers are estimates (bead OtherTongue-6l7.48).
2. **Due reviews.** They do not appear in the lesson file. The SRS ADR (bead OtherTongue-6l7.25) decides how many go into a lesson. Bead OtherTongue-6l7.66 adds them and tests these rules:
   - A due-review step is a copy of an authored `recognition`, `listening` or `recall` step from a kept lesson. It is never a `matching` or `tracing` step.
   - The authored target is the due item. The prompt and answer facets match the review record. If several steps match, take the last in track order. The choices stay unchanged.
   - The validator warns on a matching pair whose facet combination has no step to copy.
   - If the installed pack has no such step, the caller does not add the item.
   - In a strict pack, the caller adds due reviews only for items that are `native-verified` in the installed pack.
   - The same copy rule applies to the review session of bead OtherTongue-6l7.67.
   - Amendment: [ADR-0011](0011-spaced-repetition-scheduler.md) section 5, steps 4 and 5 copy only from lessons that the learner completed. They add a fallback when no step matches the facets. The review record is the latest one of any quiz type, `matching` too (ADR-0011 section 2, rule 3, amended 2026-12-08).
3. The 15-minute limit is a design guess. The alpha test measures the real time.

## 8. Refresher quizzes

1. A refresher is an ordinary lesson. Its `new_items` is empty. The author picks its quiz steps from items met in earlier lessons of the same strand (section 3, rule 4). The author can copy quiz steps from those lessons.
2. **Placement (Q2).** Each stage ends with one refresher for each strand that it has (curriculum section 3). Units 1 to 9 get 4.
3. A refresher is one quiz session, like any lesson (section 9). Its pool is the targets of its steps.
4. Its verified state follows section 6, like any lesson.

## 9. Quiz session and answer-conflict pool

1. **Session.** One run of one lesson is one quiz session. Due reviews that the engine adds to a lesson are part of its session. A review session outside lessons (bead OtherTongue-6l7.67) is its own session.
2. **Pool.** The pool has one entry for each item that the quiz steps of the session ask for: each `target` and each item of `pairs`. A form counts as its lexeme. An example counts as itself. `choices` are not in the pool ([romanization.md](../specs/romanization.md) section 4.1). Targets of `recognition`, `listening` and `matching` steps are entries too, as romanization.md 4.1 says. An akshara is never a pool entry, because it is never a typed answer.
3. **Accept set of an entry.** A lexeme entry has one accept set. It is the lexeme's own set plus the sets of its forms that the session asks for (romanization.md section 4.1).
4. For a recall answer, the engine passes the accept sets of the other pool entries as `otherAcceptSets` ([keyboard.md](../specs/keyboard.md) 6.3). It leaves out the entries of refs in the step's `accepts` (section 5, rule 5). Scoring of `ambiguous` follows keyboard.md 6.4 rule 8.

## 10. Lesson engine

The engine is a TypeScript module in `apps/web` with no UI and no I/O. It loads with the lesson route chunk, not the app shell. The spec gives the API. The shape:

```ts
startLesson(input: LessonInput): { state: EngineState; events: EngineEvent[] }; // events: lesson.started
advance(state: EngineState, action: Action): { state: EngineState; events: EngineEvent[] };
// Action: continue | answer(value) | skip | reveal | look-back | done (tracing)
```

Rules:

1. **Pure.** No clock, no network, no storage, no `Math.random`. A seeded generator makes the choice order. The caller passes the seed, the resolved records, the due review steps and `compareAnswer`. The engine puts the due review steps first.
2. **Injected compare.** The engine does not import `lang-te`. The caller injects `compareAnswer`, so tests can use a stub.
3. **Same input, same result.** The same input and the same actions give the same state and the same events. Property tests check this (bead OtherTongue-6l7.54).
4. **No resume in v1.** The state is plain JSON, but the player does not save it. If the learner leaves a lesson, the lesson starts again next time.
5. **Outcomes.** Each scored step ends with one outcome. A `matching` step ends with one outcome for each pair (the spec gives the rule). The outcomes are `correct` (`exact` or `variant`), `wrong` (`near`, `wrong`), `hint` (two `ambiguous` answers, or `reveal`) or `skipped`. One `ambiguous` answer or one `wrong-script` answer asks again with no outcome. A `tracing` step has no outcome. A `typing` step ends with one outcome by the same rules, and look-back applies to it (section 5, rule 14; amendment of 2026-12-19).
   - **Look back** (added in bead OtherTongue-6l7.55). A learner can open an earlier step before the current scored step has an answer. Then the action `look-back` makes the outcome of the current step `hint`. The engine shows no answer, and the step stays open. The human decided this on 2026-12-07: "Count it as a hint".
   - **Retype** (amendment of 2026-12-24, bead OtherTongue-cdta.55). A `recall` or `typing` step can end when the learner did not give the right answer. Examples are `near`, `wrong`, `reveal` and a second `ambiguous` answer. Then the step shows the right answer and asks the learner to type it.
     - A skip and a reading version ask for no retype.
     - The retype changes no outcome. It makes no review record and no event, and nothing stores it (rules 4, 6 and 7).
     - It is part of the step state of the engine. It uses the actions `answer` and `continue`.
     - The learner can go on without a right retype. The [spec](../specs/lessons.md#retype-after-a-miss) gives the rules.
6. **Events.** The engine returns event intents. It does not store them. The caller stamps `occurredAt` and appends them ([ADR-0002](0002-offline-storage-and-sync.md), user event log). Intents: `lesson.started`, one review record for each scored outcome except `skipped`, and `lesson.completed`. The outcome of a `typing` step makes no review record (section 5, rule 14; amendment of 2026-12-19). A review session appends only the review records, and no `lesson.*` event is stored ([ADR-0011](0011-spaced-repetition-scheduler.md) section 5, "Review session"; amendment of 2026-12-22).
7. **Review records.** Each review record carries the item ref, the quiz type, the prompt facet and the answer facet. It also carries the `variant` of section 5, rule 13, when the setting is on for a script quiz step. The caller adds `variant`, not the engine: the player (`apps/web/src/lib/player/record.ts`) reads the setting when the step is scored and writes `v: 2`. The engine stays pure and does not know the setting. So the SRS can schedule each item and facet. A `matching` step gives one review record for each pair. For `recall`, the answer facet is `script` (the typed form); bead OtherTongue-6l7.26 makes the final choice and gives the payloads.
8. **Completion.** A lesson is complete when the learner finishes the last step. `lesson.completed` is the last event. v1 has no pass mark and does not count practice. Practice is tracing, `say_aloud`, `typing` (section 5, rule 14, amended 2026-12-19) and the retype (rule 5, amended 2026-12-24). Bead OtherTongue-6l7.26 may decide later. A learner can redo any lesson (bead OtherTongue-6l7.70).
9. The engine does not know about draft state. It passes the `romanization` field of a `present` step to the player.

## 11. Fonts

1. A `present` step can list `fonts`: real-world font IDs from [ADR-0003](0003-telugu-fonts.md) ("Real-world lesson fonts"). The step shows each item in the primary font, then in each listed font.
2. The spec gives the closed list of font IDs. The validator rejects an unknown ID.
3. The pack build adds each font file that a lesson in the pack names (bead OtherTongue-6l7.51). ADR-0003 rules 1 to 4 apply, including the fallback to the primary font.
4. v1 uses real-world fonts in `present` steps only. Quiz steps use the primary font.

## 12. Offline and Alpha 0

1. The format needs no server. A lesson, its records and its fonts are all in the content pack. The engine runs on the device.
2. Alpha 0 has no sync and no accounts. The caller appends the engine events to the local event log only.
3. Alpha 0 has no on-screen keyboard. Recall accepts casual romanized answers and Telugu typed with the system keyboard (keyboard.md 6.3 and 6.4).
4. Alpha 0 audio (the device voice) belongs to beads OtherTongue-6l7.157 and OtherTongue-6l7.158. How Alpha 0 delivers the pack file belongs to the pack build bead.

## 13. What v1 cuts, and the human answers

**Cuts the human accepted** (ADR-H6, 2026-12-06):

1. No refresher sampling at run time. A refresher is an ordinary lesson with quiz steps that the author picks (section 8). No `kind`, `draws_from`, `size`, seeded sample or inherited draft state.
2. No `{n}` placeholder in notes. A note shows its `items` as a list under the text (section 4).
3. No key for each track for `allowRomanized`. One constant for each quiz type (section 5).
4. No fixed rules for typing and order. They are not in v1. A later ADR decides. (Tracing came back as an unscored step, Q1.) Amended 2026-12-19: typing came back as a practice step with no review record (section 5, rule 14).
5. No 30-step warning.
6. No promise that a new language adds only a module. `compareAnswer` stays injected for tests.
7. Alpha mode moves to bead OtherTongue-6l7.157. This ADR keeps the derived verified state and strict mode (section 6).
8. No mid-lesson resume. A restart is fine (section 10).

**Other cuts:**

| Cut | Why it is safe | Later |
|---|---|---|
| Stroke check and score for tracing | Tracing is unscored practice (section 5, rule 9). | A later ADR |
| Order quizzes | Order is in units 11 to 17. Units 1 to 9 do not use it. | A later ADR |
| A review record for typing (amended 2026-12-19) | Typing is an optional preview in units 13 and 17 (section 5, rule 14). | Additive: a new `quizType` and a new `v` |
| Typed listening (dictation) | Listening is a pick only in v1. Recall with an `audio` prompt covers typed answers. A `typing` step with an `audio` prompt is dictation of one word in script (section 5, rule 14, amended 2026-12-19). | Additive |
| Generated distractors | Authored choices are reviewed. Generated ones are not. | Additive |
| Real-world fonts in quiz steps | `present` steps meet curriculum section 3, rule 7. | Additive |
| Matching a kin term to a kin path | Unit 8 changes to terms to meanings. A gloss prompt shows the kin path (section 5, rule 4). | A later ADR |
| Pass mark, retry queue, branches | Redo and the SRS schedule cover practice. | Revisit after the alpha |

**Human answers** (ADR-H7, 2026-12-06): "Q1- I would like to keep tracing. Q2- agree. Q3- agree. Q4- agree. Q5-agree. Q6- yes. Q7-keep the fade". On the tracing step: "I agree with the compromise v1 tracing proposal you gave."

| # | Question | Answer, applied in |
|---|---|---|
| Q1 | Cut tracing from v1? | Keep. Unscored tracing step (section 5, rule 9). |
| Q2 | One refresher for each stage and strand? | Yes, 4 for units 1 to 9 (section 8). |
| Q3 | Akshara lexemes, never tested by romanized recall? | Yes (section 4). |
| Q4 | Strict mode leaves out lessons that are not verified, and reports them? | Yes (section 6). |
| Q5 | Notes are records with a `note` aspect row in batches? | Yes (section 4). |
| Q6 | Can a script step test a decodable word that no `present` step showed? | Yes (section 3, rule 5). |
| Q7 | Does the romanization fade stay? | Yes. Field `romanization` on `present` steps (section 3, rule 9). |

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
  - The record type `note` has the same name as the ADR-0008 field `note`. Keep the name `note` for both. The spec states that the record type and the ADR-0008 field are different things.
- **Amendments that other documents need** (see the follow-up list below):
  - [ADR-0008](0008-content-schema.md) sections 1, 2, 3, 10, 12 (rules 3 and 7) and 13: the additive changes of D1 and the `akshara_kind` field. Section 10 gets a `note` aspect row: fields `text_en` and `items`, order included. Bead OtherTongue-6l7.48 writes the additive amendment note (ADR-0008 section 13, rule 4).
  - [ADR-0006](0006-tts-model-credits-and-clip-replacement.md) D12 rule 2 ("Romanization shows by default"): the default follows the `romanization` field (Q7).
  - [curriculum.md](../curriculum.md):
    - Unit 8: matching of terms to meanings, not to kin paths.
    - Section 5: the recall row ("a word or a letter name") loses letters (section 4, rule 9). The listening row ("pick or give") becomes pick only. The tracing row is unscored in v1.
    - A8 ("recognition, matching and order"): order comes with a later ADR. A13: "Done" is the non-gesture way through a tracing step.
    - Reading plan (section 3) and the unit script strands that say audio plus romanization (units 4, 7, 8, 9 and 14): v1 always shows script. "Audio and romanization only" is a later ADR.
    - Refreshers and lesson counts (Q2). ః in unit 9 and S5 (section 4, rule 14).
    - Virama, doubled and conjunct items leave quizzes (section 4, rule 10). This changes the unit 5 doubling goal and unit 10 ("which conjunct is in the word", "conjunct to its parts"). It also changes section 3 rule 3 ("a listening item and a reading item") and rule 4 (every letter enters the review schedule).
  - [plan](../plan.md) Phase 3: the quiz list "recognition, recall, listening, typing" defers typing (and order). Since the amendment of section 5, rule 14, only order is deferred.
  - [romanization.md](../specs/romanization.md) section 5, rule 3: the akshara exemption.
  - romanization.md section 4.1 and [keyboard.md](../specs/keyboard.md) 6.4 rule 8 both say "Refresher quizzes are not designed yet." Replace it with a link here, and add the exclusion of letters from the pool.
- **Amendments for the alpha case** (bead OtherTongue-6l7.157 decides and makes them):
  - [ADR-0006](0006-tts-model-credits-and-clip-replacement.md) D4 rule 6 (approved clips only) and D9 rule 6 (no device voice for pack items).
  - ADR-0006 D10 rule 6 (labels: the draft banner) and D12 rule 4 (no listening-only exercise without a clip).
  - [ADR-0009](0009-generated-audio-build-storage-and-pinning.md) section 6 status table, row `screened` (see its table "Changes needed in other ADRs", row X5). ADR-0008 section 10 "What ships" and [plan](../plan.md) section 3.4.
- **Amendment of 2026-12-19 (typing, section 5, rule 14).** This PR changes [lessons.md](../specs/lessons.md) sections 2 and 6. It adds links in [curriculum.md](../curriculum.md) and changes its unit 17 sentence on the typing preview: v1 shows no count. Other documents need these changes:
  - Bead OtherTongue-6l7.226: the lesson schema and the validator.
  - Bead OtherTongue-6l7.59: the engine branch, the player UI with the letter names of the result, lessons.md section 9 (the outcome table) and the due-review source filter. It also leaves typing targets out of the due-review filter of [spaced-repetition.md](../specs/spaced-repetition.md) section 6, step 3. It adds `typing` to the practice sentence of [progress.md](../specs/progress.md) section 3.2, the sentence that says speaking and tracing give no event.
  - [ADR-0011](0011-spaced-repetition-scheduler.md) section 5, step 3: "a quiz target" does not include a typing target (rule 14, "Due cards"). This PR does not edit ADR-0011. The text change goes with bead OtherTongue-6l7.59.
- **Follow-up:**
  - Bead OtherTongue-6l7.48 completes [docs/specs/lessons.md](../specs/lessons.md) and adds the checks.
  - Bead OtherTongue-6l7.54: the engine. Beads OtherTongue-6l7.25 and OtherTongue-6l7.26: the SRS ADR and the event payloads (sections 7, 9 and 10).
  - New bead (pm creates it): the tracing step UI (section 5, rule 9). The spec lists its criteria.
  - New bead: the curriculum, plan, romanization, keyboard and ADR-0006 D12 rule 2 amendments above.
  - Bead edits for the orchestrator:
    - OtherTongue-6l7.49: strict mode in the pack build and the manifest mode field. Also the release check, the override input, and the removal of left-out lessons and empty units. ([ADR-0014](0014-publish-only-from-a-github-release.md) section 8: the release workflow passes no override in v1.)
    - OtherTongue-6l7.157: the alpha mode, the alpha release path and the alpha-case amendments.
    - OtherTongue-6l7.153: the scope becomes refresher lessons that authors write (section 8), with pool tests. No run-time sampling.
    - OtherTongue-6l7.55: the acceptance item now says "Exit; a restart begins the lesson again". It was "Exit and resume keep the position" (changed 2026-12-06). The title and the description still say "resume".
    - OtherTongue-6l7.161: the acceptance item "Recognition, matching, order and romanized recall work" drops "order". The description also lists order.

## Revisit when

- The alpha shows that lessons take much more or less than 15 minutes.
- Authors need branches or adaptive steps.
- A second language needs a quiz type that the v1 types cannot express.
- The language pack file reaches 2 MiB.

## Links

- Spec: [docs/specs/lessons.md](../specs/lessons.md)
- [curriculum.md](../curriculum.md), [keyboard.md](../specs/keyboard.md), [romanization.md](../specs/romanization.md)
- [ADR-0002](0002-offline-storage-and-sync.md), [ADR-0003](0003-telugu-fonts.md), [ADR-0006](0006-tts-model-credits-and-clip-replacement.md), [ADR-0008](0008-content-schema.md), [ADR-0009](0009-generated-audio-build-storage-and-pinning.md), [ADR-0011](0011-spaced-repetition-scheduler.md), [ADR-0012](0012-alpha-mode-draft-lessons-and-draft-audio.md)
