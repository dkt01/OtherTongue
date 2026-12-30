# Spec: learner progress events, the progress fold and redo

- **Status:** Proposed (bead OtherTongue-6l7.26). Bead OtherTongue-6l7.64 builds the client part. Bead OtherTongue-6l7.65 builds the server check of the `lesson.*` events. Bead OtherTongue-1k8 built the server check of `srs.reviewed`. Bead OtherTongue-m2z built the server check of `onboarding.done` and `feature.unlocked`. Bead OtherTongue-6l7.271.13 built the server check of `release.seen`. Bead OtherTongue-6l7.271.14 built its client part: the writer and the fold. Bead OtherTongue-6l7.271.5 built the popup that calls the writer. Bead OtherTongue-cdta.74.14 built the server check of `setting.changed`. Bead OtherTongue-cdta.74.16 built its writer and fold. Nothing in the app calls the writer yet (beads OtherTongue-cdta.74.7, cdta.74.8 and cdta.74.11).
- **Decisions:** [ADR-0002](../adr/0002-offline-storage-and-sync.md) (event log, sync, derived state), [ADR-0010](../adr/0010-lesson-and-quiz-format.md) section 10 (engine intents), [ADR-0011](../adr/0011-spaced-repetition-scheduler.md) (scheduler and `srs.reviewed`). If this spec and an ADR disagree, the ADR wins. Section 9 lists the ADR-0002 text that this spec changes.
- **Design:** option B of [design/OtherTongue-6l7.32](../../design/OtherTongue-6l7.32/README.md), chosen by the human on 2026-12-07.

This spec gives the Phase 3 event types, the output of the progress fold, the learned-word rule, the two redo actions and the time budget. It does not repeat the event shape, the sync protocol or the scheduler. It links to them. Section 10 says what happens to Alpha 0 progress when a user gets an account. [guest-mode.md](guest-mode.md) says it for the progress of a guest. The days practiced, the streak, the daily goal and "Welcome back." come from the same events. Their spec is [practice-days.md](practice-days.md).

## 1. Event types

Each row is one `(type, v)`. The envelope (`id`, `userId`, `deviceId`, `type`, `v`, `occurredAt`, `payload`) is in ADR-0002, "User event log".

| Type | `v` | Payload fields | Written when | Needed by bead |
|---|---|---|---|---|
| `lesson.started` | 1 | `lessonId` | The engine starts a lesson (intent of `startLesson`) | 6l7.64, 6l7.68 |
| `lesson.completed` | 1 | `lessonId` | The learner finishes the last step (ADR-0010 section 10, rule 8) | 6l7.64, 6l7.68, 6l7.66 |
| `lesson.reset` | 1 | `lessonId` | The learner confirms "Start again from scratch" (section 5) | 6l7.70 |
| `srs.reviewed` | 1, 2 | `itemRef`, `quizType`, `promptFacet`, `answerFacet`, `grade`, `lessonId`. Version 2 adds `variant` (section 2) | Each scored outcome except `skipped` (ADR-0010 section 10, rule 6) | 6l7.63, 6l7.66, 6l7.69 |
| `onboarding.done` | 1 | None (empty object) | The learner finishes or skips the first-run tour | 6l7.76 |
| `feature.unlocked` | 1 | `feature` | The app shows the notice for a new feature | 6l7.78 |
| `release.seen` | 1 | `version` | The user closes "What's new", or a new account starts without it (section 2.1) | 6l7.271.13, 6l7.271.14, 6l7.271.5 |
| `setting.changed` | 1 | One of `dailyGoal`, `showDayCount` and `dayNoteSeen` | The learner changes a setting, or the note "New: days practiced" shows (section 2.2) | cdta.74.14, cdta.74.16, cdta.74.7, cdta.74.8, cdta.74.11 |

Rules:

