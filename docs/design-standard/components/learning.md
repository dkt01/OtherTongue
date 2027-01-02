# 7. Components: learning

These components show the path, a word and the progress of the learner. The words that they show come from the content pack. The standard does not own that text.

## Word tile

A tile is one lesson on the path. It shows the first new word of the lesson. It is one link (`a`) in a list item.

| Part | Value |
| --- | --- |
| Box | Fill `--s-color-card`. Edge of `--c-shape-line` in `--s-color-line`. `--c-shape-radius-card`. No shadow |
| Padding | `--c-space-2` at the top, `--c-space-3` at the sides and the bottom. The side padding does not grow with the text ([Large text and 200%](../type.md#large-text-and-200)) |
| Line 1 | The word, with its `lang`. Size: [the fit rule](../type.md#the-fit-rule) with the top size `--c-script-size-list`. Weight 600 |
| Line 2 | Romanization (`--c-type-weight-meta`), then " · " and the meaning in `--s-color-text-muted`. `--c-type-size-small`, `--c-type-leading-dense`. Each is a helper |
| Line 3 | The number and the title of the lesson. `--c-type-size-body`, `--c-type-weight-control`, `--c-type-leading-heading` |
| Line 4 | Facts, in `--c-type-size-meta` and `--s-color-text-muted`: the strand with its icon ("Script", "Speech"), then the state in words |

| State | Look | Words |
| --- | --- | --- |
| Open | As above | "Not started", or no state word |
| Started | As "Open" | "Started, not finished" (rule 10) |
| Done | Fill `--s-color-accent-soft`. Edge `--s-color-accent`. A round mark of `--c-size-mark` at the upper right: fill `--s-color-accent`, the check mark in `--s-color-on-accent`, an edge of `--c-shape-line` in `--s-color-bg` | "Done" |
| Next | Edge of `--c-shape-line-strong` in `--s-color-accent`, and a ring of 5 px in `--s-color-accent-soft` around it | The tag "Next" |
| Draft | The same box | The tag "Draft" ([ADR-0012](../../adr/0012-alpha-mode-draft-lessons-and-draft-audio.md)). The mockups do not draw this tag on a tile. The app shows it today, and the build keeps it |

Rules:

1. **Each lesson is open.** A tile is never locked, and no tile has a lock icon.
2. The round mark is a decoration (`aria-hidden`). The word "Done" in line 4 carries the state.
3. "Next" is the first lesson that the learner never completed. A lesson reset does not move it.
4. With the romanization helper off, line 2 has only the meaning. With the 2 helpers off, line 2 is not there.
5. The link has one name: the word, its helpers that are on, the lesson title and the state.
6. A tile has no fixed height. It has the height of its own content, in a path of 1 column and in a path of 2 columns. In 2 columns, a tile does not fill the rows of the layout. Thus a tile can be shorter than the tile before it. Rule 6 of the [path](#path) gives the end of the line for such a tile.
7. A pressed tile gets 3% smaller ([States](README.md#states-of-a-control)).
8. With forced colors, the "next" tile has an edge of `Highlight`.
9. The ring of 5 px of the "next" tile and the pressed size of 97% are measures of this component only. They are private properties, not tokens ([Rules for each component](README.md#rules-for-each-component), rule 1).
10. **The state "Started".** A lesson that is not done has this state after the learner started it, until the learner completes it or resets it. The tile has the look of "Open". The state in words is "Started, not finished" ([Fixed terms](../words.md#fixed-terms)). These words are plain text in line 4, with no tag and no icon. The human decided the text on 2026-12-23: "Keep "Started, not finished"". The text of that choice: "Same text as the app today; bead 3dtg adds it to the standard." The bead of that text is OtherTongue-3dtg. The human decided only the text. No other part of this rule is a decision of the human ([R30](../changing-the-standard.md#open-decisions)). The designer reads the words as a fact of the path, as "Not started" is. In this reading, the words are not a motivation element ([The "no pressure" rule](../principles.md#the-no-pressure-rule)). They are also not a message about what the learner did not do (rule 8 of the [voice](../words.md#voice)). If the started lesson is also the next lesson, its tile has the state "Next", and it does not show these words. A done lesson that the learner starts again stays "Done". The mockups draw no started tile.

## Path

The path is the list of the tiles of one unit: an `ol` below the unit header.

| Columns | Layout | Line between tiles |
| --- | --- | --- |
| 1 | The tiles are below each other, with `--c-space-5` between them | A straight line at the left, 2.25 rem from the edge of the tile |
| 2 | Column gap `--c-space-4`. Tile 1 is left, tile 2 is right and starts below the middle of tile 1 (rule 7), tile 3 is left, and so on | A line goes down from the middle of a tile, turns with a radius of 1 rem, and ends at the middle of the side of the next tile (rule 6) |

1. The line is `--c-shape-line-strong` wide. After a done tile it is solid, in `--s-color-accent`. After each other tile it is dashed, in `--s-color-line`. The last tile has no line.
2. The line is a decoration. The order of the list carries the order of the lessons.
3. The count of columns comes from `--s-layout-path-columns` and from the box width ([Home on a phone](../layout-navigation.md#home-on-a-phone)).
4. The DOM order is the lesson order. The visual order left, right, left is the same order.
5. In a right-to-left language the path mirrors.
6. **In 2 columns, the line ends at the middle of the side of the next tile.** A tile has the height of its own content ([Word tile](#word-tile), rule 6). Thus the end of the line follows the next tile, and not a row of the layout. The line ends at a tile also when the next tile is shorter than the tile before it. Example: a tile with a phrase, then a tile with no word. Each tile is on top of the line. A tile can end below the middle of the next tile. The first of these 2 tiles then hides the turn. The line then goes straight from the side of the first tile to the side of the next tile. The mockups differ ([R30](../changing-the-standard.md#open-decisions)).
7. In 2 columns, each tile starts below the middle of the tile before it, also when the 2 tiles have different heights. Thus the tile below a tile starts below the turn of the line that comes from that tile. The tile below is never on top of that turn. Only the tile from which the line comes can hide the turn (rule 6).

## Unit header

A unit header opens and closes the path of its unit. It is a `button` with `aria-expanded` in a heading (`h2`).

| Part | Value |
| --- | --- |
| Box | No edge. `--c-shape-radius-card`. Smallest height `--c-size-choice` open, 3.25 rem closed. Padding `--c-space-2` and `--c-space-4` |
| Fill | One of 3 soft fills, in the order of the units: `--s-color-accent-soft`, `--s-color-second-soft`, `--s-color-deco-soft` |
| Line 1 | "Unit 3" as a kicker in `--s-color-text-muted` |
| Line 2 | The title of the unit. `--c-type-size-lead`, `--c-type-weight-control` |
| Line 3 | "3 of 6 done", in `--c-type-size-meta`, `--c-type-weight-strong`, `--s-color-text-muted`. For a new learner: "4 lessons" (rule 5) |
| Progress | A [progress bar](#progress-bar) of `--c-size-bar-thin`, with the track of each progress bar: `--s-color-track`. Only in an open unit, and not for a new learner (rule 5) |
| End | The [unit stamp](#unit-stamp), if the unit has one. Then the chevron |

1. A closed unit has its 3 lines in one row that wraps.
2. The unit of the next lesson is open when the page loads. Each other unit is closed.
3. The fill is not a state. A unit has the same fill before and after it is done.
4. With forced colors the header has an edge of `CanvasText`.
5. **For a new learner, line 3 is the count of the lessons.** The line is "4 lessons", or "1 lesson" for a path of one lesson. The number is the count of the lessons in the path of the unit. The header has no progress bar, also in an open unit. Thus the header shows no zero and no empty bar ([The first run](../patterns/README.md#the-first-run), rule 6). Rule 9 of "The first run" says who is a new learner. After the learner starts a lesson, each header has the line "n of m done", and an open unit has its bar. The line can then have a zero: "0 of 4 done". That line is a fact of the path, and not a motivation element ([The "no pressure" rule](../principles.md#the-no-pressure-rule)). Screen 2n of the mockups draws "4 lessons" and no bar.

## Unit stamp

A stamp shows that the learner completed each lesson of a unit one time or more.

1. A circle of `--c-size-target`, with a dashed edge of `--c-shape-line` in `--s-color-text`, turned 10 degrees to the left. The check icon is in it. In a closed unit the circle is 2.25 rem.
2. Its text for a screen reader is "Unit complete".
3. A lesson reset does not remove a stamp. It lowers the line "n of m done" of the unit.
4. A stamp is not a control. The Easter egg "The stamp has a date" would make it one ([Easter eggs](../patterns/easter-eggs.md)).

## Next-lesson card

The card is the first item of Learn and of Script. It names the next lesson and opens it.

| Part | Value |
| --- | --- |
| Box | Fill `--s-color-accent`. Text `--s-color-on-accent`. `--c-shape-radius-card`. `--c-elev-card`. Padding `--c-space-4`, and `--c-space-5` at the bottom. The side padding does not grow with the text ([Large text and 200%](../type.md#large-text-and-200)) |
| Script place | Fill `--s-color-second`. Text `--s-color-bg` |
| Kicker | "Next lesson · Unit 3 · Lesson 8 · Speech". With 2 languages or more it starts with the name of the language. Letter spacing 0.02 em, in the text color of the card |
| Word | The first new word of the lesson. `--c-script-size-card`, weight 600 |
| Helpers | Romanization (`--c-type-size-lead`, `--c-type-weight-control`), then " · " and the meaning (`--c-type-weight-meta`) |
| Title | The lesson title, an `h2`. `--c-type-size-strong`, `--c-type-weight-control` |
| Draft | The [draft banner](feedback.md#draft-banner), if the lesson is a draft |
| Action | The button "Open next lesson" ([Button](actions.md#button), variant "On the next-lesson card", large) |
| Drawing | The letter of the skin, 11 rem high, at the lower right, in part outside the card. Color `--s-color-accent-faint` or `--s-color-second-faint`. On a festival day: the card drawing of the festival |

1. The drawing is behind the text. It is [the declared case](../color/pairs.md#the-declared-case). It is `aria-hidden` and it takes no pointer input.
2. The card is not one large link. The button is the one control.
3. For a new learner, the kicker is "Start here" and the button is "Open lesson 1". In the Script place, the kicker starts with "Next script lesson" and the button is "Open script lesson".
4. When each lesson is done, the card says so and offers a review. Not drawn: a later design bead gives the text.
5. A long word uses the size rule of the card: 13% of the card width.
6. With forced colors the card has `Canvas`, `CanvasText` and an edge, and the drawing is hidden.

## Due card

The card shows the count of the items that are due and starts a short review.

| Part | Value |
| --- | --- |
| Box | [Card](content.md#card), with an edge of `--c-shape-line` in `--s-color-line-soft`. Padding `--c-space-3` and `--c-space-4` |
| Count | The review icon in `--s-color-accent-text`, then "12 items due". `--c-type-size-strong`, `--c-type-weight-title` |
| Action | A second button: "Review 10 items now" |
| Text | Below, in `--c-type-size-small` and `--s-color-text-muted`: "A short review has 10 of them and starts at once. Your next lesson also takes up to 10." |

1. A new learner, who has no item in review, sees no due card. In the side column of the desktop layout, the card "Good to know" is in its place ([Home on desktop](../layout-navigation.md#home-on-desktop), rules 3 and 6).
2. **With 0 items due, the page has no due card.** This applies also to a learner who has items in review. The mockups of option B draw no due card for 0 items due. The page has the card when 1 item or more is due. The text "No items are due for review." is not a text of this card. The app shows that text only in the progress part of the page "You". That page is not in this version ([Not in this version](../layout-navigation.md#not-in-this-version)).
3. The count is never a debt: no color of "wrong" or "draft", and no word such as "overdue".
4. The count is a fact, not a goal ([Motivation](../patterns/motivation.md)).

## Word card

A word card teaches one word.

| Part | Small card | Large card: the one word of a step |
| --- | --- | --- |
| Box | Fill `--s-color-card`, edge `--c-shape-line-thin` in `--s-color-line-soft`, `--c-shape-radius-card`, padding `--c-space-4`. The side padding does not grow with the text ([Large text and 200%](../type.md#large-text-and-200)) | The same with an edge of `--c-shape-line`, `--c-elev-card`, padding `--c-space-5` and `--c-space-4`. The side padding does not grow with the text. The content is in the middle |
| Word | `--c-script-size-grid` | `--c-script-size-hero`, with [the fit rule](../type.md#the-fit-rule) |
| Romanization | `--c-type-size-strong`, `--c-type-weight-strong` | `--c-type-size-step`, `--c-type-weight-title` |
| Meaning | `--c-type-size-lead`, `--s-color-text-muted` | `--c-type-size-section`, `--s-color-text-muted` |
| Sound | [Audio button](actions.md#audio-button) | The large audio button |

1. The word is text with its `lang`. It is never a button.
2. The order is word, romanization, meaning, sound. Each helper line can be hidden.
3. In a "new words" step, the player shows one word on each screen. [Step dots](#step-dots) show the place: "Word 2 of 3".
4. "Next word" and "Back" change the word. A polite status line says the new word: "Word 2 of 3: అవును, avunu, yes". The romanization and the meaning are in the line only when the new card shows them. The meaning of a letter is the name of the letter, and the card shows that name also while "English" is off. While the setting "Quiz letters as names" is on, the line also has the letter names of the word, directly after the word. While the bars are pinned, the focus stays on the button. While the bars are not pinned, the focus moves to the new word. The word is then still text: the Tab key does not stop on it. Rule 6 of the [focus rules](../accessibility.md#focus) has the 2 cases.

## Word list

A list of words with their helpers: the words of a lesson start, of a done lesson and of a note.

1. Each row has the word (`--s-script-size-min` or `--c-script-size-list`), then the romanization in `--c-type-weight-strong`, then the meaning in `--s-color-text-muted`.
2. A rule of `--c-shape-line-thin` in `--s-color-line-soft` is between the rows.
3. A row wraps: the helpers go below the word on a narrow screen.
4. A preview of words (lesson start) is a row of small boxes: fill `--s-color-accent-soft`, edge `--c-shape-line` in `--s-color-accent`, `--c-shape-radius-small`.

## Letter grid

The grid shows the letters of a script with the state of each.

1. A grid with columns of 6.25 rem or more. Gap `--c-space-2`.
2. Each cell has the letter (`--c-script-size-grid`), its name ("the letter aa"), its romanization and a state line.
3. A letter that has a review state: fill `--s-color-accent-soft`, edge `--s-color-accent`, and the state line "In review" with the check icon. Each other letter: fill `--s-color-card`, edge `--s-color-line`, and the state line "Not yet in review" in `--s-color-text-muted`.
4. On a phone the grid is below the path. On desktop it is the side column ([Telugu skin](../skins/telugu.md#script-page)).

## Progress bar

| Part | Value |
| --- | --- |
| Track | `--s-color-track`. A pill. Height `--c-size-bar`, `--c-size-bar-thin` or `--c-size-bar-strong` |
| Fill | `--s-color-accent`. A pill |
| Name | The bar has a text for a screen reader: "Lesson progress: step 5 of 9 reached". Words in view say the same: "Step 5 of 9" |

1. The bar shows a count that the page also has in words. It is never the one sign.
2. The fill grows with a transform, not with a change of width ([Motion](../motion.md#named-motions)).
3. A short review has 10 segments in place of one fill. A segment that is done is `--s-color-accent`.
4. With forced colors the track has an edge of `CanvasText` and the fill is `Highlight`.

## Step dots

Dots show the place in a short row: the words of a "new words" step.

1. A dot is `--c-size-bar` wide and high, in `--s-color-track`. A dot that is done is `--s-color-accent`. The current dot is a pill of 1.5 rem in `--s-color-accent`.
2. The words "Word 2 of 3" are beside the dots.
3. With forced colors, the current dot has an outline in addition.

## Lesson-end drawing

The drawing of the language skin (`s-motif-end`), at the top of the lesson end. Its largest width is `--c-layout-width-columns`. The rules are in [Motifs](../motifs.md#the-lesson-end-drawing). The motion is in [Motion](../motion.md#named-motions).

## List of gains

The lesson end and the review end list what the learner did.

1. Each line is a box: fill `--s-color-card`, edge `--c-shape-line` in `--s-color-line-soft`, `--c-shape-radius-small`, padding `--c-space-2` and `--c-space-3`.
2. A line has an icon of `--c-icon-size-large` in `--s-color-accent-text`, and a text with its number in `--c-type-weight-title`: "**3** new words are now in review". The one exception is the icon of the day line of stage 2 ([Lines at an end](#lines-at-an-end), rule 7).
3. A line with a count of 0 does not show.
4. Each number is a count of events ([Motivation](../patterns/motivation.md#rules)). No line has a score, a percent or a time.
5. **The first line of the list at a lesson end is the review line:** "**3** new words are now in review". Its number is the count of the items that this run put into review. Its noun is the kind of those items: "words", "letters", "phrases" or "items". [Words](../words.md#texts-of-the-review-line-and-the-table-of-words) has each text, also for a count of 1, and the rule for the kind. A review end has no review line, because each item of a short review was in review before.

## Day count and daily goal

**Stage 2.** Stage 1 does not have these parts. The human decided them:

- The app gets the days practiced and the daily goal: "Both" ([D2](../changing-the-standard.md#answered-decisions)).
- The app also shows a streak, which is a count of days in a row: "Add a streak" ([D3](../changing-the-standard.md#answered-decisions)).
- The design of the streak is option A, "In the day chip", of bead OtherTongue-cdta.74.3 ([L8](../changing-the-standard.md#answered-decisions)). The mockups are in [design/OtherTongue-cdta.74.3](../../../design/OtherTongue-cdta.74.3/README.md).

**The streak is the second fact of the day count.** It has no chip, no line, no icon and no drawing of its own. "Streak" is the word of the documents. The app shows the words "in a row" ([Words](../words.md#fixed-terms)).

| Part | Where | What it shows |
| --- | --- | --- |
| [Day chip](#day-chip) | The top bar | The days practiced, then the streak |
| [Goal chip](#goal-chip) | The top bar, after the day chip | The answers of today and the goal |
| ["Today" card](#today-card) | Learn on desktop, in the side column | The 2 counts as 2 rows |
| [Lines at an end](#lines-at-an-end) | The list of gains of a lesson end and of the end of a short review | The goal that the learner reached. The days practiced, then the streak |
| ["Welcome back."](#welcome-back) | A lesson end | One text |

Other chapters own these rules:

- The data, the 2 controls and the rules for missed days: [Motivation](../patterns/motivation.md#stage-2).
- Each exact text, also for a count of 1: [Texts of the day counts and the daily goal](../words.md#texts-of-the-day-counts-and-the-daily-goal).
- The motion of the count of the streak: motion 15 of [Motion](../motion.md#the-count-of-the-streak).
- When the app reads a count, where it keeps a value, and each test case: the [spec](../../specs/practice-days.md).

### Day chip

| Part | Value |
| --- | --- |
| Box | A pill with a smallest height of `--c-size-target`. Fill `--s-color-card`. Edge of `--c-shape-line` in `--s-color-line-soft`. Padding `--c-space-1` and `--c-space-2`. On desktop the side padding is `--c-space-3`. A gap of `--c-space-1` between the drawing and the text. No fixed width |
| Drawing | The small flower of the skin: the small form of `s-motif-end` ([Motifs](../motifs.md#slots)). `--c-icon-size-place`, in `--s-color-deco`. It is `aria-hidden` |
| First fact | The days practiced: "12 days practiced" |
| Second fact | The streak: "5 in a row". It is in the chip only when the streak shows ([States](#states-of-the-day-counts)) |
| Text on a phone | "12 days" in `--c-type-size-small` and `--c-type-weight-control`. "practiced" and the second fact in `--c-type-size-micro`, `--c-type-weight-strong` and `--s-color-text-muted`. The line height of each line is `--c-type-leading-title` |
| Text on desktop | One line in `--c-type-size-body`, `--c-type-weight-control` and `--s-color-text`: "12 days practiced · 5 in a row" |

On a phone the chip has 3 forms:

| Form | When | Lines |
| --- | --- | --- |
| One fact | The streak does not show | "12 days", then "practiced" |
| 2 facts, wide | The streak shows, and the row has room | "12 days practiced", then "5 in a row" |
| 2 facts, narrow | The streak shows, and the row has no room for "practiced" beside "12 days" | "12 days", then "practiced", then "5 in a row". The chip is then higher than `--c-size-target`: 59 px at 100% text |

Rules:

1. **A chip is text.** It is not a link and not a button. It takes no focus, and it has no hover state and no pressed state. The mockups draw each chip as a link to Settings, and the standard differs from them here. A link needs a purpose in its name (WCAG 2.4.4), and a count is not a purpose. A link also adds one stop for the keyboard on each page. The way to the 2 controls is "You", then "Settings" ([spec](../../specs/practice-days.md), section 5).
2. **The text for a screen reader is the text in view**, in the order of the view, with a comma between the 2 facts: "12 days practiced, 5 in a row". The comma is not in view, and no space is before it. On desktop the middle dot between the 2 facts is `aria-hidden`. The chip has no `aria-label`.
3. **Each word is in view at each width.** The narrow form moves "practiced" to its own line. It does not hide the word. The forms come from CSS only: the base width of the chip is the width of its narrow form (`min-content`), and the chip grows to its wide form (`max-content`). No script measures the row.
4. The second fact is never in the chip alone, and the 2 facts never change their order.
5. **The drawing does not depend on a count.** The small flower has the same shape and the same size for each count. The streak has no drawing of its own. Thus the drawing does not get smaller or emptier after a missed day ([The streak](../patterns/motivation.md#the-streak), rule 4). A celebration for a streak length is not in this version. A later design bead designs it as a separate element.
6. The width of the chip follows its text. In the mockup, at 100% text, the one-fact form is 100 px wide, and the wide form with "12 days practiced" is 156 px wide.
7. With forced colors the chip has an edge of `CanvasText`. The small flower is hidden, as its token says ([Color](../color/README.md#forced-colors)). The words carry each count.

### Goal chip

| Part | Value |
| --- | --- |
| Box | The box of the day chip |
| Drawing | A ring of `--c-icon-size-large`: a track in `--s-color-track`, and a fill in `--s-color-accent` with round ends. The line is 10% of the size of the ring. The fill starts at the top and goes clockwise. Its length is the count divided by the goal, and it is the full ring for a count that is the goal or more. It is `aria-hidden` |
| Text on a phone | "14 of 20" in `--c-type-size-small` and `--c-type-weight-control`. Below it, "answers today" in `--c-type-size-micro`, `--c-type-weight-strong` and `--s-color-text-muted`. The line height of each line is `--c-type-leading-title` |
| Text on desktop | One line in `--c-type-size-body`, `--c-type-weight-control` and `--s-color-text`: "14 of 20 answers today" |

On a phone the chip has 2 forms:

| Form | When | Lines |
| --- | --- | --- |
| Wide | The row has room for "answers today" in one line | "14 of 20", then "answers today" |
| Narrow | The row has no room for "today" beside "answers" | "14 of 20", then "answers", then "today". The chip is then 59 px high at 100% text, as the narrow form of the day chip |

Rules:

1. Rule 1 of the day chip applies: the goal chip is text.
2. **The text for a screen reader is the text in view:** "14 of 20 answers today". The chip has no `aria-label`.
3. **Each word is in view at each width.** The narrow form moves "today" to its own line. It does not hide the word. The forms come from CSS only, as the forms of the day chip do (rule 3 of the day chip). The text "answers today" breaks only between its 2 words.
4. **The word "today" is in view, and the mockups differ here.** The mockups show "14 of 20" and "answers", and they have the word "today" only in an `aria-label`. A text for a screen reader must not give a fact that a sighted learner does not get (rule 4 of [Text for a screen reader](../words.md#text-for-a-screen-reader)). The ring does not say that the count is the count of today. This is a decision of the designer ([R16](../changing-the-standard.md#open-decisions)).
5. The count is not limited to the goal: 22 answers with a goal of 20 show as "22 of 20", with a full ring.
6. A goal that the learner reached changes the chip in no other way: no other color, no mark, no text and no motion. A goal that the learner did not reach changes nothing ([Motivation](../patterns/motivation.md#stage-2), rule 5).
7. The ring has no motion. It shows its fill at once.
8. With forced colors the chip has an edge of `CanvasText`. The track of the ring is `GrayText`, and its fill is `Highlight`.

### The chips in the top bar

1. The order in the markup and in view is: the logo tile (phone only), the day chip, the goal chip, "Help" ([Layout](../layout-navigation.md#navigation-on-a-phone-and-on-desktop)). A chip that does not show leaves no empty place.
2. The chips are in one group, at the right of the bar, with a gap of `--c-space-1`. "Help" is after the group.
3. If the group has no room for 2 chips in one row, the goal chip goes below the day chip. "Help" stays after the group: at the right of it if the bar has room, and below it if not (rule 7). No chip is a control, so the order of the focus does not change.
4. The top bar has the chips on each page that has the top bar. The chips are the same on each of these pages.
5. **A chip never moves a part of a page that is in view.** The chips are in the first paint of the page content, or they are not in that page view ([spec](../../specs/practice-days.md), section 8, rule 7). The app shows no loading block and no empty pill in their place.
6. This table gives the height of the top bar on a phone at 100% text. The chips have the texts "12 days practiced", "5 in a row" and "14 of 20 answers today". The designer measured the heights in Chromium, in the mockup of option A. That mockup does not show the word "today" in the goal chip. Thus the designer added the word and the 2 forms of the goal chip in the browser, and the mockup file did not change.

   | Window width | The daily goal is Off | The daily goal is on |
   | --- | --- | --- |
   | 320 px | 60 px | 109 px: 2 rows of chips, and each chip has its wide form |
   | 360 px | 60 px | 75 px: each chip has its narrow form |
   | 390 px | 60 px | 75 px |
   | 412 px | 60 px | 75 px: the row is 3 px too narrow for the 2 wide forms |

   The heights with the daily goal on depend on the counts. With "1 day practiced" and "1 in a row", the 2 wide forms fit at 412 px, and the top bar is 60 px high. With "12 days practiced" and "5 in a row", they fit from 415 px. With "143 days practiced" and "128 in a row", they fit from 424 px.
7. At 360 px with 200% text and the daily goal on, the 2 chips are below each other beside the logo tile, and "Help" is below them. Each chip then has its narrow form. The top bar is 363 px high, and no part is pinned ([Pinned parts](../layout-navigation.md#pinned-parts), rule 2).
8. With the chips, the button of the next-lesson card stays in the first screen at 100% text ([Home on a phone](../layout-navigation.md#home-on-a-phone), rule 6). This table gives the bottom edge of the button at 360 px, from the top of the window. The top bar at 360 px has the heights of rule 6.

   | Page view | The daily goal is Off | The daily goal is on | Limit |
   | --- | --- | --- | --- |
   | A usual day, in a window of 553 px | 467 px | 481 px | 487 px |
   | The page view with the note "New: days practiced", in a window of 740 px | 666 px | 680 px | 674 px |

   The note moves the card down. In a window of 740 px, the button of that page view is above the limit with the daily goal Off: 666 px against 674 px. With the daily goal on, it is 6 px below that limit. A window of 553 px has the limit of 487 px. Thus, in that window, the button of that page view is below the limit with the daily goal Off and on. This page view is the one exception. The note shows one time, and rule 6 of "Home on a phone" names the exception ([R17](../changing-the-standard.md#open-decisions)).

### "Today" card

The card shows only on Learn, and only on desktop. It is in the side column, below the due card ([Home on desktop](../layout-navigation.md#home-on-desktop)). Thus it shows only in a window of 60 rem or more, which has the side column (rule 6 of "Home on desktop"). The card is a `section`, and its accessible name is its title.

| Part | Value |
| --- | --- |
| Box | A [card](content.md#card) with an edge of `--c-shape-line` in `--s-color-line-soft`. A gap of `--c-space-3` between its parts |
| Title | "Today", an `h2`. `--c-type-size-section`, `--c-type-weight-control`, `--c-type-leading-section` |
| Goal row | A ring of 3.25 rem, as the ring of the goal chip. Then "14 of 20" in `--c-type-size-question`, `--c-type-weight-title` and `--c-type-leading-title`. Below it, "answers today" in `--s-color-text-muted` |
| Day row | The flower of the skin at 3.25 rem: the 3 rings of petals and the center of `s-motif-end`, without its 14 small pieces ([Motifs](../motifs.md#slots)). Then "12 days" in the type of "14 of 20". Below it, "practiced" in `--s-color-text-muted`. Below it, the streak: "5 in a row" in `--c-type-weight-control` and `--s-color-text` |
| Layout of each row | The drawing is first, and the text follows it with a gap of `--c-space-3`. The drawing and the text are centered on the height of the row |
| Last line | 2 facts in `--c-type-size-small` and `--s-color-text-muted`: "44 items in review · 21 of 127 lessons done". The first fact is the count of the items that have a review state, and it is not in the line for a count of 0. The second fact is the element "15 of 113 lessons done" of [Motivation](../patterns/motivation.md#elements-of-stage-1) |

Rules:

1. The order is: the title, the goal row, the day row, the last line.
2. A row shows when its chip shows. The card and the chips read the same counts, so they always show the same numbers.
3. The card shows only if 1 or more of its 2 rows show. If no row shows, the card is not in the page, and the page has no empty card. For a new learner, the card "Good to know" is in its place ([The first run](../patterns/README.md#the-first-run), rule 7).
4. The streak is the third line of the day row. It is not a row. When the streak does not show, the day row has 2 lines and nothing is in the place of the third.
5. The text for a screen reader of the day row is "12 days practiced, 5 in a row", with a comma that is not in view. The text of the goal row is "14 of 20 answers today". The ring and the flower are `aria-hidden`.
6. No part of the card is a control.
7. The flower does not move, and it is the same for each count.
8. With forced colors the card has an edge of `CanvasText`. The flower is an outline in `CanvasText`. The ring is as in the goal chip.

### Lines at an end

In this chapter, "an end" is a lesson end or a review end, which is the end of a short review. The lines are in the [list of gains](#list-of-gains) of a lesson end. A review end has the same lines, because a day can start with a short review ([spec](../../specs/practice-days.md), section 4).

| Line | Icon | Text | Shows |
| --- | --- | --- | --- |
| Goal line | The target icon, as each line of the list | "**22 answers today.** You reached your goal of 20." | At each end where the count of today is the goal or more. Never for a goal that the learner did not reach |
| Day line | The small flower of the skin, in `--c-icon-size-large` and `--s-color-deco` (rule 7) | "**12 days practiced** · 5 in a row" | At each end, when the days practiced show |

Rules:

1. The order of the list is: the review line ("3 new words are now in review"), the goal line, the day line. The day line is the last line.
2. The streak is the second fact of the day line. It has no line of its own. The first fact is in `--c-type-weight-title`, and the second fact has the weight of the line.
3. The 2 facts are in one line if the line has room. If not, the line breaks between the 2 facts, and the middle dot stays at the end of the first fact. A fact breaks only if it is wider than the line, and the first fact counts with its dot. It then breaks inside the fact, between its words. Thus no text goes out of the line, and the page does not scroll sideways (test 5 of [Accessibility](../accessibility.md#tests)). An example is "128 in a row" at 320 px with 200% text, in Chromium on Windows and on Linux. The font of the device decides the width of a fact, so no window width is the limit for each device.
4. The text for a screen reader of the day line is "12 days practiced, 5 in a row". It has the words of the line in view, with a comma in the place of the middle dot.
   - The day line has this text one time, in one element that is not in view. Each part of the line in view is `aria-hidden`. Thus the text does not depend on the parts in view. One of them is the box of the number of the streak, and one is the old number of a rise.
   - The box of the text is the box of the line. Thus a touch or a pointer on the line finds the text.
   - The text has its place in the line. Thus it moves with the line when the page scrolls, and it does not make the page longer.
   - The mockups of option A have the 2 facts in view as the text, with a comma that is not in view between them. The standard differs from them here. The words that a screen reader says are the same.
5. The lines show the counts after this run, in the first render of the end. A line does not come in later, and the end does not change after its first render. **The one exception is the streak in view, at an end where motion 15 plays.** There, the first render shows the state from which the motion starts (rule 16 of [The count of the streak](../motion.md#the-count-of-the-streak)). At a rise, the day line shows the old number first. At a start at 1 and at a change by more than 1, the streak is not in view first, and its place is kept. When the motion ends, the line shows the new counts. The text for a screen reader of the line has the new counts from the first render (rule 4).
6. **An end can have no goal line and no day line.** This is the case if the app cannot read the counts in time. It is also the case if the log does not have the events of the run. For a lesson end, that is the `lesson.completed` event. For the end of a short review, it is 1 or more answers. An example is a short review in which the learner skipped each step. The end then shows no error and no empty place ([spec](../../specs/practice-days.md), section 4, rule 2).
7. **The icon of the day line is the small flower of the skin:** the small form of `s-motif-end`, in `--c-icon-size-large` and `--s-color-deco` ([Motifs](../motifs.md#slots)). The flower is a decoration, which is an exception to rule 2 of the [list of gains](#list-of-gains). It is `aria-hidden`, and it has the same shape and the same size for each count. With forced colors it is hidden, as its token says, and the words carry each count. In motion 15 it turns half a turn. The mockups of option A draw it. No native speaker has confirmed the flower. The human decided on 2026-12-26 that it ships in this line before the confirmation ([D25](../changing-the-standard.md#answered-decisions), [Motifs](../motifs.md#named-exception-the-telugu-skin)).
8. The day line in view is not in a live region. The end has one status region for the change of the count ([The status region of an end](#the-status-region-of-an-end)).

### "Welcome back."

| Part | Value |
| --- | --- |
| Text | "Welcome back." |
| Type | A paragraph in `--c-type-size-lead`, `--c-type-weight-emphasis` and `--s-color-text` |
| Place | Below the title "Lesson complete", and above the line "6 right, 2 to review." It is not near the day counts |

Rules:

1. The text shows at the first lesson end after 7 or more missed days, one time ([Motivation](../patterns/motivation.md#stage-2), rule 6). The exact test is in the [spec](../../specs/practice-days.md), section 4.
2. The end of a short review never shows it.
3. The text is in the first render of the end. It has no motion of its own, no icon and no drawing.
4. It is not in a live region. A screen reader reads it after the title, in the order of the page.
5. No control hides it. It has no count, so "Show the day count" does not hide it.
6. At that lesson end, the day line has the look of each other day, for example "13 days practiced · 1 in a row". The streak can be more than 1 there. The text shows at the first lesson end after the missed days, and the end of a short review never shows it. Thus a learner can come back with a short review on one day, and complete a lesson on the next day. That lesson end shows the text, and its day line says "14 days practiced · 2 in a row" ([spec](../../specs/practice-days.md), section 10, row 37). No part of the page names the missed days.

### The status region of an end

A screen reader says a change of the count one time, and the focus does not move.

1. A lesson end and the end of a short review have 1 region with `role="status"`. It is in the first render, and it is empty.
2. **Place:** the region is the next element after the [list of gains](#list-of-gains), in the part of the page that scrolls. Thus a learner who reads the page with a screen reader finds its text directly after the day line, which has the same words.
3. The region is not in view. This is the one exception to rule 2 of the [status line](feedback.md#status-line). The day line in view has the same words, but that line cannot be the region. The day line has its text in the first render, and a screen reader does not say a region that has its text from the start.
4. The app moves the focus to the title of the end. Then, in a later task, it writes the text of the day line into the region: "12 days practiced, 5 in a row". Thus a screen reader says the title, and then the 2 counts.
5. The app writes the text only at an end where motion 15 plays or, with reduced motion, where it would play ([Motion](../motion.md#the-count-of-the-streak)). Thus a second end on the same day is silent. It writes the text only if the days practiced show, and it writes it one time.
6. The text has only the new counts. An old number is never in the region.
7. The region keeps its text until the learner leaves the end. No timer removes it.
8. **Only an end has this region.** The top bar and the "Today" card have no live region. Thus the return to a main page does not say the count again, and a sync that changes a count in view is silent.

### States of the day counts

| State | Day chip | Day row of the "Today" card | Day line at an end |
| --- | --- | --- | --- |
| A new learner, before the first practice | Not there | Not there | No end shows before a practice |
| The first day | "1 day practiced", then "1 in a row". In the first page view of Learn or Script with the chip, the note "New: days practiced" shows ([note](feedback.md#note-for-a-new-feature)) | "1 day", "practiced", "1 in a row" | "1 day practiced · 1 in a row" |
| A usual day in a streak | "12 days practiced", then "5 in a row" | "12 days", "practiced", "5 in a row" | "12 days practiced · 5 in a row" |
| Long counts | "143 days practiced", then "128 in a row" | "143 days", "practiced", "128 in a row" | "143 days practiced · 128 in a row" |
| Before the next practice: no practice on the day before, and none today yet | The one-fact form: "12 days", then "practiced" | "12 days", "practiced" | No end shows before a practice |
| The first practice after a break | "13 days practiced", then "1 in a row" | "13 days", "practiced", "1 in a row" | "13 days practiced · 1 in a row" |
| "Show the day count" is off | Not there | Not there | Not there |
| The counts are not ready when the page content is ready, or the read fails | Not there in this page view | Not there in this page view | Not there |
| The end of a short review in which the learner skipped each step | As before the review | As before the review | Not there, and the end has no goal line |
| Offline | As online | As online | As online |

Rules:

1. **Before the next practice, the streak does not show.** The app then shows no zero, no text and no sign for the streak, and it leaves no empty place ([The streak](../patterns/motivation.md#the-streak), rule 3). The day chip has its one-fact form, which is narrower. With the daily goal Off, the height of the top bar does not change. With the daily goal on at 360 px, each chip can go from 3 lines to 2 lines. The top bar is then 60 px high and not 75 px, and the page content starts 15 px higher. The count of the days practiced does not change.
2. The streak comes in and goes away only when a page view starts or when the app reads the counts again. When it goes away, nothing moves, and no text says it.
3. A part that is not there leaves no empty place, and nothing is in its place.
4. The app has no loading look and no error look for these parts. A part that the app cannot show is not there, and the page works.
5. The goal chip and the goal row show only when the daily goal is not Off and the count of today is 1 or more. Thus each day starts with no goal chip, and no learner sees an empty ring.
6. On each day, each place shows the same counts.
7. **Rules 1 and 3 do not apply to the place that motion 15 keeps.** Those rules are about a part that a page view does not show at all, for example the streak before the next practice. At a start at 1 and at a change by more than 1, the streak exists. It comes into view in that page view or at that end. Motion 15 keeps its place from the first paint, so no part moves when the streak comes in ([The count of the streak](../motion.md#the-count-of-the-streak), rule 16).

### Tests of the day counts

The screens with these parts need these tests of [Accessibility](../accessibility.md#tests). The number is the number of the test in that list.

- Reduced motion (2): motion 15 does not play, and no old number is in the markup.
- Forced colors (3): each chip, the card and each line have an edge. The words carry each count.
- Sideways scroll (5), also on the first day at 130% text and at 320 px.
- A test that each word of the 2 chips is in view at 320 px, at 360 px, and at 360 px with 200% text. This includes the word "today" of the goal chip.
- Axe (6).
- Script word size at 200% text (7).
- Keyboard only (8): the Tab key does not stop on a chip.
- NVDA (9) and TalkBack (10), for the status region of an end.
- The [tests for pinned parts](../accessibility.md#tests-for-pinned-parts), with the daily goal on.
- A test that no element has the old count after a break: not in view, not in the markup, not in a name and not in a live region.
- A test that a fact of the day line breaks only if it is wider than the line. The test measures the fact, so its result does not depend on the font of a computer.
- A test that the text for a screen reader of the day line has the box of the line and moves with it. With the text and the status region, the page is not longer than without them.
