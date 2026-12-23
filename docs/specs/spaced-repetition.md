# Spec: spaced repetition scheduler

- **Status:** Complete (bead OtherTongue-6l7.63).
- **Built:** the scheduler and its payload read check (sections 1 to 4), the payload writer (bead OtherTongue-6l7.64), the due reviews of section 6 (bead OtherTongue-6l7.66) and the server schema check (bead OtherTongue-1k8).
- **Not built:** the review session of section 6 (bead OtherTongue-6l7.266).
- **Audio:** the player rules for audio choices (bead OtherTongue-6l7.56) and for audio-only `matching` tiles (bead OtherTongue-6l7.60) are built. The player speaks audio with the device Telugu voice (bead OtherTongue-6l7.158). Pack audio clips are not built (bead OtherTongue-6l7.53).
- **Decision:** [ADR-0011](../adr/0011-spaced-repetition-scheduler.md). This spec gives the details. If this spec and the ADR disagree, the ADR wins.

## 1. Module and types

The scheduler is `apps/web/src/lib/srs/scheduler.ts` (ADR-0011 sections 2 and 3). It has no UI, no I/O and no npm package. It imports the time parser and the order function from `apps/web/src/lib/events/progress.ts`, and types from the event log and the lesson engine.

Size: 916 bytes gzip. Method: bundle the module with its imports in Rolldown with minify, then gzip with Node `zlib` (measured on 2026-12-08).

```ts
type ItemRef = string; // a lexeme, form, example or akshara ID
type Grade = 'correct' | 'hint' | 'wrong';

interface Card {
  readonly itemRef: ItemRef;
  readonly box: number; // 1 to 7
  readonly due: number; // integer milliseconds since the epoch, UTC
  readonly facets: { readonly prompt: Facet; readonly answer: Facet };
}

schedule(events: Iterable<UserEvent>): Map<ItemRef, Card>;
dueCards(cards: ReadonlyMap<ItemRef, Card>, now: number): Card[];
```

1. `Facet` is the type of the lesson engine: `script`, `audio`, `gloss` or `romanization`.
2. `facets` holds the facets of the latest review, of any quiz type.
3. `schedule` does not check `userId`. The caller passes the events of one user only.
4. The events can be in any order and can hold other event types. `schedule` does not change them. It never throws on a bad event (section 4).
5. `dueCards` returns each card with `now >= due - GRACE_MS`. It sorts by `due`, then by `itemRef` in UTF-16 code unit order. It applies no limit and reads no content pack.
6. The module also exports the constants of section 2, `SRS_EVENT_TYPE`, `SRS_EVENT_VERSION` and the types `ItemRef`, `Grade`, `Card`, `CardFacets` and `SrsReviewedPayload`.

## 2. Constants

These constants are at the top of the module (ADR-0011 section 2, rule 5). A change needs a spec PR.

| Constant            | Value                    | Meaning                                                                                |
| ------------------- | ------------------------ | -------------------------------------------------------------------------------------- |
| `INTERVAL_DAYS`     | 1, 3, 7, 14, 30, 60, 120 | Days until the next review, for box 1 to box 7. One day is 86,400,000 ms.              |
| `GRACE_MS`          | 43,200,000 (12 hours)    | `GRACE` of the ADR. A card is due, and a `correct` is on time, this long before `due`. |
| `MAX_DUE_IN_LESSON` | 10                       | The most due reviews that a lesson starts with (section 6).                            |
| `MAX_DUE_IN_SESSION` | 10                      | The most items of a review session (section 6, "Review session").                      |

## 3. Transitions

**Enrollment** (ADR-0011 section 1, rules 4 and 5). The first `srs.reviewed` event for a ref makes its card. Nothing else makes a card. A `present` step does not. So these items get no card in v1:

- An item that no scored quiz step asks for.
- A tracing target.
- A `virama`, `doubled` or `conjunct` akshara.
- An item that the learner skipped each time, or saw only as a reading version.

