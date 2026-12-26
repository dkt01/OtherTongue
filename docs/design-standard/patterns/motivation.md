# 8. Patterns: motivation

A motivation element shows the learner what they did. This file gives each element, its data, and what occurs after missed days. [The "no pressure" rule](../principles.md#the-no-pressure-rule) governs each element.

## Rules

1. **Each number is a count of events.** The app shows no level, no duration and no percentage of the language. The app claims only what it measures.
2. **No element shows a loss.** A count does not go down because the learner did not practice. No element has a message about missed days. The human decided 2 exceptions, and each one is narrow. The streak (rule 5) is an exception to the second sentence only. Its count starts again at 1, and no element shows the end ([The streak](#the-streak), rule 4). The text "Welcome back." ([Stage 2](#stage-2), rule 6) is an exception to the third sentence only. [Exceptions by the human](../principles.md#exceptions-by-the-human) gives the limits of each one. A change of time zone can also change a count of days, although the learner practiced ([Stage 2](#stage-2), rule 7). That is an effect of the conversion to local days ([D4](../changing-the-standard.md#answered-decisions)). It is not a third exception.
3. **No zero for a new learner.** A motivation element shows only when its count is 1 or more.
4. The app sends no reminder and no notification.
5. **The app shows a streak: a count of days in a row.** The human decided it: "Add a streak" ([D3](../changing-the-standard.md#answered-decisions)). The answer differs from the proposal of the designer. The streak is the one count that goes down because the learner did not practice. A change of time zone can also end a streak, although the learner practiced on each day ([Stage 2](#stage-2), rule 7). The streak is an exception to the second sentence of rule 2 only. Each other rule of this list applies to it ([The streak](#the-streak)).
6. A motivation element is a text with a small drawing. It is not a prize: no badge to collect, no trophy and no rank.
7. The learner can turn off each element that counts days or answers.
8. A new motivation element needs the 5 answers of [How to add an element](#how-to-add-an-element), and the `accessibility` agent reviews it.

## Elements of stage 1

These elements need no new data. They read the derived state of the progress log ([docs/specs/progress.md](../../specs/progress.md)) and the content pack.

| Element | Where | Data | After missed days | After a lesson reset |
| --- | --- | --- | --- | --- |
| The word on a tile | Path | The first new word of the lesson, from the content pack | No change | No change |
| The "done" mark and the solid path line | Path | `status` of the lesson is `completed` | No change | The mark goes away |
| The tag "Next" | Path, next-lesson card | The first lesson that has no `everCompleted` | No change | No change: a reset never moves "Next" |
| "3 of 6 done" and the unit bar | Unit header | `status` of each lesson of the unit | No change | The count goes down |
| Unit stamp | Unit header | `everCompleted` of each lesson of the unit | No change | No change: a reset does not remove a stamp |
| "12 items due" | Due card | The items of the review queue that are due | The number can go up. The card has the same look and the same text | No change |
| The lesson-end drawing | Lesson end | None | No change | No change |
| "6 right, 2 to review." | Lesson end | The answers of this run | Not applicable | Not applicable |
| "3 new words are now in review" | Lesson end | The items whose first `srs.reviewed` event came in this run. The line does not show for 0 | No change | No change |
| "15 of 113 lessons done" | Sheet "Your languages". The mockups also draw it on the "Today" card, which is stage 2 | `status` of each lesson | No change | The count goes down |

"Done now" and "done one time or more" are different facts. The counts use `status`. "Next" and the stamp use `everCompleted`.

## Stage 2

**Decided.** The app gets the days practiced and the daily goal: the human answered "Both" on 2026-12-23 ([D2](../changing-the-standard.md#answered-decisions)). The app also gets a streak: the human answered "Add a streak" on 2026-12-25 ([D3](../changing-the-standard.md#answered-decisions)). The mockups draw the days practiced and the daily goal. They draw no streak. Stage 1 has none of the parts below.

| Element | Text | Data | After missed days |
| --- | --- | --- | --- |
| Days practiced | "12 days practiced" | The local days that have 1 or more `srs.reviewed` or `lesson.completed` events | The number does not go down after a missed day. The chip does not change. No message about the gap. A change of time zone can decrease the number (rule 7 below) |
| Streak | **Not in this version** ([The streak](#the-streak)) | The practice days in a row. A practice day is a local day that has 1 or more `srs.reviewed` or `lesson.completed` events | The streak ends after 1 full local day with no practice. The next practice starts a new streak at 1. No element shows that a streak ended, and no text names the missed days ([The streak](#the-streak), rule 4) |
| Daily goal | "14 of 20 answers today" | The count of `srs.reviewed` events of the local day. The goal is a new setting on the device: Off, 10, 20 or 30 answers | The ring starts empty each day. No message about the day before |

These rules apply:

1. **The daily goal is Off by default.** The `accessibility` agent requires this.
2. Settings has 2 controls in a group "Motivation": "Daily goal" and "Show the day count". Each control hides its element in 3 places: the chip in the top bar, the "Today" card on desktop, and the line at the lesson end. The hint of each control says so. The control "Show the day count" hides the days practiced and the streak: the human decided one shared control ([The streak](#the-streak)).
3. The hint of the daily goal says: "Nothing happens when you miss it." The hint of the day count says: "The number does not go down when you miss a day." and "The app sends no reminders." The sentence "The number does not go down when you miss a day." is not true for the streak. Thus the hint of the shared control gets a new text, and that text is **not in this version** ([L8](../changing-the-standard.md#open-decisions)).
4. A new learner sees no chip. After the first lesson, the chip "1 day practiced" comes in, and one note says "New: days practiced". The human decided on the note: "One note (Recommended)" ([D5](../changing-the-standard.md#answered-decisions)).
5. A goal that the learner reached has one line at the lesson end: "22 answers today. You reached your goal of 20." The app has no line for a goal that the learner did not reach.
6. **The text "Welcome back." stays.** The human decided it: "Keep it" ([D23](../changing-the-standard.md#answered-decisions)). The answer differs from the proposal of the designer. The text shows at the first lesson end after 7 or more missed days: the human set this limit ([The streak](#the-streak)). It is the one text that depends on missed days. It does not name the missed days or their count, and it does not say what the learner did not do. The exact test is in the spec (bead OtherTongue-cdta.74.6). The place of the text on the lesson end is **not in this version** ([L8](../changing-the-standard.md#open-decisions)).
7. **Local days.** The progress log has UTC times only. The device converts a time to its local day. The human decided it: "Convert on device (Recommended)" ([D4](../changing-the-standard.md#answered-decisions)). A count that never changes needs the local day in each event, which is new data. The human did not select that. The first question of D4 says: "a count can change by 1 with the time zone". The effect can be larger, and the cases are below. The human got the question again on 2026-12-25, with the larger effect. The human confirmed the answer: "Keep convert on device (Recommended)". After a change of time zone, a past time can convert to a different local day. The spec (bead OtherTongue-cdta.74.6) gives the result for each of these cases:
   - The days practiced can go up or down, and by more than 1. For example, 6 practice days can become 3 practice days.
   - A streak can end, although the learner practiced on each day. The converted times then leave a local day with no practice.
   - 2 streaks can join, although the learner missed a day between them.
   - The count of the streak can thus change by more than 1.
   - The answers of today can change.
   - 2 devices can show different counts.
8. The goal is saved on the device only. A goal that syncs is new work.

### The streak

The streak is a count of practice days in a row. It is a named exception to the "no pressure" rule: [Exceptions by the human](../principles.md#exceptions-by-the-human).

The human answered 3 more points on 2026-12-25. Bead OtherTongue-cdta.74.2 has the questions. The human answered a fourth point on the same day, about the words "reset to 1" of the answer in the first row. It is the last row of the table.

| Point | Answer of the human | Thus |
| --- | --- | --- |
| Does the streak end after 1 day with no practice, or does it forgive a missed day? | "End after 1 day. I would like an animation showing the count go up or reset to 1 as a little recognition for the learner. Eventually, we can add celebrations for streak lengths like 7 days, 30 days, 90 days, etc (not needed for alpha.1)" | The streak ends after 1 full local day with no practice. The human wants a motion when the count goes up or starts again at 1. A celebration for a streak length comes later |
| Does the streak have its own control in Settings? | "One shared switch (Recommended)" | The control "Show the day count" hides the days practiced and the streak |
| After how many missed days does the lesson end say "Welcome back."? | "7 or more" | The text shows at the first lesson end after 7 or more missed days |
| Is "reset to 1" shown as only the new count 1 coming in, with no old count and no fall? | "Yes, only 1 comes in (Recommended)" | After a missed day, the motion shows only the new count, 1, as it comes in. It shows no old count and no fall (rule 4 below) |

Rules:

1. The streak and the days practiced count the same practice days.
2. The streak ends after 1 full local day with no practice. The day of today does not end it. The next practice starts a new streak at 1. A change of time zone can change the local days that have practice ([Stage 2](#stage-2), rule 7). The exact test for each case is in the spec (bead OtherTongue-cdta.74.6).
3. The streak shows only when its count is 1 or more (rule 3 of [Rules](#rules)). A streak that ended shows no zero and no message.
4. **No element shows that a streak ended.** The app gives no warning before a day ends, no countdown and no reminder (rules 2 and 4 of [Rules](#rules), and [the "no pressure" rule](../principles.md#the-no-pressure-rule)). This rule applies to each end of a streak. Thus it applies also to an end after a change of time zone ([Stage 2](#stage-2), rule 7). The `accessibility` agent requires each line of this list:
   - No text says that a streak ended, and no text names the missed days.
   - No element shows the count of the streak that ended.
   - No motion shows a count that falls or a shape that empties.
   - No sign shows a break, for example a broken line or a number with a line through it.
   - No color changes because a streak ended.
   - No sound plays.
   - No accessible name and no announcement for a screen reader says that a streak ended.
   - **A start at 1 gets the same respect as a rise.** After a missed day, the next practice shows only the new count, 1. The human wants a motion for this count "as a little recognition for the learner". Thus the motion shows the new count as it comes in. It does not show the old count, and it does not show a fall to 1. The answer in the first row of the table above has the words "reset to 1". The human got a question about these words on 2026-12-25, and answered: "Yes, only 1 comes in (Recommended)". The human decided that only the new count shows, with no old count and no fall. Thus that part of this line is a decision of the human, and it is not only a limit by the `accessibility` agent. The human did not decide the motion of a rise or its look. They are **not in this version** ([L8](../changing-the-standard.md#open-decisions)). After a change of time zone, the new count can be more than 1 ([Stage 2](#stage-2), rule 7). The app then shows only that count.
5. The streak is not a prize: no badge to collect, no trophy and no rank (rule 6 of [Rules](#rules)). This rule applies also to a later celebration for a streak length. Such a celebration shows only the length that the learner reached. It does not show the next length, and it does not show the days left to a length.
6. The streak does not use a sign of another product, for example a flame ([Own identity](../principles.md#own-identity)).
7. The learner can turn the streak off with the control "Show the day count" (rule 7 of [Rules](#rules)).

**Not in this version:**

- The look of the streak and its states.
- Its texts and its fixed term in the app.
- Its place beside the days practiced and the daily goal.
- The motion of its count, with its form for reduced motion.
- Its accessible name and its announcement for a screen reader.

The name and the announcement have these limits. The text of each one shows the new count, and rule 4 applies to it. A screen reader says a change of the count one time, in a polite [status line](../components/feedback.md#status-line). The focus does not move.

Bead OtherTongue-cdta.74.3 makes 3 options, the human selects one, and bead OtherTongue-cdta.74.5 adds it to the standard ([L8](../changing-the-standard.md#open-decisions)). A builder does not build the streak before then ([Change the standard](../changing-the-standard.md#a-design-bead-starts-from-the-standard), rule 6). A celebration for a streak length is also not in this version, and it needs its own design bead (rule 8 of [Rules](#rules)).

## How to add an element

A design bead that adds a motivation element answers these 5 questions in its README.

1. Which events does it count? Are they in the progress log today?
2. What does a new learner see? The answer cannot be a zero or an empty box.
3. What changes after 30 days with no practice? The answer must be "nothing", or "a count of due items goes up". The streak is the one exception by the human: its count ends ([The streak](#the-streak)). A new element cannot use this exception.
4. What changes after a lesson reset?
5. Can the learner turn it off, and what does the hint of the setting say?

An element that needs a table of other learners, a rank, a prize, a time limit or a notification is not permitted.
