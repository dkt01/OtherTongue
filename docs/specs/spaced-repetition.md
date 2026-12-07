# Spec: spaced repetition scheduler

- **Status:** Stub. To be completed in bead OtherTongue-6l7.63 (scheduler).
- **Decision:** [ADR-0011](../adr/0011-spaced-repetition-scheduler.md). This spec gives the details. If this spec and the ADR disagree, the ADR wins.

## What the complete spec must contain

Bead OtherTongue-6l7.63 writes these sections. Each section follows the ADR section in brackets.

1. The TypeScript types: `Card`, `ItemRef`, the signatures of `schedule` and `dueCards`, and the module path in `apps/web` (ADR-0011 sections 2 and 3).
2. The constants table: the box intervals, `GRACE`, `MAX_DUE_IN_LESSON` and `MAX_DUE_IN_SESSION` (ADR-0011 section 2, rule 5 and section 5, rule 1).
3. The transition table, with one worked example for each row (ADR-0011 section 2).
4. The `occurredAt` forms that the shared parser accepts, and the server pattern (ADR-0011 section 3). The sort keys and the skip rules for unknown versions, duplicates, rejected events and parse failures.
5. The JSON Schema of the `srs.reviewed` v1 payload: the ID pattern, the enum values and the check that the two facets differ (ADR-0011 section 4).
6. The caller steps that choose due reviews for a lesson and for a review session (ADR-0011 section 5).
7. The test cases. Cover these cases:
   - The same events in any arrival order give the same cards (property test).
   - Duplicate and rejected events do not change the result.
   - An early `correct` in the lesson that enrolls an item.
   - A `matching` review moves the box but keeps the latest-review facets.
   - A due-review step comes only from a completed lesson. The facet fallback applies when no step matches.
   - `hint` and `wrong` at box 1 and at box 7.
   - `correct` at box 7.
   - A review exactly at `due - GRACE`, and 1 ms before it.
   - A matching step with 3 pairs gives 3 cards.
   - A long break: 50 overdue cards give 10 due reviews in a lesson, most overdue first.
   - A card whose ref is missing from the pack, or superseded, is not offered.
   - A refresher: no due review for an item that the refresher quizzes.
   - "Sound steps" off: 10 cards with only audio steps are not offered. Other due cards take the review places.
   - "Sound steps" on, no Telugu voice (or voice check "No") and no clip: the same result. With a shipped clip, the audio step stays a source step.
   - An item that only `matching` steps quiz is not offered.
   - The due count leaves out cards with no source step.
   - An alpha pack: a step of a draft lesson is not copied into a non-draft lesson.
   - A lesson completed, then reset: its steps are still source steps.
8. The time budget of the fold on the reference phone, measured as ADR-0002 Q4 says.

## Spec questions

Bead OtherTongue-6l7.63 answers these, unless the human answers them first.

1. ADR-0011 section 8, questions Q1 to Q5 and S1 to S3. Apply the human answers.

## Links

- [ADR-0011](../adr/0011-spaced-repetition-scheduler.md): spaced repetition scheduler
- [ADR-0002](../adr/0002-offline-storage-and-sync.md): event log and derived state
- [ADR-0010](../adr/0010-lesson-and-quiz-format.md): lesson and quiz format, review records and due-review steps
- [lessons.md](lessons.md): lessons, quizzes and the lesson engine
