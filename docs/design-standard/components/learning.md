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
| Done | Fill `--s-color-accent-soft`. Edge `--s-color-accent`. A round mark of `--c-size-mark` at the upper right: fill `--s-color-accent`, the check mark in `--s-color-on-accent`, an edge of `--c-shape-line` in `--s-color-bg` | "Done" |
| Next | Edge of `--c-shape-line-strong` in `--s-color-accent`, and a ring of 5 px in `--s-color-accent-soft` around it | The tag "Next" |
| Draft | The same box | The tag "Draft" ([ADR-0012](../../adr/0012-alpha-mode-draft-lessons-and-draft-audio.md)). The mockups do not draw this tag on a tile. The app shows it today, and the build keeps it |

Rules:

1. **Each lesson is open.** A tile is never locked, and no tile has a lock icon.
2. The round mark is a decoration (`aria-hidden`). The word "Done" in line 4 carries the state.
3. "Next" is the first lesson that the learner never completed. A lesson reset does not move it.
4. With the romanization helper off, line 2 has only the meaning. With the 2 helpers off, line 2 is not there.
5. The link has one name: the word, its helpers that are on, the lesson title and the state.
6. A tile has no fixed height. In a row of 2 tiles, each tile has the height of its own content.
7. A pressed tile gets 3% smaller ([States](README.md#states-of-a-control)).
8. With forced colors, the "next" tile has an edge of `Highlight`.
9. The ring of 5 px of the "next" tile and the pressed size of 97% are measures of this component only. They are private properties, not tokens ([Rules for each component](README.md#rules-for-each-component), rule 1).

## Path

The path is the list of the tiles of one unit: an `ol` below the unit header.

| Columns | Layout | Line between tiles |
| --- | --- | --- |
| 1 | The tiles are below each other, with `--c-space-5` between them | A straight line at the left, 2.25 rem from the edge of the tile |
| 2 | Column gap `--c-space-4`. Tile 1 is left, tile 2 is right and starts half a tile lower, tile 3 is left, and so on | A line goes down from the middle of a tile, turns with a radius of 1 rem, and goes to the next tile |

1. The line is `--c-shape-line-strong` wide. After a done tile it is solid, in `--s-color-accent`. After each other tile it is dashed, in `--s-color-line`. The last tile has no line.
2. The line is a decoration. The order of the list carries the order of the lessons.
3. The count of columns comes from `--s-layout-path-columns` and from the box width ([Home on a phone](../layout-navigation.md#home-on-a-phone)).
4. The DOM order is the lesson order. The visual order left, right, left is the same order.
5. In a right-to-left language the path mirrors.

## Unit header

A unit header opens and closes the path of its unit. It is a `button` with `aria-expanded` in a heading (`h2`).

| Part | Value |
| --- | --- |
| Box | No edge. `--c-shape-radius-card`. Smallest height `--c-size-choice` open, 3.25 rem closed. Padding `--c-space-2` and `--c-space-4` |
| Fill | One of 3 soft fills, in the order of the units: `--s-color-accent-soft`, `--s-color-second-soft`, `--s-color-deco-soft` |
| Line 1 | "Unit 3" as a kicker in `--s-color-text-muted` |
| Line 2 | The title of the unit. `--c-type-size-lead`, `--c-type-weight-control` |
| Line 3 | "3 of 6 done", in `--c-type-size-meta`, `--c-type-weight-strong`, `--s-color-text-muted` |
| Progress | A [progress bar](#progress-bar) of `--c-size-bar-thin`, with the track of each progress bar: `--s-color-track`. Only in an open unit |
| End | The [unit stamp](#unit-stamp), if the unit has one. Then the chevron |

1. A closed unit has its 3 lines in one row that wraps.
2. The unit of the next lesson is open when the page loads. Each other unit is closed.
3. The fill is not a state. A unit has the same fill before and after it is done.
4. With forced colors the header has an edge of `CanvasText`.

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

1. A new learner, who has no item in review, sees no due card. On desktop, the card "Good to know" is in its place.
2. For a learner who has items in review and 0 items due, the mockups draw no card. The card then keeps the text of the app today, "No items are due for review.", and has no button.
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
4. "Next word" and "Back" keep the focus on the button. A polite status line says the new word: "Word 2 of 3: అవును, avunu, yes". The romanization and the meaning are in the line only when their helpers are on.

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
2. A line has an icon of `--c-icon-size-large` in `--s-color-accent-text`, and a text with its number in `--c-type-weight-title`: "**3** new words are now in review".
3. A line with a count of 0 does not show.
4. Each number is a count of events ([Motivation](../patterns/motivation.md#rules)). No line has a score, a percent or a time.

## Day count and daily goal

**Stage 2.** The human decided that the app gets these parts: "Both" ([D2](../changing-the-standard.md#answered-decisions)). Stage 1 does not have them. The mockups draw them as follows.

| Part | Drawn as |
| --- | --- |
| Chip "Days practiced" | A pill of `--c-size-target` in the top bar: fill `--s-color-card`, edge `--c-shape-line` in `--s-color-line-soft`. The small flower of the skin in `--s-color-deco`, then "12" and "days practiced" |
| Chip "Daily goal" | The same pill with a ring of 1.5 rem (track `--s-color-track`, fill `--s-color-accent`), then "14 of 20" and "answers today" |
| "Today" card | Desktop only, in the side column. The 2 counts with a ring and a flower of 3.25 rem |
| Lines at the lesson end | 2 lines in the list of gains |

The rules for these parts are in [Motivation](../patterns/motivation.md#stage-2).

**The streak is not in this version.** The human decided that the app also shows a streak, which is a count of days in a row ([D3](../changing-the-standard.md#answered-decisions)). No mockup draws it. Bead OtherTongue-cdta.74.3 makes 3 options for it, in the 3 places of the table above: the top bar, the "Today" card and the lesson end. Bead OtherTongue-cdta.74.5 adds the selected design to this chapter ([L8](../changing-the-standard.md#open-decisions)). The limits of the streak are in [Motivation](../patterns/motivation.md#the-streak).
