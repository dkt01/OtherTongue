# Spec: lessons, quizzes and the lesson engine

- **Status:** Stub. To be completed in bead OtherTongue-6l7.48 (lesson validator). Bead OtherTongue-6l7.157 wrote the section "Alpha mode".
- **Decision:** [ADR-0010](../adr/0010-lesson-and-quiz-format.md), and [ADR-0012](../adr/0012-alpha-mode-draft-lessons-and-draft-audio.md) for alpha mode. This spec gives the details. If this spec and an ADR disagree, the ADR wins.

## What the complete spec must contain

Bead OtherTongue-6l7.48 writes these sections, except item 7. Each section follows the ADR section in brackets.

1. JSON Schema fields of the `track`, `unit`, `lesson` and `note` records, with types, required fields and limits (ADR-0010 sections 1 to 4). State that the record type `note` and the ADR-0008 field `note` are different things.
2. The fields of each step kind and each v1 quiz type, with one full example for each (ADR-0010 sections 3 and 5).
3. `akshara` lexemes (ADR-0010 section 4):
   - the `akshara_kind` values;
   - the full ISO 15919 fold table, with an example for each mark and the colon rule;
   - the allowed positions of the letter in the clip word W, for each letter;
   - the closed list of rare letters that are recognition only (curriculum A5);
   - the gloss wording;
   - the clip text frame for each kind, with the options. The linguist confirms each frame by native listening.
   - the decodable-word check: how a word splits into met akshara (ADR-0010 section 3, rule 5).
4. The closed list of real-world font IDs, mapped to the [ADR-0003](../adr/0003-telugu-fonts.md) font table (ADR-0010 section 11).
5. Strict mode (ADR-0010 section 6):
   - the left-out lesson report and the repeat rule;
   - the removal of left-out IDs from `unit.lessons`, and of empty units from `track.units`;
   - the manifest mode field, the release checks and the override input.
6. The validator check list (ADR-0010 sections 3 to 7). Each check is an error or a warning. Each check has a passing and a failing fixture. The list includes:
   - the quiz types for each `akshara_kind` and for the rare letters;
   - no `gloss` or `romanization` facet on an akshara, in any quiz type;
   - the akshara ID fold check, the colon check and the ID collision check;
   - the warning for a `doubled` or `conjunct` item that no quiz target of its lesson contains;
   - the detection of Latin-letter Telugu words in note `text_en`;
   - the `romanization` field values of a `present` step, and the tracing target kinds;
   - a `recall` step with a `script` prompt (failing fixture);
   - a decodable word that was not met: passing on `script`, `audio` or `romanization` in recognition, listening or matching; failing on `gloss` or in `recall`;
   - the warnings for a new item with no scored quiz step, and for `fade` or `hide` in a speech lesson;
   - the warning for a matching pair with no step to copy for due reviews.
7. Alpha mode: the pack modes, the draft flag of a lesson, and how the flag clears. The human cut the clip flag (ADR-0012 AH6). Bead OtherTongue-6l7.157 wrote this section (see "Alpha mode" below). Bead OtherTongue-6l7.48 adds its validator fixtures to item 6.
8. The default refresher placement: one refresher at the end of each stage for each strand (ADR-0010 section 8).
9. The lesson engine API (ADR-0010 section 10):
   - `LessonInput`, `EngineState`, `Action`, `EngineEvent`, the review record fields and the outcome table.
   - `LessonInput` holds only resolved records. The caller reads them in one transaction through the active-pack pointer.
   - A missing lesson ref: the caller refuses to start. A missing due-review ref: the caller drops that step.
   - Matching: a pair is correct only if its left side matched the right side on the first try. A wrong attempt from a left side marks that left item wrong.
   - Error state for a missing lesson ref: show "This lesson needs a content update", go back to the path screen and log the IDs.
