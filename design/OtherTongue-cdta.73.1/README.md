# Alphabetical word list on the dictionary landing page: 3 options

- **Bead:** OtherTongue-cdta.73.1. The choice bead is OtherTongue-cdta.73.2.
- **Date:** 2026-12-25
- **Status:** Options ready for the human to choose. The `accessibility` agent did not check them yet. See [Accessibility notes](#accessibility-notes).
- **Designer:** the `ux-designer` agent ran with the model fable, as the human asked.
- **Inputs:** bead cdta.73 (the feature), bead cdta.73.2 (the 4 answers of the owner, 2026-12-25), version 4 of the [design standard](../../docs/design-standard/README.md), the [dictionary spec](../../docs/specs/dictionary.md) sections 5, 8, 9 and 11, and the dictionary page of `apps/web`.
- **Telugu text.** Each word comes from `content/te/`. The mockups show the 287 words that the pack ships (the 55 drafts are not there). The sample learner has 54 learned words. No native speaker has verified the words.
- **Generated markup.** A script that is not in the repo makes the 3 HTML files. Nobody edits them by hand. The build copies the design, not the markup.

## How to open

Open `option-a.html`, `option-b.html` and `option-c.html` in a browser. Each file is self-contained: inline CSS, inline SVG, one inline script, no network.

- Each screen has 4 frames: phone light, phone dark, desktop light, desktop dark. A phone frame is 360 px wide. The script makes the dark frames and the desktop frames from the first frame. With JavaScript off, a screen shows only the frame "Phone, light".
- A frame scrolls. Scroll a frame to see the list move below the pinned parts.
- The "Page tools" hide a kind of frame and show the reduced-motion version.
- Screen 2 plays the entrance motion when it comes into view. "Replay the motion" plays it again.
- On screen 4 the controls of the list work: the sheet of letters (A), the index (B), the drawers (C).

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
| The sheet of option A | "Sheet and side panel" and motion 11 |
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
- **Empty state.** The status line says "Words that you learn in a lesson come here." The button "Show all words" is below it.
- **End of a learned list.** The same text and the button "Show all words" are after the last word.
- **Tag "Learned".** In the list of all words, a learned word has a tag with the check mark. The tag has the neutral look (`--s-color-text` on `--s-color-card`). It does not have the green of "Done", because that color says "correct" in a lesson.
- **Short lists.** The control for a far letter shows only when the list has 20 words or more (A and B). In C each drawer is open when the list has 24 words or fewer.
- **Desktop.** The entry stays in view while the list scrolls. Today the 2 columns scroll together, so the entry goes out of view in a long list.
- **Motion.** The entrance plays one time, after the first load of a visit. It does not play after a return from a word, a change of the check box, or a search. If the words are ready when the page opens, no loading block shows.
- **Jump to a letter.** The list goes to the letter at once, with no motion. The focus goes to the heading of the letter.

## Comparison

| Question of the brief | A: Sticky letters | B: Thumb index | C: Letter drawers |
| --- | --- | --- | --- |
| 1. How the list is divided | A heading for each letter (letter and count). The heading of the letter in view stays at the top | A plain heading for each letter. It scrolls with the list. The rows of one letter are one box | A drawer for each letter, with the look of a unit header. Nothing stays in view |
| 2. The way to a far letter | The button "Go to letter" in the row of the heading opens a sheet with each letter. 2 taps. Targets of 56 px or more | A pinned index of 6 letter ranges. 1 tap, then a short scroll. Targets of 44 px or more | The closed drawers are the index. Scroll about 3.5 screens and open one. Drawers of 52 px or more |
| 3. How much a row shows | The row of the standard, no change. The word at 30 px | A compact row: the same 2 lines, the word at 22 px | A tile, 2 in a row: the word at 26 to 30 px, the helpers and the tags below it |
| 4. The entrance | The first 7 rows rise 12 px with a fade, one after the other. 595 ms | The index and the list fade in as one part. 280 ms | The drawers come in one after the other, then the tiles of the open letter grow in with a small spring. 595 ms |
| 5. Search, and the check box | The results take the place of the list. The headings and the button go away. The check box keeps the letter in view | The results take the place of the list and of the index. The results are the standard row. The check box keeps the letter in view | The results take the place of the drawers. The results are the standard row. Each drawer stays open or closed |

Measured in Chromium, in the phone frame (360 px wide, 604 px for the part that scrolls):

| Measure | A | B | C |
| --- | --- | --- | --- |
| Words fully in view on arrival | 2 | 2 | 2 |
| Words fully in view in the middle of the list | 3 to 5 | 6 to 7 | 4 to 6 (in open drawers) |
| Height of the list of all 287 words | 30,918 px (51 screens) | 21,976 px (36 screens) | 5,549 px with one letter open (9 screens). 30,167 px with each letter open |
| Height of the pinned part in the list, 100% text | 48 px | 61 px | 0 |
| Height of the pinned part in the list, 200% text | 96 px | 217 px | 0 |

At 200% text on this phone, the top bar and the place bar take 390 px of 744 px. That is more than 50%, so rule 1 of "Pinned parts" already stops each pin. The frames of screen 10 draw the parts as pinned, to show their size.

On arrival each option shows only 2 words, because the title, the view control, the field, the check box and the status line take 375 px. See [open point 3](#open-points-for-the-human).

## Option A: Sticky letters

**Idea.** One long list with the row of the standard. The letter of the words in view stays at the top, and one button opens a sheet with each letter.

**Strengths**

1. The row is the standard "Dictionary result" with no change. The list and the search results have one form. This option adds the least CSS to a screen that has 0.5 KiB left of its 8 KiB limit.
2. The learner always sees the letter of the words in view. Each of the 22 letters is 2 taps away, on a target of 56 px or more. The sheet also shows the count of words of each letter.
3. The Telugu word is at 30 px, the best size to read the script. The entrance puts the first rows in place one after the other, as the list of gains does at the end of a lesson.

**Weaknesses**

1. The fewest words in view: 3 to 5 on a phone. The list of all words is 51 screens long.
2. The sticky heading is a pinned part on top of the part that scrolls. Rule 5 of "Pinned parts" does not permit that today. At 200% text on a phone nothing is pinned, and the button "Go to letter" is only at the top of the list.
3. A far letter costs 2 taps and an overlay. The sheet covers the list, and it adds focus work (the focus goes into the sheet and back to the button or to the heading).

**Suits.** A learner who reads the script slowly and wants each word large. A learner who scrolls for pleasure and goes to a far letter only now and then.

**Additions to the standard that A needs**

- "Pinned parts": a pinned part in the part that scrolls (the letter heading). The part that scrolls gets a `scroll-padding-top` of the height of the heading, so the heading does not cover the control that has the focus. The heading counts for the 50% of rule 1.
- A component "Letter heading": the letter (`--c-type-size-heading`), the count, a rule below. It is a heading of level 2.
- The button "Go to letter" and the sheet "Go to a letter": a grid of links, one for each letter that has words, with the count. The current letter has `aria-current`. When the list is narrower than 20 rem, the button has its own line above the first heading.
- Motion 15, row A (below).

| No. | Moment | What moves | Time | Easing | With reduced motion |
| --- | --- | --- | --- | --- | --- |
| 15 | The word list comes in after the load | The loading blocks go away at once. The heading of the first letter and the first 7 rows rise 12 px with a fade, one after the other, with `--c-motion-stagger` between them. Each other row is there at once | `--c-motion-step` for one row. 595 ms for all | `--c-ease-enter` | None |

## Option B: Thumb index

**Idea.** A dense list with a compact row, and an index of 6 letter ranges that stays in view, as the thumb index of a paper dictionary.

**Strengths**

1. The most words in view: 6 to 7 on a phone. The list of all words is 29% shorter than in A.
2. One tap goes to a far range, with no overlay. The index always marks the range of the words in view. Each range is a link to a heading, so it works with no script.
3. The entrance is one fade of one part. It changes only the opacity, so it has the lowest cost on a slow phone. The row is near the "Word list" of the standard (a word, its helpers, a rule between the rows).

**Weaknesses**

1. The Telugu word is at 22 px, the smallest size that the standard permits. That is hard for a learner who still learns the script. The page has 2 row forms, because the search results are the standard row.
2. A range is coarse. One tap goes to the start of a range, then the learner scrolls: "D–I" has 46 words. With 5,000 words a range has about 830 words, so the index then needs a second level.
3. The index is a new pinned part on top of the part that scrolls (61 px). At 200% text it is 217 px high and wraps to 2 rows, so rule 1 of "Pinned parts" stops the pin. It is then in view only at the top of the list. The ranges also need a rule for each content pack.

**Suits.** A learner who reads the script with ease and wants to scan many words. A learner who uses the dictionary as a reference more than as a place to read.

**Additions to the standard that B needs**

- "Pinned parts": a pinned part in the part that scrolls (the index), with the same `scroll-padding-top` rule as A.
- A component "Thumb index": a `nav` with 6 links of 44 px or more. The range in view has `aria-current`. A range with no word in the list has the off look and keeps its place. The ranges come with the content pack. They do not change with the check box.
- A variant "compact" of "Dictionary result": the 2 lines of the standard row, the word at `--s-script-size-min`, the rows of one letter in one box with a rule of `--c-shape-line-thin` between them.
- A component "Letter heading", plain form: the letter in `--s-color-accent-text`, a rule, the count.
- Motion 15, row B (below).

| No. | Moment | What moves | Time | Easing | With reduced motion |
| --- | --- | --- | --- | --- | --- |
| 15 | The word list comes in after the load | The loading blocks go away at once. The index and the list fade in as one part. Nothing changes its place | `--c-motion-step` | `--c-ease-fade` | None |

## Option C: Letter drawers

**Idea.** Each letter is a drawer with the look of a unit of the path. A closed drawer shows 3 of its words. An open drawer shows word tiles in 2 columns.

**Strengths**

1. The shortest page: the 22 letters are about 3.5 screens when they are closed. The drawers are the overview and the index. No part is pinned and no overlay opens, so the rules of "Pinned parts" do not change.
2. The page has the look of Learn (unit headers and tiles). A closed drawer shows 3 Telugu words, so the learner sees the language before a tap. The entrance is the richest of the 3.
3. Only the open letters are in the page. A pack of 5,000 words does not make a long page or a slow scroll.

**Weaknesses**

1. The learner cannot scroll through all the words until a press on "Open all letters". Each letter costs a tap. The owner asked for a list to scroll through. With each letter open, the list is as long as in A.
2. The page has 2 forms of a word (tiles in the list, rows in the results). This option adds the most CSS and script (the state of each drawer, the return from a word, the rule that fills a hole before a full-row tile) to a screen that has 0.5 KiB left of its 8 KiB limit.
3. The drawer has the look of a unit, but a letter is not a unit and its fill is not a state. That can mislead. A tile with a long word or a phrase takes the full row, so the grid has an irregular rhythm. A screen reader does not read the preview (the words are in the drawer).

**Suits.** A learner who knows which letter a word starts with and goes there directly. A learner who likes the look of the Learn page more than a long list.

**Additions to the standard that C needs**

- A component "Letter drawer": a button with `aria-expanded` in a heading of level 2, with the 3 soft fills of the unit header in rotation, the letter, the count and a preview of 3 words while it is closed. This is a new use of the look of the "Unit header" outside Learn.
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
3. "Dictionary result": the place of the tags. They are at the end of line 1. They go below the word when the word leaves no room.
4. The texts of the status line and of the empty state (see [What is the same](#what-is-the-same-in-the-3-options)).
5. Template "List" on desktop: the entry stays in view while the list scrolls.
6. "States of a page": the end of a learned list has a text and the button "Show all words".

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

- **5,000 words.** In A and B each word is in the page (about 15 elements for each word). The list then needs a way to skip the letters that are out of view, for example `content-visibility` on each letter part, or a windowed list. `architect-frontend` decides. In C only the open letters are in the page.
- **No inline style.** No option needs one. The fit of a word in a link needs the width of the word. The mockups use a class for each width. The app already fits a word of the path with `apps/web/src/lib/path/word-fit.ts`, which sets a custom property from script. The rows can use it.
- **Size of the screen.** The screen has 7.5 KiB of its 8 KiB limit. A adds the least code, then B, then C.
- **A slow phone.** Each entrance changes only `opacity` and `transform`, on 9 parts or fewer. B changes one part.

## Recommendation

**Option A, "Sticky letters".**

1. It is the nearest to the wish of the owner: "a scrollable alphabetical list" so that a learner "can scroll through and tap a word to review it without searching" (bead cdta.73). The page is one list from the first moment. C hides the words behind a tap for each letter.
2. It is the nearest to the design standard. The row is the "Dictionary result" with no change, so the list, the search results and the row that is open on desktop are one form. B and C each add a second form of a word.
3. It needs the smallest change to the app and to the standard: a heading, one button and one sheet that uses the overlay template. That matters for a screen that is 0.5 KiB below its size limit.
4. Its entrance gives the pleasing load that the owner asked for, with a motion that the app already has at the end of a lesson (lines that rise 12 px one after the other). It is calm, and it is not a game effect.

The cost of A is the count of words in view (3 to 5 on a phone). If the owner wants more words in view, the compact row of B can replace the row of A in a later change. The navigation of A does not change then.

Choose B if density is more important than the size of the script. Choose C if the look of Learn is more important than a list to scroll through.

## Open points for the human

1. **"Unverified" on each row.** Each of the 287 words has the tag today, because no native speaker has verified a word (dictionary spec 11.1, ADR-0006). It is the largest source of noise in each option, and it costs B and C a line in some rows. The mockups obey the rule. A change to the rule is a decision of the owner.
2. **The romanization helper is off.** The order and the letter headings still follow the romanization, which the learner then does not see. Bead cdta.73.3 (the spec) decides what the list does then.
3. **2 words on arrival.** On a phone of 360 by 740 px, the parts above the list take 375 px. The options do not change these parts, because the standard owns them. A change (for example, no hint line below the field label) is a separate decision.
4. **The entry stays in view on desktop.** Each option draws it. It is a change to the page template "List".
5. **The look of the tag "Learned".** Neutral with a check mark, not the green of "Done".
6. **The limits for a short list.** 20 words for the far-letter control (A, B). 24 words for "each drawer is open" (C).
7. **A word at a letter that its script does not suggest.** <span lang="te">ఎనిమిది</span> is at Y because its romanization is "yenimidhi". This is a content matter, not a design matter.

## Accessibility notes

The `accessibility` agent did not check the options yet. The orchestrator adds its notes here.

Points for that check:

- A and B: the pinned part in the part that scrolls, with keyboard focus, with zoom, and with a screen reader.
- A: the sheet (focus in, focus back, Escape) and the name of the button "Go to letter".
- B: the names of the ranges for a screen reader ("A to C"), and the off look of a range with no words.
- C: the drawer button in a heading, the preview that a screen reader does not read, and the focus after "Open all letters".
- Each option: the status line after a change of the check box, and the focus after a jump to a letter.

## Checks

Run on 2026-12-25 with Playwright and Chromium, on the 3 files:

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

Not checked:

- Firefox, WebKit and a real phone.
- A screen reader.
- The scroll speed with 5,000 words.
- The font of the app. The frames use the Telugu font of the computer (Nirmala UI on the test computer), because a file has no outside asset. The app has its own Telugu font, so the width of a word can differ by a small amount.