A review at time `t` is **on time** if `t >= due - GRACE_MS`. The table is that of ADR-0011 section 2.

| Review                              | New box           | New due time            |
| ----------------------------------- | ----------------- | ----------------------- |
| First review of the ref (any grade) | 1                 | `t + interval(1)`       |
| `correct`, on time                  | `min(box + 1, 7)` | `t + interval(new box)` |
| `correct`, early                    | No change         | No change               |
| `hint` (any time)                   | `max(box - 1, 1)` | `t + interval(new box)` |
| `wrong` (any time)                  | 1                 | `t + interval(1)`       |

Facets: each review replaces them, for every quiz type, `matching` too. An early `correct` also replaces them (ADR-0011 section 2, rule 3).

Worked examples, one for each row. All times are UTC.

| Row                | Card before                         | Review                                                   | Card after                          |
| ------------------ | ----------------------------------- | -------------------------------------------------------- | ----------------------------------- |
| First review       | None                                | `wrong` at 2026-03-01T08:00:00.000Z                      | Box 1, due 2026-03-02T08:00:00.000Z |
| `correct`, on time | Box 3, due 2026-03-20T08:00:00.000Z | `correct` at 2026-03-19T20:00:00.000Z (`due - GRACE_MS`) | Box 4, due 2026-04-02T20:00:00.000Z |
| `correct`, early   | Box 3, due 2026-03-20T08:00:00.000Z | `correct` at 2026-03-19T19:59:59.999Z                    | Box 3, due 2026-03-20T08:00:00.000Z |
| `hint`             | Box 3, due 2026-03-20T08:00:00.000Z | `hint` at 2026-03-15T09:00:00.000Z                       | Box 2, due 2026-03-18T09:00:00.000Z |
| `wrong`            | Box 3, due 2026-03-20T08:00:00.000Z | `wrong` at 2026-03-25T09:00:00.000Z                      | Box 1, due 2026-03-26T09:00:00.000Z |

At box 7, an on-time `correct` stays in box 7. The new due time is `t` plus 120 days.

## 4. Input events and order

### Time forms

`occurredAt` is parsed by `parseOccurredAt` in `apps/web/src/lib/events/progress.ts` (ADR-0011 section 3). The lesson progress fold uses the same parser and the same order.

| Place                          | Accepted form                                                                                                                                                              |
| ------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Writer                         | `Date.prototype.toISOString()`, for example `2026-12-07T04:25:00.000Z`                                                                                                     |
| Client parser                  | `^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{3})?)?Z$`, then `Date.parse`                                                                                                   |
| Server check of `srs.reviewed` | Only the full form: `^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}\.[0-9]{3}Z$`, and a real UTC time ([progress.md](progress.md) section 2, server rules 1 and 2) |

The parser pattern does not check the calendar. For example, V8 reads 30 February as 2 March, and another engine can differ. The writer cannot make such a value.

### Skip rules

`schedule` skips an event in each of these cases:

1. The type is not `srs.reviewed`.
2. `v` is not 1 or 2 (ADR-0002 event rule 6).
3. It has a `rejected` mark.
4. `occurredAt` does not parse.
5. The payload does not match the whole JSON Schema of its `v` (section 5, and ADR-0011 section 4, rule 2). These are examples:
   - The payload is not an object.
   - A field is missing, or the payload has an extra field.
   - `itemRef` or `lessonId` does not match the ID pattern.
   - `quizType`, `promptFacet`, `answerFacet` or `grade` is not in its enum.
   - The two facets are equal.

The server check follows [progress.md](progress.md) section 2. Its schema is the schema of section 5 with one more rule: for `recall`, `answerFacet` is `script`. The server can also reject an event for another reason (ADR-0002). Then case 3 skips it, and a card can change. A running lesson does not change (section 6).

