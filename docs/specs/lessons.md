# Spec: lessons, quizzes and the lesson engine

- **Status:** Stub. To be completed in bead OtherTongue-6l7.48 (lesson validator).
- **Decision:** [ADR-0010](../adr/0010-lesson-and-quiz-format.md). This spec gives the details. If this spec and the ADR disagree, the ADR wins.

## What the complete spec must contain

Bead OtherTongue-6l7.48 writes these sections. Each section follows the ADR section in brackets.

1. JSON Schema fields of the `track`, `unit`, `lesson` and `note` records, with types, required fields and limits (ADR-0010 sections 1 to 4).
2. The fields of each step kind and each v1 quiz type, with one full example for each (ADR-0010 sections 3 and 5).
3. The placeholder rule for `{n}` in note `text_en` (ADR-0010 section 4).
4. The ID convention and the gloss wording for `akshara` lexemes (ADR-0010 section 4).
5. The closed list of real-world font IDs, mapped to the [ADR-0003](../adr/0003-telugu-fonts.md) font table (ADR-0010 section 11).
6. The `--lessons strict` and `--lessons alpha` modes: the validator output, the draft lesson list and the pack manifest field that records the mode (ADR-0010 section 6).
7. The validator check list, with an error or a warning for each check and a passing and a failing fixture for each (ADR-0010 sections 3, 6 and 7).
8. The default refresher pattern and the sample rule (ADR-0010 section 8).
9. The lesson engine API: `LessonInput`, `EngineState`, `Action`, `EngineEvent` and the outcome table (ADR-0010 section 10).
10. Test cases for the answer-conflict pool in a lesson with due reviews and in a refresher (ADR-0010 section 9).

## Links

- [ADR-0010](../adr/0010-lesson-and-quiz-format.md): lesson and quiz format, and the lesson engine
- [ADR-0008](../adr/0008-content-schema.md): content schema
- [curriculum.md](../curriculum.md) sections 3 and 5
- [keyboard.md](keyboard.md) section 6.4
- [romanization.md](romanization.md) section 4.1