1. **No free numbers.** No v1 payload in this table has a number with a range. The `dailyGoal` of `setting.changed` is an enum of 4 values. A later field with a number needs a new `v` and a range here (ADR-0002 event rule 4). The `version` of `release.seen` is a string. Its pattern limits each part.
2. **No free text.** Payloads hold only IDs that match `^[a-z0-9-]{1,64}$` (ADR-0002, content packs, rule 15) and enum values. **One exception:** the `version` of `release.seen` is the ID of one release text, and it has dots. It matches the stricter pattern of section 2: digits, dots, hyphens and the fixed word `alpha`, 25 characters at most.
3. **No score.** `lesson.completed` v1 has no `score`. The human decided this on 2026-12-08: "Drop score (Recommended)". The engine intents carry no score, and v1 has no pass mark (ADR-0010 section 10, rules 6 and 8). The chosen progress design shows counts only (design README, "What the 3 options share"). The server rejects a `score` field as an extra field.
4. **No `quiz.answered`.** `srs.reviewed` already records each scored answer. No bead needs a second event for the same answer. ADR-0011 section 4, rule 8 does not need one.
5. **`srs.reviewed`.** ADR-0011 section 4 fixes the payload. Section 2 copies its schema, as ADR-0011 section 4, rule 8 says. The mapping from the engine `review` intent is in [spaced-repetition.md](spaced-repetition.md), section 5 (bead OtherTongue-6l7.63, PR #96).
6. **No event for an exit.** If the learner leaves a lesson before the end, the app writes nothing more. The lesson starts again next time (ADR-0010 section 10, rule 4).
7. **Order of append.** The caller appends the engine intents in the order that the engine returns them. It stamps each `occurredAt` at the append, with `Date.prototype.toISOString()` (ADR-0011 section 3, "Time format"). **One exception:** the time of a `setting.changed` event can be later than the clock (section 2.2, rule 6).
8. **Unknown types and versions.** The fold skips them (ADR-0002 event rule 6).
9. **`onboarding.done` and `feature.unlocked`.** The chosen design of the tour and the notices is option C ([design/OtherTongue-6l7.36](../../design/OtherTongue-6l7.36/README.md), 2026-12-12). It keeps these two payloads, and `feature` has the value `dictionary` only. A later design that changes a payload updates this spec before a build writes it.
10. **Review session.** A session outside lessons writes `srs.reviewed` only, never a `lesson.*` event. So it changes skill counts and the review schedule, and no lesson entry ([spaced repetition, section 6](spaced-repetition.md#review-session)).

## 2. Payload schemas

The server checks each payload against the schema for its `(type, v)` (ADR-0002, "Sync protocol", row "Schema check"). The client writer uses the same schemas in its tests.

**One machine-readable copy.** Each schema below also lives in one file in `schemas/events/`:

- `lesson.v1.schema.json` for `lesson.started`, `lesson.completed` and `lesson.reset` v1 (one shared file);
- `<type>.v<v>.schema.json` for each other type, for example `srs.reviewed.v1.schema.json`.

Rules for the files:

1. The first bead that builds a check of a type adds its file. The client tests and the server read the same file.
2. The API Docker build context must include `schemas/`.
3. The bead that adds a file also adds a drift test. The test compares the file with the JSON block of this section. Any difference fails the test.
4. If a file and this spec differ, this spec is the source. For `srs.reviewed`, the order of sources is: ADR-0011 section 4 first, then [spaced-repetition.md](spaced-repetition.md) section 5 (PR #96), then the copy in this section.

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

`srs.reviewed` v1. This copy follows the field table of ADR-0011 section 4. It is the schema of [spaced-repetition.md](spaced-repetition.md) section 5 (PR #96) plus one `if`/`then` check: for `recall`, `answerFacet` is `script` (ADR-0011 section 4, field `answerFacet`). PR #96 needs the same check (section 9).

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
  "if": { "properties": { "quizType": { "const": "recall" } }, "required": ["quizType"] },
  "then": { "properties": { "answerFacet": { "const": "script" } } },
  "$defs": {
    "id": { "type": "string", "pattern": "^[a-z0-9-]{1,64}$" },
    "facet": { "enum": ["script", "audio", "gloss", "romanization"] }
  }
}
```

`srs.reviewed` v2 (ADR-0011 section 4, rules 5 to 7). It is for a scored step that used letter names (ADR-0010 section 5, rule 13). Bead OtherTongue-hg3b adds its file and the server check. Bead OtherTongue-6rtk adds the writer and the client folds. Version 2 has one spec copy, this one; [spaced-repetition.md](spaced-repetition.md) section 5 links here. The `oneOf` makes exactly one of `promptFacet` and `answerFacet` `script`.

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "title": "srs.reviewed v2 payload",
  "type": "object",
  "additionalProperties": false,
  "required": ["itemRef", "quizType", "promptFacet", "answerFacet", "grade", "lessonId", "variant"],
  "properties": {
    "itemRef": { "$ref": "#/$defs/id" },
    "quizType": { "enum": ["recognition", "listening", "matching"] },
    "promptFacet": { "$ref": "#/$defs/facet" },
    "answerFacet": { "$ref": "#/$defs/facet" },
    "grade": { "enum": ["correct", "hint", "wrong"] },
    "lessonId": { "$ref": "#/$defs/id" },
    "variant": { "const": "non-visual" }
  },
  "oneOf": [
    {
      "properties": { "promptFacet": { "const": "script" } },
      "not": { "properties": { "answerFacet": { "const": "script" } } }
    },
    {
      "properties": { "answerFacet": { "const": "script" } },
      "not": { "properties": { "promptFacet": { "const": "script" } } }
    }
  ],
  "$defs": {
    "id": { "type": "string", "pattern": "^[a-z0-9-]{1,64}$" },
    "facet": { "enum": ["script", "audio", "gloss", "romanization"] }
  }
}
```

`onboarding.done` v1:

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "additionalProperties": false
}
```

`feature.unlocked` v1:

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "additionalProperties": false,
  "required": ["feature"],
  "properties": { "feature": { "enum": ["dictionary"] } }
}
```

`release.seen` v1:

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "additionalProperties": false,
  "required": ["version"],
  "properties": {
    "version": {
      "type": "string",
      "pattern": "^(0|[1-9][0-9]{0,3})\\.(0|[1-9][0-9]{0,3})\\.(0|[1-9][0-9]{0,3})(-alpha\\.[1-9][0-9]{0,3})?$"
    }
  }
}
```

`setting.changed` v1:

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "additionalProperties": false,
  "minProperties": 1,
  "maxProperties": 1,
  "properties": {
    "dailyGoal": { "enum": [0, 10, 20, 30] },
    "showDayCount": { "type": "boolean" },
    "dayNoteSeen": { "const": true }
  }
}
```

Server rules. Bead OtherTongue-6l7.65 applies them to the `lesson.*` events. Bead OtherTongue-1k8 applies them to `srs.reviewed`. Bead OtherTongue-m2z applies them to `onboarding.done` and `feature.unlocked`. Bead OtherTongue-6l7.271.13 applies them to `release.seen`. Bead OtherTongue-cdta.74.14 applies them to `setting.changed`. This section is the source of the server rules for these beads.

1. **Time form.** `occurredAt` matches `^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}\.[0-9]{3}Z$`. Use `[0-9]`, not `\d`, because `\d` can match other digits in some regex engines. ADR-0011 section 3 gives the full form for `srs.reviewed`. This spec applies it to all Phase 3 types.
2. **Real time.** The value must also be a real UTC time. The date must exist in the calendar. The hour is 00 to 23. The minute and the second are 00 to 59, so a leap second (`:60`) is rejected. Check these limits in the server code. Do not depend on a library parser, because parsers differ on `:60` and `T24:00`. So the server rejects `2026-02-30T10:00:00.000Z`, `2026-12-08T24:00:00.000Z` and `2026-12-08T10:00:60.000Z`. The client parser is looser on purpose (ADR-0011 section 3, "Time format"). It skips a value that it cannot parse and rejects nothing.
3. **Permanent.** A failure of rule 1, rule 2 or a schema is a permanent rejection (ADR-0002, sync protocol, row "Rejected events"). Bead OtherTongue-uei.46 (sync endpoint) owns the reason codes.
4. **Pull.** ADR-0002 question Q1 limits `occurredAt` on the server. The server returns a limited value in the same full form as rule 1.
5. **Older server.** Bead OtherTongue-m2z added the `onboarding.done` and `feature.unlocked` schemas after the design choice. A server without that change rejects these two types as `unknown_type_or_version`. That reason is retryable, so the client keeps the events. The same applies to `release.seen` (section 2.1) and `setting.changed` (section 2.2).
6. **No pack.** The server does not check that a `lessonId` or an `itemRef` exists. The server has no content pack. The client folds ignore unknown IDs (section 4). The server also does not check that a release with the `version` of `release.seen` exists.
7. **New enum value.** A new enum value (for example a second `feature`) needs a new `v`. An old server then rejects it as `unknown_type_or_version`, which is retryable. A `version` of `release.seen` is not an enum value. So a new release needs no new `v` and no server change.

### 2.1 The last release text that the user saw

`release.seen` keeps one fact in the account: the version of the newest "What's new" text that the user saw. The human decided on 2026-12-25 to keep it in the account. [whats-new.md](whats-new.md) is the spec of the popup. It says when the popup shows. This section gives the event.

1. **Form.** `version` is the release tag without the `v`: `X.Y.Z` or `X.Y.Z-alpha.N`, for example `0.1.0-alpha.3`. This is the form of [ADR-0014](../adr/0014-publish-only-from-a-github-release.md) section 2, rule 1. The schema adds one limit: each number has 4 digits at most. Another form (for example `-beta.N`) needs a new `v`. The release check refuses such a tag now.
2. **Order of versions.** Compare the three numbers from left to right, as numbers. If they are equal, `-alpha.N` is lower than no suffix, and a larger `N` is higher. Example: `0.1.0-alpha.3`, `0.1.0-alpha.10`, `0.1.0`, `0.2.0-alpha.1`, from low to high.
3. **Value.** The value is the highest `version` of all valid `release.seen` events in the log. `occurredAt`, the order of arrival and duplicates do not change it. A later event with a lower version does not lower it. A rejected event does not count (ADR-0002, "Rejected events"). With no such event, there is no value (`null`). A second function, `rejectedRelease(events)`, gives the highest `version` of the rejected `release.seen` events with a valid payload, or `null`. It is not part of `rebuildProgress`. A false high value hides the popup for that account only, and we accept this. No security notice may depend on this value.
4. **Write.** The app writes the event when the user closes the popup, not when it opens. The `version` is that of the newest text that the popup showed. For a new account, the app shows no popup and writes the version of the newest text in the build. The app writes no event, and shows no popup, for a version that is the same as `releaseSeen` or `rejectedRelease`, or lower. A build with no release text writes no event.

| Case | Result |
|---|---|
| Offline | `markReleaseSeen` (`apps/web/src/lib/events/release-seen.ts`) writes `release.seen`: the event and its outbox row. The value applies on this device immediately. The event syncs when the device is online. |
| Two devices | After the second device pulls the event, it has the same value. If both devices are offline, each can show the popup one time and write its own event. Both events stay in the log, and the highest version wins. |
| Sign-out with an event that is not sent | The app asks before it deletes the data, as for each other event: "Sign out and lose 1 change?". "Cancel" keeps the event. If the user signs out, the event is lost, and the popup can show one more time after the next sign-in. No progress of a lesson is lost with this event. |
| Another user signs in after the session ended | The event stays in the outbox of the first user. It syncs when that user signs in again (ADR-0002, "Shared devices and sign-out", rule 1). |
| New account | The app writes one event (rule 4). So the popup shows first for a later release. |
| Older API, for example after a rollback | The API answers `unknown_type_or_version`. The event stays in the outbox, and the app sends it again at each sync. It does not hold back other events. The value still applies on this device. A newer API then accepts the event. Events that the server stored before the rollback stay, and a pull returns them. [sync.md](sync.md) section 3 rejects a waiting event permanently after 30 days. This limit is not built yet (see below). |
| Older app that pulls the event | The app stores the event, and its fold skips the unknown type. Progress does not change. After an update, the app finds the event in its log and uses it. |
| Older app that knows the type | Its newest text is not higher than the value. It shows no popup and writes no event. |
| Rejected event | `releaseSeen` does not count it. `rejectedRelease` stops a popup and an event on this device for that version or lower (rule 4). Another device can show the popup. |
| Account deletion | The server deletes the event with the other events of the user. |

**Not built yet: the 30-day limit.** The app code keeps an event with `unknown_type_or_version` in the outbox with no time limit (`apps/web/src/lib/sync/engine.ts`, checked 2026-12-25). Bead OtherTongue-0mrv adds this limit to the code. `release.seen` does not depend on it.

**Sync panel.** The panel counts this event as each other change. It has no words for this event type. It needs no new text:

- **Waiting, online:** "1 change waiting to sync" and "You are online. The app tries again by itself." This state has no warning style, and the user does not have to do anything. After a rollback of the API, this state stays until the API accepts the event.
- **Waiting, offline:** "Offline. 1 change waiting" and "Your progress is saved on this device. It syncs when you are online again."
- **Rejected:** "1 change could not sync", in the warning style. The text says that the change does not count in the progress, that the other progress is fine and that the user does not need to do anything. This is true, because `release.seen` never changes the progress. The user closes the notice with "Got it".

A rejection also shows in three other places until "Got it". The screen reader announces "1 change could not sync". The "You" entry in the navigation shows a "!" mark. The install box says "The server refused some of your changes."

A rejection must be rare. The web app does not read the schema file at run time. Its writer has its own hand-written check (`apps/web/src/lib/events/payload.ts`), and a test compares the two (section 8). Thus a valid event is rejected only because of a fault, or by the 30-day limit after it is built.

**Accepted limit.** While the event waits, the install box (for example under "Install the app" in Help) tells the user not to add the app yet. After a sync run, it says "Your changes have not synced yet" and "Check your internet connection." The sign-out question also counts the event. Both apply to every event type. A special rule for one type is not worth its code in v1.

**ADRs.** This event needs no amendment:

- **ADR-0002:** the `type` list in "User event log" is open. Event rule 4 permits "only item IDs, numbers and enum values". A public release ID with a strict pattern counts as an ID, not free text. So rule 4 holds. The pattern `^[a-z0-9-]{1,64}$` is a rule of this spec for payloads, and section 1, rule 2 states the exception.
- **ADR-0015** (Proposed): a new event type is not an API version change (section 2, rule 3). There is no new route, no new error code and no new rejection reason.

The event needs no migration: `user_events.type` is `text` and `payload` is `jsonb`, with no check on their values.

### 2.2 The settings of the learner

`setting.changed` keeps 3 values in the account. The human decided this on 2026-12-26: "Sync across devices" (bead OtherTongue-cdta.74.12). [practice-days.md](practice-days.md) section 7 says what the app does with the values. This section gives the event.

| Field | Values | Default, with no event |
|---|---|---|
| `dailyGoal` | `0` (Off), `10`, `20`, `30` | `0` |
| `showDayCount` | `true`, `false` | `true` |
| `dayNoteSeen` | `true` | `false` (not seen). No event holds `false` |

```ts
interface LearnerSettings {
  dailyGoal: 0 | 10 | 20 | 30;
  showDayCount: boolean;
  dayNoteSeen: boolean;
}
function learnerSettings(events: Iterable<UserEvent>): LearnerSettings;
/** True if the log has a rejected event with a valid `dayNoteSeen` payload (rule 5). */
function rejectedDayNote(events: Iterable<UserEvent>): boolean;
```

1. **One value in each event.** The payload has exactly 1 of the 3 fields. So a new goal on one device does not undo the switch on another device.
2. **Fold.** `learnerSettings` is a pure function beside `rebuildProgress`. It skips the same events: a `rejected` mark, an unknown `v`, a time that does not parse and a bad payload. For each field, the last event with that field by `(occurredAt, id)` gives the value (ADR-0002, "Derived state and conflict rules"). The order of arrival and duplicates do not change it.
3. **One store.** The event log is the only store of these values. The app keeps no copy in `kv`.
4. **No event without a change.** The app writes no event if the value is already the value of `learnerSettings`. This includes a default. **A temporary exception:** until the data of the account is ready ([whats-new.md](whats-new.md#1-terms), section 1), each choice of `dailyGoal` or `showDayCount` writes an event. It does this also if the choice is the value that shows. If not, an older value from the first sync could replace the choice. The human decided this on 2026-12-26: "Save it".
5. **One `dayNoteSeen` event.** The exception of rule 4 is only for a choice of the learner. The note is not a choice, and it does not show before the data is ready ([practice-days.md](practice-days.md) section 7, rule 4). So rule 4 always stops a second `dayNoteSeen` event in one log. A rejected event does not count in `learnerSettings`. So the app also writes no `dayNoteSeen` event, and shows no note, if `rejectedDayNote` is `true`. If not, each page view could show the note and add one more rejected event.
6. **The latest choice wins.** Take the event that gives the value of this field now (rule 2). The `occurredAt` of the new event is the clock, or the time of that event plus 1 ms, if that is later. So a choice also wins after the learner corrects a fast clock. Example: the last goal has the time 13 January 12:00:00.000, from a fast clock. The learner corrects the clock to 10 January and sets a new goal. The new event has the time 13 January 12:00:00.001.
7. **One transaction.** The app reads the events and the last sync time for rules 4 to 6, and writes the new event, in one transaction. Thus 2 tabs cannot use the same time. The first sync can end while the app saves a choice. If the data is not ready in the transaction, the app writes the event (rule 4, the exception). If the transaction finds the last sync time, the log already has the events of that sync, and the app compares the choice with the synced value.

**Accepted limit.** A learner makes 2 choices of one value offline: one with a clock that is days fast, and one after the correction and a reload. The server can move both times to the same time ([sync.md](sync.md) section 2). The `id` then decides, and the first choice can win. The learner sets the value again. The human accepted this limit on 2026-12-26 ("Approve").

**Same behavior as `release.seen`.** The table of section 2.1 is also true for this event in these cases: offline, a sign-out with an event that is not sent, another user, an older API, an older app that pulls the event, and account deletion. The same is true for the sync panel, the install box and the 30-day limit. After a sign-out that loses an event, the last synced value comes back. After a rejection, the value before the event applies again. After a rejected `dayNoteSeen`, the note does not show again on this device (rule 5). It can show on another device, or after a sign-out and a new sign-in.

There is no migration, no new route, no new error code and no new rejection reason, for the reasons at the end of section 2.1. ADR-0002 has an amendment of 2026-12-26 for this event.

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
  lessons: Record<string, LessonProgress>;   // keys sorted: all-digit IDs first in numeric order, then the rest in code unit order
  skills: { listening: AnswerCounts; readingScript: AnswerCounts; typedRecall: AnswerCounts };
  onboardingDone: boolean;
  featureNotices: string[];                  // feature values, sorted, each once
  releaseSeen: string | null;                // highest version of release.seen (section 2.1)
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

Count each `srs.reviewed` event (v1 or v2) once, by its `grade`. Order does not matter. Use the payload check in `apps/web/src/lib/srs/payload.ts` (`readSrsPayload`), so that a payload that the scheduler skips is not counted. One answer can count in two rows.

| Row | An event counts if | Curriculum |
|---|---|---|
| `listening` | `promptFacet` or `answerFacet` is `audio` | P6, measured |
| `readingScript` | `promptFacet` or `answerFacet` is `script`, `quizType` is not `recall`, and `v` is 1 (not a letter-name answer) | P6, measured |
| `typedRecall` | `quizType` is `recall` | Shown as a count only. Not "writing", because romanized answers count. |

Speaking (`say_aloud`), tracing and typing (ADR-0010 section 5, rule 14) give no event. The progress view says that they are practice and that the app does not count them (design README, decision 6; curriculum P14).

**Reading script needs no new field.** Before the learner answers a scored quiz step, the player shows only the facets that the step names. The "Romanization" and "English" switches do not add a facet to a scored quiz step before the answer. ADR-0010 section 3, rule 9 limits the romanization reveal to `present` steps. The chosen player design shows quiz steps this way ([design/OtherTongue-6l7.30](../../design/OtherTongue-6l7.30/README.md), option C, screens 6 to 8 and 11). So a `script` facet in a `recognition`, `listening` or `matching` answer has no romanization beside it. `recall` stays out of the row, because a romanized typed answer counts as correct. So `srs.reviewed` v1 needs no field for "romanization shown".

**Letter names count separately.** A `v: 2` event (letter names, ADR-0011 section 4, rules 5 and 6) does not count in `readingScript`, because the learner did not read the script. It counts in the other rows as a `v: 1` event does, for example `listening`. It still schedules the card the same. The event keeps `variant`, so a later view can show a separate count. v1 of the progress view shows no such count. The human decided this on 2026-12-16: "Count it separately".

### 3.3 Other events

- `onboardingDone` is `true` if the log has an `onboarding.done` event.
- `featureNotices` holds each `feature` value of a `feature.unlocked` event. The app shows the notice for a feature only if its value is not in the list. So each notice shows once for each user, also after a sync to a new device.
- `releaseSeen` is the value of section 2.1, rule 3. A `release.seen` event changes no other field, and it is not progress on a lesson.
- `rejectedRelease(events)` is the second value of section 2.1, rule 3. It is a separate pure function beside `rebuildProgress`, so the fold still removes rejected events. Only the popup and write decision of rule 4 reads it.
- `learnerSettings(events)` gives the settings of section 2.2. It is also a separate pure function. A `setting.changed` event changes no field of `Progress`.

## 4. Values that need the installed pack

The screens join `Progress` with the installed pack. They read the pack through the active-pack pointer in one read transaction (ADR-0002, content packs, rule 9). `rebuildProgress` does not do this join, so its result and a snapshot do not depend on the pack.

| On screen | Rule |
|---|---|
| Lesson state | "Done" if `status` is `completed`. "Started, not finished" if `in-progress`. Otherwise "Not started". |
| Lessons done, of the total | Count the lesson IDs of the track's units in the installed pack whose `status` is `completed`. The total is the number of those lesson IDs. |
| Unit row "n of m done" | The same count for the `lessons` of one unit. |
| "Next" (the places "Learn" and "Script") | The ["Next" rule](../../design/OtherTongue-6l7.32/README.md#the-next-rule). It uses `everCompleted`, so a reset never moves "Next". Bead OtherTongue-6l7.68 builds it. |
| Items in review | The number of cards of `schedule(events)` whose ref is in the installed pack (ADR-0011 section 1). |
| Items due now | ADR-0011 section 5, rule 7 |
| Answers by skill | `skills` (section 3.2). No pack join. |
| Learned words | Section 6 |

Rules:

1. **Only lessons in the pack.** An event for a lesson ID that no unit of the installed pack lists does not count. This covers a retired lesson, a lesson that strict mode leaves out and a lesson of another language (ADR-0010 section 2, rule 4).
2. **Pack change.** When a new pack adds lessons, the totals grow and the new lessons show "Not started". The fold does not change.
3. **Completed lesson for due reviews.** ADR-0011 section 5, step 4 counts a lesson as completed if it has a `lesson.completed` event, also before a reset. `everCompleted` gives this value, and the due reviews use it ([spaced-repetition.md](spaced-repetition.md) section 6, step 4).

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

A lexeme is **learned** if `schedule(events)` has a card for the lexeme ID or for the ID of one of its forms. The human chose this rule on 2026-12-08: "Any quiz answer (Recommended)".

1. So a word is learned after its first scored quiz answer, with any grade (ADR-0011 section 1, rule 4). This is the same set as "In review" on the progress screen.
2. A word that only a `present` step showed is not learned. ADR-0010 section 3, rule 3 warns when a new item has no scored quiz step, so this case is rare.
3. A reset does not change the learned words, because it does not change the schedule.
4. A card for a superseded ID does not make its replacement learned. ADR-0011 accepts this loss of history in v1 (Consequences).
5. The dictionary filter maps a form ID to its lexeme with the installed pack. [dictionary.md](dictionary.md) sections 2 and 8 give the entry types that the filter shows: lexemes only, never an `akshara` lexeme or an example.

## 7. Time budget and snapshot

The app rebuilds derived state from all events at start (ADR-0002, derived state, rule 1). The **full rebuild** is `rebuildProgress(events)` plus `schedule(events)`, on events that are already in memory.

1. **Budget.** ADR-0002 question Q4 gives 100 ms on the reference phone. Bead OtherTongue-6l7.164 measures the rebuild on that phone. It decides the event count at which a snapshot is necessary.
2. **CI guard.** Bead OtherTongue-6l7.64 adds a Playwright test with Chromium and a CPU throttle of 4x. The fixture has 10,000 events: 8,000 `srs.reviewed` and 2,000 `lesson.*`. The test takes the median of 10 runs. It fails if the median is more than 300 ms. This is a loose guard against a large slowdown. It does not measure the budget of rule 1, because CI is not the reference phone. The guard runs in the CI end-to-end job of bead OtherTongue-uei.2. If that job is not on the branch yet, run the guard by hand with `npm run test:e2e`.
3. **A miss.** If the CI guard fails, or bead OtherTongue-6l7.164 finds the budget missed, open a bead. Bead OtherTongue-6l7.64 does not build a snapshot.
4. **Snapshot** (not in v1). A later bead can add one. Use these rules:
   - First, parse each `occurredAt` once and sort once. Give the sorted events to both folds. The order is the same for both (ADR-0011 section 3, step 3).
   - The snapshot stores the derived state and the largest `(occurredAt, id)` key that it folded, in `kv` of the user database. Then the app folds only events with a larger key.
   - An event from sync can have a key that is not larger than the snapshot key. If such an event arrives, the app discards the snapshot and rebuilds in full.
   - It also does this if an event gets a `rejected` mark, or if the app version changes. A new version can change the fold or a scheduler constant (ADR-0011 section 3, rule 6).
   - A snapshot must give the same result as a full rebuild. A property test checks this.

Estimate: Core units 1 to 9 have 81 lessons. With about 20 answers for each lesson, the alpha gives about 1,620 `srs.reviewed` events and at least 162 `lesson.*` events for each learner. That is about 1,800 events. The 10,000-event fixture is more than 5 times larger.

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
| The same `listening` answer as `srs.reviewed` v2 (`variant` `non-visual`) | Counts in `listening`, not in `readingScript`. The schedule is the same as for the v1 event. | 6rtk |
| A `recognition` answer as v2, `promptFacet` `script`, `answerFacet` `gloss` | Counts in no row. The card is scheduled. | 6rtk |
| `srs.reviewed` v2 with `quizType` `recall`, or with no `script` facet, or with no `variant` | Rejected by the server; skipped by the folds | hg3b, 6rtk |
| A `recall` answer with an `audio` prompt | Counts in `listening` and `typedRecall`, not `readingScript` | 6l7.64 |
| A `recognition` step with a `script` prompt, the "Romanization" switch on | No romanization shows before the answer | The player bead (6l7.55) |
| A completed lesson ID that is not in the pack | Not in the done counts | 6l7.68, 6l7.69 |
| A word answered once with `wrong` | Learned | 6l7.75 |
| A word only presented | Not learned | 6l7.75 |
| Two `feature.unlocked` events for `dictionary` | `featureNotices` is `["dictionary"]` | 6l7.64 |
| The `lesson.*` and `srs.reviewed` schemas of section 2: a valid payload, then an extra field | Accepted, then rejected | 6l7.65, 1k8 |
| The `onboarding.done` and `feature.unlocked` checks of section 2: a valid payload, then an extra field, and a `feature` value that is not in the enum | Accepted, then both rejected | m2z |
| `release.seen` with `version` `0.1.0-alpha.3`, `0.1.0`, or `9999.9999.9999-alpha.9999` (25 characters) | Accepted. A pull returns the event. | 6l7.271.13 |
| `release.seen` with no `version`, with an extra field, or with `version` `v0.1.0`, `0.1`, `01.0.0`, `0.1.0-alpha.0`, `0.1.0-beta.1` or `10000.0.0`, or with a line feed after a good value | Rejected by the server, permanent (`invalid_payload`); skipped by the fold | 6l7.271.13, 6l7.271.14 |
| `release.seen` for `0.1.0-alpha.10`, then for `0.1.0-alpha.3` with a later `occurredAt`, in any arrival order, with duplicates | `releaseSeen` is `0.1.0-alpha.10` | 6l7.271.14 |
| Only a rejected `release.seen` with a valid payload, for version V | `releaseSeen` is `null`. `rejectedRelease` is V. | 6l7.271.14 |
| No `release.seen`, or only a rejected one with a bad payload | `releaseSeen` and `rejectedRelease` are `null` | 6l7.271.14 |
| A log with and without `release.seen` events | All other fields of `Progress`, and `schedule(events)`, are the same | 6l7.271.14 |
| The app closes the popup for a version that is the same as `releaseSeen` or lower | No new event | 6l7.271.14 |
| The log has a rejected `release.seen` with a valid payload for version V. The newest text in the build is V or lower. The app starts, also for a new account. | No popup and no new event | 6l7.271.14 |
| The pattern of the web writer and the `pattern` in `schemas/events/release.seen.v1.schema.json` (section 2, "Rules for the files") | Equal. Any difference fails the client test. | 6l7.271.14 |
| `setting.changed` with `dailyGoal` `0`, `10`, `20` or `30`, with `showDayCount` `true` or `false`, or with `dayNoteSeen` `true` | Accepted. A pull by a second device returns the event. | cdta.74.14 |
| `setting.changed` with an empty payload, with 2 of the fields, with an extra field, with `dailyGoal` `15`, `"20"` or `null`, with `showDayCount` `0` or `"false"`, or with `dayNoteSeen` `false` | Rejected by the server, permanent (`invalid_payload`); refused by the writer and skipped by the fold | cdta.74.14, cdta.74.16 |
| Each good and bad payload of the 2 rows above, in the check of the web writer and in `schemas/events/setting.changed.v1.schema.json` | The same result. Any difference fails the client test. | cdta.74.16 |
| No `setting.changed` event | `dailyGoal` `0`, `showDayCount` `true`, `dayNoteSeen` `false` | cdta.74.16 |
| 2 devices set the goal: 10, then 20 with a later `occurredAt`. Any arrival order, with duplicates | 20 | cdta.74.16 |
| 2 goals with the same `occurredAt` | The larger `id` wins | cdta.74.16 |
| One device sets the goal to 20, and another device turns `showDayCount` off later | `dailyGoal` `20` and `showDayCount` `false` | cdta.74.16 |
| Goal 10, then a rejected event with goal 20. Also: only a rejected event | 10. With only the rejected event: `0` | cdta.74.16 |
| The data of the account is ready. The app sets a value that is the same as the value now, or as the default with no event | No new event | cdta.74.16 |
| The data of the account is not ready. The log has no event, and the learner chooses Off. Then the first sync brings goal 20 with an earlier time | A new event with `dailyGoal` `0`. After the sync, the value is `0` | cdta.74.16 |
| As the row above, but the learner chooses `showDayCount` `true`, and the sync brings `false` with an earlier time | A new event with `showDayCount` `true`. After the sync, the value is `true` | cdta.74.16 |
| The log has a `dayNoteSeen` event. The app writes `dayNoteSeen` again, with the data ready or not ready | No new event | cdta.74.16 |
| Goal 20, then Off | A new event with `dailyGoal` `0`. The value is `0` | cdta.74.16 |
| The last goal event has a time 3 days after the clock. The learner sets a new goal | The new event has the time of the last one plus 1 ms. The new goal wins | cdta.74.16 |
| As the row above, but only a `showDayCount` event has the later time | The new goal event has the time of the clock | cdta.74.16 |
| 2 tabs set the goal at the same time, after an event with a later time than the clock | The 2 new events have different times | cdta.74.16 |
| The log has only a rejected `dayNoteSeen` event with a valid payload. The app writes `dayNoteSeen` again | `dayNoteSeen` is `false`, and `rejectedDayNote` is `true`. No new event | cdta.74.16 |
| No `dayNoteSeen` event, or only a rejected event with another field or with a bad payload | `rejectedDayNote` is `false` | cdta.74.16 |
| A log with and without `setting.changed` events | `Progress` and `schedule(events)` are the same | cdta.74.16 |
| `srs.reviewed` with `quizType` `recall` and `answerFacet` `romanization` | Rejected | 1k8 |
| `lessonId` `Te-Lesson-1` | Rejected | 6l7.65 |
| `occurredAt` `2026-12-08T04:25:00Z` (no milliseconds) | Rejected by the server | 6l7.65, 1k8 |
| `occurredAt` `2026-02-30T10:00:00.000Z`, and a value with a non-ASCII digit | Rejected, permanent | 6l7.65, 1k8 |
| `occurredAt` `2026-12-08T24:00:00.000Z`, and `2026-12-08T10:00:60.000Z` | Rejected, permanent | 6l7.65, 1k8 |
| Each schema file, changed by one character | The drift test fails | The bead that adds the file |
| The 10,000-event fixture with a 4x CPU throttle | Median 300 ms or less | 6l7.64 |

## 9. Changes to other documents

1. **ADR-0002**, derived state table, row "Lesson completion" (it was "Lesson completion, best score"): v1 has no score (section 1, rule 3). The row now says so and links here. Event rule 4 and the `payload` comment lose their score examples. The human approved the change on 2026-12-08 ("Drop score (Recommended)").
2. **Existing code** (bead OtherTongue-6l7.64): remove `score` from these files:
   - `EventInput` in `apps/web/src/lib/events/types.ts` (`score?`);
   - `apps/web/e2e/event-log.spec.ts` and `apps/web/src/lib/events/log.test.ts` (`score: 80`);
   - `apps/web/src/lib/events/progress.test.ts` (scores and the best-score test).
3. **Bead OtherTongue-6l7.64** says "best score" in its description. The `pm` agent changes it to the output of section 3.
4. **[spaced-repetition.md](spaced-repetition.md)**, section 6, step 4 finds completed lessons with `everCompleted` (section 4, rule 3). It does not use `completions`, because a reset clears that value.
5. **[spaced-repetition.md](spaced-repetition.md)**, section 5 needs one more change (bead OtherTongue-5c3): add the `if`/`then` check for `recall` to its schema, so that the two copies stay equal. Bead OtherTongue-1k8 made the other changes: the server pattern, the real-time check and the link to section 2 of this spec.
6. **ADR-0002**, "Local databases", event rules 4 and 8, and the derived state row "Settings that sync": the amendment of 2026-12-26 for `setting.changed` (section 2.2). The human approved it on 2026-12-26 ("Approve").

## 10. Alpha 0 progress and Alpha 1 accounts

**Rule:** the Alpha 0 progress of a device never moves to an account. The app does not keep it.

This section is only about Alpha 0 progress (`ot-user-local`). The progress of a guest has other rules: [guest-mode.md](guest-mode.md). For guest progress, the answers of the human on 2026-12-25 replace the decision below ("Ask first (Recommended)", bead OtherTongue-oacy.1).

The human decided this on 2026-12-09: "I agree with the recommendation for uei.33; alpha testers will be notified that they may encounter resets during development." The recommendation was: do not keep Alpha 0 device progress, and start each Alpha 1 account fresh (bead OtherTongue-uei.33).

Alpha 0 has no accounts. It stores each event with `userId` `local` in the database `ot-user-local`. Bead OtherTongue-uei.47 builds these rules:

1. **No move.** The app never changes the `userId` of a `local` event. It never copies a `local` event to the database of an account.
2. **No push and no fold.** `local` is not an account. So the app never pushes these events, and it never folds them into the progress of an account (ADR-0002, "Local databases", rules 3 and 4).
3. **Delete.** If the device has a current user (`currentUserId`, ADR-0002, "Local databases", rule 1), the app deletes `ot-user-local`. It does this after a sign-in and at each app start. If the database does not exist, the app does nothing.
4. **No question.** The app does not ask the user to confirm the delete. ADR-0002, "Shared devices and sign-out", covers only the database of a user who signed in. `local` never signs in. So those rules, with the confirm step of rule 3, do not apply to `ot-user-local`. This section does not change ADR-0002.
5. **Failed delete.** A failed or blocked delete does not stop the sign-in or the app start. They do not wait for the delete to succeed. The app tries again at the next start. Rules 1 and 2 apply while the database exists.
6. **No current user.** An Alpha 1 app with no current user and no guest writes no learner event. A guest has a separate database (ADR-0002, "Local databases", rule 6). So `ot-user-local` holds only Alpha 0 events. Without a current user, the app does not delete it. A guest is not a current user.
7. **What stays.** `ot-content` and `ot-settings` stay. They hold no progress.

**Notice to testers.** Before a tester gets an Alpha 1 account, the human tells the tester that progress can reset during development. The notice must say that the Alpha 0 progress does not move to the account. The app needs no screen for this notice.

| Case | Expected |
|---|---|
| `ot-user-local` has events. The user signs in. | The account shows only the events of the account. The push sends no `local` event. `ot-user-local` is gone. |
| `ot-user-local` has events. No user has signed in, with or without a guest. | `ot-user-local` stays. |
| The delete fails at sign-in | The sign-in succeeds. The account shows no `local` progress. The next app start tries the delete again. |
| A device with no `ot-user-local` | Sign-in works. The app does not create `ot-user-local` for the delete. |
| The app starts with a current user, and `ot-user-local` exists | The app deletes `ot-user-local`. The app start does not wait for the delete to succeed. |
| An Alpha 1 app has no current user and no guest | The app writes no learner event. |

## Links

- [ADR-0002](../adr/0002-offline-storage-and-sync.md): event log, sync protocol, derived state, question Q4
- [ADR-0010](../adr/0010-lesson-and-quiz-format.md): lesson engine intents and completion
- [ADR-0011](../adr/0011-spaced-repetition-scheduler.md) and [spaced-repetition.md](spaced-repetition.md): scheduler and `srs.reviewed`
- [practice-days.md](practice-days.md): days practiced, the streak, the daily goal and "Welcome back.", and the use of `setting.changed`
- [design/OtherTongue-6l7.32](../../design/OtherTongue-6l7.32/README.md): home, progress and redo (option B)
- [curriculum.md](../curriculum.md) section 8, principles P6 and P14
