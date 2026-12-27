# 7. Components: content

## Card

A card is a box for one topic on a page.

| Part | Value |
| --- | --- |
| Box | Fill `--s-color-card`. Edge of `--c-shape-line-thin` in `--s-color-line-soft`. `--c-shape-radius-card`. Padding `--c-space-4`. If the card holds a large script word, the side padding does not grow with the text ([Large text and 200%](../type.md#large-text-and-200)) |
| Shadow | `--c-elev-card`, for a card of the home page (the next-lesson card, the due card, a side card) and for the large word card. A settings group, a dictionary result and a small word card have no shadow |
| Tip box | A quiet box in a page: fill `--s-color-surface`, no edge, `--c-shape-radius-small`, padding `--c-space-3` and `--c-space-4` |

1. A card is not a link. The controls in the card are the targets.
2. With forced colors each card and each tip box has an edge of `CanvasText`.

## Dictionary result

A result is a row that opens an entry. The row is one link.

| Part | Value |
| --- | --- |
| Box | Fill `--s-color-card`. Edge of `--c-shape-line-thin` in `--s-color-line-soft`. `--c-shape-radius-card`. Smallest height `--c-size-control-large`. Padding `--c-space-1` and `--c-space-3`. The side padding does not grow with the text ([Large text and 200%](../type.md#large-text-and-200)) |
| Line 1 | The word, in `--c-script-size-list` |
| Line 2 | Romanization in `--c-type-weight-strong`, then the meaning in `--s-color-text-muted` |
| Line 3 | If the search matched another sense: "Matched: …", in `--c-type-size-meta` and `--s-color-text-muted` |
| End | The chevron |
| Current (desktop, beside its entry) | Fill `--s-color-accent-soft`, edge `--s-color-accent`, and a bar of 4 px in `--s-color-accent` at the left. `aria-current="true"` |

1. The list of results has a gap of `--c-space-2`.
2. On desktop the Dictionary has 2 columns: the results (24 rem or less) and the entry. With no entry open, the second column says "Choose a word to see more about it."
3. With forced colors the current result has a left edge of 6 px in `Highlight`.

## Dictionary entry

A detail page ([templates](../layout-navigation.md#page-templates)). Its parts, in this order:

1. The way back: "Back to results".
2. The headword, in `--c-script-size-hero`. It is the `h1` of the page.
3. The romanization, in `--c-type-size-heading`, `--c-type-weight-strong`.
4. If the entry is not checked: the tag "Unverified" and the line "A native speaker has not checked this yet."
5. The audio button with the line "Synthetic voice", and the switch "Slow all audio on this page (0.75×)".
6. Sections, each with an `h2` and a rule of `--c-shape-line-thin` above it: "Meaning" (a numbered list), "Forms", "Synonyms", examples.
7. In "Forms", each form has a kicker in `--s-color-text-muted` ("Plural"), the word in `--c-script-size-list` and its romanization.
8. A synonym is a dictionary result.

The entry has the helper switches of its template. The README of the mockups names the entry as a page with switches, but the frame of the entry does not draw them.

## Culture note

A culture note is a detail page about a festival or a custom. Its text is content, and it is not native-verified until a native speaker confirms it ([Festivals](../festivals.md#culture-notes)).

Its parts, in this order:

1. The way back: "Back to Learn", or "Back to culture notes".
2. A kicker: "Culture note · Festival · January".
3. The name in English (`h1`), then the name in the script (`--c-script-size-grid`) with its romanization. The drawing of the festival (`f-motif-tile`), 5.5 rem, is beside the name, on each day of the year. It is not a decoration of a day. [Festivals](../festivals.md#culture-notes), rule 6, says when it shows. Its box has `data-festival` with the skin of this festival ([Layers](../layers.md#how-each-layer-applies), rule 9).
4. The tag "Unverified" and the line "A native speaker has not checked this note yet.", until a native speaker confirms the note.
5. The helper switches.
6. "What it is": 3 short paragraphs.
7. "What people say": one card for each greeting. A festival has 0, 1 or 2 greetings. With no greeting, the note has no such part. A card has the greeting (`--c-script-size-list`), its romanization (`--c-type-weight-strong`), its meaning and an [audio button](actions.md#audio-button). The card has a largest width of 32 rem.
   - The label of the button has the whole greeting and its romanization: "Play సంక్రాంతి శుభాకాంక్షలు (sankranti shubhaakaankshalu)". The label is the name of the button. Thus the 2 buttons of a note with 2 greetings have different names.
   - A greeting is a phrase, so this label is longer than the label of a button for one word. It can use more than 2 lines. The button then has `--c-shape-radius-card` ([Button](actions.md#button), rule 3).
   - A script word of the label that is wider than the button gets smaller until it fits. The word stays whole ([Audio button](actions.md#audio-button), rule 3).
8. "Words for the festival": dictionary results. Below them: "Each word opens its page in the dictionary."
9. "Why the app looks different": what the app shows on the days of the festival, and the link "Turn festival decorations off in Settings". This part is only in the note of a festival that has its decoration. In 2 cases, a fixed text takes the place of the first text ([R19](../changing-the-standard.md#open-decisions)):
   - "Show festival decorations" is off. The text is "Festival decorations are off." The link is then "Turn festival decorations on in Settings".
   - "Show festival decorations" is on, this festival is on, and another festival is the festival of the day ([Festivals](../festivals.md#rules), rule 12). The text gives the English name of the festival of the day: "The app shows the festival look of Christmas now." The link "About Christmas" opens the culture note of that festival. The link to Settings stays.

   The note has one of the 3 texts at a time. With the decorations off, only the text "Festival decorations are off." applies, also on a day with 2 festivals: the app then shows no festival.
10. "Read it again": where the note is on each other day.

The mockups draw only a note about a festival. The record is the note record of ADR-0008 ([A2](../changing-the-standard.md#answered-decisions)).

### List of culture notes

The second view of the Dictionary ([Segmented control](actions.md#segmented-control)).

1. A text above the list: "Short notes about the festivals of Telugu families. Each note is open on any day of the year."
2. Each row is a dictionary result: the name in the script, its romanization, then the English name and a short description ("Sankranti. Harvest festival").
3. Line 3 of the row has the time of the year ("January", "The date follows the moon"). On a day of the festival it also has the tag "Today". For a date row with the certainty "expected", the tag is "About now" ([The notice](../festivals.md#the-notice), rule 5).
4. The list is open on each day of the year, also when the decorations are off.
5. On a day with 2 festivals or more that are on, the festival of the day is the first row ([Festivals](../festivals.md#rules), rule 12). [The festival spec](../../specs/festivals.md) has the full order of the list (section 8, rule 2).

## Table of words

The lesson end lists the words of the lesson in a table.

| Part | Value |
| --- | --- |
| Caption | "Words in this lesson". `--c-type-size-section`, `--c-type-weight-control` |
| Columns | "Word", "Romanization", "Meaning". The column heads are `--c-type-size-meta` in `--s-color-text-muted` |
| Row | A rule of `--c-shape-line-thin` in `--s-color-line-soft` below it. The romanization is `--c-type-weight-strong` |

1. In a narrow box (22 rem or less, or 30 rem or less for a table with long words) the table becomes a list of blocks. It keeps the roles `table`, `row` and `cell`, and the column heads stay for a screen reader.
2. The table shows the romanization and the meaning also when the helpers are off. It is the summary of the lesson.
3. A table of counts (the review end: "Right 7", "Wrong 2", "With a hint 1") has the label at the left and the number at the right, in `--c-type-size-strong`, `--c-type-weight-control`.

## Settings group

Settings is a detail page below "You". Each group is a card with an `h2` in `--c-type-size-section`.

| Part | Value |
| --- | --- |
| Group | A [card](#card) with a gap of `--c-space-3` between its settings |
| Setting | A row that wraps: a name in bold with a hint below it, and one control at the end |
| Hint | Says what the setting changes, and where it is saved: "Saved on this device." A setting that syncs says "Saved with your progress." ([Words](../words.md#voice), rule 9) |
| Control | A check box, a radio group, or a second button that opens a page or a [sheet](feedback.md#sheet-and-side-panel) |

The groups of the mockups, in this order: "Sync", "Motivation" (stage 2: [its 2 controls](../patterns/motivation.md#stage-2)), "Festivals", "Account", "This device", "Reading". The group "About" is after them: it is the last group of the page. The mockups of the redesign do not draw it. The mockups of "What's new" draw the group, but not its place among the other groups ([R13](../changing-the-standard.md#open-decisions)).

1. A setting that hides a part says each place where the part goes away.
2. The control "Colors" has 3 choices: "System", "Light", "Dark".
3. An action that removes data has the danger button, and a line that says what it removes: "Sign out. Removes your data from this device."
4. "Review queue" shows only for a reviewer.
5. The group "About" holds the rows about the app itself. A row of this group is not a setting. Its hint says what its button shows or does.
6. The group "About" has the row "What's new": the name "What's new" in bold, the hint "The changes in each version of the app." and the second button "Show what's new" ([Words](../words.md#whats-new-texts)). The button opens ["What's new"](feedback.md#whats-new) with each release text of the build. When the popup closes, the focus goes back to the button. With no release text in the build, the row is not in the page.
7. A group with no row is not in the page. The page shows no empty card.
8. The group "Motivation" (stage 2) has 2 settings, in this order: "Daily goal" and "Show the day count". "Daily goal" is a radio group in a `fieldset`, with its name as the `legend`, its hint below the name, and the choices "Off", "10 answers", "20 answers" and "30 answers". "Show the day count" is a check box with its name as its label. The hint of each setting is the description of its control (`aria-describedby`). The 2 settings sync, so each hint ends with "Saved with your progress." The exact texts are in [Words](../words.md#texts-of-the-day-counts-and-the-daily-goal), and the rules are in [Motivation](../patterns/motivation.md#stage-2).

## Review portal card

The review portal is the page of the native speaker. It takes [the Portal template](../layout-navigation.md#page-templates). Its structure, its texts and its live regions are the built page. The standard gives it only the look.

| Part | Value |
| --- | --- |
| Page | One column with a largest width of `--c-layout-width-page`. Each target is `--c-size-target-portal` or more |
| Progress | A native `progress` element: track `--s-color-track`, fill `--s-color-accent`, a pill of 0.75 rem. A text says the same: "4 of 17 cards answered. About 10 min left." |
| Closed card | A [card](#card) with one row that is a button: the kind ("Card 3 of 17 · Word"), the word, and a tag ("Done", "Not sent") |
| Open card | An edge of `--c-shape-line-strong` in `--s-color-accent`. Its head has a fill of `--s-color-accent-soft` |
| Actions of the open card | "Not sure" and "Skip" stay at the top of the open card while it scrolls |
| Context box | Fill `--s-color-surface`, edge of `--c-shape-line-thin` in `--s-color-line-soft`, `--c-shape-radius-small`. Its switches are "Show romanization" and "Show English" |
| Question | A `fieldset` for each part ("Meaning — Part 2 of 4"). Each choice is a box of `--c-size-control-large`, with an edge of `--c-shape-line-strong` in `--s-color-line`. The selected choice has `--s-color-accent-soft` and an edge of `--s-color-accent` |
| Sent | The check icon and "Sent" below an answered question |

1. The portal has no decoration, no festival skin and no motivation element.
2. The word of an open card is 2.5 rem or 12% of the card width, the smaller of the 2.
3. A portal card does not clip its content: it has no `overflow: hidden`. The head of the card has the round corners of the card. Thus the focus ring of the row button is fully in view ([Color](../color/README.md#the-focus-color-is-core), rule 4 for the ring).