10. Test cases for the answer-conflict pool (ADR-0010 section 9). Cover these cases:
    - a lesson with due reviews and a refresher;
    - forms of one lexeme;
    - a recall step with `accepts`;
    - a due-review step copied from an authored step (ADR-0010 section 7, rule 2);
    - an akshara and a word with the same script: the akshara is not a pool entry.
11. Tracing UI bead criteria (ADR-0010 section 5, rule 9):
    - no drawing library; the canvas code is in the lesson route chunk or loads when a tracing step appears, within the CI budget;
    - the guide letter is DOM text in a `lang="te"` element, with a transparent canvas over it;
    - the canvas is `aria-hidden`, or `role="img"` with an English label;
    - "Done" is the first control that the keyboard reaches;
    - stroke colors work in light, dark and forced-colors modes.
12. Native speaker question: are suffixes such as ని, కి, లో and గారు particle lexemes or forms (ADR-0010 section 4)?

## Alpha mode

Decision: [ADR-0012](../adr/0012-alpha-mode-draft-lessons-and-draft-audio.md). This section gives the field names, the report and the test cases.

### Modes

| Tool | Mode input | Values | Default |
|---|---|---|---|
| Pack build | Option `--mode` | `strict`, `alpha` | `strict` |
| Validator (`npm run content:validate`) | No mode input | Not applicable | Reports both modes (ADR-0012 section 1, rule 5) |

1. An unknown `--mode` value stops the pack build. The exit code is 2. The message is `unknown --mode '<value>': use strict or alpha`.
2. The pack build reads no environment variable, branch name or file to select the mode.
3. Only the alpha deploy jobs pass `--mode alpha` (ADR-0012 section 7). The strict release workflow fails on a manifest with `"mode": "alpha"`.
4. The strict pack build and the strict release workflow fail if a lesson in the pack has `draft: true`.

### Fields in the pack

| Place | Field | Type | Value |
|---|---|---|---|
| Manifest (ADR-0002) | `mode` | `"strict"` or `"alpha"` | The `--mode` of the build. |
| Each lesson record in the pack | `draft` | boolean | `true` if the lesson is not verified (ADR-0010 section 6). |

1. The fields are always present in the pack, also in a strict pack.
2. The source schemas have no `draft` field. The validator rejects one (closed schema).
3. If a lesson in the pack has no `draft` field, the app shows the banner. The banner is the safe choice.
4. The pack has no draft flag for a clip. Lesson clips ship only in state `approved` (ADR-0012 section 3, rule 6).

### Lesson states in the report

For each lesson, the validator and the pack build print one line with the state in each mode.

| State | Strict mode | Alpha mode |
|---|---|---|
| `verified` | Kept, `draft: false` | Kept, `draft: false` |
| `draft`: a record is `agent-checked`, or an audio key names no `approved` entry | Left out | Kept, `draft: true` |
| `left out`: a ref to a `draft` record, or the repeat rule of ADR-0010 section 6, rule 2 | Left out | Left out |

1. A `draft` line lists each ref that is not `native-verified`, with its state. It also lists each audio key that names no `approved` entry, with the entry status or `missing`.
2. The report sorts the refs by verification confidence, lowest first. Native speaker batch beads use this order (ADR-0012 section 9, rule 4).
3. No state is a failure. The exit code depends only on the checks in item 6.

### Clips and the device voice

1. Only `approved` lesson clips ship, in both modes. An item whose clip does not ship has no clip in the pack.
2. ADR-0006 D6 rule 4 (no-audio limit) is not checked in alpha mode. The counts of D6 rule 5 are printed.
3. ADR-0006 D12 rule 4 is not checked in alpha mode. A step with an `audio` facet and no shipped clip is kept.
4. If an item in an alpha pack has no clip, the player can speak its `script` with the device voice. ADR-0006 D9 rules 1 to 5 apply.
5. The "Sound steps" setting, the header button and the reading version follow ADR-0012 section 6, rules 5 to 9.