A duplicate `id` counts once. **Precondition:** all copies of one `id` are equal, because the scheduler does not compare them. The local database keys events by ID. ADR-0002 ("Idempotency") makes the server reject the same ID with other content.

### Order

Sort by `(occurredAt, id)`: first `occurredAt` as integer milliseconds, then `id` in UTF-16 code unit order (`compareReplayKeys`). Arrival order and `serverSeq` have no effect. After sync, the order uses the `occurredAt` that the server limits, not the value that the client sent. The server stores both (ADR-0002 question Q1).

## 5. The `srs.reviewed` payload

**Version 2.** A scored step that used letter names writes `v: 2` (ADR-0011 section 4, rules 5 to 7). Its schema is in [progress.md](progress.md) section 2. The scheduler reads a `v: 2` event the same as a `v: 1` event. It does not use `variant`. The schema below is for `v: 1`. Bead OtherTongue-6rtk adds `v: 2` to the scheduler and the writer.

The scheduler checks the whole payload against this schema (section 4). To make cards, it uses only `itemRef`, `grade`, `promptFacet` and `answerFacet`. It does not use `quizType` or `lessonId` (ADR-0011 section 4, rule 2).

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "title": "srs.reviewed v1 payload",
  "type": "object",
  "additionalProperties": false,
  "required": ["itemRef", "quizType", "promptFacet", "answerFacet", "grade", "lessonId"],
  "properties": {
    "itemRef": { "$ref": "#/$defs/id" },
    "quizType": { "enum": ["recognition", "recall", "listening", "matching"] },
    "promptFacet": { "$ref": "#/$defs/facet" },
    "answerFacet": { "$ref": "#/$defs/facet" },
    "grade": { "enum": ["correct", "hint", "wrong"] },
    "lessonId": { "$ref": "#/$defs/id" }
  },
  "not": {
    "anyOf": [
      {
        "properties": { "promptFacet": { "const": "script" }, "answerFacet": { "const": "script" } }
      },
      {
        "properties": { "promptFacet": { "const": "audio" }, "answerFacet": { "const": "audio" } }
      },
      {
        "properties": { "promptFacet": { "const": "gloss" }, "answerFacet": { "const": "gloss" } }
      },
      {
        "properties": {
          "promptFacet": { "const": "romanization" },
          "answerFacet": { "const": "romanization" }
        }
      }
    ]
  },
  "$defs": {
    "id": { "type": "string", "pattern": "^[a-z0-9-]{1,64}$" },
    "facet": { "enum": ["script", "audio", "gloss", "romanization"] }
  }
}
```

The lesson engine gives a `review` intent (ADR-0010 section 10, rule 7). The writer (bead OtherTongue-6l7.64) maps it to the payload:

| Intent field | Payload field |
| ------------ | ------------- |
| `item`       | `itemRef`     |
| `quizType`   | `quizType`    |
| `prompt`     | `promptFacet` |
| `answer`     | `answerFacet` |
| `outcome`    | `grade`       |
| `lessonId`   | `lessonId`    |

The engine gives no intent for a skipped step, so no event has a `skipped` grade.

## 6. Due reviews in a lesson

`apps/web/src/lib/srs/due.ts` does these steps for its callers, the lesson player and the due count of the home screen (ADR-0011 section 5). The review session uses the same steps (below; bead OtherTongue-6l7.266 builds it). The scheduler module does none of them, except `dueCards`.

When a lesson starts:

1. Read `now` once. Call `dueCards(schedule(events), now)`.
2. Remove each card whose ref is missing from the installed pack or has `superseded_by`. In a strict pack, also remove each card whose ref is not `native-verified`. A form counts by the state of its lexeme (ADR-0010 section 6, item 1, and ADR-0008 section 4). The installer does not store the manifest `mode` yet (bead OtherTongue-wuo0). Until it does, the app takes a pack with no draft lesson as strict.
3. Remove each card that the current lesson reviews anyway. Its ref is in `new_items`, or is a quiz target, or is a `pairs` item. A `typing` target is not a quiz target here, because a typing step reviews nothing (ADR-0010 section 5, rule 14, "Due cards"). So a due card of that item stays.
4. Collect the **source steps**: each authored `recognition`, `listening` or `recall` step of a completed lesson in the installed pack.
   - A lesson is completed if its `everCompleted` value is true ([progress.md](progress.md) section 4, rule 3). `rebuildProgress` gives it. A `lesson.completed` event before a `lesson.reset` also counts. A rejected event and an unknown `v` do not count. Do not use `status` or `completions`, because a reset clears them.
   - A step with an `audio` facet (`hasAudioFacet` in the lesson engine) is a source step only if "Sound steps" is on and the device can play each item that the step can sound:
     - If the prompt facet is `audio`: the target.
     - If the answer facet is `audio`: the target and each choice. The learner can listen to any of them.
   - A choice that the step cannot sound needs no audio. The `accepts` items of a `recall` step need none.
   - The device can play an item if the pack ships a clip for it. It can also play it if the device has a Telugu voice and the voice check answer for that voice is not "No" ([ADR-0006](../adr/0006-tts-model-credits-and-clip-replacement.md) D9, rule 3).
   - In an alpha pack, use a step of a draft lesson only if the current lesson is a draft lesson.
   - A lesson record with no `draft` field is a draft ([lessons.md](lessons.md), "Alpha mode").
5. For each card, take the source steps whose target is the card's ref. Track order is tracks, then their units, then their lessons, then their steps. A lesson that no unit lists gives no source step ([progress.md](progress.md) section 4, rule 1). Take the last step in track order whose facets equal `card.facets`. If none does, take the last step in track order. This covers facets from a `matching` review that no source step has. If the ref has no source step, remove the card.
6. Take the first `MAX_DUE_IN_LESSON` cards in `dueCards` order. Copy the picked step of each, with its choices unchanged. Pass them to the engine as `dueReviews`.

Facets of a step: `recognition` has its `prompt` and `answer`; `listening` has `audio` and its `answer`; `recall` has its `prompt` and `script`.

Other rules:

1. A lesson has each card at most once.
2. A skipped due review gives no event, so the card stays due.
3. A refresher is an ordinary lesson. It gets due reviews by the same steps.
4. The due count of the home screen is the number of cards that pass steps 2, 4 and 5. It has no step 3 and no limit. It has no current lesson. In an alpha pack, it counts a step of a draft lesson as a source step.
5. **Fixed at start.** Choose the due reviews once, when the lesson starts. Do not change them while the lesson runs, also if events are rejected or synced. The next start chooses again.
   - The player chooses when it opens the lesson. Before the learner presses "Start lesson", a change of the "Sound" switch chooses again, with the same events and the same `now`. So a lesson that starts with sound off has no audio due review.
   - "Do the lesson again" is a new start. The app saves the answers of the last run first.
   - If the app cannot save those answers, or cannot read the lesson again, it chooses no new cards. The next run has only the due reviews of the last run that got no answer. A skipped review got no answer.
   - If the app cannot read the events, the lesson starts with no due reviews.
6. **Draft banner.** The current lesson decides if the banner shows ([ADR-0012](../adr/0012-alpha-mode-draft-lessons-and-draft-audio.md) section 5, rule 2). The source lesson of a due review does not change this.
   - A draft lesson shows the banner on each step. This includes a due review from a lesson that is not a draft.
   - A lesson that is not a draft shows no banner. So it gets no due review from a draft lesson (step 4).

**Audio choices in the player** (ADR-0010 section 5, rule 12; bead OtherTongue-6l7.56). In a `recognition` step with an `audio` answer facet, the learner must listen to a choice before it is their answer. They need not listen to the other choices. This also applies to a copied due review.

**Audio tiles in the player** (ADR-0010 section 5, rule 12; bead OtherTongue-6l7.60). In a `matching` step, the learner must listen to an audio-only tile before they can select it. A due review is never a `matching` step.

### Review session

ADR-0011 section 5 ("Review session") gives the rules. When a session opens:

1. Read `now` once. Read the events. Do steps 2, 4 and 5 on the due cards, `dueCards(schedule(events), now)`, with no current lesson.
2. If no due card passes, do steps 2, 4 and 5 on all cards, `dueCards(schedule(events), Number.MAX_SAFE_INTEGER)`. The order is `due`, then `itemRef`. Step 4 still needs the completed lessons, also when no card is due.
3. Take the first `MAX_DUE_IN_SESSION` cards. Copy the picked step of each.
4. If there is no card, there is no session.

Rules:

1. **Events.** A session appends only the review records of the engine. No `lesson.*` event is stored.
2. **`lessonId`.** The `lessonId` of each record is the ID of the lesson of the copied step. Bead OtherTongue-6l7.266 keeps that ID with the step.
3. **Fixed at start.** As rule 5 above. A change of the "Sound" switch before the start chooses again, with the same events and the same `now`.
4. **Skip and leave.** As in a lesson. There is no resume.
5. **Another session.** Save the answers, then read the events and `now` again. If the app cannot save the answers, it starts no session. The number of items, the number still due and the offer of another session use steps 2, 4 and 5 with the present sound state. If no card passes, the app does not offer another session.
6. **Errors.** If the app cannot read the events, show an error state, not an empty session.
7. **Draft banner.** Each step copied from a draft lesson shows the banner of [ADR-0012](../adr/0012-alpha-mode-draft-lessons-and-draft-audio.md) section 5. A start screen shows it if any step of the session does. The end screen shows none.

## 7. Test cases

Tests of bead OtherTongue-6l7.63 are in `apps/web/src/lib/srs/scheduler.test.ts`. Tests of bead OtherTongue-6l7.60 are in `apps/web/src/lib/player/matching.test.ts` and `apps/web/e2e/matching.spec.ts`. Tests of bead OtherTongue-6l7.66 are in `apps/web/src/lib/srs/due.test.ts` and `apps/web/src/lib/player/start.test.ts`.

| Case                                                                               | Expected                                                                 | Bead   |
| ---------------------------------------------------------------------------------- | ------------------------------------------------------------------------ | ------ |
| The same events in many random arrival orders (property test)                      | The same cards in the same key order                                     | 6l7.63 |
| Duplicate, rejected and unusable events added                                      | The same cards                                                           | 6l7.63 |
| A missing or bad `lessonId`, or an extra field                                     | The event is skipped                                                     | 6l7.63 |
| The same `occurredAt` on two events                                                | The `id` in code unit order decides                                      | 6l7.63 |
| Each worked example of section 3                                                   | The card of the table                                                    | 6l7.63 |
| `correct` 2 or 3 times in the lesson that enrolls an item                          | Box 1                                                                    | 6l7.63 |
| A `matching` review (`script`, `romanization`) after a `listening` review          | The box moves, the facets become `script` and `romanization`             | 6l7.63 |
| An early `correct` `matching` review, and a first `matching` review                | The card has the facets of that review                                   | 6l7.63 |
| `hint` and `wrong` at box 1 and at box 7                                           | `hint`: box 1 and box 6. `wrong`: box 1                                  | 6l7.63 |
| `correct` at box 7                                                                 | Box 7                                                                    | 6l7.63 |
| A review exactly at `due - GRACE_MS`, and 1 ms before it                           | On time, and early                                                       | 6l7.63 |
| A matching step with 3 pairs                                                       | 3 cards                                                                  | 6l7.63 |
| A long break with 50 overdue cards                                                 | `dueCards` gives 50, most overdue first                                  | 6l7.63 |
| The same 50 cards in a lesson                                                      | The 10 most overdue                                                      | 6l7.66 |
| A due review for a lesson that is not completed                                    | No source step                                                           | 6l7.66 |
| No source step matches the card's facets, also facets from a `matching` review     | Another source step of the ref                                           | 6l7.66 |
| A ref that is missing from the pack, or superseded                                 | Not offered                                                              | 6l7.66 |
| A refresher that quizzes a due item                                                | No due review for that item                                              | 6l7.66 |
| "Sound steps" off, 10 due cards with only audio steps                              | None offered. Other due cards take the places                            | 6l7.66 |
| "Sound steps" on, no Telugu voice (or voice check "No" for that voice) and no clip | The same result. With a shipped clip, the audio step stays a source step | 6l7.66 |
| An item that only `matching` steps quiz                                            | Not offered                                                              | 6l7.66 |
| The due count with a card that has no source step                                  | The card is not counted                                                  | 6l7.66 |
| An alpha pack, a non-draft lesson                                                  | No step of a draft lesson is copied                                      | 6l7.66 |
| A lesson completed, then reset                                                     | Its steps are still source steps                                         | 6l7.66 |
| An `audio` prompt, and a choice that the device cannot play                        | The step is a source step                                                | 6l7.66 |
| An `audio` answer, and a choice that the device cannot play                        | The step is not a source step                                            | 6l7.66 |
| The due count in an alpha pack, a card with only draft-lesson steps                | The card is counted                                                      | 6l7.66 |
| Events rejected or synced while a lesson runs                                      | The lesson keeps the due reviews that it started with                    | 6l7.66 |
| A session with 14 due cards                                                        | The 10 most overdue                                                      | 6l7.266 |
| A session with 2 due cards and 20 cards that are not due                           | The 2 due cards only                                                     | 6l7.266 |
| A session with no due card and 20 cards                                            | The 10 with the earliest `due`                                           | 6l7.266 |
| The only due cards have only audio steps, "Sound steps" off                        | The 10 cards with the earliest `due` that pass steps 2, 4 and 5                         | 6l7.266 |
| An early `correct`, and an early `wrong`, in a session                             | No change of box or due time, and box 1                                  | 6l7.266 |
| A session with no card that passes steps 2, 4 and 5                                | No session                                                               | 6l7.266 |
| A session from start to end                                                        | `srs.reviewed` events only, each with the lesson of its step             | 6l7.266 |
| An alpha pack, a card with only draft-lesson steps, in a session                   | Offered. The step and a start screen show the banner. The end screen does not                                       | 6l7.266 |
| "Sound steps" changes before the start                                             | Chosen again with the same events and `now`                              | 6l7.266 |
| Events rejected or synced while a session runs                                     | The session keeps its steps                                              | 6l7.266 |
| A skipped item                                                                     | No event. The card is as before                                          | 6l7.266 |
| The learner leaves after 3 answers, then opens a session                           | 3 events stay. A new choice, no resume                                   | 6l7.266 |
| One due card, skipped, then another session | That card only, no early cards | 6l7.266 |
| "Sound steps" off, the only due cards have only audio steps, and no other card passes steps 2, 4 and 5 | 0 items, 0 still due, and no offer of another session | 6l7.266 |
| Another session after the end, and the answers cannot be saved                     | No new session                                                           | 6l7.266 |
| The events cannot be read                                                          | Error state                                                              | 6l7.266 |
| Audio choices: the learner picks a choice that they did not hear                   | It is not yet the answer. Other choices need not be heard                | 6l7.56 |
| A `matching` step: the learner did not play an audio-only tile                     | They cannot select it                                                    | 6l7.60 |

## 8. Time budget

A full rebuild must take 100 ms or less on the reference phone (ADR-0002 question Q4). The reference phone is the low-end Android phone of Gate G3. If the rebuild takes more, ADR-0002 adds a snapshot, which must give the same cards as a full rebuild (ADR-0011 section 3, rule 7).

Method: Playwright with Chromium and a CPU throttle of 4x. Time `schedule` on events that are already in memory. Take the median of 10 runs.

Measured on 2026-12-08, on a development PC. This is not the reference phone.

| `srs.reviewed` events | Median |
| --------------------- | ------ |
| 1,000                 | 7 ms   |
| 5,000                 | 34 ms  |
| 10,000                | 71 ms  |
| 20,000                | 131 ms |

Runs vary: another run on the same day gave 206 ms at 20,000 events. The numbers leave out the database read and the progress fold. No automatic test checks the budget, and the measuring script is not in the repository.

At 20,000 events, the fold is over the budget on the development PC. A slower phone can go over the budget with fewer events. v1 has no snapshot, so the rebuild gets slower as the log grows. Bead OtherTongue-6l7.164 measures on the reference phone and commits a measuring script. It also writes here the event count at which a snapshot is needed.

## Spec questions

### Answered by the human on 2026-12-08

The answers came in a PR #96 review comment. ADR-0011 ("Amendments") records them.

| #   | Question                                                                                                                      | The human's words                                                                                                                                  | What applies                                                                                                                                                              |
| --- | ----------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| OQ1 | ADR-0011 section 2, rule 3 needed `quizType`. Section 4, rule 2 said that the scheduler does not read it. Which rule changes? | "OQ1 - Section 2 rule 3 should apply to all quiz types, not just those three listed"                                                               | Every review replaces the facets (section 3). `quizType` decides nothing.                                                                                                 |
| OQ2 | Must the device play a choice that is never heard, and the `accepts` items?                                                   | "OQ2 - No, the user must listen to the option they choose, but if they decide that's the answer they do not need to continue listening to options" | Only the items that the step can sound, and the player rule (section 6). Later chat answers added audio-only `matching` tiles to that rule (ADR-0010 section 5, rule 12). |
| OQ3 | In an alpha pack, does a step of a draft lesson count in the due count?                                                       | "OQ3 - Yes, it counts"                                                                                                                             | It counts (section 6).                                                                                                                                                    |
| OQ4 | How does the fold treat a bad payload, a bad `lessonId` and an extra field?                                                   | "OQ4 - It is acceptable to reject bad data. A lesson should not be updated while it's in progress"                                                 | The fold skips each payload that does not match the schema (section 4). Due reviews are fixed at lesson start (section 6).                                                |

Two chat answers made OQ4 exact. The human picked an offered option for each:

- "What should the scheduler do with a bad lessonId or an extra field?" Answer: "Skip those too (Recommended)".
- "What does 'A lesson should not be updated while it's in progress' cover?" Answer: "Due reviews fixed at start (Recommended)".

### Answered by ADR-0011

The human accepted ADR-0011 with the default of each question in its section 8 (2026-12-07, "I accept ADR 0011").

| Question | Answer that applies                                                 |
| -------- | ------------------------------------------------------------------- |
| Q1       | One card for each item ref.                                         |
| Q2       | Leitner, 7 boxes, fixed intervals.                                  |
| Q3       | 10 due reviews for each lesson, no daily limit.                     |
| Q4       | `lesson.reset` does not change the schedule.                        |
| Q5       | A refresher gets due reviews, except for the items that it quizzes. |
| S1       | Accept a wrong device clock in Alpha 0.                             |
| S2       | Accept a copied choice from a skipped lesson.                       |
| S3       | Leave out audio steps that the device cannot play.                  |

## Links

- [ADR-0011](../adr/0011-spaced-repetition-scheduler.md): spaced repetition scheduler
- [ADR-0002](../adr/0002-offline-storage-and-sync.md): event log and derived state
- [ADR-0010](../adr/0010-lesson-and-quiz-format.md): lesson and quiz format, review records and due-review steps
- [lessons.md](lessons.md): lessons, quizzes and the lesson engine
