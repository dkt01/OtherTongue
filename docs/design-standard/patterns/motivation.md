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
| The review line: "3 new words are now in review" | Lesson end | The items whose first `srs.reviewed` event came in this run. The line does not show for 0. The noun is the kind of the items: "words", "letters", "phrases" or "items" ([Words](../words.md#texts-of-the-review-line-and-the-table-of-words)) | No change | No change |
| "15 of 113 lessons done" | Sheet "Your languages". The mockups also draw it on the "Today" card, which is stage 2 | `status` of each lesson | No change | The count goes down |

"Done now" and "done one time or more" are different facts. The counts use `status`. "Next" and the stamp use `everCompleted`.

## Stage 2

**Decided.** The app gets the days practiced and the daily goal: the human answered "Both" on 2026-12-23 ([D2](../changing-the-standard.md#answered-decisions)). The app also gets a streak: the human answered "Add a streak" on 2026-12-25 ([D3](../changing-the-standard.md#answered-decisions)). The mockups of bead OtherTongue-cdta.1 draw the days practiced and the daily goal. The mockups of bead OtherTongue-cdta.74.3 draw the streak, and the human selected option A, "In the day chip", on 2026-12-26 ([L8](../changing-the-standard.md#answered-decisions)). Stage 1 has none of the parts below. The look of each part is in [Day count and daily goal](../components/learning.md#day-count-and-daily-goal), and each exact text is in [Words](../words.md#texts-of-the-day-counts-and-the-daily-goal).

| Element | Text | Data | After missed days |
| --- | --- | --- | --- |
| Days practiced | "12 days practiced" | The local days that have 1 or more `srs.reviewed` or `lesson.completed` events | The number does not go down after a missed day. No message about the gap. A change of time zone can decrease the number (rule 7 below) |
| Streak | "5 in a row", after the days practiced | The practice days in a row. A practice day is a local day that has 1 or more `srs.reviewed` or `lesson.completed` events | The streak ends after 1 full local day with no practice. The next practice starts a new streak at 1. No element shows that a streak ended, and no text names the missed days ([The streak](#the-streak), rule 4) |
| Daily goal | "14 of 20 answers today" | The count of `srs.reviewed` events of the local day. The goal is a setting of the learner: Off, 10, 20 or 30 answers. It syncs (rule 8 below) | Each day starts with no goal chip and no ring: the chip shows only when the count of today is 1 or more (rule 3 of [Rules](#rules)). No message about the day before |

These rules apply:

1. **The daily goal is Off by default.** The `accessibility` agent requires this.
2. Settings has 2 controls in a group "Motivation": "Daily goal" and "Show the day count". "Daily goal" is a radio group with the choices "Off", "10 answers", "20 answers" and "30 answers". "Show the day count" is a check box, and it is on by default. Each control hides its element in 3 places: the chip in the top bar, the "Today" card on desktop, and the line at the end of a lesson or of a short review. The hint of each control says so. The control "Show the day count" hides the days practiced and the streak: the human decided one shared control ([The streak](#the-streak)). Thus it hides one element in each place: the day chip, the day row of the card and the day line.
3. **The hints.** [Words](../words.md#texts-of-the-day-counts-and-the-daily-goal) has the exact text of each hint. These limits apply:
   - The hint of the daily goal has the sentence "Nothing happens when you miss the goal."
   - The hint of the day count has the sentence "The app sends no reminders."
   - **The hint of the day count does not say that a number stays after a missed day.** The sentence "The number does not go down when you miss a day." of the first mockups is not true for the streak, so no hint has it.
   - The hint of the day count does not say that the streak starts again at 1 after a missed day. That sentence is true, but it is a text about the end of a streak ([The streak](#the-streak), rule 4).
   - No hint says "Saved on this device." or "on this device only", because the 2 values sync (rule 8).
4. A new learner sees no chip. After the first lesson, the chip "1 day practiced" comes in with its second fact, "1 in a row", and one note says "New: days practiced." The human decided on the note: "One note (Recommended)" ([D5](../changing-the-standard.md#answered-decisions)). The text of the note names the 2 counts, and the streak gets no second note ([Note for a new feature](../components/feedback.md#note-for-a-new-feature)). The state "the learner saw the note" syncs (rule 8). Thus the note does not show again after a new sign-in or on a second device, when the sync is done. A device that synced before, and that did not get the state yet, can show the note one more time ([Note for a new feature](../components/feedback.md#note-for-a-new-feature), rule 5 of the note).
5. A goal that the learner reached has one line at an end: "22 answers today. You reached your goal of 20." The app has no line for a goal that the learner did not reach.
6. **The text "Welcome back." stays.** The human decided it: "Keep it" ([D23](../changing-the-standard.md#answered-decisions)). The answer differs from the proposal of the designer. The text shows at the first lesson end after 7 or more missed days: the human set this limit ([The streak](#the-streak)). It is the one text that depends on missed days. It does not name the missed days or their count, and it does not say what the learner did not do. The exact test is in the [spec](../../specs/practice-days.md) (section 4). The text is below the title of the lesson end, and it is not near the day counts ([Learning](../components/learning.md#welcome-back)). The end of a short review never shows it, and no control hides it.
7. **Local days.** The progress log has UTC times only. The device converts a time to its local day. The human decided it: "Convert on device (Recommended)" ([D4](../changing-the-standard.md#answered-decisions)). A count that never changes needs the local day in each event, which is new data. The human did not select that. The first question of D4 says: "a count can change by 1 with the time zone". The effect can be larger, and the cases are below. The human got the question again on 2026-12-25, with the larger effect. The human confirmed the answer: "Keep convert on device (Recommended)". After a change of time zone, a past time can convert to a different local day. The spec (bead OtherTongue-cdta.74.6) gives the result for each of these cases:
   - The days practiced can go up or down, and by more than 1. For example, 6 practice days can become 3 practice days.
   - A streak can end, although the learner practiced on each day. The converted times then leave a local day with no practice.
   - 2 streaks can join, although the learner missed a day between them.
   - The count of the streak can thus change by more than 1.
   - The answers of today can change.
   - 2 devices can show different counts.
8. **The 2 settings and the state of the note sync.** The human decided it on 2026-12-26: "Sync across devices" (bead OtherTongue-cdta.74.12). The daily goal, the choice of "Show the day count" and the state "the learner saw the note" are saved with the progress of the learner. Thus each device of the learner gets them with its next sync, and they come back after a sign-out and a new sign-in. No text of these parts says "Saved on this device." or "on this device only". The hint of each of the 2 controls says "Saved with your progress." ([Words](../words.md#voice), rule 9). The spec gets the data and the rule for 2 devices that differ with bead OtherTongue-cdta.74.13 (PR 563). Until that PR merges, the [spec](../../specs/practice-days.md) on the main branch says that these values stay on the device (sections 6 and 7). That text is older than the decision of the human, and the decision applies. One value stays on the device: the count that a place showed last, which decides if motion 15 plays ([Motion](../motion.md#the-count-of-the-streak)).
9. **A short review counts.** A day can start with a short review, and it is then a practice day. The end of a short review has the goal line, the day line and motion 15, as a lesson end has ([Lines at an end](../components/learning.md#lines-at-an-end)). It never has "Welcome back." (rule 6).

### The streak

The streak is a count of practice days in a row. It is a named exception to the "no pressure" rule: [Exceptions by the human](../principles.md#exceptions-by-the-human).

The human answered 3 more points on 2026-12-25. Bead OtherTongue-cdta.74.2 has the questions. The human answered a fourth point on the same day, about the words "reset to 1" of the answer in the first row. It is row 4 of the table. On 2026-12-26 the human selected the design and answered 2 more points. Bead OtherTongue-cdta.74.4 has them, and they are rows 5 to 7. On the same day the human answered one more point, about the marigold of the day line. Bead OtherTongue-cdta.74.5 has it, and it is the last row.

| Point | Answer of the human | Thus |
| --- | --- | --- |
| Does the streak end after 1 day with no practice, or does it forgive a missed day? | "End after 1 day. I would like an animation showing the count go up or reset to 1 as a little recognition for the learner. Eventually, we can add celebrations for streak lengths like 7 days, 30 days, 90 days, etc (not needed for alpha.1)" | The streak ends after 1 full local day with no practice. The human wants a motion when the count goes up or starts again at 1. A celebration for a streak length comes later |
| Does the streak have its own control in Settings? | "One shared switch (Recommended)" | The control "Show the day count" hides the days practiced and the streak |
| After how many missed days does the lesson end say "Welcome back."? | "7 or more" | The text shows at the first lesson end after 7 or more missed days |
| Is "reset to 1" shown as only the new count 1 coming in, with no old count and no fall? | "Yes, only 1 comes in (Recommended)" | After a missed day, the motion shows only the new count, 1, as it comes in. It shows no old count and no fall (rule 4 below) |
| Which of the 3 options of bead OtherTongue-cdta.74.3 does the streak get? | "I choose option a for 6l7.271.3 and option a for cdta.74.3." | The design is option A, "In the day chip": the streak is the second fact of the day count (rule 8 below) |
| When the streak goes up in option A, does the old number move up and out, and then the new number come in, as in option B? | "Yes, old then new" | At a rise, the motion shows the old number as it goes out, and then the new number as it comes in. After a missed day only the 1 comes in, as row 4 says ([motion 15](../motion.md#the-count-of-the-streak)) |
| Does the small marigold ship in the day chip, on the "Today" card and in the note "New: days practiced", before a native speaker confirms it? | "Yes, ship it" | These 3 uses ship unconfirmed ([Motifs](../motifs.md#named-exception-the-telugu-skin)) |
| Does the small marigold also ship in the day line of the list of gains, before a native speaker confirms it? | "Yes, I agree with the recommendation to include the marigold." | The recommendation was "yes". Thus this use ships unconfirmed also, and the day line has the small flower as its icon ([D25](../changing-the-standard.md#answered-decisions)) |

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
   - **A start at 1 gets the same respect as a rise.** After a missed day, the next practice shows only the new count, 1. The human wants a motion for this count "as a little recognition for the learner". Thus the motion shows the new count as it comes in. It does not show the old count, and it does not show a fall to 1. The answer in the first row of the table above has the words "reset to 1". The human got a question about these words on 2026-12-25, and answered: "Yes, only 1 comes in (Recommended)". The human decided that only the new count shows, with no old count and no fall. Thus that part of this line is a decision of the human, and it is not only a limit by the `accessibility` agent. After a change of time zone, the new count can be more than 1 ([Stage 2](#stage-2), rule 7). The app then shows only that count.
   - **An old number shows only at a rise.** The human decided on 2026-12-26 that, at a rise, the old number goes up and out, and then the new number comes in: "Yes, old then new". That old number is the new count minus 1, in the same streak. It is never the count of a streak that ended. It is in view only during the motion, and it is never in an accessible name or in an announcement. Thus each other line of this list stays true ([motion 15](../motion.md#the-count-of-the-streak), rules 1 and 3).
5. The streak is not a prize: no badge to collect, no trophy and no rank (rule 6 of [Rules](#rules)). This rule applies also to a later celebration for a streak length. Such a celebration shows only the length that the learner reached. It does not show the next length, and it does not show the days left to a length.
6. The streak does not use a sign of another product, for example a flame ([Own identity](../principles.md#own-identity)).
7. The learner can turn the streak off with the control "Show the day count" (rule 7 of [Rules](#rules)).

The design is option A, "In the day chip", of bead OtherTongue-cdta.74.3. The human selected it on 2026-12-26 ([L8](../changing-the-standard.md#answered-decisions)). These rules give the design, and each one names the chapter that owns the details:

8. **The streak is the second fact of the day count**, in each of the 3 places: the day chip, the day row of the "Today" card and the day line at an end. It has no chip, no line, no icon and no drawing of its own ([Day count and daily goal](../components/learning.md#day-count-and-daily-goal)).
9. **The words in view are "in a row"**, after the days practiced: "12 days practiced", then "5 in a row". The app does not show the word "streak" ([Words](../words.md#fixed-terms)).
10. **A count of 1 shows:** "1 in a row". The human wants a motion when the count starts at 1, so the streak shows from the first day. On the first day, "1 day practiced" and "1 in a row" say the same thing.
11. **Before the next practice, the streak does not show.** After a full local day with no practice, the streak has no count until the learner practices again (rule 3). The day count then has one fact, and nothing is in the place of the second fact: no zero, no text, no sign and no empty place. The days practiced do not change ([States of the day counts](../components/learning.md#states-of-the-day-counts)).
12. **The drawing beside the count does not depend on the count.** The small flower of the day chip has the same shape and the same size for each count. The same is true for the small flower of the day line. Thus the drawing does not get smaller or emptier after a missed day (rule 4).
13. **The motion** of the count is [motion 15](../motion.md#the-count-of-the-streak). It has a form for a rise, for a start at 1 and for a change by more than 1. With reduced motion, the new count shows at once.
14. **For a screen reader,** the text of the day count is the text in view: "12 days practiced, 5 in a row". It has only the new counts, and rule 4 applies to it. A screen reader says a change of the count one time, politely, and the focus does not move. Only a lesson end and the end of a short review say it, in [the status region of an end](../components/learning.md#the-status-region-of-an-end). The top bar and the "Today" card have no live region.

The mockups of option A differ from the standard in 5 points, and the standard is correct:

- The mockups draw each chip as a link, and the goal chip has an `aria-label`. A chip is text ([Day chip](../components/learning.md#day-chip), rule 1).
- The goal chip of the mockups shows "14 of 20 answers", and the word "today" is only in its `aria-label`. In the standard the word is in view at each width ([Goal chip](../components/learning.md#goal-chip), rules 3 and 4).
- The mockups play an earlier motion with no old number. The human decided the old number of a rise after the mockups (rule 13).
- The mockups have `role="status"` on the day line in view. The status region is a different element, and it is not in view ([the status region of an end](../components/learning.md#the-status-region-of-an-end), rule 3).
- The hints of the mockups end with "Saved on this device.", they do not name the short review, and the hint of "Daily goal" has 6 sentences. In each of the 2 hints of the mockups, the sentence with the words "in 3 places" has more than 25 words. The 2 values sync ([Stage 2](#stage-2), rules 2 and 8), and the texts of [Words](../words.md#texts-of-the-day-counts-and-the-daily-goal) are correct.

The README of the mockups has the 5 answers of [How to add an element](#how-to-add-an-element) for the streak ([design/OtherTongue-cdta.74.3](../../../design/OtherTongue-cdta.74.3/README.md#the-5-answers-of-how-to-add-an-element)).

**Not in this version:** a celebration for a streak length. It is a different element, and it needs its own design bead (rule 8 of [Rules](#rules)). Rule 5 gives its limits.

## How to add an element

A design bead that adds a motivation element answers these 5 questions in its README.

1. Which events does it count? Are they in the progress log today?
2. What does a new learner see? The answer cannot be a zero or an empty box.
3. What changes after 30 days with no practice? The answer must be "nothing", or "a count of due items goes up". The streak is the one exception by the human: its count ends ([The streak](#the-streak)). A new element cannot use this exception.
4. What changes after a lesson reset?
5. Can the learner turn it off, and what does the hint of the setting say?

An element that needs a table of other learners, a rank, a prize, a time limit or a notification is not permitted.