| Case | What a step with an audio facet shows |
|---|---|
| "Sound steps" is off (Settings, the header button, or the voice-check answer "I cannot hear audio") | The reading version: script, romanization and meaning, with the heading "Reading version: sound is off". Not scored. "Continue" sends `skip`. |
| On, the item has no shipped clip, and the device has no Telugu voice or the voice-check answer is "No" | The reading version, with the heading "Reading version: no Telugu voice on this device". "Continue" sends `skip`. |
| On, the voice check passed, playback fails | "Audio is not available on this device" in a polite status region, and the skip |
| On, a clip or the device voice plays | The normal step, with the skip (ADR-0010 section 5, rule 8) |

6. Every device-voice play control shows "Draft audio", once for each step.
7. Only steps with an audio facet have a skip. A quiz step with no audio facet has no skip.

### How the flag clears

| Flag | Clears when | Who acts |
|---|---|---|
| Lesson `draft` | Every record of the lesson is `native-verified` and every clip it plays is `approved`. The next pack build writes `false`. | The speaker answers. A maintainer merges the promotion PR (ADR-0008 section 10). The human commits audio review records (ADR-0009 section 6). |

The flag comes back if a record is reopened or a clip is withdrawn.

### Test cases

Beads OtherTongue-6l7.48 and OtherTongue-6l7.49 add these fixtures:

1. A lesson with only `native-verified` records and `approved` clips: `verified` in both modes.
2. A lesson with one `agent-checked` record: left out in strict mode; kept with `draft: true` in alpha mode.
3. A lesson whose item has a `screened` clip: left out in strict mode. In alpha mode the lesson is kept with `draft: true`, and the clip does not ship.
4. A lesson whose item has an audio key with no audio entry: the same result as case 3.
5. A lesson with a ref to a `draft` record: left out in both modes.
6. A lesson that quizzes an item taught only in a left-out lesson: left out in both modes (repeat rule).
7. An alpha lesson with a `listening` step whose item has no clip: kept. In strict mode, the pack build refuses the step (ADR-0006 D12 rule 4).
8. A promotion of the last `agent-checked` record of a lesson: the next alpha pack writes `draft: false`. No other field of the lesson changes.
9. No `--mode` option, `--mode alpha`, `--mode strict` and `--mode beta`: strict, alpha, strict and exit code 2.
10. A manifest with `"mode": "alpha"` in the strict release workflow: the workflow fails.
11. A strict pack in which a lesson has `draft: true`: the build fails.
12. "Sound steps" off: a `listening` step shows the reading version. "Continue" gives the engine `skip`, the outcome `skipped` and no review record. The lesson completes.
13. "Sound steps" on, an item with no shipped clip, and no Telugu voice on the device: the step shows the reading version with the heading "Reading version: no Telugu voice on this device".
14. The header button turns sound off on a `listening` step: the current step changes to the reading version. The focus stays on the button. The Settings screen then shows "Sound steps" off.

## Spec questions

Bead OtherTongue-6l7.48 answers these.

1. In a listening step, can the carrier word W in the clip give the answer away?
2. The SRS ADR (bead OtherTongue-6l7.25) must state that items with no quiz are not enrolled. Proposed answer: [ADR-0011](../adr/0011-spaced-repetition-scheduler.md) section 1, rule 5.
3. ఞ in జ్ఞ sounds like "gn". Do the allowed positions mean the written letter or the sound? The linguist confirms.
4. Add a validator check that the clip word W is met, shown or decodable?

## Links

- [ADR-0010](../adr/0010-lesson-and-quiz-format.md): lesson and quiz format, and the lesson engine
- [ADR-0012](../adr/0012-alpha-mode-draft-lessons-and-draft-audio.md): alpha mode for draft lessons and draft audio
- [ADR-0008](../adr/0008-content-schema.md): content schema
- [curriculum.md](../curriculum.md) sections 3 and 5
- [keyboard.md](keyboard.md) section 6.4
- [romanization.md](romanization.md) section 4.1
