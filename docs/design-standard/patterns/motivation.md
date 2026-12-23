# 8. Patterns: motivation

A motivation element shows the learner what they did. This file gives each element, its data, and what occurs after missed days. [The "no pressure" rule](../principles.md#the-no-pressure-rule) governs each element.

## Rules

1. **Each number is a count of events.** The app shows no level, no duration and no percentage of the language. The app claims only what it measures.
2. **No element shows a loss.** A count does not go down because the learner did not practice. No element has a message about missed days.
3. **No zero for a new learner.** A motivation element shows only when its count is 1 or more.
4. The app sends no reminder and no notification.
5. The app shows no count of days in a row. Proposal of the designer. **Open: the human decides ([D3](../changing-the-standard.md#open-decisions)).**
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

**Open: the human decides ([D2](../changing-the-standard.md#open-decisions)).** The human did not decide if the app gets a day count or a daily goal. The human decides with the real app of stage 1. The mockups draw the 2 elements so that the human can judge them. Stage 1 has none of the parts below.

| Element | Text | Data | After missed days |
| --- | --- | --- | --- |
| Days practiced | "12 days practiced" | The local days that have 1 or more `srs.reviewed` or `lesson.completed` events | The number does not go down. The chip does not change. No message about the gap |
| Daily goal | "14 of 20 answers today" | The count of `srs.reviewed` events of the local day. The goal is a new setting on the device: Off, 10, 20 or 30 answers | The ring starts empty each day. No message about the day before |

If the human wants these elements, these rules apply:

1. **The daily goal is Off by default.** The `accessibility` agent requires this.
2. Settings has 2 controls in a group "Motivation": "Daily goal" and "Show the day count". Each control hides its element in 3 places: the chip in the top bar, the "Today" card on desktop, and the line at the lesson end. The hint of each control says so.
3. The hint of the daily goal says: "Nothing happens when you miss it." The hint of the day count says: "The number does not go down when you miss a day." and "The app sends no reminders."
4. A new learner sees no chip. After the first lesson, the chip "1 day practiced" comes in, and one note says "New: days practiced". **Open: [D5](../changing-the-standard.md#open-decisions)** (the note, or no note).
5. A goal that the learner reached has one line at the lesson end: "22 answers today. You reached your goal of 20." The app has no line for a goal that the learner did not reach.
6. The text "Welcome back." at the first lesson end after missed days is the one text that depends on missed days. **Open: [D23](../changing-the-standard.md#open-decisions).** Proposal: remove it.
7. **Local days.** The progress log has UTC times only. The device converts a time to its local day. Thus a day count can change by 1 after a change of time zone, and 2 devices can show different counts. A count that never changes needs the local day in each event, which is new data. **Open: [D4](../changing-the-standard.md#open-decisions).**
8. The goal is saved on the device only. A goal that syncs is new work.

## How to add an element

A design bead that adds a motivation element answers these 5 questions in its README.

1. Which events does it count? Are they in the progress log today?
2. What does a new learner see? The answer cannot be a zero or an empty box.
3. What changes after 30 days with no practice? The answer must be "nothing", or "a count of due items goes up".
4. What changes after a lesson reset?
5. Can the learner turn it off, and what does the hint of the setting say?

An element that needs a table of other learners, a rank, a prize, a time limit or a notification is not permitted.
