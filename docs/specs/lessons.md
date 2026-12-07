# Spec: lessons, quizzes and the lesson engine

- **Status:** Stub. To be completed in bead OtherTongue-6l7.48 (lesson validator).
- **Decision:** [ADR-0010](../adr/0010-lesson-and-quiz-format.md). This spec gives the details. If this spec and the ADR disagree, the ADR wins.

## What the complete spec must contain

Bead OtherTongue-6l7.48 writes these sections, except item 7. Each section follows the ADR section in brackets.

1. JSON Schema fields of the `track`, `unit`, `lesson` and `note` records, with types, required fields and limits (ADR-0010 sections 1 to 4).
2. The fields of each step kind and each v1 quiz type, with one full example for each (ADR-0010 sections 3 and 5).
3. `akshara` lexemes: the `akshara_kind` values, the `parts` rule, the ID fold table from ISO 15919, the carrier word frame for letter clips and the gloss wording (ADR-0010 section 4).
4. The closed list of real-world font IDs, mapped to the [ADR-0003](../adr/0003-telugu-fonts.md) font table (ADR-0010 section 11).
5. Strict mode: the left-out lesson report, the repeat rule and the pack manifest field that records the mode (ADR-0010 section 6).
6. The validator check list, with an error or a warning for each check and a passing and a failing fixture for each (ADR-0010 sections 3 to 7).
7. Alpha mode: the validator mode, the draft flag of a lesson and of a clip, and how each flag clears. Bead OtherTongue-6l7.157 writes this section (ADR-0010 section 6).
8. The default refresher placement: one refresher at the end of each stage for each strand (ADR-0010 section 8).
9. The lesson engine API: `LessonInput`, `EngineState`, `Action`, `EngineEvent`, the review record fields and the outcome table (ADR-0010 section 10).
10. Test cases for the answer-conflict pool in a lesson with due reviews, in a refresher and with forms of one lexeme (ADR-0010 section 9).

## Links

- [ADR-0010](../adr/0010-lesson-and-quiz-format.md): lesson and quiz format, and the lesson engine
- [ADR-0008](../adr/0008-content-schema.md): content schema
- [curriculum.md](../curriculum.md) sections 3 and 5
- [keyboard.md](keyboard.md) section 6.4
- [romanization.md](romanization.md) section 4.1
