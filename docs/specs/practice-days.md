# Spec: days practiced, the streak, the daily goal and "Welcome back."

- **Status:** Proposed (bead OtherTongue-cdta.74.6). The event `setting.changed` is built: the API server check (OtherTongue-cdta.74.14), and the web writer and fold (OtherTongue-cdta.74.16). The counts and the store are built, with no UI (OtherTongue-cdta.74.7, `apps/web/src/lib/practice/`). The lesson end is built (OtherTongue-cdta.74.10). The lesson player is the first code that uses the store, so that bead also adds the check of the build (row 82). The top bar and the note are built (OtherTongue-cdta.74.8). The check of the build of row 82 passes with them. No file of the initial load holds the practice code, and each file that holds it is in the precache. Bead OtherTongue-cdta.74.8 adds one part to the check, for the chunk of the chips. That chunk is a lazy chunk of its own, and its CSS is in the precache too. The "Today" card of Learn on desktop is built (OtherTongue-cdta.74.9, `apps/web/src/lib/practice/TodayCard.svelte`). It is in the page views that show the chips, and it reads the store of the chips. The group "Motivation" of Settings is built (OtherTongue-cdta.74.11, `apps/web/src/lib/settings/MotivationGroup.svelte`). It reads and writes the 2 settings with the practice store. OtherTongue-6l7.67 builds the review end.
- **Decisions:** the answers of the human (section 1). [ADR-0002](../adr/0002-offline-storage-and-sync.md) (event log, derived state, local databases). If this spec and an ADR disagree, the ADR wins.
- **Limits:** [Motivation](../design-standard/patterns/motivation.md) of the design standard, mainly "Stage 2" and "The streak".
- **Look:** not in this spec. The human selected option A of [design/OtherTongue-cdta.74.3](../../design/OtherTongue-cdta.74.3/README.md). Bead cdta.74.5 puts the look and the exact texts into the standard. The texts in this spec are examples.

