# Spec: learner progress events, the progress fold and redo

- **Status:** Proposed (bead OtherTongue-6l7.26). Beads OtherTongue-6l7.64 (client) and OtherTongue-6l7.65 (server) build it.
- **Decisions:** [ADR-0002](../adr/0002-offline-storage-and-sync.md) (event log, sync, derived state), [ADR-0010](../adr/0010-lesson-and-quiz-format.md) section 10 (engine intents), [ADR-0011](../adr/0011-spaced-repetition-scheduler.md) (scheduler and `srs.reviewed`). If this spec and an ADR disagree, the ADR wins. Section 9 lists the one ADR-0002 rule that this spec changes.
- **Design:** option B of [design/OtherTongue-6l7.32](../../design/OtherTongue-6l7.32/README.md), chosen by the human on 2026-12-07.

This spec gives the Phase 3 event types, the output of the progress fold, the learned-word rule, the two redo actions and the time budget. It does not repeat the event shape, the sync protocol or the scheduler. It links to them.

## 1. Event types

Each row is one `(type, v)`. The envelope (`id`, `userId`, `deviceId`, `type`, `v`, `occurredAt`, `payload`) is in ADR-0002, "User event log".

| Type | `v` | Payload fields | Written when | Needed by bead |
|---|---|---|---|---|
| `lesson.started` | 1 | `lessonId` | The engine starts a lesson (intent of `startLesson`) | 6l7.64, 6l7.68 |
| `lesson.completed` | 1 | `lessonId` | The learner finishes the last step (ADR-0010 section 10, rule 8) | 6l7.64, 6l7.68, 6l7.66 |
| `lesson.reset` | 1 | `lessonId` | The learner confirms "Start again from scratch" (section 5) | 6l7.70 |
| `srs.reviewed` | 1 | See [ADR-0011](../adr/0011-spaced-repetition-scheduler.md) section 4 | Each scored outcome except `skipped` (ADR-0010 section 10, rule 6) | 6l7.63, 6l7.66, 6l7.69 |
| `onboarding.done` | 1 | None (empty object) | The learner finishes or skips the first-run tour | 6l7.76 |
| `feature.unlocked` | 1 | `feature` | The app shows the notice for a new feature | 6l7.78 |

Rules:

1. **No numbers.** No v1 payload in this table has a number. So no range applies. A later field with a number needs a new `v` and a range here (ADR-0002 event rule 4).
2. **No free text.** Payloads hold only IDs that match `^[a-z0-9-]{1,64}$` (ADR-0002, content packs, rule 15) and enum values.
3. **No score.** `lesson.completed` v1 has no `score`. The engine intents carry no score, and v1 has no pass mark (ADR-0010 section 10, rules 6 and 8). The chosen progress design shows counts only, with no score (design README, "What the 3 options share"). The server rejects a `score` field as an extra field.
4. **No `quiz.answered`.** `srs.reviewed` already records each scored answer. No bead needs a second event for the same answer. ADR-0011 section 4, rule 5 does not need one.
5. **`srs.reviewed` by link.** ADR-0011 section 4, rule 5 says that this spec copies the payload. This spec links to it instead, so the two texts cannot drift. The JSON Schema and the mapping from the engine `review` intent are in [spaced-repetition.md](spaced-repetition.md), section 5 (bead OtherTongue-6l7.63, PR #96).
6. **No event for an exit.** If the learner leaves a lesson before the end, the app writes nothing more. The lesson starts again next time (ADR-0010 section 10, rule 4).
7. **Order of append.** The caller appends the engine intents in the order that the engine returns them. It stamps each `occurredAt` at the append, with `Date.prototype.toISOString()` (ADR-0011 section 3, "Time format").
8. **Unknown types and versions.** The fold skips them (ADR-0002 event rule 6).
9. **`onboarding.done` and `feature.unlocked`.** The design of the tour and the notices has no chosen option yet (beads OtherTongue-6l7.36 and OtherTongue-6l7.37). The design can change these two payloads before a build writes them. Then the design bead updates this spec.

## 2. Payload schemas

The server checks each payload against the schema for its `(type, v)` (ADR-0002, "Sync protocol", row "Schema check"). The client writer uses the same schemas in its tests.

`lesson.started` v1, `lesson.completed` v1 and `lesson.reset` v1 share one schema:

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "additionalProperties": false,
  "required": ["lessonId"],
  "properties": { "lessonId": { "type": "string", "pattern": "^[a-z0-9-]{1,64}$" } }
}
```

`onboarding.done` v1:

```json
{ "type": "object", "additionalProperties": false }
```

`feature.unlocked` v1:

```json
{
  "type": "object",
  "additionalProperties": false,
  "required": ["feature"],
  "properties": { "feature": { "enum": ["dictionary"] } }
}
```

`srs.reviewed` v1: [spaced-repetition.md](spaced-repetition.md), section 5.

Server rules (bead OtherTongue-6l7.65):

1. `occurredAt` matches the full form `^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$` for every type in section 1. ADR-0011 section 3 gives this rule for `srs.reviewed`. This spec applies it to all Phase 3 types.
2. The server does not check that a `lessonId` or an `itemRef` exists. The server has no content pack. The client folds ignore unknown IDs (section 4).
3. A new enum value (for example a second `feature`) needs a new `v`. An old server then rejects it as `unknown_type_or_version`, which is retryable.

## 3. The progress fold

`rebuildProgress(events)` stays a pure function of the events (ADR-0002, "Derived state and conflict rules"). It reads no content pack and no clock. It removes duplicate IDs and events with a `rejected` mark. It skips unknown `(type, v)` pairs, times that do not parse and bad payloads. It never throws on a bad event.

```ts
interface LessonProgress {
  lessonId: string;
  status: 'not-started' | 'in-progress' | 'completed';
  completions: number;     // integer, 0 or more: lesson.completed since the last lesson.reset
  everCompleted: boolean;  // true if any lesson.completed exists, also before a lesson.reset
  lastActivityAt: string;  // occurredAt of the latest lesson.* event for this lesson
}

