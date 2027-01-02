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
| Tags | At the end of line 1, in a row that wraps, with a gap of `--c-space-1`. If the word leaves no room in line 1, the tags are below the word and above line 2 (rule 4) |
| End | The chevron |
| Current (desktop, beside its entry) | Fill `--s-color-accent-soft`, edge `--s-color-accent`, and a bar of 4 px in `--s-color-accent` at the left. `aria-current="true"` |

1. The list of results has a gap of `--c-space-2`.
2. On desktop, in a window of 60 rem or more, the Dictionary has 2 columns: the results (24 rem or less) and the entry. With no entry open, the second column says "Choose a word to see more about it." The entry stays in view while the list scrolls ([The Dictionary on desktop](../layout-navigation.md#the-dictionary-on-desktop)).
3. With forced colors the current result has a left edge of 6 px in `Highlight`.
4. **Tags.** A row can have 2 [tags](actions.md#tag), in this order: "Learned", then "Unverified". "Learned" shows only in a list that also has words that are not learned ([Dictionary word list](#dictionary-word-list)). In the markup, the tags are after the meaning. Thus a screen reader says the word, the romanization, the meaning and then the tags. This is one of the 3 places where the visual order and the DOM order differ ([Page templates](../layout-navigation.md#page-templates), rule 4). The other 2 are the message of a typed answer in a narrow form, and the buttons "Done" and "Back" of a tracing step. A tag takes no focus, so the focus order does not change. The `accessibility` agent asked for this order in its review of bead OtherTongue-cdta.73.1.
5. **A row always shows the romanization and the meaning.** The lists of the Dictionary do not follow the helper switches ([Helpers](../patterns/README.md#helpers), rule 9).
6. The word of a row is in a link. Thus rule 5 of [the wrap rule](../type.md#the-wrap-rule) applies: a word that is wider than its box gets smaller until it fits, and it stays whole. The size can then be below `--s-script-size-min`. The limit is that of the wrap rule: the word at 200% text is never smaller than the same word at 100% text.

## Dictionary word list

With an empty search field, the view "Words" of the Dictionary shows the words in one list, from A to Z. The learner scrolls the list and opens a word with no search. The [dictionary spec](../../specs/dictionary.md) calls this part "the word list" (its section 16). It is not the [word list](learning.md#word-list) of a lesson.

The human asked for the list on 2026-12-24. On 2026-12-25 the human selected option A, "Sticky letters", of bead OtherTongue-cdta.73.1: "I choose option a for cdta.73.1". The mockups and their README are in [design/OtherTongue-cdta.73.1](../../../design/OtherTongue-cdta.73.1/README.md): `option-a.html`, screens 1 to 10. The mockups use the token names of version 4 of this standard. On the same day the human decided these points (bead OtherTongue-cdta.73.2):

| Point | Answer of the human |
| --- | --- |
| The order | A to Z by the romanization that each row shows: "A to Z, romanized (Recommended)" |
| Arrival | No keyboard opens. A second press on the place "Dictionary" goes to the search field: "No keyboard on arrival (Recommended)" |
| A press on a word | It opens the entry of the word. It opens no quiz: "Word page (Recommended)" |
| A learner with no learned words | A short text and the button "Show all words". The check box stays on: "Text + button (Recommended)" |
| The 9 Telugu digits | They are not in the list. Search finds them: "Leave them out" |
| The tag "Unverified" | It stays on each row: "Keep on each row" |
| The parts above the list | They do not change: "Leave as is". Thus a phone of 360 by 740 px shows 2 words on arrival |

The spec owns these points, in its section 16:

- The words of the list, their order and their letters.
- How the list renders, and when each state applies.
- The return to the same place, and where the focus goes.

This part gives the look, the names, the motion and the tests. If this part and the spec differ on a point that the spec owns, the spec is correct.

### Parts of the word list

The list is in the list column, below the [search field](input.md#search-field) and the check box "Only learned words". Its parts, in DOM order:

| Order | Part | Value |
| --- | --- | --- |
| 1 | Status line | The one [status line](feedback.md#status-line) of the page. It gives the count and the order: "54 learned words, A to Z." ([Words](../words.md#texts-of-the-dictionary-word-list)) |
| 2 | Skip link | "Skip the word list" ([Skip link](navigation.md#skip-link), rule 4) |
| 3 | Letter parts | One part for each letter that has a word, from A to Z. A part is a [letter heading](#letter-heading), then a `ul` with `role="list"` that holds one [dictionary result](#dictionary-result) for each word. The part has a bottom padding of `--c-space-3`, and the heading has `--c-space-2` below it |
| 4 | End of a learned list | Only with the check box on. The text "Words that you learn in a lesson come here." is in `--s-color-text-muted`, with a space of `--c-space-4` above it. Below the text, with a gap of `--c-space-2`, is the button "Show all words", which is a second button. The text and the button start at the left edge of the list |

1. The row is the dictionary result with no change. Thus the list, the search results and the current row on desktop have one form. The word is in `--c-script-size-list`.
2. A row of the list has no line "Matched: …".
3. With the check box off, the row of a learned word has the tag "Learned". With the check box on, no row has it, because each word of the list is learned.
4. The list has each word in the page. It has no button "Show 50 more" and it is not a windowed list. Thus the search of the browser, a screen reader and the Tab key get to each word (spec, section 16.3).
5. A letter with no word has no part. The page shows no empty letter.
6. No part of the list cuts a focus ring. A letter part with `content-visibility: auto` cuts what is outside its box. Thus the part keeps room at its sides for the ring of a row.
7. The button "Show all words" turns the check box off, and the app saves that state. After the press, the focus goes to the first word of the list (spec, section 16.6, rule 7).
8. `role="list"` keeps the list role in a browser that removes it from a list with no marker. A screen reader then gives the count of the words of the letter.

### Letter heading

A letter heading is the heading of one letter part. It shows the letter and the count of its words. In a list of 20 words or more, the heading is also the way to a far letter: it holds one button that opens the [sheet "Go to a letter"](#sheet-go-to-a-letter).

| Part | Value |
| --- | --- |
| Element | An `h2`. With 20 words or more in the list, it holds one `button` over its full width. With fewer words, the heading is plain text and has no control |
| Box | A row that wraps, with a gap of `--c-space-2` between its parts and between its lines. Smallest height `--c-size-control`. Padding `--c-space-1` up and down, and `--c-space-3` at the sides. The side padding does not grow with the text: it is 12 px at most ([Large text and 200%](../type.md#large-text-and-200)). Fill `--s-color-bg`. A bottom edge of `--c-shape-line-thin` in `--s-color-line-soft`. No radius and no other edge |
| Letter | The capital letter, in `--c-type-size-heading`, `--c-type-weight-title`, `--c-type-leading-title` and `--s-color-text`. Smallest width 1.5 rem, so the counts of 2 headings start at the same place |
| Count | "31 words", in `--c-type-size-meta`, `--c-type-weight-strong` and `--s-color-text-muted` |
| Action (only in the button) | At the end of the row: the grid icon, then the text "Go to a letter". `--c-type-size-small`, `--c-type-weight-emphasis`, `--c-type-leading-heading`. The icon and the text are `--s-color-accent-text`. The text has an underline, 0.2 em below it |

| State | Look |
| --- | --- |
| Rest | As above |
| Hover | Fill `--s-color-surface`. The underline is `--c-shape-line` thick. The heading has no edge at its sides, so the edge rule of [States of a control](README.md#states-of-a-control) does not apply |
| Focus | The focus ring, inside the button: an `outline-offset` of minus `--c-shape-focus-width` (rule 5) |
| Pressed | The hover look. The heading does not change size (rule 6) |
| Pinned | The same look. The heading stays at the top of the part that scrolls ([Pinned parts](../layout-navigation.md#pinned-parts), rule 9) |
| Plain (fewer than 20 words in the list) | The same box, the letter and the count. No action, no hover look and no focus |

1. **The name of the button is "Letter M, 28 words. Go to a letter".** The name of a plain heading is "Letter F, 1 word". The name starts with the word "Letter", because a screen reader does not say one capital letter clearly. This is an exception to rule 8 of [Structure for a screen reader](../accessibility.md#structure-for-a-screen-reader). The words in view are in the name, in their order (WCAG 2.5.3). The name comes from the text of the heading. The word "Letter", the comma and the full stop are text that is not in view, and a screen reader reads them. The heading and its button have no `aria-label`. Thus the name always has the letter and the count that are in view. The spec has one more name: the group "Other", after Z, has the name "Other, 2 words". The spec gives this name in its section 16.2, rule 4, and in its section 16.6, rule 2. No pack has that group today.
2. **Each letter heading of a list of 20 words or more is the button.** The list has no other control that opens the sheet. Thus a keyboard user gets to the button from each letter part, also when nothing is pinned. The way from a word to a button is never longer than the words of one letter. Shift+Tab goes back to the heading of the letter of the word. Tab goes on to the heading of the next letter.
3. The limit of 20 words counts the words that the list shows now, with the state of the check box. A short list needs no way to a far letter.
4. When the row is too narrow for one line, the action goes to a second line of the heading. The action always shows. No text of the heading breaks inside a word, and no part of the heading shows only with the focus or with a pointer.
5. The focus ring is inside the button. Reason: the heading is at the edge of the part that scrolls, and that edge cuts a ring that is outside.
6. A pressed heading does not get smaller. Reason: a pinned heading is on top of the rows, and a smaller heading shows the rows at its sides ([R22](../changing-the-standard.md#open-decisions)).
7. The letters, the counts and the names are English text. They have no `lang`.
8. With forced colors, the tokens give the look: the fill is `Canvas`, and the text and the bottom edge are `CanvasText`. The underline of "Go to a letter" stays. It is the sign that the heading is a control.

### Sheet "Go to a letter"

The sheet shows each letter that has a word in the list, with its count. A press on a letter shows that letter part. The sheet is a [sheet](feedback.md#sheet-and-side-panel), and it takes [the Overlay template](../layout-navigation.md#page-templates): at the bottom edge on a phone, and at the right edge on desktop.

| Part | Value |
| --- | --- |
| Bar | The title "Go to a letter" (`h2`) and the second button "Close". The title gives the dialog its name (`aria-labelledby`). Padding up and down: `--c-space-1`, or the width plus the gap of the focus ring if that is more. Thus the sheet does not cut the focus ring of "Close" at its top edge. The side padding is that of rule 9 of the sheet |
| Body | A `ul` with `role="list"`: a grid with columns of 4.25 rem or more (rule 8 has the one exception), and a gap of `--c-space-2`. One `button` for each letter that has a word in the list, from A to Z |
| Letter button | Smallest height `--c-size-control-large`. Padding `--c-space-1`. Fill `--s-color-card`. Edge of `--c-shape-line` in `--s-color-line`. `--c-shape-radius-small`. The letter is above its count, in the middle |
| Letter | `--c-type-size-strong`, `--c-type-weight-title`, `--s-color-text` |
| Count | "31 words", in `--c-type-size-micro`, `--c-type-weight-emphasis` and `--s-color-text-muted` |
| Current letter | The letter of the heading that opened the sheet. Fill `--s-color-accent-soft`. Edge of `--c-shape-line-strong` in `--s-color-accent`. The letter has an underline of `--c-shape-line-strong` in `--s-color-text`, 0.2 em below it (rule 10). The count is `--s-color-text`. `aria-current="true"` |

1. The name of a letter button is "Letter A, 31 words". It has no action in its name, because each button of the sheet does the same. The name comes from text that is not in view, and the button has no `aria-label` (rule 1 of the [letter heading](#letter-heading)).
2. When the sheet opens, the focus goes to the button "Close", which is the first control (rule 2 of the sheet). The tab order is "Close", then each letter from A to Z.
3. **These close the sheet: the Escape key, the button "Close" and a press on the scrim.** The focus then goes back to the heading button that opened the sheet, and the list does not move. A press closes the sheet only if it starts and ends on the scrim. Thus a press that starts in the sheet and ends on the scrim does not close it. The press on the scrim is an exception to rule 3 of the sheet ([R21](../changing-the-standard.md#open-decisions)).
4. **A press on a letter closes the sheet and shows that letter part.** The start of the part goes to the top of the part that scrolls, at once and with no motion. The focus goes to the heading button of that letter. The address of the page does not change, and the history gets no new entry.
5. The jump moves the letter part, not its heading. Reason: a heading that is pinned is not at its place in the list. The focus then goes to the heading button, and the list does not move a second time ([Pinned parts](../layout-navigation.md#pinned-parts), rule 9).
6. The sheet opens and closes with motion 11 ([Motion](../motion.md#named-motions)). With reduced motion, it gets one fade when it opens.
7. With forced colors, the rules of the sheet apply. The current letter has `Highlight`, `HighlightText` and an underline of 3 px ([Forced colors](../color/README.md#forced-colors), rule 4).
8. At 200% text, each text of a letter button wraps and no button has a fixed width. The grid has 2 columns or more in a window of 320 px, also at 200% text. At that size, 2 columns of 4.25 rem and their gap take the full width of the body, so an edge or a scroll bar leaves too little room for them. Thus, where 2 columns of 4.25 rem do not fit, each column is narrower than 4.25 rem. The sheet scrolls up and down inside, and rule 6 of the sheet applies to its bar. The build measures the bar for that rule, because its height is not fixed. At 320 px with 200% text, the title has 3 lines in a wide font. While "Close" has the focus from the keyboard, the whole bar is in view. This is also true in a low sheet, where the bar scrolls with the body. The sheet has no sideways scroll at 320 px with 200% text.
9. The sheet opens only after a press on a letter heading. It does not open by itself (rule 8 of the sheet).
10. **The current letter has a sign that is not a color: the underline of its letter.** The fill and the edge alone are a weak mark, because the edge of each other letter button is only 1 px thinner. The underline is the sign that the current letter has with forced colors (rule 7). It has the color of the letter, so its pair is pair 12 of [the pair list](../color/pairs.md#the-list). The mockups do not draw it ([R25](../changing-the-standard.md#open-decisions)).
11. **The sheet does not stay open on a page that does not show the list.** The page below is inert while the sheet is open (rule 1 of the sheet). Thus the sheet closes when a move in the history shows another page. It also closes when the list goes out of view in a window that gets narrow. These are not closes by the learner, which rule 3 lists. The heading button does not take the focus then. The focus goes to the heading or to the row that has it on the new page with no sheet. This is an exception to rule 2 of the sheet, which gives the focus back to the control that opened the sheet. The [dictionary spec](../../specs/dictionary.md) has the 2 cases (its section 16.6, rule 4).

### States of the word list

The spec says when each state applies and gives its message (its section 16.4). This table gives the look.

| State | Rule |
| --- | --- |
| Loading | The title, the text "Loading the dictionary…" and the [loading block](feedback.md#loading-block) in the place of the list, with motion 13. The text is in the status line, and it is in view all the time. The field and the check box work from the moment when they show. Rules 1 to 3 below give the look and the size of the block |
| List | The status line and the letter parts. The list comes in with motion 16, one time ([The entrance of the dictionary word list](../motion.md#the-entrance-of-the-dictionary-word-list)) |
| Empty: the check box is on, and the learner has no learned word | The status line says "You have no learned words yet. Words that you learn in a lesson come here." The second button "Show all words" is below the status line. The page has no letter heading, no zero and no empty box ([The first run](../patterns/README.md#the-first-run), rule 6). The check box stays on |
| Empty: the check box is on, and each learned word is a word that the list does not show (a Telugu digit) | The same look as the empty state above, with the text "No learned words to show here yet. Words that you learn in a lesson come here." |
| The learned words cannot be read | The same look as the empty state, with the text "Your learned words could not be read." The page does not say that the learner has no learned words |
| Error: the code of the list does not load | The field and the check box stay, and search works. In the place of the list: an error text with the alert icon in `--c-color-wrong-text`, and the main button "Try again" ([Error block](feedback.md#error-block), rule 6). The text is an alert (`role="alert"`), and the status line is empty. After a press on "Try again", the button goes away, and the focus goes to the `h1` of the page (spec, section 16.4). The text is in [Words](../words.md#texts-of-the-dictionary-word-list) |
| No pack, or the search index fails | The page is an [error block](feedback.md#error-block) with "Try again", and it has no list (spec, section 11.3, rules 5 and 6) |
| Offline | No difference. The list needs no network after the first download, and the page has no banner ([Offline](../patterns/README.md#offline)) |
| Draft | The row of a word that a native speaker did not check has the tag "Unverified" ([Draft content](../patterns/README.md#draft-content), rule 2). Today each row has it. The human decided that the tag stays on each row |
| Search | The results take the place of the list at once, with no motion. The letter headings are not in the page. When the learner empties the field, the list shows again from its first letter |
| Current row (desktop) | The row of the open entry has the current look of the [dictionary result](#dictionary-result) and `aria-current="true"`. The list does not move when a word opens |
| 200% text | Rule 4 of the letter heading applies: at 360 px the heading has 2 lines. Each row grows, and no script word is smaller than at 100% text. [Pinned parts](../layout-navigation.md#pinned-parts), rule 9, says when the heading stays pinned. The list has no sideways scroll at the sizes of [Small windows and large text](../layout-navigation.md#small-windows-and-large-text) |
| Forced colors | Rule 8 of the letter heading and rule 7 of the sheet. A row has an edge of `CanvasText`, and the current row has a left edge of 6 px in `Highlight`. Each tag keeps its words, its icon and its edge |
| Reduced motion | The list shows at once in its end state. The loading blocks do not fade ([Reduced motion](../motion.md#reduced-motion)) |

1. **One loading look.** From the press on the place "Dictionary" to the list, the learner sees one look: the title, the text "Loading the dictionary…" and the 3 blocks. The look does not change while the code of the page loads and while the words load. No frame is blank, and no frame shows the empty state or words that the filter then removes.
2. **No part moves when the list comes in.** Each block has the height of a row with 2 lines: line 1 in `--c-script-size-list` with `--s-script-leading`, and line 2. With the Telugu skin this is 5.5 rem. The space above the first block has the height of a letter heading and its gap: `--c-size-control` and `--c-space-2`. Thus the first block and the first row have the same place and the same height. A part above the list that is not there yet keeps its place (rule 3 of the loading block).
3. If the words are ready when the page opens, no loading block shows (rule 4 of the loading block).
4. **No scroll during a change.** The page does not scroll while the focus is in the search field or on the check box ([Search field](input.md#search-field), rule 5).
5. A change of the check box shows at once and with no motion. The list starts at its first letter, the focus stays on the check box, and the status line says the new count and "A to Z".
6. When the learner learns a word while the list is in view, the row comes in at its place with no motion. The row in view and the focus do not move (spec, section 16.4, rule 6).
7. After "Back" from a word, the list shows the same place with no motion, and the row of the word has the focus (spec, section 16.5). The pinned heading does not cover that row ([Pinned parts](../layout-navigation.md#pinned-parts), rule 9).

### Tests of the word list

The list gets the checks of these tests of [Accessibility](../accessibility.md#tests): reduced motion (test 2), forced colors (test 3), split words (test 4), sideways scroll (test 5), axe (test 6), script word size at 200% text (test 7), keyboard only (test 8), NVDA (test 9) and TalkBack (test 10). The build has these tests also:

1. **No scroll during a change:** a Playwright test puts the focus on the control and makes the change. It changes the check box, types a query, and empties the field. After each change, the control is at the same place in the window.
2. **The way to the letter control,** with the keyboard only, in Chromium and in Firefox: from a word in the middle of the list to the button of its letter heading, into the sheet, to a far letter, and to the heading button of that letter. The Escape key, "Close" and a press on the scrim each close the sheet. The focus is then on the heading button that opened it, and the list is at the same place as before. A press that starts in the sheet and ends on the scrim does not close the sheet. After a jump, the start of the letter part is at the top of the part that scrolls, also after the heading button has the focus.
3. **No pinned part covers the focus:** [Tests for pinned parts](../accessibility.md#tests-for-pinned-parts), rule 5.
4. **No part moves:** a Playwright test measures a layout shift of 0.05 or less from the first paint of the page to the ready list.
5. **The entrance:** the motion plays one time. It does not play after "Back", after a change of the check box, after a search or after an emptied field. A row takes a press and the focus while it moves. Only `opacity` and `transform` change.
6. **The sheet at large text:** at 360 px and at 320 px with 200% text, the sheet has no sideways scroll, each letter button can come into view, and no part covers the control that has the focus. The same test runs in a low sheet, at 740 by 360 px with 200% text. There the bar scrolls with the body. "Close" is fully in view when it gets the focus after the last letter. The test reads the height of the bar from the page.
7. **NVDA and TalkBack:** the arrival, the letter headings with their names, one row, the jump with the sheet, the status line after a change of the check box, and "Back" from a word.
8. **The sheet and another page:** a Playwright test opens the sheet and moves in the history, on a phone and on desktop. A second step makes the window narrow while the sheet is open beside an entry. After each step the sheet is closed, and the focus is on the heading or the row of the new page. The page then takes a press (rule 11 of the sheet "Go to a letter").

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

The lesson end lists the items of the lesson in a table. An item is a word, a letter, a phrase or an example. "Table of words" is the name of the component for each kind.

| Part | Value |
| --- | --- |
| Caption | "Words in this lesson", or the caption of the kind of the rows (rule 4). `--c-type-size-section`, `--c-type-weight-control` |
| Columns | "Word", "Romanization", "Meaning". The first column head is the noun of the kind of the rows (rule 4). The column heads are `--c-type-size-meta` in `--s-color-text-muted` |
| Row | A rule of `--c-shape-line-thin` in `--s-color-line-soft` below it. The romanization is `--c-type-weight-strong` |

1. In a narrow box (22 rem or less, or 30 rem or less for a table with long words) the table becomes a list of blocks. It keeps the roles `table`, `row` and `cell`, and the column heads stay for a screen reader.
2. The table shows the romanization and the meaning also when the helpers are off. It is the summary of the lesson.
3. A table of counts (the review end: "Right 7", "Wrong 2", "With a hint 1") has the label at the left and the number at the right, in `--c-type-size-strong`, `--c-type-weight-control`.
4. **The caption and the first column head name the kind of the rows,** with the rule of the review line that is above the table. A table of letters has "Letters in this lesson" and "Letter". A table of phrases has "Phrases in this lesson" and "Phrase". A table with 2 kinds or more has "Items in this lesson" and "Item". [Words](../words.md#texts-of-the-review-line-and-the-table-of-words) has each text and the rule for the kind. Reason: a screen reader says the column head with each cell, and "Word" before a letter is not true. The app today has "Words in this lesson" and "Word" for each kind, and bead OtherTongue-cdta.116 makes the change ([L10](../changing-the-standard.md#open-decisions)).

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
5. The group "About" holds the rows about the app itself. A row of this group is not a setting. If a row has a button, its hint says what the button shows or does.
6. The group "About" has the row "What's new": the name "What's new" in bold, the hint "The changes in each version of the app." and the second button "Show what's new" ([Words](../words.md#whats-new-texts)). The button opens ["What's new"](feedback.md#whats-new) with each release text of the build. When the popup closes, the focus goes back to the button. With no release text in the build, the row is not in the page.
7. The group "About" has the row "Festival dates": the name "Festival dates" in bold, and a hint with one sentence that names the government orders of the festival dates ([Words](../words.md#texts-of-the-festival-dates-row)). The row has no button.
8. A group with no row is not in the page. The page shows no empty card.
9. The group "Motivation" (stage 2) has 2 settings, in this order: "Daily goal" and "Show the day count". "Daily goal" is a radio group in a `fieldset`, with its name as the `legend`, its hint below the name, and the choices "Off", "10 answers", "20 answers" and "30 answers". "Show the day count" is a check box with its name as its label. The hint of each setting is the description of its control (`aria-describedby`). The 2 settings sync, so each hint ends with "Saved with your progress." The exact texts are in [Words](../words.md#texts-of-the-day-counts-and-the-daily-goal), and the rules are in [Motivation](../patterns/motivation.md#stage-2).
10. **A person with no account** has these groups, in this order: "On this device" (the [device panel](feedback.md#device-panel), in the place of "Sync"), "Motivation", "Festivals", "Account", "This device", "Reading", "About". The group "Account" has 3 rows: "Sign in", "Create an account" and "Delete my progress". Each row has a hint and one control. "Sign in" and "Create an account" are links with the button look, and "Delete my progress" is a button. The page has no username, email address, recovery codes or sign-out ([Use without an account](../patterns/guest-mode.md)).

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
