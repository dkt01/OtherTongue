# 11. Motion

The motion language of the app is "bounce and bloom". A part moves in the direction of travel: a place comes from its side of the bar, a step comes from the right, and "Back" comes from the left. A part that the learner must see ends with a small spring.

Core owns each motion token. A language skin and a festival skin cannot change motion ([Layers](layers.md)).

## Rules

1. **Only `opacity` and `transform` change.** No motion changes the layout.
2. **A motion plays one time.** No motion loops without end, and nothing flashes.
3. **A motion takes 1.5 s or less.** The 2 exceptions are the lesson end (1.6 s) and the loading blocks (1.53 s: 3 beats of `--c-motion-load` and 2 delays of `--c-motion-stagger`). The buttons of the lesson end are there from the start, and the text of a loading page is in view all the time, so the learner does not wait for a motion.
4. No sound.
5. **A motion never carries meaning alone.** Each state also has words, an icon or an ARIA state.
6. **A right answer and a wrong answer get the same respect.** Nothing shakes for a wrong answer.
7. Each duration and each easing is a token. A component has no duration and no easing as a number. A delay is a multiple of a token. The one exception is the 500 ms of "What's new" in rule 8. That time is not a motion, so it is not a motion token.
8. A motion does not hold back a control. A control works while a motion plays. The one exception is ["What's new"](components/feedback.md#a-late-press): it ignores a press of a pointer for 500 ms after it opens. The keys work at once. That time is not a motion, and reduced motion does not change it.
9. No spinner turns without end ([Loading block](components/feedback.md#loading-block)).
10. A festival has no motion in version 1 ([Festivals](festivals.md#rules)).

## Motion tokens

| Token | Value | Use |
| --- | --- | --- |
| `--c-motion-press` | 110ms | A pressed control changes size |
| `--c-motion-press-scale` | 0.94 | The size of a pressed control: 6% smaller |
| `--c-motion-quick` | 140ms | A small change of one control: a selection, a check mark |
| `--c-motion-tab` | 260ms | A change of place |
| `--c-motion-open` | 340ms | A page opens or closes: a lesson from the path, the return to the path |
| `--c-motion-leave` | 160ms | The old page fades out |
| `--c-motion-leave-tab` | 0ms | The old place goes away at once |
| `--c-motion-leave-step` | 160ms | The old step goes out |
| `--c-motion-step` | 280ms | A new step or a new word card comes in |
| `--c-motion-result` | 300ms | The result bar comes up |
| `--c-motion-grow` | 450ms | A progress fill moves to its new length |
| `--c-motion-sheet` | 320ms | A sheet opens |
| `--c-motion-leave-sheet` | 200ms | A sheet closes |
| `--c-motion-stagger` | 45ms | The unit of delay between parts of one motion |
| `--c-motion-shift` | 48px | The distance of a step that comes in or goes out |
| `--c-motion-pop` | 420ms | A mark grows in with a spring |
| `--c-motion-end` | 560ms | One part of the lesson-end drawing opens |
| `--c-motion-end-gap` | 45ms | The unit of delay between parts of the lesson-end drawing |
| `--c-motion-load` | 480ms | One beat of a loading block |
| `--c-motion-fade` | 120ms | The one fade of reduced motion |

| Token | Value | Use |
| --- | --- | --- |
| `--c-ease-enter` | `cubic-bezier(.2, .8, .2, 1)` | A part comes in or changes size |
| `--c-ease-exit` | `cubic-bezier(.4, 0, 1, 1)` | A part goes out |
| `--c-ease-pop` | `cubic-bezier(.34, 1.56, .64, 1)` | The small spring: a part that the learner must see |
| `--c-ease-fade` | `linear` | A change of opacity only |
| `--c-ease-both` | `cubic-bezier(.42, 0, .58, 1)` | The beat of a loading block |

The mockups have these tokens with the names `--mo-*` and `--ease-*`. The values are the same. From stage 0, the motion tokens are in the token file of core (`apps/web/src/tokens/core.css`), not in `apps/web/src/app.css`. The token data (`packages/design-tokens/tokens/tokens.json`) is the source of their values.

### Keyframes

The style sheet has 5 keyframe sets. A motion gives its start or end state with private properties.

| Name | What it does |
| --- | --- |
| `from` | From a start state (`opacity`, `transform`) to the state of the element |
| `to` | From the state of the element to an end state |
| `pulse` | To a middle state at 50%, and back |
| `fade` | From `opacity: 0` |
| `breathe` | To `opacity: .45` at 50%, and back |

## Named motions

"Fade" in the last column is the fade of `--c-motion-fade`. "None" means that the end state shows at once.

| No. | Moment | What moves | Time | Easing | With reduced motion |
| --- | --- | --- | --- | --- | --- |
| 1 | Change of place | The new page comes in 24 px from the side of its place in the bar, with a fade. The mark of the current place grows from 88% | `--c-motion-tab` | `--c-ease-enter`, `--c-ease-pop` | Fade |
| 2 | Open a lesson from the path | The path fades out in `--c-motion-leave`. The lesson grows from 92% with a spring | `--c-motion-open` | `--c-ease-pop` | Fade |
| 3 | Change of lesson step | The old step moves `--c-motion-shift` to the left and fades out in `--c-motion-leave-step`. The new step comes in from the right. After "Back" the directions are the reverse. On a word step, the word grows from 90% | `--c-motion-step` | `--c-ease-exit`, `--c-ease-enter`, `--c-ease-pop` | Fade |
| 4 | From word to word in a "new words" step | Only the word card changes: it comes in from the right, or from the left after "Back". The action bar does not move | `--c-motion-step` | `--c-ease-enter`, `--c-ease-pop` | Fade |
| 5 | Choose an answer | The choice gets its edge at once. It gets 3% larger and comes back | `--c-motion-quick` | `--c-ease-pop` | None |
| 6 | Pressed control | A button, a switch or a key gets 6% smaller. A tile gets 3% smaller | `--c-motion-press` | `--c-ease-enter` | None |
| 7 | Result "Right" | The result bar comes up from the bottom edge. The check mark grows from 30% with a spring. The small flower turns in. The right choice gets 3% larger one time | `--c-motion-result` for the bar. 0.8 s for all | `--c-ease-enter`, `--c-ease-pop` | None |
| 8 | Result "Not quite" | The result bar comes up in the same way. The cross fades in. Nothing shakes and nothing springs | `--c-motion-result` | `--c-ease-enter`, `--c-ease-fade` | None |
| 9 | Growth of a progress mark | The fill of the bar moves to its new length, with a transform | `--c-motion-grow` | `--c-ease-enter` | None |
| 10 | Lesson end | The drawing opens from its center: its rings grow and turn, one after the other, with `--c-motion-end-gap` between them. Then the 14 small pieces move out to their places. Then the lines of the list of gains rise 12 px | 1.6 s for all | `--c-ease-pop`, `--c-ease-enter` | None: the open drawing and the pieces show |
| 11 | A sheet opens and closes | Phone: the sheet moves up from the bottom edge. Desktop: the panel moves in from the right. The scrim fades in. To close is the reverse. The motion is the same for a sheet that opens by itself ("What's new") | `--c-motion-sheet` to open, `--c-motion-leave-sheet` to close | `--c-ease-enter`, `--c-ease-exit`, `--c-ease-fade` | Fade to open. None to close |
| 12 | A helper switch | The check mark of the switch grows from 50% with a spring. The helper lines show or hide at once | `--c-motion-quick` | `--c-ease-pop` | None |
| 13 | Loading | 3 blocks fade to 45% and back, 3 times. Each block starts `--c-motion-stagger` after the block before it. Then they rest | 1.53 s for all | `--c-ease-both` | None |
| 14 | Return to the path with new progress | The path comes in from 104%. Then the tile gets its "done" mark, the bar of the unit grows, and the tile of the next lesson gets 4% larger one time | `--c-motion-open`, then 1.1 s for the marks | `--c-ease-enter`, `--c-ease-pop` | Fade, and the marks show at once |
| 15 | The count of the streak changes | **A rise by 1 in the same streak:** the old number is in view from the first paint. It moves up by the height of its line and fades out. Then the new number comes up from below by the same distance, with a fade. **A start at 1, and a change by more than 1:** only the new number comes up, with a fade, and the words "in a row" fade in with it. Nothing goes out. **In each case:** the new number is not in view before it comes up (rule 16). The box of the number cuts what is outside it. The words "in a row" do not move. In the day chip and in the day line at an end, the small flower turns half a turn (rule 15) | `--c-motion-leave-step` for the old number. `--c-motion-step` for the new number and for the words that fade in. `--c-motion-pop` for the flower | `--c-ease-exit`, `--c-ease-enter` | None: the new count shows at once. No old number is in the markup |
| 16 | The dictionary word list comes in after the load | The loading blocks go away at once. The first 8 parts of the list that are in the window rise 12 px with a fade, one after the other, with `--c-motion-stagger` between them. In the mockups these parts are the heading of the first letter and the first 7 rows. Each other part is there at once | `--c-motion-step` for one part. 595 ms for all | `--c-ease-enter` | None: the list shows at once |

Notes:

- The page view that shows the note "New: days practiced" has 2 more parts in stage 2: the day chip grows in, and the note rises. Stage 1 does not have these parts ([Motivation](patterns/motivation.md#stage-2)).
  - The 2 parts play in each page view that shows the note. That page view can start in 3 ways: with motion 14 after a lesson, with motion 1 after a change of place, and with a start of the app after an update ([spec](../specs/practice-days.md), section 10, rows 44, 46 and 47). The times below start when the page view starts.
  - The day chip grows in from 40% as one part, in `--c-motion-pop` with `--c-ease-pop`, 5 units of `--c-motion-stagger` after the start.
  - The small flower of the chip turns half a turn, in `--c-motion-end` with `--c-ease-enter`, 7 units after the start.
  - The note rises 8 px with a fade, in `--c-motion-step` with `--c-ease-enter`, 17 units of `--c-motion-stagger` after the start.
  - In row 46, the Dictionary shows the chip first, with motion 15 and with no note. On Learn the chip then grows in one more time, with the note. This motion shows the learner the part that the note is about.
  - With reduced motion, the chip and the note show at once.
- Motion 15 has its rules in [The count of the streak](#the-count-of-the-streak).
- Motion 16 has its rules in [The entrance of the dictionary word list](#the-entrance-of-the-dictionary-word-list).
- The 2 drawn Easter eggs use `pulse` with `--c-motion-pop` and `--c-ease-pop`. The flower gets 12% larger and turns 22.5 degrees. Each letter block jumps 0.22 em, one after the other ([Easter eggs](patterns/easter-eggs.md)).
- The step change needs the old step and the new step in the page at the same time for `--c-motion-leave-step`. The old step takes no pointer input, and its action bar is hidden.
- A change of page must know its direction: to a place, into a lesson, out of a lesson, forward or back.

A new named motion is a change of the standard. It gives the 6 columns of the table, and it uses the tokens of this chapter.

### The count of the streak

Motion 15 is the "little recognition for the learner" that the human asked for ([The streak](patterns/motivation.md#the-streak)). The human decided its 2 forms:

- At a rise, the old number goes up and out, and then the new number comes in: "Yes, old then new" (2026-12-26).
- After a missed day, only the new count, 1, comes in: "Yes, only 1 comes in (Recommended)" (2026-12-25).

The measures of the motion are a decision of the designer ([R14](changing-the-standard.md#open-decisions)): the distance, the box that cuts the number, the times, the turn of the flower, and the state of the first paint.

**The 3 cases.** The [spec](../specs/practice-days.md) decides the case (section 5). It compares the streak that the place showed last with the streak of now.

| Case | When | What the learner sees |
| --- | --- | --- |
| A rise | The same streak, and its count is 1 more than the count that the place showed last | The old number, for example 4, is in view first. It goes up and out. Then the new number, 5, comes up. The words "in a row" are in view all the time |
| A start at 1 | The count is 1, and the place did not show this streak before. This is the first practice of a new learner, and the first practice after a missed day | The number 1 comes up, and the words "in a row" fade in with it. No other number is in view |
| A change by more than 1 | Each other change. Examples: a change of time zone, a sync that adds days, the first page view after a sign-in | The new number comes up, and the words "in a row" fade in with it. No other number is in view |

Rules:

1. **The old number shows only at a rise.** It is then the new count minus 1, in the same streak. Thus no place shows an old number after a missed day, and no place shows the count of a streak that ended ([The streak](patterns/motivation.md#the-streak), rule 4).
2. **A start at 1 gets the same respect as a rise.** The new number has the same motion, the same time and the same easing in the 3 cases. The small flower of the day chip and of the day line turns in the 3 cases. There are 2 differences. A rise has an old number. In the other 2 cases, the words "in a row" fade in with the number (rule 16).
3. The old number is in the markup only from the first paint to the end of the motion. It has `aria-hidden="true"`, and it is never in a live region and never in an accessible name. With reduced motion it is never in the markup. The text for a screen reader has the new count from the first paint, in each case.
4. The number is one part: each digit of a number moves with the others.
5. **The box of the number takes its size from its text.** Its height is one line of that text, and its width is the width of the wider of the 2 numbers. No size of the box is a fixed number of px. Thus the box grows with the text size and with the text spacing of the learner. The box cuts what is outside it (`overflow: clip`), so a number that moves is never on top of another text. The box does not change the layout: the line has the same height before, during and after the motion.
   - The number of the streak has tabular digits (`font-variant-numeric: tabular-nums`) in each place, with and without the motion. Thus each digit has the same width, and the words "in a row" do not move when a digit changes.
6. At a rise, the new number starts 2 units of delay after the old number. The unit is `--c-motion-end-gap` at an end, and `--c-motion-stagger` in the other 2 places. The small flower of the day chip, or of the day line at an end, starts with the first number that moves.
7. **The motion plays one time in each of its 3 places**, after the count changes:
   - At an end, at the first lesson end or review end after the change. A later end on the same day shows the count with no motion.
   - In the top bar and on the "Today" card, in the next page view of a main page. A later page load shows the count with no motion.
8. A count that changes while its page is in view shows at once, with no motion. Examples are a sync and a change of a setting. That count has no motion later.
9. **At an end, the motion is the last part of motion 10.** It starts 24 units of `--c-motion-end-gap` after the start, when the lines of the list are in their places. It ends 1.5 s or less after the start, inside the 1.6 s of the lesson end. The buttons of the end are there from the start, and they work while the motion plays (rules 3 and 8 of [Rules](#rules)).
10. **In the top bar and on the "Today" card,** the motion starts 5 units of `--c-motion-stagger` after the start of the page view. It ends 0.65 s or less after that start.
11. On the "Today" card only the number moves. The flower of the card does not turn.
12. In the page view that shows the note "New: days practiced", the day chip comes in as one part. The first note below the table of [Named motions](#named-motions) gives this motion. Motion 15 then does not play in the top bar.
13. With reduced motion the new count shows at once, and the app keeps it as shown. The motion does not play later for that count.
14. The motion carries no meaning alone: the count is in words in view, and the [status region of an end](components/learning.md#the-status-region-of-an-end) says it to a screen reader.
15. **At an end, the small flower of the day line turns half a turn.** It has the motion of the small flower of the day chip: the same time, the same easing and the same start (rule 6). The flower is in view from the first render of the end. The human decided that the flower ships in that line ([D25](changing-the-standard.md#answered-decisions)).
16. **The first paint shows the state from which the motion starts.** At an end, the first paint is the first render of the end. A place keeps that state until its motion starts (rules 9 and 10 give the time).
    - At a rise, the old number is in the box, and the words "in a row" follow it. The new number is not in view.
    - At a start at 1 and at a change by more than 1, the streak is not in view. The place of the streak shows no number, no words "in a row" and no middle dot before them. That place is kept, so no part moves when the streak comes in. The words and the dot then fade in while the number comes up. They do not move.
    - The kept place does not conflict with rules 1 and 3 of [States of the day counts](components/learning.md#states-of-the-day-counts). Those rules permit no empty place, and they are about a streak that the page view does not show at all. Here the streak exists, and it comes into view (rule 7 of the states).
    - Thus the new number is never in view before the old number, and the words "in a row" are never in view with no number.
    - With reduced motion, the first paint shows the new count with its words.

**No mockup shows the number motion in option A.** The frames of `option-a.html` play an earlier motion: the text of the streak grows in, and no old number shows. Screen 4 of `option-b.html` plays the number motion of option B, which has a distance of 12 px and no box that cuts ([design/OtherTongue-cdta.74.3](../../design/OtherTongue-cdta.74.3/README.md)). In option A the streak is below or beside another text, so a number that moves 12 px with no cut can be on top of that text. Thus the standard gives the box of rule 5.

### The entrance of the dictionary word list

Motion 16 is the entrance of the [dictionary word list](components/content.md#dictionary-word-list). The human asked for it on 2026-12-24: "Make sure the page loads in an aesthetically pleasing manner". It is the motion of option A of bead OtherTongue-cdta.73.1, which the human selected on 2026-12-25. Screen 2 of `option-a.html` plays it ([design/OtherTongue-cdta.73.1](../../design/OtherTongue-cdta.73.1/README.md)). In the mockups the motion has the number 15. That number now belongs to the count of the streak.

The rise of 12 px is the rise of the lines of the list of gains in motion 10. The motion has no spring.

Rules:

1. **A part is a letter heading or a row.** The parts that rise are the first 8 parts of the list that are in the window, in the order of the page. Part 1 starts at once. Each next part starts one unit of `--c-motion-stagger` after the part before it. Thus the last part starts after 7 units, and the motion ends after 595 ms. A list with fewer than 8 parts in the window moves each of them. A part that is below the window does not move, because nobody sees it.
2. The mockups show a list whose first letter has 7 rows or more. There the 8 parts are the heading of the first letter and its first 7 rows. In a list whose first letter has fewer rows, the heading of the next letter is one of the 8 parts ([R23](changing-the-standard.md#open-decisions)).
3. Each other part of the list is there at once. It does not wait for the 8 parts.
4. **The motion plays one time,** after the first load of a visit. It does not play after "Back" from a word, after a change of the check box, after a search or after an emptied field. The [dictionary spec](../specs/dictionary.md) owns this rule (its section 16.4, rule 9).
5. The loading blocks go away at once. They do not fade out. The first row has the place and the height of the first block ([States of the word list](components/content.md#states-of-the-word-list), rule 2). Thus the page does not jump, and only `opacity` and `transform` change (rule 1 of [Rules](#rules)).
6. A row takes a press and the focus while it moves, and so does a heading button (rule 8 of [Rules](#rules)). The focus on arrival does not wait for the motion ([Motion and focus](#motion-and-focus)).
7. If the words are ready when the page opens, no loading block shows. The motion then plays from the first paint of the list.
8. A jump to a letter, the return to a place in the list, and a new row have no motion. The list does not scroll with a motion (`scroll-behavior: auto`).
9. With reduced motion, the list shows at once in its end state, and the loading blocks do not fade. The app does not play the motion later.
10. The motion carries no meaning. The status line says the count and the order of the list in words.

## Reduced motion

When the device asks for reduced motion (`prefers-reduced-motion: reduce`), nothing moves.

1. Each animation and each transition is off.
2. A new page, a new step, a new word card and a sheet that opens get one fade of `--c-motion-fade` with `--c-ease-fade`. Each other change shows at once, in its end state.
3. A pressed control does not change size ([States](components/README.md#states-of-a-control)).
4. The lesson-end drawing shows open, with its pieces in their places.
5. The fade is the proposal of the mockups. The `accessibility` agent accepted it in its review of the mockups ([README of the mockups](../../design/OtherTongue-cdta.1/README.md#open-questions-for-the-human), question 8). **Open: the human decides ([D6](changing-the-standard.md#open-decisions))** (the fade, or no motion at all).
6. A switch "Reduce motion" in the settings of the app is **not in this version**. The app obeys the device. **Open: [D7](changing-the-standard.md#open-decisions).**

The required test is in [Accessibility](accessibility.md#tests).

## Motion and focus

1. After a change of page or step, the focus moves to the title of the new page or step. The motion does not delay the focus.
2. When a result shows, the focus moves to the heading of the result.
3. The element that has the focus is fully in view after the motion, also at 200% text.
