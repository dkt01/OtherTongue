# ADR-0011: Spaced repetition scheduler

- **Status:** Accepted (2026-12-07). The human approved this ADR in chat ("I accept ADR 0011"). Amended 2026-12-08, 2026-12-16, 2026-12-20, 2026-12-22 and 2027-01-02 (see "Amendments").
- **Date:** 2026-12-06
- **Deciders:** Project owner (human approver), architect-frontend
- **Bead:** OtherTongue-6l7.25
- **Decision record:** in the `--design` field of the bead. The skeptic answered in panel run 1 (2026-12-06). The human answered the scope question and accepted the record on 2026-12-07 (SRS-H5). The human accepted the ADR on 2026-12-07, with the default of each open question in section 8.
- **Spec:** [docs/specs/spaced-repetition.md](../specs/spaced-repetition.md) (completed in bead OtherTongue-6l7.63)

## Context

Curriculum principle P8 says that review is automatic ([curriculum.md](../curriculum.md) section 3, rule 4). Every letter, word and phrase enters a review schedule. Reviews work offline ([pedagogy.md](../pedagogy.md) section 9, principle 8). Phase 3 needs a scheduler ([plan](../plan.md) Phase 3).

These inputs give the requirements and the limits:

1. [ADR-0002](0002-offline-storage-and-sync.md), user event log: user data is an append-only event log. Payloads hold only item IDs, numbers and enum values (event rule 4).
2. ADR-0002, derived state: replay SRS reviews in `(occurredAt, id)` order. The scheduler must be a pure function of the review history. Every device gets the same result from the same set of events.
3. ADR-0002, content packs, rule 15: events refer to content by stable item ID. An ID matches `^[a-z0-9-]{1,64}$`.
4. [ADR-0010](0010-lesson-and-quiz-format.md) section 10, rule 7: the lesson engine gives one review record for each scored outcome. The record carries the item ref, the quiz type, the prompt facet and the answer facet. A `matching` step gives one record for each pair.
5. ADR-0010 section 4, rule 10 and section 5, rule 9: tracing, and virama, doubled and conjunct items, give no review records. They are outside the SRS in v1.
6. ADR-0010 section 7, rule 2: due reviews are copies of authored `recognition`, `listening` or `recall` steps. This ADR decides how many go into a lesson.
7. [docs/specs/lessons.md](../specs/lessons.md), spec question 2: this ADR must state that items with no quiz are not enrolled.
8. Curriculum A15: a lesson with its due reviews takes about 15 minutes or less.
9. [ADR-0008](0008-content-schema.md): item IDs for lexemes, forms and examples. A superseded record has `superseded_by` (section 2, retired items).

Human decisions that this ADR applies. Do not change them here.

| #      | Decision                                                                                                                  | Source                                                      |
| ------ | ------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------- |
| SRS-H1 | Alpha 0 needs only a simple spaced repetition scheduler.                                                                  | Human, 2026-12-06 (bead OtherTongue-6l7.25 notes)           |
| SRS-H2 | The schedule must also support refresher quizzes that combine past lessons.                                               | Human, 2026-12-06 (bead OtherTongue-6l7.25 notes)           |
| SRS-H3 | Alpha 0 is local only: no accounts and no sync. Due reviews come back in later lessons.                                   | Human, 2026-12-06 (bead OtherTongue-6l7.161)                |
| SRS-H4 | Each lesson takes about 15 minutes or less, with its reviews.                                                             | Human, 2026-12-06 (curriculum A15)                          |
| SRS-H5 | Reversed on 2026-12-22 (SRS-H7). Was: no separate review session screen in v1: "Drop it for now (Recommended)".             | Human, 2026-12-07 (scope question, bead OtherTongue-6l7.25) |
| SRS-H6 | With "Sound steps" off, the player shows a reading version of an audio step. It is not scored and gives no review record. | Human, 2026-12-07 (ADR-0012)                                |
| SRS-H7 | The review session screen is in v1: "Bring it back into v1".                                                              | Human, 2026-12-22 (bead OtherTongue-6l7.67)                 |
| SRS-H8 | A session has at most "10 items". It is offered with nothing due: "Yes". It is needed: "Yes, before G3".                  | Human, 2026-12-22 (bead OtherTongue-6l7.262)                |

## Decision

v1 uses a Leitner scheduler with 7 boxes and fixed intervals in whole days. It keeps one card for each item ref. The scheduler is a pure fold over `srs.reviewed` events in `(occurredAt, id)` order. It uses integer arithmetic only. So every device computes the same schedule from the same events.