**New data.** The counts need no new data. The daily goal, "Show the day count" and "the learner saw the note" sync with one new event, `setting.changed` ([progress.md](progress.md#22-the-settings-of-the-learner), section 2.2). It needs a change of the API and an amendment of ADR-0002, but no database migration (section 9).

## 1. The answers of the human

| Question | Exact words | Local date | Source |
|---|---|---|---|
| D2: count days practiced, and have a daily goal? | "Both" | 2026-12-23 | cdta.27 |
| D3: days in a row? | "Add a streak" | 2026-12-25 | cdta.27 |
| D4: local days? | "Convert on device (Recommended)" | 2026-12-25 | cdta.27 |
| D4 again, with the larger effect of a time zone change | "Keep convert on device (Recommended)" | 2026-12-25 | cdta.74.1 |
| D5: a note for the new chip? | "One note (Recommended)" | 2026-12-25 | cdta.27 |
| D23: "Welcome back." after missed days? | "Keep it" | 2026-12-25 | cdta.27 |
| When does the streak end? | "End after 1 day.  I would like an animation showing the count go up or reset to 1 as a little recognition for the learner.  Eventually, we can add celebrations for streak lengths like 7 days, 30 days, 90 days, etc (not needed for alpha.1)" | 2026-12-25 | cdta.74.2 |
| Its own switch? | "One shared switch (Recommended)" | 2026-12-25 | cdta.74.2 |
| After how many missed days does the lesson end say "Welcome back."? | "7 or more" | 2026-12-25 | cdta.74.2 |
| Is "reset to 1" only the new count 1 that comes in? | "Yes, only 1 comes in (Recommended)" | 2026-12-25 | cdta.74.1 |
| Which design? | "I choose option a for 6l7.271.3 and option a for cdta.74.3." | 2026-12-26 | cdta.74.4 |
| At a rise in option A, does the old number move up and out, and then the new number come in? | "Yes, old then new" | 2026-12-26 | cdta.74.4 |
| Does the small marigold ship in the day chip, the "Today" card and the note before a native speaker confirms it? | "Yes, ship it" | 2026-12-26 | cdta.74.4 |
| Do the goal, the switch and the note reset after sign-out and on a second device? | "Sync across devices" | 2026-12-26 | cdta.74.12 |
| The controls in Settings before the first sync | "Keep usable" | 2026-12-26 | cdta.74.13 |
| The event `setting.changed` and the amendment of ADR-0002 | "Approve" | 2026-12-26 | cdta.74.13 |
| After the learner corrects a fast clock, the first of 2 offline choices can win ([progress.md](progress.md#22-the-settings-of-the-learner), section 2.2, "Accepted limit"). Is this limit accepted? (Asked together with the row above) | "Approve" | 2026-12-26 | cdta.74.13 |
| Before the first sync ends, does the app save a choice that is the same as the value that shows? | "Save it" | 2026-12-26 | cdta.74.13 |
| A device that synced before does not wait for its next pull. Until the pull ends, it can show a day count that the learner hid on another device, or the note again (section 7, rule 4). Is this limit accepted, or does the device wait? | "Accept the limit" | 2026-12-26 | cdta.74.13 |

The marigold is only a drawing. No rule of this spec depends on it.

## 2. Days

1. **Day of a time.** The day of a time is its calendar date in the time zone of the device. Use the local getters of `Date` (`getFullYear`, `getMonth`, `getDate`). They apply the clock change (DST) that was valid at that time.
2. **Day number.** Keep a day as an integer: `Date.UTC(year, month, date) / 86400000`. Compare and subtract only day numbers. Never add 24 hours to a time, because a local day can have 23 or 25 hours.
3. **Today** is the day of `now`. The caller reads the device clock one time for each read of the counts, after it read the events.
4. **Counted event.** An event counts if all these are true:
   - It is `srs.reviewed` v1 or v2, and `readSrsPayload` accepts it. Or it is `lesson.completed` v1, and `readLessonId` accepts it.
   - It has no `rejected` mark, and its `occurredAt` parses (`parseOccurredAt`).
   - Its day is not after today.
   - Copies with one ID count one time, by the rule of `rebuildProgress`.
5. **Practice day.** A practice day is a day with 1 or more counted events. The grade does not matter. No other event type makes a practice day. The counts do not read the content pack, so a retired lesson also counts.
6. **Wrong clock.** The app does not correct the device clock. The server limits a time ([sync.md](sync.md), section 2). The latest value is the push plus 5 minutes. The earliest value is the account creation minus 1 day. Bead OtherTongue-oacy.14 changes 1 day to 365 days ([guest-mode.md section 7](guest-mode.md#7-api)). The next pull writes the moved time into the local log. The counts then use the moved time. The server does not move a time between these limits. Thus a slow clock leaves the event on its wrong, earlier day, unless its time is before the earliest value.
7. **Time zone.** Each read converts all times again, with the zone that the browser gives at that moment. The app stores no zone and no count as a source.

## 3. The counts

The counts are pure functions of the events, `now` and the day function. They do not change `Progress` or `rebuildProgress`, which read no clock ([progress.md](progress.md), section 3).

```ts
/** Days since 1970-01-01 of the calendar date in the zone of the device (section 2). */
type DayNumber = number;

interface Streak { count: number; start: DayNumber } // count is 1 or more

interface PracticeCounts {
  days: number;          // the number of practice days
  streak: Streak | null; // null: no streak shows
  answersToday: number;
}

function localDay(ms: number): DayNumber;
function practiceCounts(events: Iterable<UserEvent>, now: number, dayOf = localDay): PracticeCounts;
function welcomeBack(events: Iterable<UserEvent>, completedId: string, now: number, dayOf = localDay): boolean;
function streakChange(seen: Streak | null, now: Streak | null): StreakChange; // section 5
```

1. **`days`** is the number of different practice days.
2. **`streak`** ends on today if today is a practice day. If not, it ends on yesterday if yesterday is a practice day. If neither is a practice day, `streak` is `null`. `count` is the number of practice days in a row up to that end. `start` is the first of them.
3. **`answersToday`** is the number of counted `srs.reviewed` events of today, with any grade. A matching step gives one event for each pair, so it gives more than 1 answer. A skipped step, a typing step and a speaking step give none.
4. **Lesson reset.** `lesson.reset` removes no event, so no count changes.
5. **Late events.** An event that a sync brings counts on the day of its time, not on the day of its arrival.

**When an element shows.** On a new device, each element of this table also waits for the data of the account (section 7, rule 4).

| Element | Shows if |
|---|---|
| Days practiced | "Show the day count" is on, and `days` is 1 or more |
| Streak | The days practiced show, and `streak` is not `null` |
| Goal chip, and the goal row of the "Today" card | The goal is not Off, and `answersToday` is 1 or more |
| Goal line at an end | The goal is not Off, and `answersToday` is the goal or more. It shows at each such end |
| "Today" card | 1 or more of its rows shows |

The app does not limit `answersToday` to the goal: 22 answers with a goal of 20 are 22. The goal chip does not show at 0 answers, because rule 3 of the standard says: "A motivation element shows only when its count is 1 or more." So each day starts with no goal chip.

**When the app reads the counts:**

1. When a main page loads its data, and at a lesson end and a review end.
2. When `syncStore.version` changes, on a main page.
3. When a main page comes back into view, and the local day or the offset of the time zone changed since the last read. The browser events are `visibilitychange` to `visible`, and `pageshow` from the back-forward cache.
4. When the learner changes a setting of section 7. This needs no new read of the events.

There is no timer. A main page that stays in view over midnight keeps its counts until the next of these moments. An end screen does not change after its first render.

A pull that only moves the time of an event does not change `syncStore.version`. The counts and the settings then change at the next moment of the list above.

## 4. The ends of a lesson and of a short review

1. **One read.** The player reads the events one time, before the end screen renders, for the gains and the counts. The limit of 2 s stays (`COUNT_LIMIT_MS`, `apps/web/src/lib/player/gains.ts`). The visible lines are in the first render.
2. **No data.** If the read fails or is too late, the end shows no day line, no goal line and no "Welcome back.". It writes nothing in section 5. The same is true if the log does not have the `lesson.completed` event of the run. For a short review, it is true if the log has no answer of the run. If the data of the account is not ready (section 7, rule 4), the end also shows no day line, no goal line and no "Welcome back.".
3. **Short review: yes.** The end of a short review shows the same day line, goal line and motion as a lesson end. A day can start with a short review, and it is a practice day. These lines are counts, so they agree with "counts only" in rule 8 of [A lesson](../design-standard/patterns/README.md#a-lesson). A short review never shows "Welcome back.", because the human decided the text for the lesson end only.
4. **Who builds it.** Bead cdta.74.10 makes the lines one component and connects it to the lesson end. Bead OtherTongue-6l7.67 builds the review screen after that. It connects the component to the review end, and it owns the tests of rows 64 to 66 and 97.

### "Welcome back."

`completedId` is the ID of the `lesson.completed` event of the run. Use only the counted events up to and including that event, in `(occurredAt, id)` order.

1. Take the practice days of these events, in order. A **gap** is 2 practice days next to each other in that list, `a` and `b`, with `b - a` of 8 or more. Then 7 or more full local days have no practice.
2. If there is no gap, the text does not show.
3. Take the latest gap. The text shows if no other `lesson.completed` of these events has the day `b` or a later day.

So the text shows one time, at the first lesson end after the gap. An answer in a short review or in a lesson that the learner left does not use it up.

The control "Show the day count" does not hide "Welcome back.". The text has no count, and the standard gives that control 2 elements only.

## 5. The change of the streak since the learner saw it

There are 3 **places**: `end` (a lesson end or a review end), `bar` (the top bar) and `card` (the "Today" card). For each place, the app keeps the last streak that it showed there: `count` and `start` (section 7). So the motion plays one time in each place. `start` shows if it is the same streak: a new streak has another start.

```ts
type StreakChange = { kind: 'none' | 'start' | 'other' } | { kind: 'rise'; from: number };
```

`streakChange(seen, now)` gives the first row that matches:

| No. | Test | Result |
|---|---|---|
| 1 | `now` is `null` | `none` |
| 2 | `seen.count` is `now.count`, and 1 or both of these are true: `seen.start` is `now.start`, or `now.count` is 2 or more | `none` |
| 3 | `now.count` is 1 | `start` |
| 4 | `seen` has the same `start`, and `now.count` is `seen.count + 1` | `rise`, with `from` = `seen.count` |
| 5 | Each other case: a change by more than 1, a lower count, another start with another count, or no `seen` with a count of 2 or more | `other` |

Rules:

1. **Old number.** At a `rise`, the motion shows `from` as it goes out, and then the new count as it comes in. The human decided this (section 1). Only `rise` gives an old number. It is always the new count minus 1, in the same streak. Thus no place can show an old count after a break. `start` and `other` show only the new count.
2. **Motion.** A place plays the motion if the kind is not `none` when a page view or an end starts. A page view starts when a main page opens: at the app start, at a change of page and after a lesson. `other` uses the motion of `start`.
3. **Save.** When a place shows a streak, the app saves it as seen for that place at once. It does this also for the kind `none`, because the start can be new. It does not wait for the end of the motion. A streak of `null` saves nothing, so the last value stays. A place that does not show saves nothing.
4. **A change while the page is in view.** This can follow a sync, a return into view or a change of a setting. The place shows the new count with no motion, and it saves it as seen. A page view that started without the chips is different (section 8, rule 7).
5. **Reduced motion.** The new count shows at once. The app saves it in the same way.
6. **Failed save.** The motion can play again at the next page view. The app shows no error.
7. **Sign-out.** The values go away with the user database. After the next sign-in, a streak of 2 or more gives `other` one time in each place.

**The same number with another start.** A change of time zone can move the start and keep the count. The number in view does not change, so test 2 gives `none`. A count of 1 with another start is different: it can be the first practice after a break. Thus test 3 gives `start`. We accept that a change of time zone can also play this motion one more time.

### Screen reader

1. The end screen has 1 visually hidden region with `role="status"`. It is in the first render, and it is empty. The visible day line is not in a live region.
2. The app moves the focus to the title. Then, in a later task, it writes the days practiced and the streak into the region, for example "12 days practiced, 5 in a row".
3. It writes only if the kind is not `none` and the day count shows. The text has only the new count, never `from`. The app writes it one time.
4. Only an end screen announces a change of the count. The top bar and the card have no live region, also when a sync changes the count in view. So the return to a main page does not say the count again.
5. An old number in view has `aria-hidden="true"`, and it is in the markup only during the motion. It is never in the status region. With reduced motion, it is never in the markup.
6. The region keeps its text until the learner leaves the screen. So a learner who reads the whole page finds the count 2 times. We accept this. A timer that clears the text can stop a braille reader.

### The chips are text, not links

A chip is not a link and not a button. The text of the day chip is "12 days practiced, 5 in a row", with no space before the comma. The text of the goal chip is "14 of 20 answers today". A chip needs no other accessible name.

Reasons: a link needs a purpose in its name (WCAG 2.4.4), and a count is not a purpose. Each link adds a keyboard stop on each main page. In Settings, the link has no use. The way to the controls is "You", then "Settings". The mockups of option A draw the chips as links, so this is a difference from them. The look of the pill does not change.

## 6. The note "New: days practiced"

1. The note shows on Learn or Script, in the first page view that has the day count in the top bar. It shows only if `dayNoteSeen` and `rejectedDayNote` are `false` ([progress.md](progress.md#22-the-settings-of-the-learner), section 2.2).
2. The app writes `dayNoteSeen` when the note renders. The note stays until that page view ends. A page load after that does not show it.
3. The top bar of another main page does not use up the note.
4. A learner who has practice days before the update also gets the note one time.
5. **One time for the account.** The value syncs. So the note does not show again after a new sign-in or on a second device. If 2 devices are offline, each can show the note one time. **Limit:** the same is true for an online device that synced before. It can show the note before its next pull brings the value (section 7, rule 4).
6. If the write fails, the note can show again.

## 7. Settings and store

| Value | Where | Syncs |
|---|---|---|
| `dailyGoal`, `showDayCount`, `dayNoteSeen` | `setting.changed` events in the event log. [progress.md](progress.md#22-the-settings-of-the-learner), section 2.2 gives the values, the defaults, the fold and the writer | Yes |
| `streakSeen:end`, `streakSeen:bar`, `streakSeen:card`: `{ count, start }`, 2 integers, `count` is 1 or more. No default | `kv` of `ot-user-<userId>` | No |

1. **Synced values.** The store reads them with `learnerSettings` and `rejectedDayNote`, from the same events as the counts. It writes them only with the writer of bead cdta.74.16.
2. **Seen streaks.** They say what this device showed, so they do not sync. A streak is personal data. So ADR-0002, "Local databases", puts them in the user database. `kv` is an existing table, so its version does not change.
3. **Sign-out.** Sign-out deletes the user database. After the next sign-in, the first sync brings the 3 synced values back. The same is true on a second device. The seen streaks do not come back (section 5, rule 7). For a change that is not synced at sign-out, see [progress.md](progress.md#22-the-settings-of-the-learner), section 2.2.
4. **Wait for the data of the account.** On a new device, the log does not have the choices of the learner until the first sync ends. A hidden count or a seen note could then show again for a moment. "Welcome back." could show for a gap that the account does not have. So these parts do not show until the data is ready: the chips, the "Today" card, the day line, the goal line, the note and "Welcome back.". They also save nothing until then.
   - "Data ready" has the meaning of [whats-new.md](whats-new.md#1-terms), section 1: the account was made in this page load, or a sync of the account ran to its end on this device at any time. For a guest, the data is always ready. So a guest and a device that synced before do not wait, also offline.
   - **Limit.** A device that synced before does not have the newest choices of another device until its next pull ends. This is also true online. Until then, a count that the learner hid on the other device can show, and so can the note. The human accepted this: "Accept the limit" (section 1). There is no wait for the pull, because the page must work offline.
   - The store reads the sync state first and the events after that, for the reason in [whats-new.md](whats-new.md#4-when-the-app-decides), section 4, rule 1.
   - If the data gets ready while a page is in view, the elements show from the next page view (section 8, rule 7).
   - If the data is not ready at the first lesson end after a gap, the learner does not see "Welcome back." for that gap on this device. The next lesson end does not show it, because it is not the first one after the gap (section 4).
5. **The controls do not wait.** The human decided this: "Keep usable" (section 1). Before the first sync, a control shows the value from the events on this device, or the default. A choice applies at once. It is a normal event, so the latest choice wins after the sync. If the sync brings another value, the control shows it.
   - Until the data is ready, the app also saves a choice that is the same as the value that shows: "Save it" (section 1). [progress.md](progress.md#22-the-settings-of-the-learner), section 2.2, rule 4 gives this exception.
   - So the learner can also choose the goal that is selected now: with a tap or a click on it, or with the Space key when it has the focus. The focus alone is not a choice. A radio button gives no `change` event for such a choice, so the goal control must not use only that event. Each choice writes only one event.
   - **Before the first read.** Until the store has read the events of this device, it has only the defaults, and they are not the choices of the learner. Until then, a control is not available, and the goal control shows no choice. The check box has no such state, so it shows its default. This wait is for the events on the device, not for the sync, and it also ends when the read fails (rule 7). A read never puts an older value in the place of a newer choice.
6. **Bad value.** A bad seen streak counts as no seen streak.
7. **Failure.** If the read fails, the defaults apply, and the page shows. If a write of a setting fails, the choice stays in memory until the page reloads. The store then has `persistent` = `false`, as the settings store has.
8. **Connection.** Use the connection of `getEventLog()`. Do not open a second connection: a late write could make a deleted database again.
9. **User change.** The store empties its memory when the user changes. It also empties its memory when the same user signs in again with no reload. A choice that rule 7 keeps in memory also goes away then. A value of one user never shows for another user.
10. **Two tabs.** The latest choice wins, and so does the last write of a seen streak. The other tab gets the value at its next read.
11. **A new goal** applies to the answers of today at once.
12. **Two reads.** If 2 reads of the store run at the same time, the read that started last wins.

| State | Owner | Persisted |
|---|---|---|
| Events | The event log | `events` |
| The counts | The practice store, from the last read | No |
| Settings, seen note | The event log. The practice store holds the values of the last read | `events` |
| Seen streaks | The practice store | `kv` of the user database |
| The kind of the change for a page view | The place that shows it | No |

The top bar and the "Today" card read the same store, so they always show the same numbers.

## 8. Read time, chunks and offline use

1. **Read.** The counts use the events that the load step or the player already read. Learn and Script do not read the log a second time. The Dictionary, "You", Settings and Help read it if the store has no counts (rule 7), if the data of the account was not ready at the last read (section 7, rule 4), or at a moment of section 3.
   - On Settings, the group "Motivation" has 2 more causes for a read. The first cause: the store has no settings of this sign-in (section 7, rule 5, "Before the first read"). The second cause: no read of the top bar or of the group started after the last change of `syncStore.version` (section 3). The settings of the store can then be older than that change. But a control must show the choice of another device (section 7, rule 5). A read of a load step does not count for this cause: the learner can open Settings before that read starts.
   - The top bar and the group share their reads, so one cause gives one read.
2. **Budget with 10,000 events.** `practiceCounts` has a CI guard: a median of 150 ms or less at 4x CPU throttle, 10 runs, with the fixture of `apps/web/e2e/fold-time.spec.ts`. Bead cdta.74.7 adds it to that file and to [building.md](../building.md). The guard of the full rebuild (300 ms) does not change.
3. **Reference phone.** The time also counts for the 100 ms of ADR-0002 question Q4. Bead OtherTongue-6l7.164 measures it with the rebuild.
4. **Hint for the build.** Do not call `Intl.DateTimeFormat` for each event. Use the `Date` getters (section 2, rule 1).
5. **Chunks.** The code is in `apps/web/src/lib/practice/`. No file of the initial load has a static import of it. It loads with `path/load.ts`, with the lesson player, and with the Settings screen (`settings/SettingsScreen.svelte`), which has the group "Motivation". Each of the 3 loads lazily. The other main pages load it with a dynamic import.
6. **Initial JS.** Bead cdta.74.7 adds nothing to it: no page imports the code of rule 5 yet. Bead cdta.74.10 imports it only in the lesson player, which loads lazily. That bead adds a check to `scripts/check-bundle-size.mjs` (row 82). No file of the initial load holds a module of the code of rule 5. Each file that holds one is in the precache. Bead cdta.74.8 puts only a slot for the chips into `PageShell.svelte`. The chips are a lazy component. The budget stays 64 KiB, and bead OtherTongue-n1rg must first make room. Bead cdta.74.16 also needs that room, because it changes `events/log.ts` and `events/payload.ts`, which are in the initial load.
7. **First paint.** A page never waits for the counts.
   - The chips show with the page content only if the counts are ready when the content is ready. Then both show in the same paint. On Learn and Script, the load step gives both. The store keeps the counts between main pages, so the next page has the chips in its first paint.
   - If the counts are not ready then, or the read fails, the content shows without the chips. This can occur after a cold start on another main page. The chips wait for the next page view. Thus a late chip never moves content that the learner reads.
   - While the data of the account is not ready (section 7, rule 4), the counts are not ready. The "Today" card then waits for the next page view, as the chips do.
   - In that page view, a sync or a change of a setting also shows no chip. On Settings, the control shows the new value and the app saves it. The chips show the effect at the next page view.
8. **Offline.** All of this works with no network. The precache holds the new chunks. There is no new cache rule. If the chunk does not load, the page shows without the chips.

## 9. What does not change

| Part | Check on 2026-12-26 |
|---|---|
| Events of the counts | None new. The client writes `srs.reviewed` and `lesson.completed` now (`apps/web/src/lib/events/types.ts`). The server accepts both types and stores `occurredAt` (`apps/api/src/sync/`) |
| API routes and errors | No change. The only API change is the new event type `setting.changed` (bead cdta.74.14) |
| Migration | None, on the server and in IndexedDB. `user_events.type` is `text` and `payload` is `jsonb`, with no check on their values |
| The conflict rule of ADR-0002 | No change. The amendment of 2026-12-26 names the event, the place of the values and the time of a new event |
| Telemetry | None |

## 10. Case table

Each row has one result. The time zone is UTC and today is 2027-01-10, if the row does not say otherwise. "Practice on" a day is one `lesson.completed` event at 12:00 of that day. K is `Asia/Kolkata` (UTC+5:30). N is `America/New_York` (UTC-5 in January).

Tests: **U** is a Vitest unit test in `apps/web/src/lib/practice/`. A unit test gives the zone with the parameter `dayOf`, but not in rows 23, 24 and 84. **E** is a Playwright test with a fixed clock, in `apps/web/e2e/practice-days.spec.ts`. The tests of the lesson end (bead 10) are in `apps/web/e2e/lesson-end-days.spec.ts`, because they use the fixture lesson of the lesson end. **M** is a manual check with NVDA and with TalkBack. The bead adds its steps to [screen-reader-checklist.md](../screen-reader-checklist.md). **S** is a check of the build by a script in `scripts/`.

The column "Bead" has the last number of `cdta.74.<n>`, or the ID `6l7.67`. Each bead that a row names covers the row for its own part. A row number does not change, so a new row has the next free number and can be out of order.

**The real `localDay`.** Rows 23, 24 and 84 call the counts with the default `dayOf`. The test sets `process.env.TZ` to `America/New_York` and restores it after the test. It first checks that the zone applies: `getTimezoneOffset()` is 300 for a time in January and 240 for a time in July. A `localDay` that uses one fixed offset fails 1 or more of these rows.

### Days and counts

| No. | Case | Result | Test | Bead |
|---|---|---|---|---|
| 1 | No events | `days` 0, `streak` `null`, `answersToday` 0. No chip, no card and no line | U, E | 7, 8 |
| 2 | 1 event today: `srs.reviewed` with the grade `wrong` | `days` 1, streak 1, `answersToday` 1 | U | 7 |
| 3 | 2 lessons on one day | `days` 1, streak 1 | U | 7 |
| 4 | Practice on 8 and 9 January, not today | `days` 2, streak 2 | U, E | 7, 8 |
| 5 | 1 missed day: practice on 7 and 8 January, not on 9 January, not today | `days` 2, `streak` `null`. The day chip shows only the days practiced | U, E | 7, 8 |
| 6 | As row 5, then practice today | `days` 3, streak 1 | U | 7 |
| 7 | Only `lesson.started`, `lesson.reset`, `onboarding.done`, `release.seen` or `setting.changed` today | No practice day | U | 7 |
| 8 | A rejected event, a duplicate ID, a bad payload, a bad time or an unknown `v` | The event does not add to a count. A duplicate counts one time | U | 7 |
| 9 | A lesson that is not in the installed pack | Its events count | U | 7 |
| 10 | `lesson.reset` after practice | Each count stays | U | 7 |
| 11 | A sync adds practice on 7 January. The log had 8, 9 and 10 January | `days` 4, streak 4 | U, E | 7, 8 |
| 12 | A sync adds practice on 1 January. The log had 9 and 10 January | `days` 3, streak 2 | U | 7 |
| 13 | A sync adds an event of today from another device | `answersToday` includes it | U | 7 |
| 14 | The server rejects the only event of a day | That day does not count from the next read | U | 7 |
| 15 | A matching step with 3 pairs, today | `answersToday` 3 | U | 7 |

### Time zone, clock change and clock

All times of rows 16 to 21 are UTC, in January 2027. Each time is a `lesson.completed` event.

| No. | Case | Result | Test | Bead |
|---|---|---|---|---|
| 16 | From K to N (west), fewer days: 4th 14:30, 5th 02:30, 6th 14:30, 7th 02:30, 8th 14:30, 9th 02:30. `now` is 9th 03:00 | In K: `days` 6, streak 6. In N: `days` 3, streak 1 | U, E | 7, 8 |
| 17 | From K to N, a streak ends: 4th 14:30, 5th 02:30, 6th 14:30. `now` is 6th 15:00 | In K: `days` 3, streak 3. In N: `days` 2, streak 1 | U | 7 |
| 18 | From K to N, 2 streaks join: 4th 14:30, 6th 02:30. `now` is 6th 03:00 | In K: `days` 2, streak 1. In N: `days` 2, streak 2 | U | 7 |
| 19 | From N to K (east), more days: 4th 14:30, 5th 02:30. `now` is 5th 03:00 | In N: `days` 1, streak 1. In K: `days` 2, streak 2 | U, E | 7, 8 |
| 20 | From N to K, a streak ends: 4th 14:30, 5th 20:00. `now` is 5th 20:30 | In N: `days` 2, streak 2. In K: `days` 2, streak 1 | U | 7 |
| 21 | From N to K, 2 streaks join: 5th 02:30, 6th 14:30. `now` is 6th 15:00 | In N: `days` 2, streak 1. In K: `days` 2, streak 2 | U | 7 |
| 22 | 2 devices with the same events, one in K and one in N | Each device shows the counts of its own zone | U | 7 |
| 23 | DST starts in N on 14 March 2027 (23 hours). Practice at 23:30 on the 13th, 00:30 and 23:30 on the 14th, and 00:30 on the 15th, local. `now` is the 15th 01:00 local (05:00 UTC) | `days` 3, streak 3 | U | 7 |
| 24 | DST ends in N on 7 November 2027 (25 hours). Practice at 23:30 on the 6th, 23:30 on the 7th and 00:30 on the 8th, local. `now` is the 8th 01:00 local (06:00 UTC) | `days` 3, streak 3 | U | 7 |
| 84 | A summer time that the app reads in winter, in N. Practice on 9 July 2026 at 12:00 and on 10 July 2026 at 00:30, local (04:30 UTC). `now` is 10 January 2027, 12:00 local | `days` 2, `streak` `null` | U | 7 |
| 25 | An event of tomorrow, after the learner corrected a clock that was fast | It counts in nothing today. It counts when its day comes | U | 7 |
| 26 | An event later today than `now` | It counts today | U | 7 |
| 27 | The real day is 10 January, and the clock says 13 January. The first practice of the learner. No sync. `now` is 13 January 12:00 | `days` 1. The streak is 1, with the start 13 January | U | 7 |
| 28 | As row 27. Then the learner corrects the clock, and the app does a push and a pull on 10 January at 12:00. `now` is 10 January 12:00 | The server moves the time to its latest value, the push plus 5 minutes (section 2, rule 6): 10 January, 12:05. `days` 1. The streak is 1, with the start 10 January | U | 7 |
| 29 | The real day is 10 January, and the clock says 8 January. The first practice, with an account from December 2026: `now` is 8 January 12:00. Then the learner corrects the clock, and the app does a push and a pull: `now` is 10 January 12:00 | At first: `days` 1, streak 1. After the pull: the event stays on 8 January, `days` 1, `streak` `null` | U | 7 |

### Midnight

| No. | Case | Result | Test | Bead |
|---|---|---|---|---|
| 30 | Learn is open over midnight. Practice was on the day before. The learner opens another main page, or comes back to the app | `days` and the streak do not change. `answersToday` is 0, so the goal chip does not show | U, E | 7, 8 |
| 31 | Learn stays in view over midnight, and nothing occurs | The page keeps its counts | E | 8 |
| 32 | A lesson has answers before midnight and its end after midnight | Both days are practice days. The goal line counts only the answers after midnight | U | 7 |

### "Welcome back."

| No. | Case | Result | Test | Bead |
|---|---|---|---|---|
| 33 | The first lesson of a new learner | No text | U, E | 7, 10 |
| 34 | Practice on 3 January. A lesson end on 10 January (6 missed days) | No text | U | 7 |
| 35 | Practice on 2 January. A lesson end on 10 January (7 missed days) | "Welcome back." | U, E | 7, 10 |
| 36 | As row 35, then a second lesson end, on the same day or later | No text | U, E | 7, 10 |
| 37 | Practice on 2 January. A short review on 10 January, then a lesson end on 10 or 11 January | No text at the review end. "Welcome back." at the lesson end | U | 7 |
| 38 | Practice on 2 January. A lesson starts on 10 January at 23:50 and ends on 11 January at 00:05 | "Welcome back." | U | 7 |
| 39 | Practice on 2 January. Lesson ends on 10, 11 and 15 January | 10 January: "Welcome back.". 11 January: no text. 15 January (3 missed days): no text | U | 7 |
| 40 | A sync changes the days while the end screen shows | The end screen does not change | E | 10 |
| 41 | Practice on 2 January, on another device. This device did not get that event. Its first lesson end is on 10 January | No text, because this device knows no gap | U | 7 |
| 85 | Practice on 2 January. A lesson end on 10 January at 09:00 on another device, which this device did not get. A lesson end on this device at 12:00 | "Welcome back.". Thus the learner sees the text 2 times, one time on each device | U | 7 |
| 42 | "Show the day count" is off, else as row 35 | "Welcome back." | E | 11 |
| 102 | A sign-in on a new device. The account has practice on 2 and 9 January. The first sync stopped after a page that has only 2 January. A lesson end on 10 January, and a second one after the sync ends | No text at the 2 ends | E | 10 |

### The note

| No. | Case | Result | Test | Bead |
|---|---|---|---|---|
| 43 | A new learner opens Learn before the first practice | No chip and no note. Nothing is saved | E | 8 |
| 44 | Learn, after the first lesson | The chip and the note | E | 8 |
| 45 | The next page view after row 44, or a reload | The chip, no note | E | 8 |
| 46 | The first main page with the chip is the Dictionary. Then the learner opens Learn | No note in the Dictionary. The note on Learn | E | 8 |
| 47 | A learner with 12 practice days updates the app | The note, one time | E | 8 |
| 48 | The learner saw the note, and all events are synced. Then sign-out and sign-in, or a sign-in on a second device | No note, also after the first sync | E | 8 |
| 49 | "Show the day count" is off | No note. Nothing is saved | E | 11 |
| 93 | 2 devices that synced before are offline. Each opens Learn with the chip | The note, one time on each device. After the sync, no note on either device | U | 7 |
| 103 | The learner saw the note on one device, and all events are synced. A second device synced before that. It is online, and it opens Learn with the chip before its next pull ends | The note, one more time, on the second device (section 7, rule 4). After the pull, no note at the next page view | E | 8 |
| 104 | The server rejected the `dayNoteSeen` event of this device. The learner opens Learn again | No note and no new event | U | 7 |

### The change of the streak, the motion and the ends

"Seen 5 from 3 January" is `{ count: 5, start: 3 January }`.

| No. | Case | Result | Test | Bead |
|---|---|---|---|---|
| 50 | Seen 5 from 3 January. Now 6 from 3 January | `rise`, `from` 5 | U | 7 |
| 51 | No seen value. Now 1 | `start` | U | 7 |
| 52 | Seen 5 from 3 January. A break. Now 1 | `start`. No element has the number 5 | U, E | 7, 8, 9, 10 |
| 53 | Seen 1 from 3 January. A break. Now 1 from 10 January | `start` | U | 7 |
| 54 | Seen 1 from 3 January. A break. Now 2 from 9 January | `other`. No old number | U | 7 |
| 55 | Seen 5 from 3 January. Now 7 from 3 January | `other` | U | 7 |
| 56 | Seen 3 from 8 January. A sync adds 7 January. Now 4 from 7 January | `other` | U | 7 |
| 57 | Seen 6. A change of time zone gives a lower count of 2 or more | `other`. Only the new count shows | U | 7 |
| 86 | Seen 5 from 3 January. A change of time zone gives 5 from 4 January. Then 6 from 4 January | First `none`, and the app saves the new start. Then `rise`, `from` 5 | U | 7 |
| 58 | No seen value. Now 5 (an update of the app, or a new sign-in) | `other` | U | 7 |
| 59 | The first lesson end of a day, then the return to Learn on desktop | The motion plays one time at the end, one time in the top bar and one time on the card | E | 8, 9, 10 |
| 60 | A reload of Learn, or a second lesson end on the same day | No motion | E | 8, 10 |
| 61 | A sync changes the count while Learn is in view | The new count, no motion. No motion at the next page view for this count | E | 8, 9 |
| 62 | Reduced motion | The new count at once. No motion later for this count | E | 8, 9, 10 |
| 87 | The kind `rise`, from 5 to 6, with motion | The 5 shows, then the 6. The 5 has `aria-hidden="true"`, and it is not in the markup after the motion. No live region has the 5 | E | 8, 9, 10 |
| 88 | The kind `rise`, from 5 to 6, with reduced motion | The 5 is never in the markup | E | 8, 9, 10 |
| 89 | The learner returns to Learn after a change of the count, or a sync changes it in view | No live region has the count. The screen reader does not announce it | E, M | 8, 9 |
| 63 | The save of a seen value fails | The page works. The motion can play again | U | 7 |
| 64 | The first practice of the day is a short review | Its end has the day line, the goal line if the goal is reached, and the motion | E | 6l7.67 |
| 65 | A lesson end after row 64, on the same day | The day line, no motion | E | 6l7.67 |
| 66 | All steps of a short review are skipped | No day line and no goal line | E | 6l7.67 |
| 67 | The events of a run are not saved, or the read fails or takes more than 2 s | The end shows with no day line, no goal line and no "Welcome back." | U, E | 10 |
| 68 | Lesson end with the kind `rise`, `start` or `other` | The region is empty in the first render. The focus is on the title. Then the region gets the text with the new count, one time. The screen reader says the title, and then the new count one time | E, M | 10 |
| 69 | Lesson end with the kind `none`, or with the day count off | The region stays empty | E | 10, 11 |
| 70 | The Tab key goes through the top bar | No stop on a chip. The text of the day chip is "12 days practiced, 5 in a row" | E | 8 |
| 90 | A cold start on the Dictionary with the goal on, at 320 px width. Practice is in the log. The counts are ready when the content is ready | The chips and the content show in the same paint. The content does not move after that | E | 8 |
| 91 | As row 90, but the counts are not ready when the content is ready (the test holds the read) | The content shows at once, with no chips. The end of the read shows no chip and moves no content. The chips show at the next page view | E | 8 |
| 92 | A cold start on Settings as in row 91, with 14 answers today and the goal at 10. After the read ends, the learner sets the goal to 20 | The control shows 20, and the app saves it. No chip shows in this page view. The next page view has the goal chip with 14 of 20 | E | 8, 11 |

### Settings and store

| No. | Case | Result | Test | Bead |
|---|---|---|---|---|
| 71 | No `setting.changed` event, for a new and for an existing learner | The goal is Off, and the day count shows | U | 7 |
| 72 | The only `setting.changed` event has a goal of 15, or `"20"` | Off | U | 16 |
| 73 | The database does not open, or the read fails | The defaults, and the page shows | U | 7 |
| 74 | The learner sets a goal of 20 and reloads | 20 | U, E | 7, 11 |
| 75 | The goal is 20 and "Show the day count" is off, and all events are synced. Then sign-out and sign-in | After the first sync: the goal is 20, and the day count is off | U, E | 7, 11 |
| 76 | "Show the day count" off | No days practiced and no streak in the 3 places. The goal stays | E | 11 |
| 77 | The goal is 20, with 14 answers today | The chip has 14 of 20. No goal line at the end | U, E | 7, 8, 10 |
| 78 | The goal is 20, with 22 answers today | The chip has 22 of 20. The goal line shows | U, E | 7, 8, 10 |
| 79 | The goal is 20, with 0 answers today | No goal chip, no ring and no goal line | U, E | 7, 8, 9 |
| 80 | 14 answers today. The learner changes the goal from 20 to 10 | The chip has 14 of 10. The next end has the goal line | E | 11 |
| 81 | The 10,000 events of section 8 | The median is 150 ms or less at 4x CPU throttle | E | 7 |
| 82 | The build of the app | The counts module is not in the initial load, and each new chunk is in the precache | S | 8, 10 |
| 83 | No network | Each count, setting and seen value works | E | 8, 10, 11 |
| 94 | The same settings as in row 75, and all events are synced. The learner signs in on a second device | The result of row 75, on the second device | E | 11 |
| 95 | As row 75, but another user signs in on the device | The values of that user, or the defaults | U | 7 |
| 96 | A sign-in on a new device. The first sync did not end. The learner ends a lesson and goes to Learn | No day line, no goal line, no chip, no "Today" card, no note and no "Welcome back.". The app saves no seen streak and writes no `dayNoteSeen` | U, E | 7, 8, 9, 10 |
| 97 | As row 96, but the learner ends a short review | No day line and no goal line | E | 6l7.67 |
| 98 | As row 96. The first sync ends while Learn is in view, and it brings no event | Learn does not change. The next page view has the elements | U, E | 7, 8, 9 |
| 99 | The account was made in this page load. Also: an offline start on a device that synced before | No wait: the elements show | U | 7 |
| 100 | As row 96. The account has the goal 10. The learner sets the goal to 20 in Settings before the first sync ends | The control shows 20 at once. After the sync, the goal is 20 on each device | E | 11 |
| 101 | As row 96. The account has the goal 20, and the learner sets nothing | The control shows Off. After the sync, it shows 20 | E | 11 |
| 105 | The learner turned "Show the day count" off on one device, and all events are synced. A second device synced before that. It is online, and it opens Learn before its next pull ends | The day chip shows until the pull ends (section 7, rule 4). Then it goes away | E | 11 |
| 106 | As row 96. The account has the goal 20, so the control shows Off. Before the first sync ends, the learner chooses Off again. The test runs 2 times: with a click on Off, and with the Space key on Off | In each run, the app writes one event with the goal 0. After the sync, the goal is Off on each device | E | 11 |

## 11. Changes to other documents

Bead cdta.74.5 changes the standard for these points:

1. [Motivation](../design-standard/patterns/motivation.md#stage-2), the table row "Daily goal" ("The ring starts empty each day"): the goal chip does not show at 0 answers (section 3).
2. [Patterns](../design-standard/patterns/README.md#a-lesson), rule 8: the end of a short review can also have the day line and the goal line (section 4).
3. The chips are text, not links (section 5).
4. The daily goal and "Show the day count" sync (section 7). So these texts change:
   - The hint of each of these 2 controls must not say "Saved on this device." This is an exception to rule 9 of [Words](../design-standard/words.md) and to the row "Hint" of [Content](../design-standard/components/content.md).
   - [Motivation](../design-standard/patterns/motivation.md#stage-2), rule 8: "The goal is saved on the device only. A goal that syncs is new work."
   - The table of the same section, row "Daily goal": "a new setting on the device".
5. [The streak](../design-standard/patterns/motivation.md#the-streak), the limits of the announcement: only an end screen announces a change of the count. The top bar and the "Today" card do not (section 5).

## Links

- [progress.md](progress.md): events, payload checks, the event `setting.changed`, the progress fold and the full rebuild
- [sync.md](sync.md): the limits of `occurredAt`
- [whats-new.md](whats-new.md): the term "Data ready"
- [spaced-repetition.md](spaced-repetition.md), section 6: the review session
- [ADR-0002](../adr/0002-offline-storage-and-sync.md): local databases, derived state, sign-out
- [Motivation](../design-standard/patterns/motivation.md) and [Exceptions by the human](../design-standard/principles.md#exceptions-by-the-human)
