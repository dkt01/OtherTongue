# Dictionary search and entry pages: 3 options

- **Bead:** OtherTongue-6l7.34. The human selects in bead OtherTongue-6l7.35.
- **Date:** 2026-12-13.
- **Status:** The `accessibility` agent reviewed the options (see [Accessibility notes](#accessibility-notes)). Ready for the human choice. No option is selected.
- **Inputs:** [dictionary spec](../../docs/specs/dictionary.md), [ADR-0006](../../docs/adr/0006-tts-model-credits-and-clip-replacement.md) D10 and D12, the note on bead 6l7.34 about the reference tools (2026-12-11), [plan, Phase 3 and 4](../../docs/plan.md).
- **Builds on:** the chosen style, [uei.42](../OtherTongue-uei.42/README.md) (layout of its option C, colors of its option A), [home, 6l7.32 option B](../OtherTongue-6l7.32/README.md) and the masthead "Help" of [6l7.36 option C](../OtherTongue-6l7.36/README.md).
- **Used by:** beads OtherTongue-6l7.72 (search), 6l7.73 (entry page), 6l7.74 (categories) and 6l7.75 (learned-words filter).

## How to open

Open a file in a browser. Each file is static and self-contained, with the Telugu font of the app inside it. Each screen shows 4 frames: phone light, phone dark, desktop light and desktop dark. A screen with more than one state has one more row for each state. A phone frame is 360 by 780 px, and you can scroll inside it. The controls do nothing. The screens have the same numbers in all 3 files.

| # | Screen |
|---|---|
| 1 | Dictionary start: before the learner types (C also draws the "Tools" menu open, and a page outside the dictionary) |
| 2 | Results for the English word "brother", only learned words |
| 3 | Telugu query `కా` with the matched akshara marked; `kallu` matches a plural |
| 4 | A number as digits, no words found, no learned words |
| 5 | Entry: మామయ్య (forms, audio, link to the family tree) |
| 6 | Entry: నమస్కారం ("Unverified", examples) |
| 7 | Entry: నూరు (synonym, no clip, link to the numbers guide) |
| 8 | One category: Numbers |
| 9 | A tool link, and the way back |
| 10 | Before the tools exist (Alpha 1) |
| 11 | Loading, first download needed, index error, word not found |

The files are [option-a.html](option-a.html), [option-b.html](option-b.html) and [option-c.html](option-c.html).

**Font.** Noto Sans Telugu, subset, SIL Open Font License 1.1. The font is not covered by the BSD-3-Clause license of this repository. It is the same file as `apps/web/public/fonts/noto-sans-telugu/NotoSansTelugu-wght-subset.2a725e16.woff2`, embedded as base64. The license is in `apps/web/public/fonts/noto-sans-telugu/OFL.txt`. See [ADR-0003](../../docs/adr/0003-telugu-fonts.md).

## Short comparison

| | [A: List, then page](option-a.html) | [B: Reference hub](option-b.html) | [C: Search everywhere](option-c.html) |
|---|---|---|---|
| In one line | A plain dictionary page, then an entry page | One "Reference" place for words and tools | The masthead field is the dictionary |
| Way to the dictionary | Search box in the masthead, 1 tap | A fourth tab, or the masthead box | Type in the masthead field. Outside the dictionary, then Enter or "Search" |
| Way to the reference tools | 3 links under the search field, and a link on the entry | 3 large tiles on the "Reference" page, and a link on the entry | A "Tools" button next to the field, and a link on the entry |
| Categories | A list of rows | Tiles | Chips above the results |
| Layout on desktop | List beside the entry, like home | Cards in 2 columns; entry in 2 columns | 1 wide table-like list; entry in 2 columns |
| Density | Medium | Low | High |
| Forms | Stacked list | Stacked list in a card, with jump links | Table; also a quick look in the result list |
| Changes a decided behavior | No | **Yes:** a fourth tab | **Yes:** the masthead link of uei.42 becomes a field |
| Build size | Smallest | Medium | Largest |

## The reference tools

The note on the bead requires a way from the dictionary into the family tree, the numbers guide and the script combiner. The note records a proposal and an alternative. They are options A and B here. C is a third way.

These rules are the same in all 3 options:

- A tool opens in the same app view. There is no new browser tab and no new window. "Back" returns to the word or the list, with its query (spec section 11.3, rule 10).
- **A link shows only when its tool exists** (screen 10). The app shows no control for a feature that it does not have. So Alpha 1 has no tool links. The other screens show the state after Phase 4.
- An entry links to a tool only when the tool fits the word. The tag `family` gives the family tree. The tag `numbers` gives the numbers guide. The script combiner has no entry link. It is on the dictionary page only.
- A digits query (`30`) keeps the message of the spec, and adds a link to the numbers guide when that tool exists. This gives no search hit, so decision H1 does not change.
- The tool pages are placeholders. Phase 4 designs them.

## What the 3 options share

- **Rows** show the script, the main romanization, the main meaning and "Unverified" when it applies (spec section 7).
- **"Matched:" line.** A row can match on a meaning that is not the main one. For "brother", the row అక్క shows "older sister". Without more text, this looks wrong. So the row adds "Matched: older female cousin (...)". The spec gives the matched text in the hit data, but does not require this line.
- **Count of other words.** With "Only learned words" on, the status message gives the count and the number of words that the filter removed. "Show all words" is below it, above the list.
- **Category counts.** "10 of 23 learned" with the filter on, "23 words in all" with it off.
- **Search hint.** "Telugu, romanized or English" shows below the field label. The field points to it with `aria-describedby`.
- **Matched form.** The row shows the headword, then "Matched the plural: కళ్ళు kallu".
- **Matched aksharas** have a fill and a thick underline, so the mark is not color alone. The accessible name of the row holds the whole word (spec section 6, rule 4).
- **Learned.** With "Only learned words" off, a learned row has a check mark and the word "Learned".
- **One search field.** On a dictionary page, the masthead has no second search control. This closes an open point of uei.42 ("The Dictionary page has two search boxes").
- **Audio.** The play button names the word in Telugu and romanization. "Slow all audio on this page (0.75×)" and the text "synthetic voice" are beside it. Screen 6 draws "Slow" pressed. An item with no clip says "No audio for this word".
- **ISO 15919** is hidden. One button shows it.
- **No sources** on the entry page (H11). **No "Romanization" or "English" switches** (H13).
- **Offline.** All screens work offline after the first download. There is no offline banner.
- **Colors.** The tokens of `apps/web/src/app.css`, light and dark.

## Option A: List, then page

**Idea:** the dictionary is one calm page: a field, the tools, the categories. A word opens its own page.

**Navigation:** the masthead box goes to `/dictionary`. Results replace the tools and the categories while the learner types. On a phone, the entry is a page with "Back to results". On desktop, the entry is beside the list.

**Strengths**

1. It is the easiest to learn, and it is the smallest build. It follows the list and pane layout of home.
2. The tools are visible on the start page, with their names, and no decided navigation changes.
3. One column with large Telugu reads well with large text and with a screen reader.

**Weaknesses**

1. While there is a query, the tool links are not on the page. The learner clears the field to see them.
2. On a phone, the list is long, and the learner goes back and forth between the list and the entry.
3. No tab is current on a dictionary page, so the learner has no "you are here" mark except the heading.

**Who it suits:** a learner who looks up one word during a talk or a film, then goes back.

## Option B: Reference hub

**Idea:** words and tools are one place, "Reference", with its own tab.

**Navigation:** the tabs are "Lessons", "Script", "Progress" and "Reference". The hub has the field, 3 tool tiles and category tiles. An entry has jump links to its parts.

**Strengths**

1. The tools are the easiest to find, and there is room for more of them.
2. The current tab says where the learner is.
3. The entry is calm and clear: the word and its audio stay in one block, and each part is a card.

**Weaknesses**

1. It adds a fourth tab. The tabs were about learning only (uei.42, option C). The masthead box and the tab both lead to the same place.
2. On a phone, the hub is tall: the categories are below 3 large tool tiles. It shows the fewest words on one screen.
3. Until Phase 4 there are no tools, so "Reference" holds only the dictionary. The tab name then says more than the page has.

**Who it suits:** a learner who likes to explore the language, not only to look up a word.

## Option C: Search everywhere

**Idea:** the search field is always there, and the answer comes with the fewest steps.

**Navigation:** the masthead field is a real search field on every page with a masthead. On a dictionary page, typing shows the results. On any other page, typing changes nothing: Enter or the "Search" button opens the results (WCAG 3.2.2). "Tools" beside the field opens a menu. Categories are chips on the same page. "Forms" on a row opens the forms in place.

**Strengths**

1. It is the fastest. The learner sees a plural or a vocative form without leaving the list.
2. It shows the most words on one screen, most of all on desktop.
3. The tools are 2 taps from every page with a masthead.

**Weaknesses**

1. It is the largest build. One field with 2 behaviors (results while typing in the dictionary, submit outside it) needs careful focus, history and keyboard rules. The index must build when the field gets focus, on every page.
2. It is the densest. A row has 2 targets (the word and "Forms"). The chips take 3 rows on a phone before the results.
3. The tools are inside a menu, so they are easy to miss. On a phone, the masthead with the field and its hint is about 160 px tall, and more on a page outside the dictionary.

**Who it suits:** a confident learner who looks up many words, on a computer or a phone.

## Recommendation

**Option A.** The audience wants a fast and clear lookup for family talk and films. A does this with the fewest new patterns, keeps all decided navigation, and is the smallest build for beads 6l7.72 to 6l7.75. It is also the proposal from the chat for the tool links.

Two parts of the other options are worth a mix:

- The jump links of B, if entries get long.
- The quick look at forms of C, in a later bead, if learners open many entries only to see the plural.

Choose **B** if you expect the Phase 4 tools to be a main part of the app. Then add the tab when the first tool ships, not in Alpha 1.

## Open questions for the human

| # | Question | Recommendation |
|---|---|---|
| 1 | Which option: A, B, C or a mix? | A |
| 2 | Do tool links stay hidden until each tool ships? | Yes |
| 3 | Do rows show the "Matched:" line for a meaning that is not the main one? | Yes |

## Notes for builders

- Keep one `role="status"` region for the count and the outcome messages (spec section 5.1). The mockups draw it as a line above the list. It holds the count, and the number of words that the filter removed. The "Show all words" button follows it and is not part of the region.
- The entry `h1` is the script, with `lang="te"`. The mockups use `h3`, because each frame is under the headings of the mockup.
- Telugu sizes are in `rem`, so they follow the text size of the learner. Do not cap them by the screen width. The phone headword is 2.75rem (44px), and every word in `content/te` fits a 320 px screen at that size.
- A large word can be wider than its line with large text. Then break it, between aksharas only, as the last resort. The mockups use `overflow-wrap: anywhere`, and Chromium keeps each akshara whole. Do not trust other browsers to do this: use `aksharas()` (keyboard.md section 6.2) if Firefox or Safari splits a conjunct.
- In C, outside the dictionary, the field and the "Search" button are one `form` with `role="search"`.
- In C, the forms table stacks into one block for each form when its column is narrow (a container query of 28rem). So it also stacks with large text.
- The words of the form kinds are proposals: "Plural", "Calling the person" (vocative), "Before a noun or an ending" (oblique) and "Short form".
- "Show 50 more" is not drawn: no drawn list has more than 50 rows. It is a full-width button after the list.
- `/dictionary/category/<tag id>` and `/dictionary/<lexeme id>` stay as in spec section 11.3. In C, a current chip has `aria-current`.

## Mock data

Words, forms, meanings, examples, spellings and tag counts come from `content/te` on 2026-12-13. No native speaker checked them. The search results follow the order of spec section 7, computed by a small script for the mockups, not by the app.

These things are invented:

- The learned words.
- The review states. A word with no "Unverified" label is drawn as checked. In `content/` today, most of these words are `draft`, and a `draft` item does not ship.
- The clips and "synthetic voice". The pack has no audio yet.
- The links from నమస్కారం to 2 examples. No lexeme in `content/` lists an example yet.
- The order of the numbers. The spec gives course order (H9). No lesson introduces a number yet, so the app would sort them by the main display form until number lessons exist. The mockups draw the counting order.

## Checks by the designer

These are automated checks of the static files in Chromium. They are not an accessibility review.

- axe-core, WCAG 2.0 to 2.2 A and AA rules (with text contrast): no violations in the 3 files, light and dark.
- Phone frames at 360 px and 320 px, and desktop frames, each with 100% and 200% root font size: no element crosses the left or right edge of its frame, and no link or button text is wider than its box.
- At 100%, no Telugu word breaks. At 200%, Telugu at the body size stays whole. Some large words break, between aksharas only (for example the headwords మామయ్య and నమస్కారం).
- Every link, button, search field and checkbox label in the frames is 44 by 44 CSS px or more.
- The embedded Telugu font loads, and the files request nothing from the network.
- The designer looked at screenshots of a sample of the phone and desktop frames, light and dark.

## Not tested

- Real phones, screen readers, keyboard use, focus moves and live regions. The files are static.
- Forced colors, text spacing, real browser zoom, landscape, Firefox and Safari.
- A native speaker did not check the Telugu text or the wording of the form kinds.
- Not drawn: "Show 50 more", a query with mixed or other letters, a 1-letter query, a clip that fails to load, ISO 15919 shown, and "Draft audio" (the dictionary has no draft audio, spec section 11.2).

## Accessibility notes

Review by the `accessibility` agent, 2026-12-13. **No blockers. 4 majors** (1 shared, 1 in B, 2 in C). **Ranking: A, B, C.** The designer then fixed the 4 majors in the mockups and ran the checks above again. The accessibility agent did not review the fixed files.

| Major | Options | Fix in the mockups |
|---|---|---|
| Telugu on a phone did not follow the text size (at 200%, the headword stayed at 57px) | A, B, C | Sizes are in `rem`, with no cap by screen width. A word that does not fit breaks between aksharas. |
| The focus ring on a result card was clipped | B | The card no longer hides overflow. |
| Typing in the masthead field replaced any page (WCAG 3.2.2) | C | Outside the dictionary, only Enter or "Search" opens the results. Screen 1, state 3 and screen 9 draw the button. |
| The "Play" button of the forms table had the Telugu word only in `aria-label`, with no `lang="te"` | C | The word and the romanization are visible button text, with `lang` spans, as in A and B. |

Minors also fixed: the count of other words is in the status message, above the list; "Slow" has a pressed look and names its scope; the search field has a visible hint; category counts say what they count; the digits message says where the numbers guide link is; in A, "Reference tools" is a heading (`h2` in the app); in B, the entry says "Back to results" after a search.

### Open minors and notes for builders

| Options | Note |
|---|---|
| A, B, C | Put the page content in a `main` landmark, with a skip link before the masthead. |
| A, B, C | Keep the focus order the same as the reading order. The mockups write the masthead in one order for a phone and another for desktop. |
| A, B, C | Forced colors: the current tab must still differ. Use the tab bar rule in `apps/web/src/lib/path/path.css`. |
| A, B | The tool links are not on the page while there is a query. |
| B | A jump link must move the focus to its section heading. |
| C | Escape closes the "Tools" menu, and the focus goes back to the "Tools" button. |
| C | Check the order of the category chips, the filter and the results. The chips come before the results, so a keyboard user passes all of them. |

### Checked and not checked

- **Checked by the accessibility agent:** a sample of the accessibility tree, contrast and color vision, Telugu at 200% text, text spacing at 360 px, and a sample of forced colors and the focus ring.
- **Not checked:** screen readers, braille, keyboard flows, switch and voice control, real browser zoom, landscape, Firefox, Safari, real devices, and whether the Telugu is correct. The accessibility agent did not check 320 px or target sizes. The designer did (see above).

**For the `qa` bead of spec section 13, item 7:** also cover the focus ring on result rows, the Telugu size at 200% text, and the tab bar in forced colors.