| #   | Decision                                                                                                                      | Section |
| --- | ----------------------------------------------------------------------------------------------------------------------------- | ------- |
| D1  | The unit of review is the item ref: a lexeme, a form, an example or an akshara. One card for each ref.                        | 1       |
| D2  | The first `srs.reviewed` event for a ref enrolls it. Items with no scored quiz are not enrolled.                              | 1       |
| D3  | Leitner boxes 1 to 7 with intervals of 1, 3, 7, 14, 30, 60 and 120 days.                                                      | 2       |
| D4  | `schedule(events)` is pure. It reads no clock, no time zone, no content pack and no random source. It uses no floating point. | 3       |
| D5  | The `srs.reviewed` v1 payload has IDs and enum values only.                                                                   | 4       |
| D6  | A lesson starts with at most 10 due reviews. A review session has at most `MAX_DUE_IN_SESSION` (10) items. No daily limit.                                       | 5, 6    |

## Amendments

Amended 2026-12-08 (bead OtherTongue-6l7.63, PR #96). The human answered the 4 questions that [the spec](../specs/spaced-repetition.md) held open (OQ1 to OQ4). The answers came in a PR #96 review comment. Two chat answers made OQ4 exact: the human picked an offered option. This ADR text now includes the answers.

Amended 2026-12-10 (bead OtherTongue-6l7.60): the OQ2 row. Two later chat answers, of 2026-12-09 and 2026-12-10 (bead OtherTongue-59p), extend the player rule to `matching` steps.

| #   | The human's words                                                                                                                                  | What changed                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| OQ1 | "OQ1 - Section 2 rule 3 should apply to all quiz types, not just those three listed"                                                               | Section 2, rule 3: a `matching` event also replaces the facets. Section 5, step 5. Section 4, rule 2 no longer conflicts (bead OtherTongue-7q0).                                                                                                                                                                                                                                                                                                                                     |
| OQ2 | "OQ2 - No, the user must listen to the option they choose, but if they decide that's the answer they do not need to continue listening to options" | Section 5, step 4: a choice that is never heard, and an `accepts` item, need no audio. The player rule for audio choices is [ADR-0010](0010-lesson-and-quiz-format.md) section 5, rule 12. These words are about the choices of a `recognition` step. The chat answers of 2026-12-09 and 2026-12-10 added audio-only `matching` tiles to that rule, which quotes them under "Matching tiles". They do not change section 5, step 4, because a due review is never a `matching` step. |
| OQ3 | "OQ3 - Yes, it counts"                                                                                                                             | Section 5, rule 7: the due count includes the steps of draft lessons.                                                                                                                                                                                                                                                                                                                                                                                                                |
| OQ4 | "OQ4 - It is acceptable to reject bad data. A lesson should not be updated while it's in progress"                                                 | Section 3, step 1 and section 4, rule 2: the scheduler checks the whole payload. Section 5, rule 8: due reviews are fixed at lesson start.                                                                                                                                                                                                                                                                                                                                           |

The chat answers for OQ4:

- "What should the scheduler do with a bad lessonId or an extra field?" Answer: "Skip those too (Recommended)". The scheduler checks the whole payload, the same as the server check.
- "What does 'A lesson should not be updated while it's in progress' cover?" Answer: "Due reviews fixed at start (Recommended)". A running lesson keeps the due reviews that it started with.

Amended 2026-12-16 (bead OtherTongue-luy): `srs.reviewed` version 2 adds the field `variant` (section 3, step 1 and section 4). The human's words, in chat on 2026-12-15, are in the bead: accept the ADR-0010/0011 amendment (variant flag on `srs.reviewed`). On 2026-12-16 the human answered "Count it separately": a `v: 2` event is left out of the `readingScript` skill total (section 4, rule 6).

Amended 2026-12-20 (bead OtherTongue-6l7.59, ADR-0010 section 5, rule 14, "Due cards"): section 5, step 3. A `typing` target is not a quiz target there, because a typing step makes no review record. So the due card of that item stays in the due list.

Amended 2026-12-22 (bead OtherTongue-6l7.263): v1 has a review session outside lessons (SRS-H7, SRS-H8). This reverses SRS-H5. The amendment changes D6, section 2 (rule 5), section 4 (`lessonId`) and section 5 ("Review session"). The scheduler table and the payload versions do not change.

The human's answers of 2026-12-22 were picks of offered options. The question for SRS-H7 was: "6l7.67 (review session screen): you dropped it from v1 on 2026-12-07, but it still blocks three test and audit beads on the G3 path. What should happen?" For SRS-H8, the option "Yes" read "Offer a session even with no due items."

Amended 2027-01-02 (bead OtherTongue-cdta.52): section 5, "Review session", item 10. The end screen of a review session now shows the draft banner if any step of the session does. This reverses the rule accepted on 2026-12-22: "The end screen shows none."

- **Source.** The rule rests on the [design standard](../design-standard/layout-navigation.md), template "End". That template puts the draft banner on the lesson end and on the review end. The rule does not rest on the human's words.
- **The human's answer.** On 2026-12-25 the human picked the offered option "Keep the banner (Recommended)". The question was about the lesson end only. It did not cover the end of a review session.
- **Not built.** The review session screen is not built yet (bead OtherTongue-6l7.67).
- **Other ADR.** [ADR-0012](0012-alpha-mode-draft-lessons-and-draft-audio.md) section 5, rule 2 changes with this item.

## 1. Unit of review and enrollment

1. **Card.** A card is the schedule state of one item ref. The ref is the `itemRef` of a review record (section 4). It can be a lexeme, a form, an example or an akshara (letters and signs, ADR-0010 section 4).
2. **One card for each ref.** v1 does not split a card by quiz type or facet. A recognition answer and a recall answer for the same ref update the same card.
3. **Forms.** A form has its own card. A review of a form does not change the card of its lexeme. The reverse is also true. (The answer-conflict pool counts a form as its lexeme, ADR-0010 section 9. The pool is a different thing.)
4. **Enrollment.** The first `srs.reviewed` event for a ref makes its card. Nothing else makes a card. A `present` step does not.
5. **Not enrolled** (answers spec question 2 of [lessons.md](../specs/lessons.md)). These items get no card in v1:
   - An item that no scored quiz step asks for. An example is an item that only a `present` step shows.
   - Tracing targets (ADR-0010 section 5, rule 9).
   - `virama`, `doubled` and `conjunct` akshara (ADR-0010 section 4, rule 10).
   - An item that the learner skipped each time, or saw only as a reading version (SRS-H6). Neither gives a record (ADR-0010 section 10, rule 6).
6. **Matching.** Each pair gives one record, so each item of a pair has its own card.
7. **Later split.** Each event keeps the quiz type and the facets. A later ADR can split cards by facet. It replays the same events. No data migration is necessary.

## 2. The algorithm

A card has a **box** (1 to 7), a **due time** (integer milliseconds since the epoch, UTC) and the facets of its **latest review**.

| Box             | 1   | 2   | 3   | 4   | 5   | 6   | 7   |
| --------------- | --- | --- | --- | --- | --- | --- | --- |
| Interval (days) | 1   | 3   | 7   | 14  | 30  | 60  | 120 |

A review at time `t` is **on time** if `t >= due - GRACE`. `GRACE` is 12 hours.

| Review                              | New box           | New due time            |
| ----------------------------------- | ----------------- | ----------------------- |
| First review of the ref (any grade) | 1                 | `t + interval(1)`       |
| `correct`, on time                  | `min(box + 1, 7)` | `t + interval(new box)` |
| `correct`, not on time (early)      | No change         | No change               |
| `hint` (any time)                   | `max(box - 1, 1)` | `t + interval(new box)` |
| `wrong` (any time)                  | 1                 | `t + interval(1)`       |

Rules:

1. **Grades.** ADR-0010 section 10, rule 5 gives the outcomes. `correct` (`exact` or `variant`) is grade `correct`. `wrong` (`near` or `wrong`) is grade `wrong`. `hint` (two `ambiguous` answers, or `reveal`) is grade `hint`. `skipped` gives no event. A reading version of an audio step gives no event (SRS-H6).
2. **Early correct answers.** A lesson can quiz a new item 2 or 3 times. Only the first answer enrolls it. A later `correct` in the same lesson is early, so it does not move the card up. A `wrong` or `hint` answer applies at any time.
3. **Latest review.** Each `srs.reviewed` event replaces the facets of the latest review on the card, for every quiz type, `matching` too. An early `correct` also replaces them. So every card has facets. Section 5, step 5 uses them to pick the step to copy.
4. **Interval arithmetic.** `interval(box)` is the number of days times 86,400,000. All values are integers. The scheduler adds days in UTC. It does not use calendar days or a time zone, so daylight saving time has no effect.
5. **Constants.** The intervals, `GRACE`, `MAX_DUE_IN_LESSON` (section 5, rule 1) and `MAX_DUE_IN_SESSION` (section 5, "Review session") are constants in one table in code. The spec copies the table. A change to a constant needs a spec PR, not a new ADR. After the change, each device gets the new schedule at its next rebuild (section 3, rule 6).
6. **No other state.** v1 keeps no ease factor, no lapse count and no stability value.

## 3. A pure fold: the same schedule on every device

```ts
schedule(events: UserEvent[]): Map<ItemRef, Card>;           // pure
dueCards(cards: Map<ItemRef, Card>, now: number): Card[];    // pure; now is an input
```

`schedule` does these steps:

1. Keep only events of type `srs.reviewed` with a known `v`. Skip the others, as ADR-0002 event rule 6 says. Also skip each event whose payload does not match the schema of its `v` (section 4, rule 2). The known versions are 1 and 2.
2. Remove events with a duplicate `id` and events with a `rejected` mark (ADR-0002, derived state).
3. Parse `occurredAt` to integer milliseconds. Use the one shared parser of the event log module, which `rebuildProgress` also uses (bead OtherTongue-uei.32). So both folds use one order. If the parse fails, skip the event. After sync, use the `occurredAt` value that ADR-0002 Q1 gives for the order.
4. Sort by `(occurredAt, id)`. Compare `occurredAt` as integers. Compare `id` by UTF-16 code unit order.
5. Fold the events in that order with the table of section 2.

**Time format.**

1. The writer stamps `occurredAt` with `Date.prototype.toISOString()`, for example `2026-12-07T04:25:00.000Z`.
2. The shared parser (PR #84) accepts this pattern: `^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{3})?)?Z$`. So it also accepts a time with no milliseconds, or with no seconds. It returns `Date.parse` of the value, in integer milliseconds.
3. For any other form, the parser returns `NaN`. Step 3 then skips the event.
4. ECMAScript specifies `Date.parse` exactly for these forms (the date time string format). The result does not depend on the time zone.
5. The server schema check of `srs.reviewed` accepts only the full form of item 1.

Why every device gets the same schedule:

1. The input is a set of events. Steps 2 and 4 make one order from the set. Arrival order and `serverSeq` have no effect.
2. Each step uses integer arithmetic and string comparison only. ECMAScript specifies both exactly. The scheduler does not call `Math.exp`, `Math.pow`, `Math.log` or other functions that an engine can approximate.
3. The scheduler reads no clock (`Date.now`), no locale, no time zone, no `Math.random` and no content pack.
4. `dueCards` takes `now` as an input. The same cards and the same `now` give the same list on every device.
5. Bead OtherTongue-6l7.63 adds property tests: the same events in any arrival order give the same cards. Duplicate events do not change the result.
6. **Versions.** Two devices with different app versions can have different constants (section 2, rule 5). Each device gets the same schedule after both update. We accept this short difference.
7. **No snapshot in v1.** v1 rebuilds from all events. If a full rebuild takes more than 100 ms, ADR-0002 Q4 adds a snapshot. The snapshot must give the same cards as a full rebuild.
8. **Clock skew.** A device with a wrong clock puts its reviews in the wrong place in the order. ADR-0002 Q1 decides this. The scheduler does not correct clocks.

`dueCards` returns each card with `now >= due - GRACE`. It sorts them by `due`, then by item ref (code unit order). So the most overdue card comes first.

## 4. The `srs.reviewed` event

This ADR fixes the payload of `srs.reviewed`, versions `v: 1` and `v: 2`. The review record of ADR-0010 section 10, rule 7 is this event. The engine returns it as an intent. The caller stamps `occurredAt` and appends it (ADR-0002, user event log).

| Field         | Type   | Rule                                                                                                                                                     |
| ------------- | ------ | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `itemRef`     | string | The item ID of the target, or of one item of a matching pair. Matches `^[a-z0-9-]{1,64}$` (ADR-0002, rule 15).                                           |
| `quizType`    | enum   | `recognition`, `recall`, `listening` or `matching`. Never `tracing`.                                                                                     |
| `promptFacet` | enum   | `script`, `audio`, `gloss` or `romanization` (ADR-0010 section 5). For `matching`, the value of the step field `left`.                                   |
| `answerFacet` | enum   | The same values. Different from `promptFacet`. For `matching`, the value of the step field `right`. For `recall`, `script` (ADR-0010 section 5, rule 3). |
| `grade`       | enum   | `correct`, `hint` or `wrong` (section 2, rule 1).                                                                                                        |
| `lessonId`    | string | The ID of the lesson that had the review. In a review session, the lesson that the step was copied from. Matches the ID pattern above.                                         |

Rules:

1. The payload has no free text, no answer text, no response time and no score. This follows ADR-0002 event rule 4.
2. The scheduler checks the whole payload against the JSON Schema of its `v` in the spec, the same as the server check (rule 3). It skips an event whose payload does not match. A missing or bad `lessonId`, or an extra field, is such a case. To make cards, it uses only `itemRef`, `grade` and the two facets. Bead OtherTongue-6l7.26 can use `quizType` and `lessonId` for progress.
3. The server schema check rejects extra fields, unknown enum values and IDs that do not match the pattern (ADR-0002, sync protocol). The client and the server also reject `promptFacet` equal to `answerFacet`. The spec gives the JSON Schema.
4. A new field or a new grade needs a new `v`. An old client skips a `v` that it does not know (ADR-0002 event rule 6).
5. **Version 2** is for a scored step that used letter names ([ADR-0010](0010-lesson-and-quiz-format.md) section 5, rule 13). The writer writes `v: 2` only for such a step. It writes `v: 1` for every other step.
   - A `v: 2` payload has the six fields above and `variant`, a string with the one value `non-visual` (a `const` in the schema).
   - Its `quizType` is `recognition`, `listening` or `matching`, never `recall`.
   - Its `promptFacet` or `answerFacet` is `script`.
   - The writer is the caller of the engine, not the engine ([ADR-0010](0010-lesson-and-quiz-format.md) section 10, rule 7). It uses the setting that is on when the step is scored.
6. **`variant` has no effect on the schedule.** The scheduler reads a `v: 2` event the same as a `v: 1` event: same card, same grade, same facets. The progress fold also counts it the same, with one exception: a `v: 2` event does not count in the `readingScript` skill total ([progress.md](../specs/progress.md) section 3.2). It still counts in the other rows. The human decided this on 2026-12-16: "Count it separately". The field exists so that a later view can show a separate count.
7. **Old versions.** An app or a server from before this change does not know `v: 2`. The old app skips the event, so its schedule differs until it updates (section 3, "Why every device gets the same schedule", item 6). The old server answers `unknown_type_or_version`, which is retryable ([sync.md](../specs/sync.md)). So the server with `v: 2` must be deployed before, or with, the first app that writes it.
8. Bead OtherTongue-6l7.26 copies this payload into `docs/specs/progress.md`. If that spec adds another event for the same answer (for example `quiz.answered`), the scheduler ignores it.

## 5. Due reviews in a lesson

The caller chooses the due reviews. The lesson engine stays pure. It gets the due review steps as input and puts them first (ADR-0010 section 10, rule 1).

**Lesson.** When a lesson starts, the caller does these steps:

1. Read `now` from the clock once. Call `dueCards(schedule(events), now)`.
2. Remove each card whose ref is missing from the installed pack. Remove each card whose ref has `superseded_by` (ADR-0008 section 2). In a strict pack, remove each card whose ref is not `native-verified` (ADR-0010 section 7, rule 2).
3. Remove each card whose ref is in the lesson's `new_items`, or is a quiz target or a `pairs` item of the lesson. The lesson reviews it anyway. A `typing` target is not a quiz target here: a typing step reviews nothing, so its card stays ([ADR-0010](0010-lesson-and-quiz-format.md) section 5, rule 14, "Due cards").
4. **Source steps** (ADR-0010 section 7, rule 2, as amended here). A source step is an authored `recognition`, `listening` or `recall` step of a completed lesson in the installed pack.
   - A lesson is completed if the log has a `lesson.completed` event for it. An event before a `lesson.reset` also counts, because a reset does not change the schedule (Q4).
   - Due reviews come first in the lesson. So no step of the current lesson can be a source step.
   - **Audio.** A step with an `audio` prompt or answer facet is a source step only if "Sound steps" is on ([ADR-0012](0012-alpha-mode-draft-lessons-and-draft-audio.md) section 6, rule 5) and the device can play each item that the step can sound:
     - the target, if the prompt facet is `audio`;
     - the target and each choice, if the answer facet is `audio`, because the learner can listen to any of them.
   - A choice that the step cannot sound needs no audio. The `accepts` items need none. The device can play an item if the pack ships a clip for it. It can also play it if the device has a Telugu voice and the voice check answer for that voice is not "No" (ADR-0012 section 6, rule 7).
   - **Draft steps.** In an alpha pack, a step of a draft lesson is a source step only for a draft lesson. A non-draft lesson shows no banner (ADR-0012 section 5), so it must not show draft content.
5. **Pick a step.** Look at the source steps whose target is the ref of the card. Use the first of these choices that finds a step. In each choice, take the last step in track order.
   - A step whose prompt and answer facets match the latest review of the card.
   - Any source step. This choice applies if no step matches. For example, a `matching` review can give facets that no source step has.
   - If no source step exists, remove the card. This removal comes before step 6, so the card does not take a review place.
6. Take the first `MAX_DUE_IN_LESSON` (10) cards in `dueCards` order. Copy the picked step for each.

Rules for lessons:

1. **Limit.** `MAX_DUE_IN_LESSON` is 10. It is a constant in the table of section 2, rule 5. Each review step takes about 20 seconds (estimate). So 10 reviews take about 3 to 4 minutes. A lesson with 3 new items then stays near 15 minutes. The alpha test measures the real time (ADR-0010 section 7, rule 3).
2. **Each card once.** The caller adds each card at most once in a lesson.
3. **Skipped.** A skipped due review gives no event. Its card stays due and can come back in the next lesson. If the device cannot play audio, step 4 leaves out audio steps (S3). So a card with only audio steps is not offered. It cannot take the review places of other cards.
4. **Unfinished lessons.** A card whose only source steps are in a lesson that the learner did not complete is not offered. The learner reviews it when they do that lesson again.
5. **Matching only.** An item that only `matching` steps quiz has no source step, so it is never offered. The ADR-0010 validator warns on such a pair (ADR-0010 section 7, rule 2).
6. **Refreshers** (SRS-H2). A refresher is an ordinary lesson (ADR-0010 section 8). Its answers give `srs.reviewed` events like any lesson. They move cards by the table of section 2. A refresher gets due reviews like any lesson. Step 3 removes the items that the refresher quizzes. The SRS does not choose or place refreshers. The author does (ADR-0010 section 8).
7. **Due count.** The home screen can show the number of due cards that pass steps 2, 4 and 5. The count uses no step 3 and no limit. So the count holds only cards that a lesson can offer (bead OtherTongue-6l7.33). The count has no current lesson. In an alpha pack, a step of a draft lesson counts as a source step.
8. **Fixed at start.** The caller chooses the due reviews once, when the lesson starts. A running lesson keeps them, also if events are rejected or synced while it runs. The next start chooses again.

**Review session** (SRS-H7, SRS-H8). A session runs review steps with no lesson. The caller does steps 1, 2, 4, 5 and 6 above. There is no current lesson, so there is no step 3, and in an alpha pack a step of a draft lesson is a source step. The due count (rule 7) uses the same steps, so it counts the same due cards. It never counts early cards.

1. **Limit.** `MAX_DUE_IN_SESSION` is 10. Step 6 takes at most this number.
2. **Due cards first.** If a due card passes steps 2, 4 and 5, the session has due cards only. The caller does not fill it with early cards.
3. **Nothing due.** If no due card passes, the caller applies steps 2, 4 and 5 to all cards, in the order of `dueCards` (earliest `due` first). It takes the first `MAX_DUE_IN_SESSION`.
4. **Early answers** follow the table of section 2. An early `correct` changes no box and no due time. A `hint` or `wrong` applies. So repeated early sessions can give the same items.
5. **Nothing to offer.** If no card passes steps 2, 4 and 5, there is no session. A learner with no card is such a case.
6. **Events.** A session appends `srs.reviewed` events only. No `lesson.*` event is stored, so a session does not change the progress of a lesson. The `lessonId` of an event is the lesson of the copied step. The log therefore does not show that an answer came from a session.
7. **Same as a lesson.** Rules 2, 3 and 8 for lessons apply: each card once, a skipped item stays as it was, and the steps are fixed at start. A change of "Sound steps" before the start chooses again. A learner who leaves keeps the saved answers, and there is no resume ([ADR-0010](0010-lesson-and-quiz-format.md) section 10, rule 4).
8. **Another session.** After the end, the learner can start another one. It is a new start, so the app first saves the answers of the last session. If it cannot save them, it starts no session. The number of items, the number still due and the offer of another session use steps 2, 4 and 5 with the present sound state. If no card passes, the app does not offer another session.
9. **Events that cannot be read.** A lesson then starts with no reviews. A session has nothing to show, so it shows an error state.
10. **Draft banner.** Each step copied from a draft lesson shows the banner of [ADR-0012](0012-alpha-mode-draft-lessons-and-draft-audio.md) section 5. A start screen and the end screen show it if any step of the session does.

## 6. No daily limit, and long breaks

1. **No daily limit.** A "day" needs the local time zone of the device. The time zone is not in the events, and it can change. So v1 has no daily limit. The limits for each lesson and each session (section 5) keep each one short.
2. **No limit on new cards.** New cards come only from lessons. The learner chooses when to start a lesson. Curriculum A15 limits the new items of each lesson.
3. **Long break.** After a long break, 50 or more cards can be overdue. Each lesson and each review session takes the 10 most overdue cards. The backlog drains over several lessons and sessions.
4. **No bonus and no reset.** An on-time `correct` after a long break moves the card up one box only. A `wrong` answer moves it to box 1. The scheduler gives no bonus and does not reset cards after a break.

## 7. Offline and Alpha 0

1. The scheduler needs no server. It runs on the device from the local event log.
2. Alpha 0 has no sync (SRS-H3). The same fold runs on the local events only. When sync comes, the fold replays the merged events. No change to the scheduler is necessary.
3. The scheduler is a small TypeScript module in `apps/web` with no dependency. It adds less than 2 KB gzip. The bundle budget in CI applies.
4. `lesson.reset` does not change the schedule in v1 (question Q4). A reset lesson still counts as completed for section 5, step 4.
5. **Order of lessons.** The schedule does not depend on the order in which the learner does lessons. Section 5, step 4 copies steps only from completed lessons. Question S2 covers a learner who skips lessons.

## 8. Questions for the human

Each question has a recommended default. The ADR text uses the default.

| #   | Question                                                                                                                                                                                                                                                       | Options                                                                                                                                                                                                                               | Default                                                                                                                                                     |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Q1  | Unit of review.                                                                                                                                                                                                                                                | (a) One card for each item ref. (b) One card for each ref and prompt facet: listening and reading separate. (c) One card for each ref, prompt facet and answer facet.                                                                 | (a). Fewest due reviews, so it fits the 15-minute lesson. Events keep the facets, so (b) or (c) can come later by replay (section 1, rule 7).               |
| Q2  | Algorithm.                                                                                                                                                                                                                                                     | (a) Leitner, 7 boxes, fixed intervals. (b) SM-2. (c) FSRS.                                                                                                                                                                            | (a). Simple and exact on every device (SRS-H1). FSRS needs functions that engines can approximate.                                                          |
| Q3  | Limits.                                                                                                                                                                                                                                                        | (a) 10 due reviews for each lesson, no daily limit. (b) Add a daily limit by local day.                                                                                                                                               | (a). A daily limit needs the time zone (section 6).                                                                                                         |
| Q4  | Does "start again from scratch" (`lesson.reset`) change the schedule?                                                                                                                                                                                          | (a) No. The schedule keeps all reviews. (b) Yes. The `lesson.reset` payload lists the item refs to clear. The scheduler removes those cards at that point in the order. The lesson stops counting as completed for section 5, step 4. | (a). Reviews belong to items, not to lessons. Option (b) keeps the scheduler pure, because the refs are in the event. Bead OtherTongue-6l7.26 designs redo. |
| Q5  | Refreshers and due reviews.                                                                                                                                                                                                                                    | (a) A refresher gets due reviews like any lesson, except items that it quizzes. (b) A refresher gets no due reviews.                                                                                                                  | (a). One rule for every lesson (section 5, rule 6).                                                                                                         |
| S1  | A wrong device clock in Alpha 0.                                                                                                                                                                                                                               | (a) Accept it. The device orders its own events by its own clock. (b) `appendEvent` stamps at least the last `occurredAt` plus 1 ms.                                                                                                  | (a). Alpha 0 has no sync. ADR-0002 Q1 covers clocks after sync.                                                                                             |
| S2  | A learner who skips lessons in Alpha 0. A copied step from a completed lesson can show a choice from a lesson that the learner skipped.                                                                                                                        | (a) Accept it. (b) The caller copies a step only if the learner met every ref of the step.                                                                                                                                            | (a). Bead OtherTongue-6l7.68 decides unlock rules.                                                                                                          |
| S3  | The device cannot play a step's audio: "Sound steps" is off (ADR-0012 section 6, rule 5), or no Telugu voice and no clip (rule 7). The player skips an audio due review, or shows its reading version (SRS-H6). Neither gives an event, so the card stays due. | (a) Accept it. Up to 10 such cards can take every lesson's review places. (b) Leave out such audio steps as source steps. A card with no other source step is not offered.                                                            | Changed in fix rounds 2 and 3: (b) (section 5, step 4). Option (a) can block all other reviews.                                                             |

## Options considered

| Option                                           | Advantages                                                         | Disadvantages                                                                                                                                                   |
| ------------------------------------------------ | ------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A. Leitner boxes, one card for each ref (chosen) | Simple to explain and test. Integer arithmetic only. Little state. | Fixed intervals. A slip on a well-known item goes back to 1 day.                                                                                                |
| B. SM-2                                          | Well known. Adapts each card with an ease factor.                  | More state. The ease factor can fall too low ("ease hell"). No benefit for about 5 alpha users.                                                                 |
| C. FSRS                                          | Best retention model in published tests.                           | Each engine can approximate `Math.exp` and `Math.pow`, so devices can disagree. Its parameters need review data that we do not have. More code or a dependency. |
| D. One card for each ref and facet pair          | Tests each skill on its own (curriculum section 3, rule 3).        | 2 to 3 times more due reviews. That threatens the 15-minute budget.                                                                                             |
| E. A daily limit by local day                    | Familiar from other apps.                                          | Needs the device time zone. The schedule then depends on the device.                                                                                            |
| F. No SRS in Alpha 0, refreshers only            | Less code.                                                         | Alpha 0 needs due reviews (SRS-H3). Curriculum P8.                                                                                                              |

## Consequences

- **Good:**
  - Every device gets the same schedule from the same events. Property tests can check it.
  - A later ADR can change the algorithm or split cards by facet. It replays the stored events. No migration is necessary.
  - The scheduler is small and has no dependency.
- **Bad:**
  - Listening and reading of one item share one card. A learner can be weak in one skill and the card does not show it.
  - If the device cannot play audio, a card whose only source steps have an `audio` facet is never offered (question S3).
  - A card from a lesson that the learner left before the end is not offered until they complete that lesson (section 5, rule 4).
  - An item that only `matching` steps quiz is never offered as a due review (section 5, rule 5).
  - A superseded item loses its review history in v1 (section 5, step 2).
  - Fixed intervals do not adapt to each learner.
  - An early `wrong` answer in a session with nothing due moves a card to box 1 (section 5, "Review session", rule 4).
- **Amendments that other documents need:**
  - [curriculum.md](../curriculum.md) section 3, rule 4 and [pedagogy.md](../pedagogy.md) section 9, principle 8: an item enters the review schedule at its first scored quiz answer (section 1). It does not enter when it is met. pm adds this change to the curriculum amendment bead of ADR-0010 (not created yet).
  - [ADR-0010](0010-lesson-and-quiz-format.md) section 7, rule 2: a due-review step is copied only from a lesson that the learner completed. If no step matches the facets, any source step for the ref is used (section 5, steps 4 and 5). The facets are those of the latest review of any quiz type (section 2, rule 3). A pointer line is under the rule.
  - ADR-0010 section 5: the player rule for audio choices (amendment of 2026-12-08). It is rule 12. Since 2026-12-10, rule 12 also covers audio-only `matching` tiles.
  - ADR-0010 section 10, rule 7: section 4 of this ADR fixes the `srs.reviewed` payload. Bead OtherTongue-6l7.26 copies it and does not choose it again.
  - [ADR-0002](0002-offline-storage-and-sync.md), derived state table, row "SRS reviews (future)": a link to this ADR. This PR adds the link.
  - [lessons.md](../specs/lessons.md), spec question 2: answered by section 1, rule 5. This PR adds the link.
- **Follow-up:**
  - Bead OtherTongue-6l7.63 builds the scheduler and completes [docs/specs/spaced-repetition.md](../specs/spaced-repetition.md).
  - Bead OtherTongue-6l7.66 adds due reviews to lessons (section 5).
  - Beads OtherTongue-6l7.266 (logic) and OtherTongue-6l7.67 (screen) build the review session (section 5). ADR-0010 section 7, rule 2 and section 9, rule 1 apply to it.
  - Bead OtherTongue-6l7.26 copies the payload of section 4 into `docs/specs/progress.md` and decides redo (Q4).
  - Bead OtherTongue-6l7.153: refresher answers are ordinary reviews (section 5, rule 6).

## Revisit when

- In the alpha, lessons with due reviews take more than 18 minutes on average.
- In the alpha, more than 2 of about 5 learners report too many or too few reviews.
- We have enough review events to fit FSRS parameters.
- The alpha shows that learners are weak in one skill (listening or reading) that a shared card hides.
- Learners report that a session with nothing due repeats the same items. Then choose early cards in another way.
- We need to know which answers came from a session. Then add a new payload version.

## Links

- Spec: [docs/specs/spaced-repetition.md](../specs/spaced-repetition.md)
- [ADR-0002](0002-offline-storage-and-sync.md), [ADR-0008](0008-content-schema.md), [ADR-0010](0010-lesson-and-quiz-format.md), [ADR-0012](0012-alpha-mode-draft-lessons-and-draft-audio.md)
- [curriculum.md](../curriculum.md) sections 2 (A15) and 3, [pedagogy.md](../pedagogy.md) section 9
- [docs/specs/lessons.md](../specs/lessons.md)
