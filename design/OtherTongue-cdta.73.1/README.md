# Alphabetical word list on the dictionary landing page: 3 options

- **Bead:** OtherTongue-cdta.73.1. The choice bead is OtherTongue-cdta.73.2.
- **Date:** 2026-12-25
- **Status:** Options ready for the human to choose. The `accessibility` agent reviewed the first version (commit 8bfd4f1b) on 2026-12-25. This version has the fixes. See [Accessibility notes](#accessibility-notes).
- **Designer:** the `ux-designer` agent ran with the model fable, as the human asked.
- **Inputs:** bead cdta.73 (the feature), bead cdta.73.2 (the 4 answers of the owner, 2026-12-25), version 4 of the [design standard](../../docs/design-standard/README.md), the [dictionary spec](../../docs/specs/dictionary.md) sections 5, 8, 9 and 11, and the dictionary page of `apps/web`.
- **Telugu text.** Each word comes from `content/te/`. The mockups show the 287 words that the pack ships (the 55 drafts are not there). The sample learner has 54 learned words. No native speaker has verified the words.
- **Generated markup.** A script that is not in the repo makes the 3 HTML files. Nobody edits them by hand. The build copies the design, not the markup. In these files a letter heading is an `h4`, because the option page uses the levels 1 to 3. In the app it is an `h2`.

## How to open

Open `option-a.html`, `option-b.html` and `option-c.html` in a browser. Each file is self-contained: inline CSS, inline SVG, one inline script, no network.

- Each screen has 4 frames: phone light, phone dark, desktop light, desktop dark. A phone frame is 360 px wide. The script makes the dark frames and the desktop frames from the first frame. With JavaScript off, a screen shows only the frame "Phone, light", and screen 5 of A and B has no list (the script copies the list of screen 4 there, so that each file stays below 500 KiB).
- A frame scrolls. Scroll a frame to see the list move below the pinned parts.
- The "Page tools" hide a kind of frame and show the reduced-motion version.
- Screen 2 plays the entrance motion when it comes into view. "Replay the motion" plays it again.
- On screen 4 the controls of the list work: the letter headings and the sheet of letters (A), the index and the letter headings (B), the drawers (C). The sheet of A opens as a modal dialog in its frame. Screen 5 of A is a drawing of the open sheet.
- Screen 3 of B has 2 more frames: a learner with no learned word from O to R, to show a range that is off.

## Screens

The 3 files have the same screen numbers.

| No. | Screen |
| --- | --- |
| 1 | Loading |
| 2 | The list just after the load (the entrance motion) |
| 3 | Only learned words (the default) |
| 4 | All words, with the tag "Learned" |
| 5 | The way to a far letter |
| 6 | A learner with no learned words |
| 7 | A learner with 1 to 5 learned words |
| 8 | A search with results |
| 9 | The return from a word |
| 10 | 200% text at 360 px |

After screen 10, each file has the row of its entrance motion for the motion table of the standard.

## What the standard answers

The mockups apply these answers. They are not options.

| Point | Answer of the standard |
| --- | --- |
| The row of a word | "Dictionary result" ([content components](../../docs/design-standard/components/content.md)) |
| The field, the check box, the button "Show all words", the status line | "Search field", "Check box" ([input components](../../docs/design-standard/components/input.md)), "Status line" ([feedback components](../../docs/design-standard/components/feedback.md)) |
| The page, the 2 columns on desktop, the place bar, the view control "Words" and "Culture notes" | Template "List" and the places ([layout and navigation](../../docs/design-standard/layout-navigation.md)) |
| Loading | "Loading block" and motion 13: a text in view and 3 blocks of the size of the rows. No spinner. The page does not jump: the first block and the first row have the same place and height (measured) |
| Error, offline, empty | "States of a page" and "The first run" ([patterns](../../docs/design-standard/patterns/README.md)): a new learner sees no zero and no empty box |
| The sheet of option A | "Sheet and side panel" ([feedback components](../../docs/design-standard/components/feedback.md)): a native modal dialog with a title of heading level 2 and the button "Close". The Escape key closes it, and the focus goes back to the control that opened it. Motion 11 |
| A control that is off (a range of B with no word) | "States of a control" ([components](../../docs/design-standard/components/README.md)): `aria-disabled="true"`, the control stays in the tab order, and a press does nothing |
| Tags | "Tag" ([action components](../../docs/design-standard/components/actions.md)). "Unverified" is on each word that no native speaker has checked (dictionary spec, 11.1) |
| Telugu text | The sizes, the line height and the wrap rule of [type](../../docs/design-standard/type.md). A word in a link gets smaller until it fits. It is never below 22 px |
| Reduced motion | [Motion](../../docs/design-standard/motion.md), rule 2: a part that comes in shows at once in its end state |
| Colors, both themes, forced colors, targets of 44 px | The tokens and [accessibility](../../docs/design-standard/accessibility.md) |

## What is the same in the 3 options

The owner gave the first 4 answers on 2026-12-25 (bead cdta.73.2).

1. The order is A to Z by the romanization that each row shows.
2. No keyboard opens on arrival. A second tap on "Dictionary" goes to the search field.
3. A tap on a word opens the word page that exists. There is no quiz.
4. A learner with no learned words sees a short text and the button "Show all words". The check box stays on.

The designer added these points. Each one is in the 3 options.

- **Status line.** "54 learned words, A to Z." and "287 words, A to Z." The line says the order, so a screen reader user hears it.
- **Empty state.** The status line says "You have no learned words yet. Words that you learn in a lesson come here." The button "Show all words" is below it (dictionary spec, section 8, rule 6).
- **End of a learned list.** The text "Words that you learn in a lesson come here." and the button "Show all words" are after the last word.
- **No scroll during a change.** The page does not scroll while the focus is on the check box or in the search field. The control that the learner uses keeps its place. The results, or the list, show below it.
- **Names for a screen reader.** Each letter heading, each drawer and each letter of the sheet has the name "Letter A, 9 words", then its action if it has one. The visible text is the letter and the count.
- **Order in a row.** The tags show at the end of line 1. In the markup they are after the meaning, so a screen reader says the word, the romanization, the meaning and then the tags.
- **Tag "Learned".** In the list of all words, a learned word has a tag with the check mark. The tag has the neutral look (`--s-color-text` on `--s-color-card`). It does not have the green of "Done", because that color says "correct" in a lesson.
- **Short lists.** The control for a far letter shows only when the list has 20 words or more (A and B). Below that, a letter heading is plain text and not a button. In C each drawer is open when the list has 24 words or fewer.
- **Desktop.** The entry stays in view while the list scrolls. Today the 2 columns scroll together, so the entry goes out of view in a long list.
- **Motion.** The entrance plays one time, after the first load of a visit. It does not play after a return from a word, a change of the check box, or a search. If the words are ready when the page opens, no loading block shows.
- **Jump to a letter.** The list goes to the letter part at once, with no motion. The focus goes to the button of the heading of that letter (A and B). The address of the page does not change.

## Comparison

| Question of the brief | A: Sticky letters | B: Thumb index | C: Letter drawers |
| --- | --- | --- | --- |
| 1. How the list is divided | A heading for each letter (letter and count). The heading of the letter in view stays at the top. The heading is a button | A plain heading for each letter. It scrolls with the list. The heading is a button that goes back to the index. The rows of one letter are one box | A drawer for each letter, with the shape of a unit header and one fill. Nothing stays in view |
| 2. The way to a far letter | Each letter heading is a button "Go to a letter". It opens a sheet (a modal dialog) with each letter. 2 taps. Targets of 56 px or more in the sheet | A pinned index of 6 letter ranges. 1 tap, then a short scroll. Targets of 44 px or more. The range in view has a solid fill | The closed drawers are the index. Scroll about 3.5 screens and open one. Drawers of 52 px or more |
| 3. How much a row shows | The row of the standard, no change. The word at 30 px | A compact row: the same 2 lines, the word at 22 px | A tile, 2 in a row: the word at 26 to 30 px, the helpers and the tags below it |
| 4. The entrance | The first 7 rows rise 12 px with a fade, one after the other. 595 ms | The index and the list fade in as one part. 280 ms | The drawers come in one after the other, then the tiles of the open letter grow in with a small spring. 595 ms |
| 5. Search, and the check box | The results take the place of the list. The headings go away. The page does not scroll while the focus is on the check box or in the search field: the control that the learner uses keeps its place | The results take the place of the list and of the index. The results are the standard row. The page does not scroll while the focus is on the check box or in the search field: the control that the learner uses keeps its place | The results take the place of the drawers. The results are the standard row. Each drawer stays open or closed. The page does not scroll while the focus is on the check box or in the search field: the control that the learner uses keeps its place |

Measured in Chromium, in the phone frame (360 px wide, 604 px for the part that scrolls):

| Measure | A | B | C |
| --- | --- | --- | --- |
| Words fully in view on arrival | 2 | 2 | 2 |
| Words fully in view in the middle of the list | 3 to 5 | 6 | 4 to 6 (in open drawers) |
| Height of the list of all 287 words | 30,918 px (51 screens) | 22,240 px (37 screens) | 5,549 px with one letter open (9 screens). 30,167 px with each letter open |
| Height of the pinned part in the list, 100% text | 48 px | 61 px | 0 |
| Height of the pinned part in the list, 200% text | 107 px | 217 px | 0 |
| Tab stops in the list of all words on arrival | 309 (287 words and 22 headings) | 315 (287 words, 22 headings and 6 ranges) | 54 (22 drawers, the 31 words of the open letter and "Open all letters") |

At 200% text on this phone, the top bar and the place bar take 390 px of 744 px. That is more than 50%, so rule 1 of "Pinned parts" already stops each pin. The frames of screen 10 draw the parts as pinned, to show their size.

On arrival each option shows only 2 words, because the title, the view control, the field, the check box and the status line take 375 px. See [open point 3](#open-points-for-the-human).

## Option A: Sticky letters

**Idea.** One long list with the row of the standard. The letter of the words in view stays at the top. Each letter heading is a button that opens a sheet with each letter.

**Strengths**

1. The row is the standard "Dictionary result" with no change. The list and the search results have one form. This option adds the least CSS to a screen that has 0.5 KiB left of its 8 KiB limit.
2. The learner always sees the letter of the words in view. Each of the 22 letters is 2 taps away, on a target of 56 px or more. The sheet also shows the count of words of each letter. Each letter heading is the button, so a keyboard user gets to it from each letter part, also when nothing is pinned.
3. The Telugu word is at 30 px, the best size to read the script. The entrance puts the first rows in place one after the other, as the list of gains does at the end of a lesson.

**Weaknesses**

1. The fewest words in view: 3 to 5 on a phone. The list of all words is 51 screens long.
2. The sticky heading is a pinned part on top of the part that scrolls. Rule 5 of "Pinned parts" does not permit that today. At 200% text on a phone nothing is pinned. The heading then has 2 lines (107 px), and the learner scrolls to a heading to get to the button.
3. A far letter costs 2 taps and an overlay. The sheet covers the list, and it adds focus work (the focus goes into the sheet and back to the heading). The text "Go to a letter" is in each letter heading, so the learner sees it many times in a list of short letters.

**Suits.** A learner who reads the script slowly and wants each word large. A learner who scrolls for pleasure and goes to a far letter only now and then.

**Additions to the standard that A needs**

- "Pinned parts": a pinned part in the part that scrolls (the letter heading). While the heading is pinned, the part that scrolls has a `scroll-padding-top` of the height of the heading, so the heading does not cover the control that has the focus. The heading counts for the 50% of rule 1.
- A component "Letter heading": a heading of level 2 that holds one button over its full width. The button shows the letter (`--c-type-size-heading`), the count and, at its end, the grid icon and the text "Go to a letter" in `--s-color-accent-text` with an underline. A rule is below. The name of the button is "Letter M, 28 words. Go to a letter". The button is `--c-size-control` high or more. When the heading is too narrow, the text "Go to a letter" goes to a second line. No separate button and no special rule for a narrow list exist.
- The focus ring of the heading button is inside the button (an `outline-offset` of minus `--c-shape-focus-width`). The heading is at the edge of the part that scrolls, and that edge cuts a ring outside.
- In a list of fewer than 20 words the heading is plain text with the name "Letter N, 1 word".
- The sheet "Go to a letter" is the "Sheet and side panel" of the standard with no change: a native modal dialog, the title "Go to a letter" (`h2`), the button "Close". The Escape key and "Close" close it, and the focus goes back to the heading button that opened it. Its body is a grid of buttons, one for each letter that has words, with the count. The name of a button is "Letter A, 31 words". The letter of the heading that opened the sheet has `aria-current`. After a press on a letter, the sheet closes, the list shows that letter part, and the focus goes to the button of its heading.
- Motion 15, row A (below).

| No. | Moment | What moves | Time | Easing | With reduced motion |
| --- | --- | --- | --- | --- | --- |
| 15 | The word list comes in after the load | The loading blocks go away at once. The heading of the first letter and the first 7 rows rise 12 px with a fade, one after the other, with `--c-motion-stagger` between them. Each other row is there at once | `--c-motion-step` for one row. 595 ms for all | `--c-ease-enter` | None |

## Option B: Thumb index

**Idea.** A dense list with a compact row, and an index of 6 letter ranges that stays in view, as the thumb index of a paper dictionary.

**Strengths**

1. The most words in view: 6 on a phone, 6 to 8 on desktop. The list of all words is 28% shorter than in A.
2. One tap goes to a far range, with no overlay. The index always marks the range of the words in view with a solid fill. A press on a letter heading moves the focus back to the index, so a keyboard user does not go back through each word.
3. The entrance is one fade of one part. It changes only the opacity, so it has the lowest cost on a slow phone. The row is near the "Word list" of the standard (a word, its helpers, a rule between the rows).

**Weaknesses**

1. The Telugu word is at 22 px, the smallest size that the standard permits. That is hard for a learner who still learns the script. The page has 2 row forms, because the search results are the standard row.
2. A range is coarse. One tap goes to the start of a range, then the learner scrolls: "D–I" has 46 words. With 5,000 words a range has about 830 words, so the index then needs a second level.
3. The index is a new pinned part on top of the part that scrolls (61 px). At 200% text it is 217 px high and wraps to 2 rows, so rule 1 of "Pinned parts" stops the pin. It is then in view only at the top of the list, and a press on a letter heading goes back to it. The ranges also need a rule for each content pack. This option needs the most new parts: the index, the compact row, and the heading button with its script.

**Suits.** A learner who reads the script with ease and wants to scan many words. A learner who uses the dictionary as a reference more than as a place to read.

**Additions to the standard that B needs**

- "Pinned parts": a pinned part in the part that scrolls (the index), with the same `scroll-padding-top` rule as A.
- A component "Thumb index": a `nav` with the name "Letters" and 6 buttons of 44 px or more. The range in view has `aria-current` and the solid fill of the current place in the place bar (`--s-color-accent` with `--s-color-on-accent`). A range with no word in the list is an off button: `aria-disabled="true"`, the off look, its place and its tab stop. The ranges come with the content pack. They do not change with the check box. The script moves the list and the focus. The address of the page does not change.
- A variant "compact" of "Dictionary result": the 2 lines of the standard row, the word at `--s-script-size-min`, the rows of one letter in one box with a rule of `--c-shape-line-thin` between them.
- A component "Letter heading", plain form: a heading of level 2 that holds one button of `--c-size-target` or more. The button shows the letter in `--s-color-accent-text`, a rule, the count and an arrow up. Its name is "Letter N, 36 words. Back to the letters". The text "Back to the letters" shows while the button has the keyboard focus or the pointer is on it. A press moves the focus to the range of that letter in the index. In a list of fewer than 20 words the heading is plain text.
- Motion 15, row B (below).

| No. | Moment | What moves | Time | Easing | With reduced motion |
| --- | --- | --- | --- | --- | --- |
| 15 | The word list comes in after the load | The loading blocks go away at once. The index and the list fade in as one part. Nothing changes its place | `--c-motion-step` | `--c-ease-fade` | None |

## Option C: Letter drawers

**Idea.** Each letter is a drawer with the shape of a unit of the path. A closed drawer shows 3 of its words. An open drawer shows word tiles in 2 columns.

**Strengths**

1. The shortest page: the 22 letters are about 3.5 screens when they are closed. The drawers are the overview and the index. No part is pinned and no overlay opens, so the rules of "Pinned parts" do not change.
2. The page has the look of Learn (unit headers and tiles). A closed drawer shows 3 Telugu words, so the learner sees the language before a tap. The entrance is the richest of the 3.
3. Only the open letters are in the page. A pack of 5,000 words does not make a long page or a slow scroll.

**Weaknesses**

1. The learner cannot scroll through all the words until a press on "Open all letters". Each letter costs a tap. The owner asked for a list to scroll through. With each letter open, the list is as long as in A. The search of the browser in the page and a screen reader do not find a word in a closed drawer.
2. The page has 2 forms of a word (tiles in the list, rows in the results). This option adds the most CSS and script (the state of each drawer, the return from a word, the rule that fills a hole before a full-row tile) to a screen that has 0.5 KiB left of its 8 KiB limit.
3. The drawer has the shape of a unit header, but a letter is not a unit. That can mislead. A tile with a long word or a phrase takes the full row, so the grid has an irregular rhythm. A screen reader does not read the preview (the words are in the drawer).

**Suits.** A learner who knows which letter a word starts with and goes there directly. A learner who likes the look of the Learn page more than a long list.

**Additions to the standard that C needs**

- A component "Letter drawer": a button with `aria-expanded` in a heading of level 2, with one soft fill (`--s-color-accent-soft`) for each letter, the letter, the count and a preview of 3 words while it is closed. Its name is "Letter A, 9 words". This is a new use of the shape of the "Unit header" outside Learn. The 3 fills of the unit header are not used: 3 fills in one list look like 3 states.
- A variant "tile" of "Dictionary result": the word (`--c-script-size-list`, with the fit of the wrap rule), the romanization, the meaning, the tags. A learned word in the list of all words has the round mark of a done "Word tile" and the tag "Learned". A long word or a phrase takes the full row.
- The quiet button "Open all letters" and "Close all letters", and the rule for the drawers that are open on arrival.
- Motion 15, row C (below).

| No. | Moment | What moves | Time | Easing | With reduced motion |
| --- | --- | --- | --- | --- | --- |
| 15 | The word list comes in after the load | The loading blocks go away at once. The first 8 letter drawers fade in and grow from 96%, one after the other, with `--c-motion-stagger` between them. Then the tiles of the open letter grow from 92% as one group, with a small spring | `--c-motion-step` for one drawer. `--c-motion-open` for the tiles. 595 ms for all | `--c-ease-enter`, `--c-ease-pop` | None |

## Additions to the standard that each option needs

Bead cdta.73.4 changes the standard after the choice. These additions are the same for the 3 options.

1. One row for motion 15 in the motion table (the row of the chosen option).
2. The tag "Learned" in the table of tags: `--s-color-text`, `--s-color-card`, the check mark. "Learned" also goes to the fixed terms of [words](../../docs/design-standard/words.md).
3. "Dictionary result": the place of the tags. They are at the end of line 1. They go below the word when the word leaves no room. In the markup they are after the meaning.
4. The texts of the status line and of the empty state (see [What is the same](#what-is-the-same-in-the-3-options)). "You have no learned words yet." goes to the text budgets of [words](../../docs/design-standard/words.md).
5. Template "List" on desktop: the entry stays in view while the list scrolls.
6. "States of a page": the end of a learned list has a text and the button "Show all words".
7. "Search field": the page does not scroll while the focus is on the check box or in the search field.
8. The name of a letter control: "Letter A, 9 words", then the action if the control has one.

## The order: romanization against Telugu letters

The mockups use the order of the romanization (answer 1 of the owner). This table shows the same learned words in the 2 orders, so the owner can compare them.

| Order A to Z by romanization (drawn) | | Telugu letter order (not drawn) | |
| --- | --- | --- | --- |
| A | <span lang="te">ఆరు</span> (aaru), <span lang="te">అది</span> (adi), <span lang="te">ఐదు</span> (aidu), <span lang="te">అక్క</span> (akka), <span lang="te">అమ్మ</span> (amma), <span lang="te">అమ్మమ్మ</span> (ammamma), <span lang="te">అన్న</span> (anna), <span lang="te">అన్నం</span> (annam), <span lang="te">అవును</span> (avunu) | <span lang="te">అ</span> | <span lang="te">అక్క</span> (akka), <span lang="te">అది</span> (adi), <span lang="te">అన్న</span> (anna), <span lang="te">అన్నం</span> (annam), <span lang="te">అమ్మ</span> (amma), <span lang="te">అమ్మమ్మ</span> (ammamma), <span lang="te">అవును</span> (avunu) |
| B | <span lang="te">బాగున్నాను</span> (baagunnaanu), <span lang="te">బామ్మ</span> (bamma) | <span lang="te">ఆ</span> | <span lang="te">ఆరు</span> (aaru) |
| C | <span lang="te">చాలా</span> (chaala), <span lang="te">చెల్లి</span> (chelli), <span lang="te">చెప్పు</span> (cheppu), <span lang="te">చూడు</span> (choodu) | <span lang="te">ఇ</span> | <span lang="te">ఇది</span> (idi), <span lang="te">ఇల్లు</span> (illu), <span lang="te">ఇవ్వు</span> (ivvu) |
| D | <span lang="te">ధన్యవాదాలు</span> (dhanyavaadaalu) | <span lang="te">ఎ</span> | <span lang="te">ఎక్కడ ఉంది?</span> (ekkada undi), <span lang="te">ఎనిమిది</span> (yenimidhi), <span lang="te">ఎలా ఉన్నారు?</span> (elaa unnaaru), <span lang="te">ఎవరు</span> (evaru) |
| E | <span lang="te">ఏడు</span> (edu), <span lang="te">ఎక్కడ ఉంది?</span> (ekkada undi), <span lang="te">ఎలా ఉన్నారు?</span> (elaa unnaaru), <span lang="te">ఏంటి</span> (enti), <span lang="te">ఎవరు</span> (evaru) | <span lang="te">ఏ</span> | <span lang="te">ఏంటి</span> (enti), <span lang="te">ఏడు</span> (edu) |
| I | <span lang="te">ఇది</span> (idi), <span lang="te">ఇల్లు</span> (illu), <span lang="te">ఇవ్వు</span> (ivvu) | <span lang="te">ఐ</span> | <span lang="te">ఐదు</span> (aidu) |
| K | <span lang="te">కాదు</span> (kaadu), <span lang="te">కొంచెం</span> (konchem), <span lang="te">కుటుంబం</span> (kutumbam) | <span lang="te">ఒ</span> | <span lang="te">ఒకటి</span> (okati) |
| … | … | <span lang="te">క</span> | <span lang="te">కాదు</span> (kaadu), <span lang="te">కుటుంబం</span> (kutumbam), <span lang="te">కొంచెం</span> (konchem) |
| Y | <span lang="te">ఎనిమిది</span> (yenimidhi) | <span lang="te">చ</span> | <span lang="te">చాలా</span> (chaala), <span lang="te">చూడు</span> (choodu), <span lang="te">చెప్పు</span> (cheppu), <span lang="te">చెల్లి</span> (chelli) |

What the table shows:

- The romanization order needs no knowledge of the script. It mixes the Telugu letters: A holds words that start with <span lang="te">అ</span>, <span lang="te">ఆ</span> and <span lang="te">ఐ</span>.
- The letter follows the romanization that the content gives. Thus <span lang="te">ఎనిమిది</span> (yenimidhi) is at Y, far from the other words that start with <span lang="te">ఎ</span>.
- The Telugu order has more than 40 possible headings, and a learner must know the order of the letters. It helps a learner who reads the script.

## Scale and limits

- **5,000 words.** In A and B each word is in the page (about 15 elements for each word). The list then needs a way to skip the letters that are out of view. The accessibility review asks for a native heading and a native list for each letter and no windowed list. `content-visibility: auto` on each letter part is permitted. `architect-frontend` decides. In C only the open letters are in the page.
- **A large letter.** A keyboard user gets from a word to the heading of its letter with Shift+Tab, one press for each word between them. In this pack the largest letter has 36 words. With 5,000 words a letter can have some hundred words. Bead cdta.73.3 decides if the list then needs a second control (A and B).
- **No inline style.** No option needs one. The fit of a word in a link needs the width of the word. The mockups use a class for each width. The app already fits a word of the path with `apps/web/src/lib/path/word-fit.ts`, which sets a custom property from script. The rows can use it.
- **Size of the screen.** The screen has 7.5 KiB of its 8 KiB limit. A adds the least code, then B, then C.
- **A slow phone.** Each entrance changes only `opacity` and `transform`, on 9 parts or fewer. B changes one part.

## Recommendation

**Option A, "Sticky letters".**

1. It is the nearest to the wish of the owner: "a scrollable alphabetical list" so that a learner "can scroll through and tap a word to review it without searching" (bead cdta.73). The page is one list from the first moment. C hides the words behind a tap for each letter.
2. It is the nearest to the design standard. The row is the "Dictionary result" with no change, so the list, the search results and the row that is open on desktop are one form. B and C each add a second form of a word.
3. It needs the smallest change to the app and to the standard: a heading that is a button, and one sheet that is the "Sheet and side panel" of the standard. That matters for a screen that is 0.5 KiB below its size limit.
4. Its entrance gives the pleasing load that the owner asked for, with a motion that the app already has at the end of a lesson (lines that rise 12 px one after the other). It is calm, and it is not a game effect.
5. The accessibility review has the same first choice: A, then C, then B. It found one major problem that only A had (A1: no way back to the letter control for a keyboard user). The mockups now fix it: each letter heading is the button. No major finding stays open for A.

The cost of A is the count of words in view (3 to 5 on a phone), and the most tab stops on arrival. If the owner wants more words in view, the compact row of B can replace the row of A in a later change. The navigation of A does not change then. But the accessibility review found the word of 22 px of that row hard to read (B3), so that change needs its own decision.

Choose B if density is more important than the size of the script. B keeps one major finding: the Telugu word of 22 px is hard to read (B3). B is also the most work.

Choose C if the look of Learn and a short page are more important than a list to scroll through. C keeps one major finding: the words are hidden behind one tap for each letter (C1). The alternative is that each drawer is open on arrival. Then the page is as long as in A, and C has no advantage in length.

## Open points for the human

1. **"Unverified" on each row.** Each of the 287 words has the tag today, because no native speaker has verified a word (dictionary spec 11.1, ADR-0006). It is the largest source of noise in each option, and it costs B and C a line in some rows. The mockups obey the rule. A change to the rule is a decision of the owner.
2. **The romanization helper is off.** The order and the letter headings still follow the romanization, which the learner then does not see. Bead cdta.73.3 (the spec) decides what the list does then.
3. **2 words on arrival.** On a phone of 360 by 740 px, the parts above the list take 375 px. The options do not change these parts, because the standard owns them. A change (for example, no hint line below the field label) is a separate decision.
4. **The entry stays in view on desktop.** Each option draws it. It is a change to the page template "List".
5. **The look of the tag "Learned".** Neutral with a check mark, not the green of "Done".
6. **The limits for a short list.** 20 words for the far-letter control (A, B). 24 words for "each drawer is open" (C).
7. **A word at a letter that its script does not suggest.** <span lang="te">ఎనిమిది</span> is at Y because its romanization is "yenimidhi". This is a content matter, not a design matter.
8. **The 2 major findings that stay open.** The word of 22 px in B (B3) and the hidden words in C (C1) are properties of these options. The [accessibility notes](#accessibility-notes) give them. For C, the alternative is that each drawer is open on arrival.
9. **A large letter with 5,000 words.** See [Scale and limits](#scale-and-limits). Bead cdta.73.3 decides.

## Accessibility notes

The `accessibility` agent reviewed the 3 options of commit 8bfd4f1b on 2026-12-25. Its verdict: no blocker, 6 major findings. Its order of preference is A, then C, then B.

The mockups of this version fix 4 of the 6 major findings. The 2 others (B3 and C1) are properties of an option, and the human weighs them. The `accessibility` agent did not review this version. The designer checked the fixes in Chromium (see [Checks](#checks)).

### Summary of the review

- **A:** one plain list, the large word of 30 px, one row form, a heading for each letter.
- **C:** the best option for a keyboard and for a switch on arrival (31 tab stops against 287 in the first version), and nothing is pinned. But the words are hidden.
- **B:** the smallest script, a weak mark for the current range, and the most work.

In this version, each letter heading of A and B is a button. That adds one tab stop for each letter (22 in the list of all words). The table of measures in [Comparison](#comparison) has the new counts.

### Findings

| Id | Level | Option | Finding | State |
| --- | --- | --- | --- | --- |
| All-1 | MAJOR | A, B, C | The list moved while the focus was in a control above it: a change of the check box kept the letter in view, and an empty search field brought the list back at a letter (WCAG 2.4.11 and 3.2.2) | Fixed in the mockups. Answer 5 and screen 8 of each option: the page does not scroll while the focus is on the check box or in the search field. The control that the learner uses keeps its place |
| All-2 | MINOR | A, B, C | The name of a heading joined the letter and the count ("A9 words") | Fixed in the mockups. Each letter heading, each drawer and each letter of the sheet has the name "Letter A, 9 words". Also a build item |
| All-3 | MINOR | A, B | A screen reader said "Unverified" before the romanization | Fixed in the mockups. In the markup the tags are after the meaning. The tags still show at the end of line 1. Also a build item |
| All-4 | MINOR | A, B, C | The empty state did not say that the learner has no learned words (dictionary spec, section 8, rule 6) | Fixed in the mockups. Screen 6: "You have no learned words yet. Words that you learn in a lesson come here." |
| A1 | MAJOR | A | A keyboard user or a switch user could not get back to "Go to letter" from the middle of the list (up to 200 presses of Shift+Tab). At 200% text the button was out of view | Fixed in the mockups. Each letter heading is the button "Go to a letter". From a word, the button is at most the words of one letter away (36 in this pack). The separate button is gone |
| A2 | MINOR | A | With the text spacing of WCAG 1.4.12 the button had 2 lines and covered the first row | Fixed in the mockups. The button is the heading. The text "Go to a letter" goes to a second line of the heading |
| A3 | MINOR | A | The sheet was not a modal dialog: no Escape key, the Tab key went out of it, it had no heading, and a link opened it | Fixed in the mockups. A button opens a native modal dialog with a title of level 2. The Escape key and "Close" close it, and the focus goes back to the heading that opened it |
| A4 | MINOR | A | The focus ring of a heading was cut off after a jump | Fixed in the mockups. The ring is inside the heading button |
| B1 | MAJOR | B | The same keyboard problem: no way back to the index from the middle of the list | Fixed in the mockups. Each letter heading is a button "Back to the letters". It moves the focus to the range of that letter in the index |
| B2 | MAJOR | B | The current range was hard to see: an edge of 3 px against 2 px, 1.31:1, and 1.11:1 with deutan color vision | Fixed in the mockups. The current range has the solid fill of the current place in the place bar. The fill against the fill of the other ranges: 4.93:1 light, 6.19:1 dark |
| B3 | MAJOR | B | The Telugu word of 22 px is hard to read | Open. It is a property of the option. The human weighs it |
| B4 | MINOR | B | A range with no word was an `a` element with no `href` and with `aria-disabled` | Fixed in the mockups. Each range is a button. A range with no word has `aria-disabled="true"`. Screen 3 of B draws it |
| B5 | MINOR | B | The visible text "A–C" differs from the name "Letters A to C" (WCAG 2.5.3) | Open. A build item |
| C1 | MAJOR | C | The words are hidden behind one tap for each letter. The search of the browser in the page and a screen reader do not find a word in a closed drawer | Open. It is a property of the option. The alternative is that each drawer is open on arrival. The human weighs it |
| C2 | MINOR | C | The 3 fills of the drawers look like 3 states | Fixed in the mockups. Each drawer has the same fill. Also a build item |

### Build requirements

These points are for bead cdta.73.3 (the spec), bead cdta.73.4 (the standard) and the build beads.

1. Each letter is a native heading of level 2 and a native list. The list of 5,000 words is not a windowed list. `content-visibility: auto` is permitted.
2. The full list replaces "Show 50 more". Add a link "Skip the word list".
3. After a jump, scroll the letter part and not the heading that is pinned. Then move the focus to the heading (in A and B: to its button).
4. Handle the jump to a letter in script. Do not change the history: a link to a part of the page starts `popstate`, and the page then moves the focus (B).
5. Set `scroll-padding-top` only while a part is pinned. Count the letter heading or the index in the 50% of rule 1 of "Pinned parts". Test a phone on its side.
6. On desktop the entry stays in view only while the window is high enough. A keyboard user can scroll the entry.
7. After a change of the check box, the status line says the new count and "A to Z".
8. C keeps the open drawers and the focus after a return from a word.
9. After "Show all words" at the end of a learned list, the focus goes to the first word (C: to the first drawer).
10. `qa` writes automated tests, and the build bead has the label `accessibility`. NVDA and TalkBack: the headings, the jump, the sheet, the status line. Playwright keyboard tests in Chromium and in Firefox: the way to the letter control, and that no pinned part covers the focus.
11. B5: the name of a range must contain its visible text (WCAG 2.5.3). Example: show "A to C", or make the name start with the visible text.
12. C2: each drawer has the same fill.
13. Names: each letter heading, each drawer and each letter of the sheet has the name "Letter A, 9 words", then its action if it has one.
14. Order: in the markup of a row, the tags are after the meaning.

### Not tested

- NVDA, TalkBack, VoiceOver and braille.
- Firefox and WebKit. After the fixes, the designer checked only the sheet of A in Firefox.
- A real phone.
- The sheet at 200% text.
- Keyboard use of the entry column on desktop.
- 5,000 words.

## Checks

Run on 2026-12-25 with Playwright and Chromium, on the 3 files of this version:

| Check | Result |
| --- | --- |
| Each screen at 360 px and at desktop width, light and dark. The designer looked at the pictures | Pass |
| Sideways scroll in a frame, and in the page at a window of 360 px | None |
| A control smaller than 44 by 44 px | None |
| A control outside its frame, or a Telugu word wider than its box (also at 200% text) | None |
| 200% text at 360 px: a Telugu word smaller than at 100% text | None |
| Loading to list: the first block and the first row (C: the first drawer) have the same place and height | Pass |
| The entrance motion plays. It changes only `opacity` and `transform` | Pass |
| Reduced motion (the page tool, and the setting of the system): no animation runs, the list shows at once | Pass |
| Contrast of each text in each frame (4.5 to 1, or 3 to 1 for large text) | No text below the limit |
| Forced colors, dark (2 screens for each option) | The current letter, the current range, the tags and the edges show |
| Network requests | None |
| Sideways scroll at 320 px, and at 320 px with the text spacing of WCAG 1.4.12 | None. No control covers a part of another control |
| A: the heading button with the keyboard. Enter opens the sheet as a modal dialog in its frame (phone and desktop). The Tab key stays in the dialog. The Escape key, "Close" and a press on the scrim close it, and the focus goes back to the heading. A press on a letter puts the letter part at the top and the focus on its heading button | Pass. The sheet also passed in Firefox |
| A: the focus ring of a heading button at the top edge of the part that scrolls | Fully in view (inside the button) |
| B: a range button moves the list and the focus. The heading button shows "Back to the letters" with the keyboard focus and moves the focus to the range of its letter. A press on an off range does nothing, and the range keeps the focus | Pass |
| Names in the accessibility tree of Chromium: letter headings, drawers, letters of the sheet, ranges, rows | "Letter A, 9 words. Go to a letter" (A), "Letter A, 9 words. Back to the letters" (B), "Letter A, 9 words" (C, sheet). A row: word, romanization, meaning, tags |
| Size of each file | Below 500 KiB (the largest is option B, 407 KiB) |

Not checked:

- Firefox, WebKit and a real phone.
- A screen reader.
- The scroll speed with 5,000 words.
- The font of the app. The frames use the Telugu font of the computer (Nirmala UI on the test computer), because a file has no outside asset. The app has its own Telugu font, so the width of a word can differ by a small amount.
