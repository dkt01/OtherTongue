# Spec: lessons, quizzes and the lesson engine

- **Status:** Stub. To be completed in bead OtherTongue-6l7.48 (lesson validator).
- **Decision:** [ADR-0010](../adr/0010-lesson-and-quiz-format.md). This spec gives the details. If this spec and the ADR disagree, the ADR wins.

## What the complete spec must contain

Bead OtherTongue-6l7.48 writes these sections, except item 7. Each section follows the ADR section in brackets.

1. JSON Schema fields of the `track`, `unit`, `lesson` and `note` records, with types, required fields and limits (ADR-0010 sections 1 to 4).
2. The fields of each step kind and each v1 quiz type, with one full example for each (ADR-0010 sections 3 and 5).
3. `akshara` lexemes (ADR-0010 section 4):
   - the `akshara_kind` values;
   - the full ISO 15919 fold table, with an example for each mark and the colon rule;
   - the allowed positions of the unit in the clip word W, for each letter;
   - the closed list of rare letters that are recognition only (curriculum A5);
   - the gloss wording;
   - the clip text frame for each kind, with the options. Linguist task: confirm each frame with native listening.
4. The closed list of real-world font IDs, mapped to the [ADR-0003](../adr/0003-telugu-fonts.md) font table (ADR-0010 section 11).
5. Strict mode (ADR-0010 section 6):
   - the left-out lesson report and the repeat rule;
   - the removal of left-out IDs from `unit.lessons`;
   - the manifest mode field, the release checks and the override input.
6. The validator check list (ADR-0010 sections 3 to 7). Each check is an error or a warning. Each check has a passing and a failing fixture. The list includes:
   - the quiz types for each `akshara_kind` and for the rare letters;
   - no `gloss` or `romanization` facet on an akshara, in any quiz type;
   - the akshara ID fold check and the ID collision check;
   - the warning for a `doubled` or `conjunct` item that no quiz target of its lesson contains;
   - the detection of Latin-letter Telugu words in note `text_en`.
7. Alpha mode: the validator mode, the draft flag of a lesson and of a clip, and how each flag clears. Bead OtherTongue-6l7.157 writes this section (ADR-0010 section 6).
8. The default refresher placement: one refresher at the end of each stage for each strand (ADR-0010 section 8).
9. The lesson engine API: `LessonInput`, `EngineState`, `Action`, `EngineEvent`, the review record fields and the outcome table (ADR-0010 section 10).
10. Test cases for the answer-conflict pool (ADR-0010 section 9). Cover these cases:
    - a lesson with due reviews and a refresher;
    - forms of one lexeme;
    - a recall step with `accepts`.
11. Native speaker question: are suffixes such as ని, కి, లో and గారు particle lexemes or forms (ADR-0010 section 4)?

## Links

- [ADR-0010](../adr/0010-lesson-and-quiz-format.md): lesson and quiz format, and the lesson engine
- [ADR-0008](../adr/0008-content-schema.md): content schema
- [curriculum.md](../curriculum.md) sections 3 and 5
- [keyboard.md](keyboard.md) section 6.4
- [romanization.md](romanization.md) section 4.1