interface AnswerCounts { correct: number; hint: number; wrong: number } // integers, 0 or more

interface Progress {
  lessons: Record<string, LessonProgress>;   // keys in code unit order
  skills: { listening: AnswerCounts; readingScript: AnswerCounts; typedRecall: AnswerCounts };
  onboardingDone: boolean;
  featureNotices: string[];                  // feature values, sorted, each once
}
```

### 3.1 Lessons

Only `lesson.started`, `lesson.completed` and `lesson.reset` change `lessons`. An `srs.reviewed` event has a `lessonId`, but it never makes or changes a lesson entry. Fold the `lesson.*` events in `(occurredAt, id)` order, with the shared parser and compare of `apps/web/src/lib/events/progress.ts`.

| Event | `status` | `completions` | `everCompleted` |
|---|---|---|---|
| `lesson.started` | `in-progress`, but `completed` stays `completed` | No change | No change |
| `lesson.completed` | `completed` | Plus 1 | `true` |
| `lesson.reset` | `not-started` | 0 | No change |

Each of the three events sets `lastActivityAt` to its own `occurredAt`.

The current code has `attempts` and `bestScore`. No bead reads them. Bead OtherTongue-6l7.64 removes them.

### 3.2 Answers by skill

Count each `srs.reviewed` v1 event once, by its `grade`. Order does not matter. Use the payload check of the scheduler module, so that a payload that the scheduler skips is not counted. One answer can count in two rows.

| Row | An event counts if | Curriculum |
|---|---|---|
| `listening` | `promptFacet` or `answerFacet` is `audio` | P6, measured |
| `readingScript` | `promptFacet` or `answerFacet` is `script`, and `quizType` is not `recall` | P6, measured |
| `typedRecall` | `quizType` is `recall` | Shown as a count only. Not "writing", because romanized answers count. |

Speaking (`say_aloud`) and tracing give no event. The progress view says that they are practice and that the app does not count them (design README, decision 6; curriculum P14).

**Reading script needs no new field.** Before the learner answers a scored quiz step, the player shows only the facets that the step names. The "Romanization" and "English" switches do not add a facet to a scored quiz step before the answer. The chosen player design already shows quiz steps this way ([design/OtherTongue-6l7.30](../../design/OtherTongue-6l7.30/README.md), option C, screens 6 to 8 and 11). So a `script` facet in a `recognition`, `listening` or `matching` answer had no romanization beside it. `recall` stays out of the row, because a romanized typed answer counts as correct. So `srs.reviewed` v1 needs no field for "romanization shown". ADR-0011 section 4 does not change.

### 3.3 Other events

- `onboardingDone` is `true` if the log has an `onboarding.done` event.
- `featureNotices` holds each `feature` value of a `feature.unlocked` event. The app shows the notice for a feature only if its value is not in the list. So each notice shows once for each user, also after a sync to a new device.

## 4. Values that need the installed pack

The screens join `Progress` with the installed pack. They read the pack through the active-pack pointer in one read transaction (ADR-0002, content packs, rule 9). `rebuildProgress` does not do this join, so its result and a snapshot do not depend on the pack.

| On screen | Rule |
|---|---|
| Lesson state | "Done" if `status` is `completed`. "Started, not finished" if `in-progress`. Otherwise "Not started". |
| Lessons done, of the total | Count the lesson IDs of the track's units in the installed pack whose `status` is `completed`. The total is the number of those lesson IDs. |
| Unit row "n of m done" | The same count for the `lessons` of one unit. |
| "Next" (main path and Script tab) | The ["Next" rule](../../design/OtherTongue-6l7.32/README.md#the-next-rule). It uses `everCompleted`, so a reset never moves "Next". Bead OtherTongue-6l7.68 builds it. |
| Items in review | The number of cards of `schedule(events)` whose ref is in the installed pack (ADR-0011 section 1). |
| Items due now | ADR-0011 section 5, rule 7 |
| Answers by skill | `skills` (section 3.2). No pack join. |
| Learned words | Section 6 |

Rules:

1. **Only lessons in the pack.** An event for a lesson ID that no unit of the installed pack lists does not count. This covers a retired lesson, a lesson that strict mode leaves out and a lesson of another language (ADR-0010 section 2, rule 4).
2. **Pack change.** When a new pack adds lessons, the totals grow and the new lessons show "Not started". The fold does not change.
3. **Completed lesson for due reviews.** ADR-0011 section 5, step 4 counts a lesson as completed if it has a `lesson.completed` event, also before a reset. `everCompleted` gives this value. Bead OtherTongue-6l7.66 can use it.

## 5. Redo

A learner redoes one lesson at a time (design README, decision 5). Neither action deletes or changes an event (ADR-0002 event rule 1). Both work offline, because each one only appends events or starts the engine.

| | Practice again | Start again from scratch |
|---|---|---|
| What the app does | Starts the lesson in the engine again. The engine writes `lesson.started`, `srs.reviewed` events and, at the end, `lesson.completed`. | Asks the learner to confirm. Then appends one `lesson.reset`. The lesson does not start. |
| New event type | None | `lesson.reset` |
| `status` | Stays `completed` | `not-started` |
| `completions` | Plus 1 when the learner finishes | 0 |
| `everCompleted`, "Next" | No change | No change |
| Review schedule | New answers apply by ADR-0011 section 2 | No change (ADR-0011 question Q4, option a) |
| Answers by skill | New answers count | No change |
| Other lessons | No change | No change |

Rules:

1. **Cancel.** If the learner cancels the confirm step, the app writes nothing.
2. **Order across devices.** A reset and a completion of the same lesson fold in `(occurredAt, id)` order. A completion after the reset makes the lesson "Done" again on every device. ADR-0002 question Q1 decides the time of an event from a device with a wrong clock.
3. **Reset of a lesson that is not done.** The fold accepts it: `status` becomes `not-started`. The design offers the action only on done lessons.

## 6. Learned words

A lexeme is **learned** if `schedule(events)` has a card for the lexeme ID or for the ID of one of its forms.

1. So a word is learned after its first scored quiz answer, with any grade (ADR-0011 section 1, rule 4). This is the same set as "In review" on the progress screen.
2. A word that only a `present` step showed is not learned. ADR-0010 section 3, rule 3 warns when a new item has no scored quiz step, so this case is rare.
3. A reset does not change the learned words, because it does not change the schedule.
4. A card for a superseded ID does not make its replacement learned. ADR-0011 accepts this loss of history in v1 (Consequences).
5. The dictionary filter maps a form ID to its lexeme with the installed pack. Bead OtherTongue-6l7.27 decides which entry types the filter shows (for example `akshara` lexemes and examples).

## 7. Time budget and snapshot

The app rebuilds derived state from all events at start (ADR-0002, derived state, rule 1). The **full rebuild** is `rebuildProgress(events)` plus `schedule(events)`, on events that are already in memory.

1. **Budget.** The full rebuild takes 100 ms or less on the reference phone (ADR-0002 question Q4).
2. **Test.** Bead OtherTongue-6l7.64 adds a Playwright test with Chromium and a CPU throttle of 4x. The fixture has 10,000 events: 8,000 `srs.reviewed` and 2,000 `lesson.*`. The test takes the median of 10 runs. It fails if the median is more than 100 ms. The test runs in CI.
3. **If the budget fails,** first parse each `occurredAt` once and sort once. Give the sorted events to both folds. The order is the same for both (ADR-0011 section 3, step 3). If the budget still fails, add a snapshot (rule 4).
4. **Snapshot** (not in v1). It stores the derived state and the largest `(occurredAt, id)` key that it folded, in `kv` of the user database. Then the app folds only events with a larger key. The app discards the snapshot and rebuilds in full in each of these cases:
   - An event arrives with a key that is not larger than the snapshot key, for example from sync.
   - An event gets a `rejected` mark.
   - The app version changes, because the fold or a scheduler constant can change (ADR-0011 section 3, rule 6).
5. A snapshot must give the same result as a full rebuild. A property test checks this.

Estimate: Core units 1 to 9 have 81 lessons. With about 20 answers for each lesson, the alpha gives about 2,000 events for each learner. The 10,000-event fixture is about 5 times more.

## 8. Test cases

| Case | Expected | Bead |
|---|---|---|
| The same events in any arrival order, with duplicates | The same `Progress` | 6l7.64 |
| A rejected event, an unknown `v`, a bad time, a bad payload | Skipped | 6l7.64 |
| `srs.reviewed` with a `lessonId` and no `lesson.*` event | No lesson entry. Skill counts change. | 6l7.64 |
| Started, completed, started again (practice again), left | `completed`, `completions` 1 | 6l7.64 |
| Completed twice, then reset | `not-started`, `completions` 0, `everCompleted` true | 6l7.64 |
| Reset, then completed with a later `occurredAt` | `completed`, `completions` 1 | 6l7.64 |
| A completion and a reset with the same `occurredAt` | The `id` decides the order | 6l7.64 |
| `lesson.completed` with a `score` field | Client writer: never writes it. Server: rejects it. | 6l7.64, 6l7.65 |
| A `listening` answer with `answerFacet` `script` | Counts in `listening` and `readingScript` | 6l7.64 |
| A `recall` answer with an `audio` prompt | Counts in `listening` and `typedRecall`, not `readingScript` | 6l7.64 |
| A completed lesson ID that is not in the pack | Not in the done counts | 6l7.68, 6l7.69 |
| A word answered once with `wrong` | Learned | 6l7.75 |
| A word only presented | Not learned | 6l7.75 |
| Two `feature.unlocked` events for `dictionary` | `featureNotices` is `["dictionary"]` | 6l7.64 |
| Each schema of section 2: a valid payload, then an extra field | Accepted, then rejected | 6l7.65 |
| `lessonId` `Te-Lesson-1`; `feature` `typing` | Rejected | 6l7.65 |
| `occurredAt` `2026-12-08T04:25:00Z` (no milliseconds) | Rejected by the server | 6l7.65 |
| The 10,000-event fixture with a 4x CPU throttle | Median 100 ms or less | 6l7.64 |

## 9. Changes to other documents

1. **ADR-0002**, derived state table, row "Lesson completion, best score": v1 has no score (section 1, rule 3). The row now says so and links here. This is the only change to an accepted rule.
2. **ADR-0011** section 4, rule 5 says "copies". This spec links instead (section 1, rule 5). The payload does not change, so ADR-0011 does not change.
3. **Existing code** (bead OtherTongue-6l7.64): `EventInput` in `apps/web/src/lib/events/types.ts` has `score?`, and `apps/web/e2e/event-log.spec.ts` writes `score: 80`. Remove both.

## Links

- [ADR-0002](../adr/0002-offline-storage-and-sync.md): event log, sync protocol, derived state, question Q4
- [ADR-0010](../adr/0010-lesson-and-quiz-format.md): lesson engine intents and completion
- [ADR-0011](../adr/0011-spaced-repetition-scheduler.md) and [spaced-repetition.md](spaced-repetition.md): scheduler and `srs.reviewed`
- [design/OtherTongue-6l7.32](../../design/OtherTongue-6l7.32/README.md): home, progress and redo (option B)
- [curriculum.md](../curriculum.md) section 8, principles P6 and P14
