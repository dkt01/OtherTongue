# The streak beside the days practiced and the daily goal: 3 options

- **Bead:** OtherTongue-cdta.74.3. The choice bead is OtherTongue-cdta.74.4. Bead OtherTongue-cdta.74.5 adds the selected design to the standard.
- **Date:** 2026-12-25. Revised on 2026-12-26.
- **Choice:** The human selected option A, "In the day chip", on 2026-12-26 (bead OtherTongue-cdta.74.4). The human asked for no change to the open points 1 to 5, 8 and 12. The answer to open point 13 is "Yes, old then new" (2026-12-26): at a rise, the old number goes up and out, and then the new number comes in. The answer to open point 10 is "Yes, ship it" (2026-12-26), for the day chip, the "Today" card and the note. A second answer of the same day adds the day line at an end: "Yes, I agree with the recommendation to include the marigold." (D25 of the standard). The spec answered the open points 7 and 11: the end of a short review has the same lines, and a chip is text and not a link.
- **Standard:** The design standard has the selected design from its version 8: [Day count and daily goal](../../docs/design-standard/components/learning.md#day-count-and-daily-goal). If this README or a mockup and the standard differ, the standard is correct. The standard differs from the mockups of option A in 5 points ([The streak](../../docs/design-standard/patterns/motivation.md#the-streak)). A chip is text. The goal chip has the word "today" in view. Motion 15 has the old number of a rise. The status region is not in view. The hints are shorter, and they do not end with "Saved on this device."
- **Status:** The `accessibility` agent reviewed the options 2 times. Its first review was of the first version. The designer then changed options A and C ([After the review](#after-the-review)). In review panel run 1 of PR #553, the agent checked the changed version (commit 3199ea91). It found the 2 MAJOR findings fixed and no new problem: PASS. [Accessibility notes](#accessibility-notes) has the notes of the 2 reviews.
- **Designer:** the `ux-designer` agent ran with the model fable, as the human asked.
- **Inputs:** version 6 of the [design standard](../../docs/design-standard/README.md), mainly [Motivation](../../docs/design-standard/patterns/motivation.md#the-streak), [Exceptions by the human](../../docs/design-standard/principles.md#exceptions-by-the-human), [Day count and daily goal](../../docs/design-standard/components/learning.md#day-count-and-daily-goal) and [Motion](../../docs/design-standard/motion.md). The answers of the human of 2026-12-25 are in the notes of beads cdta.74.2 and cdta.74.1.
- **Telugu text.** Each word comes from `content/te/` (unit 4 "Asking and pointing", unit 1 "Greetings and my name"). The state of each word is `agent-checked`. No native speaker has verified it.
- **Generated markup.** A script makes the 3 HTML files. Nobody edits them by hand. The script is not committed: it is in the git-ignored scratch folder of the worktree of this bead. Bead OtherTongue-8im8 is about a place in the repo for such a script. The build copies the design, not the markup.

"Streak" is the word of the documents. No frame of the 3 options shows that word. The count in view has the words "in a row". B and C show "5 days in a row". A shows "5 in a row" after "12 days practiced" ([open point 1](#open-points-for-the-human)).

The revision changed 2 names. Option A was "Second line", and it is now "In the day chip". Option C was "Path of days", and it is now "Own line".

## How to open

Open `option-a.html`, `option-b.html` and `option-c.html` in a browser. Each file is self-contained: inline CSS, inline SVG, one inline script, no network.

- Each screen has 4 frames: phone light, phone dark, desktop light, desktop dark. A phone frame is 360 px wide and 740 px high. A desktop frame is 1120 px wide. Screen 11 has 4 phone frames with 200% text.
- The "Page tools" hide a kind of frame and show the reduced-motion form.
- A frame that has a motion plays it one time when it comes into view. "Replay the motion" plays it again. With JavaScript off, each frame shows its end state.
- The pages are static. A chip, a button and a link do nothing.
- The home page is in a short form: the line of the path is not drawn.

## Screens

The 3 files have the same screen numbers.

| No. | Screen | State of the bead |
| --- | --- | --- |
| 1 | Home on a usual day: 12 days practiced, 5 days in a row | The daily goal is Off (the default). 360 px. Light and dark |
| 2 | Home with a long streak: 143 days practiced, 128 days in a row | A long streak. The daily goal is on |
| 3 | Home on the first day | A streak of 1 |
| 4 | Lesson end: the count goes up from 4 to 5 | The motion of a rise. The daily goal is on, and the learner reached it |
| 5 | Home after a day with no practice, before the next practice | The streak does not show |
| 6 | Lesson end: the first practice after a break of 1 to 6 days | The first practice after a break |
| 7 | Lesson end: the first practice after 7 or more days | The first practice after a break, with "Welcome back." |
| 8 | Home after the first practice after a break | A streak of 1 beside 13 days practiced |
| 9 | Settings: the group "Motivation" | The one control for the 2 day counts |
| 10 | The day count is turned off | The streak is turned off |
| 11 | 200% text at 360 px: home and lesson end | 200% text |

After screen 11, each file has the row of its motion for the motion table of the standard.

## What the standard answers

The mockups apply these answers. They are not options.

| Point | Answer of the standard |
| --- | --- |
| The day chip, the goal chip, the "Today" card, the 2 lines at the lesson end | [Day count and daily goal](../../docs/design-standard/components/learning.md#day-count-and-daily-goal). The options do not change the goal chip, the ring or the marigold of the "Today" card |
| When the streak shows | Only when its count is 1 or more. A streak that ended shows no zero and no message ([The streak](../../docs/design-standard/patterns/motivation.md#the-streak), rule 3) |
| The end of a streak | No element shows it (rule 4). The app has no text about it, no old count, no fall and no shape that empties. It has no break sign, no change of color, no sound and no announcement |
| A start at 1 | Only the new count comes in. The human decided it: "Yes, only 1 comes in (Recommended)" |
| The control | "Show the day count" hides the days practiced and the streak: "One shared switch (Recommended)" |
| "Welcome back." | It shows at the first lesson end after 7 or more missed days: "7 or more" |
| The daily goal | Off by default. Off, 10, 20 or 30 answers |
| The note for a new feature | One note when the day chip comes in: "One note (Recommended)" (D5) |
| The announcement | A screen reader says a change of the count one time, in a polite [status line](../../docs/design-standard/components/feedback.md#status-line). The focus does not move |
| Motion | Only `opacity` and `transform` change. A motion plays one time. Each time and each easing is a token. With reduced motion, the new state shows at once ([Motion](../../docs/design-standard/motion.md)) |
| No flame, no sign of another product | [Own identity](../../docs/design-standard/principles.md#own-identity). The streak is not a prize: no badge, no trophy, no rank |
| Colors, both themes, forced colors, targets of 44 px, Telugu type | The tokens, [accessibility](../../docs/design-standard/accessibility.md) and [type](../../docs/design-standard/type.md). The Telugu text has a line height of 1.8 |

## What is the same in the 3 options

The designer made these points. Each one is a proposal, and each one is in the 3 options.

1. **The words.** The count of the streak has the words "in a row". The app does not use the word "streak".
   - B and C show "5 days in a row", and "1 day in a row" for a count of 1. The count has its own noun.
   - A shows "5 in a row" and "1 in a row" after the days practiced. The word "days" is in the first fact only (weakness 3 of A).
2. **A count of 1 shows.** The human wants a motion when the count starts at 1. Thus the streak shows from the first day.
3. **Before the next practice.** After a full day with no practice, the streak has no count. It does not show until the learner practices again (screen 5). Rule 3 of the streak gives this. The days practiced do not change. The 3 options differ in how much the page changes then.
4. **When the motion plays.** After the count changes, the motion plays one time in each of these places:
   - at the first lesson end of the day;
   - in the top bar and on the "Today" card, at the next return to a main page.

   It does not play on a later page load. A later lesson end of the same day shows the count with no motion.
5. **The place in the motion of the lesson end.** The motion of the streak is the last part of motion 10. It starts after the lines of the list rise (a delay of 24 times `--c-motion-end-gap`). It ends inside the 1.6 s of the lesson end. The buttons are there from the start.
6. **A count that changes by more than 1.** A change of time zone can cause this. The app then shows only the new count. The motion is the motion of a start at 1.
7. **Screen reader.** The text of the streak at the lesson end is in a polite status region. The region is in the page from the start, with no text. The build moves the focus to the title first. Then it writes the text into the region, in a later task, and only if the count changed. Thus a screen reader says the title and then the new count, one time. The return to the path does not say the count again. No name and no announcement has the old count. The mockups are static, so their region has its text from the start.
8. **"Welcome back."** A line below the title "Lesson complete", before the line "6 right, 2 to review." (screen 7). It is not near the day counts. The count of the streak at that lesson end has the same look as on screen 6.
9. **The note for a new feature.** The one note "New: days practiced." stays (D5). Its text names the 2 counts. The streak gets no second note.
10. **The hint of "Show the day count".** New text: "Counts the days on which you answered 1 item or more, and the days in a row up to today. When this is off, the app hides the 2 counts in 3 places: the top of the page, the “Today” card on desktop, and the end of a lesson. The app sends no reminders. Saved on this device." The hint of the standard has the sentence "The number does not go down when you miss a day." The new text does not have it, because it is not true for the days in a row.
11. **Turned off.** With the control off, no part of the day counts shows, and nothing is in their place (screen 10).
12. **Forced colors.** Each chip, card and list line has an edge of `CanvasText`. The icon of B and the sign of C are `CanvasText`. The small flower is hidden, as its token says. The words carry each count.
13. **One drawing for each count.** The drawing beside the count does not depend on the count. The icon of B has the same shape and the same size for each count. The same is true for the sign of C. A has no drawing for the streak. Thus no visit shows a shape that is shorter or emptier than before.

## Comparison

| Question | A: In the day chip | B: Own chip | C: Own line |
| --- | --- | --- | --- |
| The top bar on a phone | The day chip has the 2 facts: "12 days practiced", then "5 in a row". If the row has no room, "practiced" goes to its own line | A third chip: an icon, "5 days", "in a row" | A second line of the top bar: a small sign, then "5 days in a row". It is text |
| The top bar on desktop | One chip: "12 days practiced · 5 in a row" | A third chip: "5 days in a row" | The sign and the text "5 days in a row" at the left of the chips. No pill |
| The "Today" card | A third line in the row of the marigold: "5 in a row" | A third row: the icon, "5 days", "in a row" | The sign and the text "5 days in a row" below the row of the marigold |
| The lesson end | The days line has the 2 facts: "12 days practiced · 5 in a row" | Its own line, the last of the list | Its own line, the last of the list: the sign and the text |
| The drawing | None that is new. The small flower of the day chip | A new core icon: 3 dots that 2 short lines join | A new sign: a short line of the path that ends in one round mark |
| A control? | The day chip is a link, as in the standard | The third chip is one more link | No. The streak line is text |
| The motion | The text of the streak grows in with the small spring, and the flower turns | The old number goes up and out, the new number comes up, and the last dot of the icon grows in | The short line of the sign grows from the left, and the mark grows in. The number does not move |
| Does the motion show the count go up from the old number? | No. The new text "5 in a row" grows in. The old number is never in view | Yes, at a rise by 1: "4" goes up and out, then "5" comes up | No. The new number "5" is in its place before the motion starts, and it does not move. Only the sign moves |
| A start at 1 | The same motion | The new number comes up. Nothing goes out | The same motion |
| What the shared control hides | 1 element in each place | 2 elements in each place | The day chip and the streak line |
| Before the next practice (screen 5) | The chip is the chip of the standard again, and it is narrower. With the daily goal on at 360 px, the page starts 15 px higher | One chip is not there | The streak line is not there. The page starts 22 px higher |

Measured in Chromium, in the phone frame (360 px wide), at 100% text if the row does not say 200%:

| Measure | A | B | C |
| --- | --- | --- | --- |
| Height of the top bar, the daily goal Off | 60 px | 60 px | 82 px |
| Height of the top bar, the daily goal on | 75 px (the day chip has 3 lines) | 109 px (the goal chip goes to a second row) | 82 px |
| Height of the top bar at 200% text, the daily goal on | 338 px | 408 px | 355 px |
| Bottom edge of the button "Open next lesson", from the top of the window | 467 px. With the daily goal on: 481 px | 467 px. With the daily goal on: 515 px | 488 px |
| The same on the first day (the note shows, and the word has 2 lines) | 666 px. With the daily goal on: 680 px | 666 px. With the daily goal on: 714 px | 687 px |
| Lines in the list of the lesson end, with a goal that the learner reached | 3 | 4 | 4 |
| End of the motion at the lesson end | 1.50 s | 1.59 s | 1.59 s |
| End of the motion in the top bar | 0.65 s | 0.74 s | 0.74 s |

No frame shows the first day with the daily goal on. For those 3 numbers, the designer added the goal chip to the frame of screen 3 in the browser.

The designer also set the phone frame to other widths in the browser. No frame shows these widths.

| Height of the top bar | A | B | C |
| --- | --- | --- | --- |
| 320 px, the daily goal Off | 60 px | 109 px (2 rows of chips) | 82 px |
| 320 px, the daily goal on | 109 px (2 rows of chips) | 157 px (3 rows of chips) | 130 px (2 rows of chips) |
| 390 px, the daily goal on | 75 px | 109 px | 82 px |
| 412 px, the daily goal on | 60 px (the day chip has 2 lines) | 109 px | 82 px |

The button of the next-lesson card must end above the place bar ([Home on a phone](../../docs/design-standard/layout-navigation.md#home-on-a-phone), rule 6). The place bar of the frames is 66 px high. Thus the button must end:

- at 674 px or less in a window of 740 px;
- at 487 px or less in a window of 553 px.

On a usual day, which is each day but the first day:

- A keeps the button in the first screen of the 2 windows, with the daily goal Off and on. With the daily goal on, the button ends at 481 px.
- B keeps it in the 2 windows with the daily goal Off (467 px). With the daily goal on, B does not keep it in a window of 553 px (515 px).
- C keeps it in a window of 740 px. C does not keep it in a window of 553 px (488 px, 1 px too low).

On the first day (screen 3), the note for a new feature shows, and the button is lower:

- No option keeps the button in the first screen of a window of 553 px. The button ends at 666 px or more, and the limit is 487 px.
- In a window of 740 px, A and B keep it with the daily goal Off (666 px).
- In a window of 740 px with the daily goal on, A does not keep it (680 px, 6 px too low). B does not keep it (714 px).
- In a window of 740 px, C does not keep it (687 px, 13 px too low).

The daily goal is Off by default.

These numbers come from the short home page of the mockups. They show the difference between the options. The app can differ by some px.

## Option A: In the day chip

**Idea:** the streak is the second fact of the day count, so one chip, one row and one line hold the 2 counts.

Strengths:

1. It costs the least room on a phone. The chips stay in one row at 360 px in each state. With the daily goal Off (the default), the top bar stays 60 px high and the chip keeps the height of the standard. With the daily goal on, the top bar is 75 px high (C: 82 px, B: 109 px).
2. It is the smallest change. It adds no drawing, no chip, no line and no link. The one control "Show the day count" hides one element in each place.
3. It gives the streak the least presence on a main page, and each word is in view: "12 days practiced", then "5 in a row". The name of the chip for a screen reader has the same words.

Weaknesses:

1. The recognition is small. The streak is a short text below a larger count, and the motion is the growth of that text. The motion does not show the count go up: the old number is never in view ([open point 13](#open-points-for-the-human)).
2. The day chip has 2 forms on a phone. The row can have no room for "practiced" beside the count. This occurs when the daily goal is on and the window is narrower than about 400 px. The chip then has 3 lines. It is then 59 px high, which is more than `--c-size-target`. The width of the chip also changes when the streak shows (100 px, then 156 px for "12 days practiced").
3. The 2 numbers are in one element. After a break, "13" and "1" are side by side, or one above the other on a phone. On the first day, "1 day practiced" and "1 in a row" say the same thing. The text "5 in a row" has no noun of its own: it takes "days" from the words before it.

**Who it suits:** a learner who wants a calm page and looks at the count from time to time. It also suits a learner with a small phone.

## Option B: Own chip

**Idea:** the streak is a third element with its own icon, beside the 2 parts of the standard, which do not change.

Strengths:

1. Each count is easy to read: it has its own chip, its own row and its own line. The words "practiced" and "in a row" are always in view. Each count has its own noun.
2. B is the one option that shows the count go up from the old number to the new one. The human asked for this ([open point 13](#open-points-for-the-human)). The streak has its own line at the lesson end. That line is a clear place for this motion, and for a later celebration of a streak length.
3. The icon is a core part: 3 dots that the line of the path joins. It is not a part of a language skin, so it needs no check by a native speaker, and each language gets it.

Weaknesses:

1. A phone of 360 px does not hold 3 chips in one row. With the daily goal on, the goal chip goes to a second row. The top bar is then 109 px high on each main page. That is 49 px more than its 60 px with the daily goal Off. The button of the next-lesson card is then below the first screen in a window of 553 px. At 320 px the chips are in 2 rows also with the daily goal Off.
2. The page shows more numbers about the learner: 3 counts in the top bar, and 4 lines at the lesson end. The third chip is one more link to Settings. Before the next practice, one of the chips is not there, and the learner can see that.
3. The motion of a rise and the motion of a start at 1 differ: at a start at 1 no old number goes out. The human decided that only the new count shows. A learner who looks with care can see the difference.

**Who it suits:** a learner who follows the streak as its own number, on a large phone or on desktop.

## Option C: Own line

**Idea:** the streak is its own line of text with one small sign, apart from the chips: "5 days in a row". It is not a chip and not a control.

Strengths:

1. The words "5 days in a row" are always in view as one text, on a phone also. The chips of the standard do not change, and they stay in one row at 360 px with the daily goal on.
2. The motion of a rise and the motion of a start at 1 are the same: the mark of the sign grows in. The number does not move, so no old number can show. The sign is the same for each count, so no shape gets shorter after a break.
3. The streak line is text. It adds no link and no stop for the keyboard. The sign uses the identity of the app: the line of the path and its round stop.

Weaknesses:

1. It costs height on a phone in each state: 22 px on each main page.
   - The button of the next-lesson card is 1 px below the first screen in a window of 553 px.
   - On the first day, the button is 13 px below the first screen in a window of 740 px.
   - Before the next practice, the streak line is not there, and each main page starts 22 px higher. The learner can see that. This is the largest change of the page of the 3 options.
2. The motion does not show the count go up. The number does not move, and only the sign moves. The human asked for "an animation showing the count go up or reset to 1" ([open point 13](#open-points-for-the-human)).
3. It is more new work than A. It needs a new part with a new sign, and a second line of the top bar on a phone. On desktop the part has a different place. The markup must have the same order as the view at each width. A person must also check that the sign does not look like a switch or like a sign of another product ([open point 9](#open-points-for-the-human)).

**Who it suits:** a learner who wants the streak in plain words on each page, apart from the chips.

## The 5 answers of "How to add an element"

[Motivation](../../docs/design-standard/patterns/motivation.md#how-to-add-an-element) asks these 5 questions. The answers are the same for the 3 options, if the table does not say otherwise.

| No. | Question | Answer |
| --- | --- | --- |
| 1 | Which events does it count? Are they in the progress log today? | It counts practice days in a row. A practice day is a local day that has 1 or more `srs.reviewed` or `lesson.completed` events. Yes. The app writes the 2 events today: their types are in `apps/web/src/lib/events/types.ts`. The API accepts them (`apps/api/src/sync/mod.rs`). The [progress spec](../../docs/specs/progress.md) that defines them has the status Proposed. The device converts each UTC time to its local day (D4). No new event, no API change and no database migration |
| 2 | What does a new learner see? | Nothing. No chip, no line and no sign show before the first practice. After the first practice the count is 1, and it comes in with the day chip. No option has a zero, an empty ring or an empty place for a mark |
| 3 | What changes after 30 days with no practice? | The streak is the one exception by the human: its count ends. After the first full day with no practice, the streak does not show. No text, no old count, no sign and no empty place say so. The days practiced do not change. The list below this table says what each option then shows. At the next practice the count 1 comes in, with the same respect as a rise. If 7 or more days passed, that lesson end also says "Welcome back." |
| 4 | What changes after a lesson reset? | Nothing. A reset adds one `lesson.reset` event. It removes no `srs.reviewed` or `lesson.completed` event ([progress spec](../../docs/specs/progress.md)), so each practice day stays |
| 5 | Can the learner turn it off, and what does the hint of the setting say? | Yes, with "Show the day count", the one control for the days practiced and the streak. The proposed hint: "Counts the days on which you answered 1 item or more, and the days in a row up to today. When this is off, the app hides the 2 counts in 3 places: the top of the page, the “Today” card on desktop, and the end of a lesson. The app sends no reminders. Saved on this device." |

Answer 3 for each option, after the first full day with no practice:

- A: the day chip is the chip of the standard again ("12 days", "practiced").
- B: the streak chip is not there.
- C: the streak line is not there.

No option needs a table of other learners, a rank, a prize, a time limit or a notification.

## The acceptance criterion on texts

No frame has a text about a lost streak, a warning before a day ends or a countdown. A script searched the text of each frame for the words "lost", "lose", "missed", "broke", "broken", "ended", "left", "keep it", "streak", "hurry" and "expire". It found none. The one text that depends on missed days is "Welcome back.", which the human decided to keep.

## The motion of each option

Each row is for the table of [named motions](../../docs/design-standard/motion.md#named-motions). The moment is the same: the count of the streak changes.

| Option | What moves | Time | Easing | With reduced motion |
| --- | --- | --- | --- | --- |
| A | The text of the streak grows from 40% with a fade. The small flower beside it turns half a turn. On the first day, the chip grows in as one part (motion 14). No old number shows at any time | `--c-motion-pop` | `--c-ease-pop`, `--c-ease-enter` | None: the new count shows at once |
| B | The new number comes up 12 px from below with a fade. At a rise by 1, the old number goes up 12 px and fades out first. At a start at 1, and after a change by more than 1, nothing goes out. With the new number, the last link of the icon grows from the left, and the last dot grows from 0 with a spring | `--c-motion-leave-step`, `--c-motion-step`, `--c-motion-quick`, `--c-motion-pop` | `--c-ease-exit`, `--c-ease-enter`, `--c-ease-pop` | None: the new count shows at once |
| C | The short line of the sign grows from the left. Then the mark grows from 0 with a spring. The motion is the same for a rise and for a start at 1. The number does not move | `--c-motion-quick`, `--c-motion-pop` | `--c-ease-enter`, `--c-ease-pop` | None: the new count shows at once |

Each delay is a multiple of `--c-motion-end-gap` (lesson end) or of `--c-motion-stagger` (top bar). No option adds a motion token.

## Additions to the standard that the choice needs

Bead cdta.74.5 changes the standard after the choice.

For each option:

1. The fixed term for the count of the streak, in [Words](../../docs/design-standard/words.md#fixed-terms).
   - For B and C it is "days in a row", with the form "1 day in a row" for a count of 1.
   - For A it is "in a row" after the days practiced: "5 in a row", "1 in a row".
2. One row in the motion table.
3. The hint of the shared control, the text of the note for a new feature, and the place of "Welcome back.".
4. The rule for the status region at the lesson end.
5. The rule "before the next practice, the streak does not show" as a drawn state.
6. The rule that the drawing beside the count of the streak has the same shape and the same size for each count. A later celebration for a streak length is a different element, with its own design bead.

For one option only:

| Option | Addition |
| --- | --- |
| A | The day chip gets a second fact. Its name has a comma between the 2 facts. On a phone, "practiced" is beside the count of days if the row has room. If not, it goes to its own line, and the chip is then higher than `--c-size-target`. The row of the "Today" card and the days line of the list of gains get the second fact |
| B | One new core icon. The mockups of the standard have 34 icons ([Icons](../../docs/design-standard/components/README.md#icons), rule 6), so this is icon 35. A third chip, a third row of the "Today" card and a fourth line of the list. A rule for 3 chips on a phone: the chips wrap, and "Help" stays at the top |
| C | A new part "streak line": a sign and a text, with no pill. The measures of the sign belong to this part only. Thus they are private properties (`--_name`), not tokens ([Tokens](../../docs/design-standard/tokens.md#names), rule 5). In the top bar, the mark is 0.75 rem wide and the short line is 0.5 rem long. On the "Today" card and at the lesson end, they are 0.875 rem and 0.625 rem. The short line is `--c-shape-line-strong` high. A second line of the top bar on a phone, and a place at the left of the chips on desktop. The forced-colors look of the sign |

Each color pair of the 3 options is in the [pair list](../../docs/design-standard/color/pairs.md#the-list). The text uses pairs 1, 3, 4, 6, 9, 11 and 15. The sign of C uses pairs 29 and 47. No option adds a pair or a color.

## Recommendation

**Option A, "In the day chip".**

1. It obeys the limits of the streak with the least risk. The designer and the `accessibility` agent advised against the streak, because a smaller number can feel like a loss ([Exceptions by the human](../../docs/design-standard/principles.md#exceptions-by-the-human), rule 3). The human decided to have it. A gives the human the streak, and it gives the count the least room to hurt. Before the next practice, one chip gets narrower. With the daily goal Off, nothing else changes.
2. It costs the least room on a phone of 360 px. With the daily goal Off (the default), A and B have a top bar of 60 px, and C has 82 px. With the daily goal on, A has 75 px, C has 82 px and B has 109 px. In a window of 553 px, only A keeps the button of the next-lesson card in the first screen on each usual day. A does this with the daily goal Off and on. On the first day, no option keeps the button there ([Comparison](#comparison)).
3. It is the smallest change to the standard and to the build. It has no new drawing, no new chip, no new line and no new link. One control hides one element. A small change helps, because stage 2 ships in 0.1.0-alpha.3: the human selected "Keep in alpha.3" (notes of bead OtherTongue-cdta.74, 2026-12-25). That release must have no database migration (beads OtherTongue-cdta.74 and OtherTongue-cdta.20), and no option needs one.
4. The motion has a clear place: the last beat of the lesson end, on the text of the streak. But the motion of A does not do all that the human asked for. The human asked for "an animation showing the count go up or reset to 1" (notes of bead OtherTongue-cdta.74.2, 2026-12-25). In A, the new text "5 in a row" grows in, and the old number is never in view. Only B shows the old number and then the new one. [Open point 13](#open-points-for-the-human) asks the human to decide this.
5. The `accessibility` agent gave this order for the first version: A (with the label fix), then B, then C. The changed version has the label fix, and the agent found it correct in review panel run 1. The agent did not give the order again for the changed version, in which C has a different design.

A has 3 costs:

- The recognition is smaller.
- The motion does not show the count go up from the old number.
- On a small phone, the day chip has 3 lines when the daily goal is on.

The second cost goes away if the human selects the first choice of [open point 13](#open-points-for-the-human).

Choose B if the streak must be its own count with its own noun and its own line. B shows the count go up from the old number, with no change to its design. B is the better base for a later celebration of 7, 30 or 90 days. Its cost is the second row of chips on a small phone when the daily goal is on, and one more link.

Choose C if the streak must be plain words on each page, apart from the chips, and not a control. Its cost is 22 px on each main page of a phone, and a page that moves by 22 px before the next practice.

The parts of the options are independent in one way. The chip of A and the own line of B at the lesson end can go together. The human can want A in the top bar and a stronger moment at the lesson end. That is a possible change request for bead cdta.74.4.

## Open points for the human

1. **The words in view.** The mockups say "in a row". B and C show "5 days in a row". A shows "5 in a row" after "12 days practiced". The alternative is "streak" ("5 day streak"), which is the phrase of other products. The `accessibility` agent prefers "days in a row".
2. **A count of 1.** B and C show "1 day in a row". It is the regular form, but it is not natural English. An alternative for a count of 1 only is "Day 1". The `accessibility` agent prefers "1 day in a row". A shows "1 in a row" after the days practiced.
3. **The hint of the shared control.** The proposal does not say that the days in a row start again at 1 after a day with no practice. That sentence is true, but it is a text about the end of a streak. The `accessibility` agent prefers the proposed hint. The agent must review each alternative.
4. **The place of "Welcome back.".** Below the title of the lesson end, not near the counts.
5. **The note for a new feature.** One note for the 2 counts. The text of D5 changes a little.
6. **The motion of B at a rise.** The old number goes out. The human can ask for one motion for each case: only the new number comes up. B then does not show the count go up from the old number ([open point 13](#open-points-for-the-human)).
7. **The end of a short review.** The first practice of a day can be a short review. The proposal: the end of a short review shows the same line and the same motion. The standard names only the lesson end. The spec (bead cdta.74.6) decides.
8. **Before the next practice.** The streak does not show, because rule 3 forbids a zero. The learner can see that a part is not there. No option can prevent this while rule 3 stays.
9. **The sign of C.** The sign is a short line that ends in a round mark. It has no weekday names, no empty places and no check marks. Before the build, a person must check 2 things:
   - The sign does not look like a switch.
   - The sign is not a sign of another product. Decision D22 of the standard asked for a comparison of the design with other products ([answered decisions](../../docs/design-standard/changing-the-standard.md#answered-decisions)). The human closed D22 on 2026-12-23, before this sign existed, so that comparison does not include it.
10. **The small flower of the day chip.** No native speaker has confirmed the marigold. The named exception of the Telugu skin does not name the day chip ([Motifs](../../docs/design-standard/motifs.md#named-exception-the-telugu-skin)). This applies to the day chip of the standard in each option. Bead cdta.76 gets the confirmation.
11. **The chips are links.** In the cdta.1 mockups each chip is a link to Settings. The options keep that. The standard does not say it, so the spec decides. The `accessibility` agent notes that the name of such a link gives a count and not a purpose.
12. **The day chip of A on a phone.** In the first version the word "practiced" was not in view when the streak showed. Now each word is in view. "practiced" is beside the count of days if the row has room, and on its own line if not. The designer measured 2 alternatives at 360 px:
    - **"practiced" is always on its own line.** The chip has the same form in each state with a streak. The top bar is then 75 px high also with the daily goal Off. The button of the next-lesson card ends at 481 px, and on the first day at 680 px (the limit is 674 px).
    - **"12 practiced", then "5 in a row".** The chip always has 2 lines. The word "days" is then not in view, and the name of the chip must lose it also, or differ from the text in view. "12 practiced" beside "14 of 20 answers" can read as 12 answers. With 3 digits and the daily goal on, the chips do not fit in one row, and the top bar is 109 px high.
13. **The count that goes up.** The human asked for a motion on 2026-12-25 (notes of bead OtherTongue-cdta.74.2). The exact words: "I would like an animation showing the count go up or reset to 1 as a little recognition for the learner". For a start at 1, the human decided that only the new count comes in. For a rise, the 3 options differ. B shows the old number and then the new one. In A, the new text grows in. In C, the number does not move, and only the sign moves. Thus A and C do not show the count go up from the old number. The human can decide one of these:
    - **A or C gets the number motion of B at a rise.** The old number goes up and out, and the new number comes up. No frame shows this, so it is a change of the mockup. The `accessibility` agent accepts the old number in B: it shows only at a rise, never after a break, and not with reduced motion. The motion of a rise and the motion of a start at 1 then differ, as in B. C then loses its strength 2.
    - **The motion stays as the mockup shows it.** The recognition is then the new count that comes in. A and C show no old number at any time.

    The proposal of the designer: the option that the human selects gets the number motion of B at a rise. It is what the request says, and it adds no element.

## Accessibility notes

The `accessibility` agent reviewed the options 2 times.

1. **The first version.** The verdict was CHANGES REQUESTED, with no BLOCKER and 2 MAJOR findings. The designer then changed options A and C ([After the review](#after-the-review)).
2. **The changed version** (commit 3199ea91), in review panel run 1 of PR #553. The verdict was PASS. The 2 MAJOR findings are fixed, and the agent found no new problem ([The check in review panel run 1](#the-check-in-review-panel-run-1)).

### Notes of the agent on the first version

In these notes, A is "Second line" and C is "Path of days", as they were in the first version. Commit 094ba755 of this branch has the files of that version.

**Result.** No BLOCKER. The preference of the agent is A (with the label fix), then B, then C. In screens 5 to 8, no text, no name and no old number shows the end of a streak.

**Each option:**

- MINOR: the status region at the lesson end has its text from the start (WCAG 4.1.3). The build puts an empty status line in the page first. It moves the focus to the title. Then it writes the text in a later task, and only if the count changed. A test with NVDA and with TalkBack must confirm this.
- MINOR: each chip is a link to Settings, and its name gives a count, not a purpose (WCAG 2.4.4). B has one more such link. The spec decides if a chip is a link.
- MINOR: this is at 360 px with the daily goal on. The chips go into a column when the window is narrower or the text has more spacing. "Help" stays at the top right, so the focus goes down and then up. In B this occurs also with the usual spacing. Fix: "Help" follows the last chip in view and in the markup, or the chips stay in one row.
- MINOR: screen 3 scrolls sideways by 24 px at about 130% text, and by 13 px at 320 px with text spacing. This is in the 3 options. The streak does not cause it. The build tests it.
- NIT: the name "Daily goal: 14 of 20 answers today" does not start with the words in view.

**A:**

- MAJOR: on a phone the chip showed "12 days", then "5 in a row". But its name was "12 days practiced 5 in a row" (WCAG 2.5.3). After a break, "13 days", then "1 in a row" gave the number 13 no noun.
- MINOR: the name of the chip had no pause between the 2 facts.

**B:**

- MINOR: at a rise, the old number is inside the status region, with `aria-hidden`. The build writes only the final text into the region.
- Each count has its noun. B is the clearest of the 3 options in this point.
- With the daily goal on, the top bar is 109 px high at 360 px, and 157 px at 320 px. The button of the next-lesson card then ends at 515 px and at 589 px.

**C:**

- MAJOR: the row of marks changed its length (7 marks, then no row, then 1 mark). Thus the learner saw across visits a shape that emptied. This is close to rule 4 of the streak.
- MINOR: on desktop the row was before the chips in view, and after "Help" in the markup (WCAG 1.3.2).
- The top bar was 82 px high, and 130 px at 320 px with the daily goal on. On the first day the button of the next-lesson card ended at 711 px. The limit is 674 px.

**Answers to the points of the designer:**

- Rule 4 of the streak is satisfied in screens 5 to 8.
- The order "focus first, then the text" is right.
- The old number in the motion of B is acceptable. It shows only at a rise, never after a break, and not with reduced motion.
- The shift of 22 px in C is no WCAG failure. The condition: the line is in the first paint, and the app never adds it later.
- The empty place of the flower in forced colors needs no change. An outline in `CanvasText` is optional.
- "days in a row" is better than "streak". Keep "1 day in a row". Keep the proposed hint.

**What the agent checked** (Chromium, static mockups):

- axe: no WCAG violation, only notices about landmarks.
- The names and the reading order of the top bars and of the lesson list.
- 360 px and 320 px, a window of 360 by 553 px, and about 130% text with text spacing (screens 1 to 5 and 8).
- The height that the content keeps in a window of 740 px: 61% or more. With text spacing and 130% text, B keeps 46% and C keeps 44%. The bars of B and C then take more than 50% of the height. Thus no bar stays fixed while the page scrolls: each bar scrolls with the page ([Pinned parts](../../docs/design-standard/layout-navigation.md#pinned-parts), rules 1 and 2).
- Forced colors, dark. Reduced motion: 0 animations.
- The contrast of the accent: 4.71 and 4.93 to 1 in light, 7.53 and 6.19 to 1 in dark.

**What the agent did not test:**

- NVDA, TalkBack and VoiceOver;
- braille and voice control;
- Firefox;
- a real phone;
- a full keyboard journey;
- the "Today" card on desktop separately;
- true browser zoom;
- a simulation of color vision.

### After the review

The designer made these changes on 2026-12-26. The `accessibility` agent checked them in review panel run 1 ([The check in review panel run 1](#the-check-in-review-panel-run-1)). [Checks](#checks) gives the checks of the designer.

1. **A, MAJOR (WCAG 2.5.3 and the noun).** On a phone each word of the day chip is now in view: "12 days practiced", then "5 in a row". The text in view is inside the name. If the row has no room, "practiced" goes to its own line, and no word is hidden. [Open point 12](#open-points-for-the-human) has the 2 alternatives.
2. **A, MINOR (the pause).** The name of the chip has a hidden comma between the 2 facts, as the days line of the lesson end has. Chromium computes the name "12 days practiced , 5 in a row", with a space before the comma. The build must give "12 days practiced, 5 in a row".
3. **C, MAJOR (the shape that emptied).** C has no row of marks now. It has one sign of a fixed shape and a fixed size, and the text "5 days in a row". The sign is the same for each count, so its length never changes. On desktop the pill is gone also, because the streak line is not a control. C has a new name, "Own line", and A has the name "In the day chip".
4. **C, MINOR (the order on desktop).** On desktop the streak line is before the chips in the markup and in view. On a phone it is after "Help" in the markup and below the chips in view.
5. **Numbers that changed.** A: with the daily goal on, the top bar is 75 px high at 360 px, and 338 px at 200% text. C: on the first day the button ends at 687 px, because the note for a new feature is shorter. The top bar of C is 355 px high at 200% text.

The designer did not change the other MINOR findings and the NIT. They are for the spec (bead cdta.74.6) and the build:

- the status region;
- the chips as links;
- the place of "Help" when the chips are in a column;
- the sideways scroll of screen 3;
- the name of the goal chip;
- the old number of B in the status region.

### The check in review panel run 1

The `accessibility` agent checked the changed version (commit 3199ea91) in review panel run 1 of PR #553, on 2026-12-26. Its verdict was PASS. The mockups did not change after that check.

- **A, MAJOR: fixed.** The text in view of the day chip is inside the name of the chip.
- **C, MAJOR: fixed.** The sign has one size for the counts 1, 5 and 128.
- **C, MINOR: fixed.** On desktop, the order in the markup is the order in view.
- The agent found no new problem.
- The agent gave its preference (A, then B, then C) for the first version. It did not give it again for the changed version.

The agent did not test these in this run:

- NVDA, TalkBack and VoiceOver;
- Firefox;
- a real phone;
- a keyboard journey;
- axe;
- contrast;
- motion;
- a simulation of color vision.

## For the spec and the build

1. No option needs an inline style. The old number of B is an element in the markup. The ring of the goal uses an SVG attribute.
2. The old number of B is in the markup only during the motion, with `aria-hidden="true"`. It is never in the markup at a start at 1 or after a change by more than 1. The build writes only the final text into the status region.
3. The build must know that the count changed since the last time that the learner saw it. The mockups do not say where that fact is saved. It must not need a new event.
4. The screens need these tests of [Accessibility](../../docs/design-standard/accessibility.md#tests). Each number is the number of the test in that list:
   - reduced motion (2);
   - forced colors (3);
   - sideways scroll (5);
   - axe (6);
   - script word size at 200% text (7);
   - keyboard only (8);
   - NVDA (9), for the status region;
   - the tests for pinned parts, with the daily goal on.

   A new test must check that no element has the old count after a break.
5. The top bar with the day counts is on each main page. The "Today" card is on Learn only.
6. A: the 2 forms of the day chip on a phone come from CSS only. The mockup gives the chip a base width of its narrow form (`min-content`) and lets it grow to its wide form (`max-content`). No script measures the row.
7. C: the streak line is in the first paint of a main page. The app never adds it later, so the page does not jump. The markup has the same order as the view at each width.

## Checks

Run on 2026-12-26 with Playwright and Chromium, on the 3 files of the changed version (44 frames in each file). The 3 files did not change after this run. These are checks of the designer. They are not a review by the `accessibility` agent.

| Check | Result |
| --- | --- |
| The look of the screens. For the changed version the designer looked at pictures of A and C. The pictures show the top bar of each home screen (phone light and dark, desktop light). They also show screen 2 of A on a phone, and screens 3, 4 and 11 of C on a phone. One picture shows screen 1 of C on desktop. The designer did not look at each of the 132 frames. The frames of B did not change | No defect in the pictures that the designer looked at |
| Sideways scroll in a frame, and in the page at a window of 360 px and of 320 px | None |
| A part outside its frame | None |
| A control smaller than 44 by 44 px | None |
| A Telugu word wider than its box, also at 200% text | None |
| 200% text at 360 px: a Telugu word smaller than at 100% text | None. 44 px becomes 88 px, and 30 px becomes 60 px |
| Contrast of each text in each frame, against 4.5 to 1 | No text below the limit. The lowest ratio is 4.93 to 1 (pair 11) |
| A: the name of the day chip in Chromium, on screens 1, 2, 3, 5, 8 and 11. The check used the light phone frame of each screen. It also used the light desktop frame of each screen but screen 11 | The text in view is inside the name in each case. Each name of 2 facts has the comma |
| C: the size of the sign in each frame | One size in each place at 100% text. It is 20 by 12 px in the top bar. It is 24 by 14 px on the "Today" card and at the lesson end. The count does not change it |
| C: the order of the streak line in the markup and in view | The same in each frame. The line is not a control |
| axe, rules of WCAG A and AA, on the 3 files | No violation. axe marks 32 texts for a contrast check by a person. Other rules give 3 notices about landmarks, because one page holds 44 frames |
| The motion plays. It changes only `opacity` and `transform` | Pass |
| The motion ends inside 1.6 s at the lesson end, and inside 1.1 s in the top bar | Pass. See [Comparison](#comparison) |
| C: the motion of a rise (screen 4) and of a start at 1 (screen 6) | The same parts, delays and times |
| Reduced motion (the setting of the system): no animation runs | Pass. The page tool uses the same CSS rule. The designer did not test the tool again for the changed version |
| Forced colors, dark. The designer looked at 3 pictures of a phone frame: screen 2 of A, and screens 2 and 4 of C | The chips, the 3 lines of the day chip of A, the list lines and the sign of C show |
| A word about a loss in a frame | None. See [The acceptance criterion on texts](#the-acceptance-criterion-on-texts) |
| Network requests, `style` attributes | None |

The designer did not test these on the changed version:

- a screen reader;
- Firefox and WebKit;
- a real phone;
- the text spacing of WCAG 1.4.12;
- text between 100% and 200%;
- a keyboard journey;
- widths other than 320, 360, 390, 412 and 1120 px.
