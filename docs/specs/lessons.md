# Spec: lessons, quizzes and the lesson engine

- **Status:** Stub. To be completed in bead OtherTongue-6l7.48 (lesson validator).
- **Decision:** [ADR-0010](../adr/0010-lesson-and-quiz-format.md). This spec gives the details. If this spec and the ADR disagree, the ADR wins.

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
7. Alpha mode: the validator mode, the draft flag of a lesson and of a clip, and how each flag clears. Bead OtherTongue-6l7.157 writes this section (ADR-0010 section 6).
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

## Spec questions

Bead OtherTongue-6l7.48 answers these.

1. In a listening step, can the carrier word W in the clip give the answer away?
2. The SRS ADR (bead OtherTongue-6l7.25) must state that items with no quiz are not enrolled. Proposed answer: [ADR-0011](../adr/0011-spaced-repetition-scheduler.md) section 1, rule 5.
3. ఞ in జ్ఞ sounds like "gn". Do the allowed positions mean the written letter or the sound? The linguist confirms.
4. Add a validator check that the clip word W is met, shown or decodable?

## Links

- [ADR-0010](../adr/0010-lesson-and-quiz-format.md): lesson and quiz format, and the lesson engine
- [ADR-0008](../adr/0008-content-schema.md): content schema
- [curriculum.md](../curriculum.md) sections 3 and 5
- [keyboard.md](keyboard.md) section 6.4
- [romanization.md](romanization.md) section 4.1
