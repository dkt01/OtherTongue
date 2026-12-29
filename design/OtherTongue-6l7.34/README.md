# Dictionary search and entry pages: 3 options

- **Bead:** OtherTongue-6l7.34. The selection bead is OtherTongue-6l7.35.
- **Date:** 2026-12-13.
- **Status:** **The human selected option A** on 2026-12-13 (see [Decisions of the human](#decisions-of-the-human)). The `accessibility` agent reviewed the options before that (see [Accessibility notes](#accessibility-notes)).
- **Inputs:** [dictionary spec](../../docs/specs/dictionary.md), [ADR-0006](../../docs/adr/0006-tts-model-credits-and-clip-replacement.md) D10 and D12, the note on bead 6l7.34 about the reference tools (2026-12-11), [plan, Phase 3 and 4](../../docs/plan.md).
- **Builds on:** the chosen style, [uei.42](../OtherTongue-uei.42/README.md) (layout of its option C, colors of its option A), [home, 6l7.32 option B](../OtherTongue-6l7.32/README.md) and the masthead "Help" of [6l7.36 option C](../OtherTongue-6l7.36/README.md).
- **Used by:** beads OtherTongue-6l7.72 (search), 6l7.73 (entry page), 6l7.74 (categories) and 6l7.75 (learned-words filter).

## How to open

Open a file in a browser. Each file is static. It takes the Telugu font of the app from [telugu-font.css](../shared/telugu-font.css). Each screen shows 4 frames: phone light, phone dark, desktop light and desktop dark. A screen with more than one state has one more row for each state. A phone frame is 360 by 780 px, and you can scroll inside it. The controls do nothing. The screens have the same numbers in all 3 files.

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

**Font.** Noto Sans Telugu, subset, SIL Open Font License 1.1. The font is not covered by the BSD-3-Clause license of this repository. It is the same file as `apps/web/public/fonts/noto-sans-telugu/NotoSansTelugu-wght-subset.2a725e16.woff2`, as base64 in [telugu-font.css](../shared/telugu-font.css). The license is in `apps/web/public/fonts/noto-sans-telugu/OFL.txt`. See [ADR-0003](../../docs/adr/0003-telugu-fonts.md).

## Short comparison

| | [A: List, then page](option-a.html) | [B: Reference hub](option-b.html) | [C: Search everywhere](option-c.html) |
|---|---|---|---|
| In one line | A plain dictionary page, then an entry page | One "Reference" place for words and tools | The masthead field is the dictionary |
| Way to a search from another page | A masthead link that looks like a field. **1 tap** to type, with the decided focus exception | A fourth tab: **2 taps** to type. The same masthead link: **2 taps** as drawn, 1 tap with the decided focus exception | The masthead field. **1 tap** to type. Then Enter or "Search" shows the results |
| Way to the reference tools | 3 links under the search field, and a link on the entry | 3 large tiles on the "Reference" page, and a link on the entry | A "Tools" button next to the field, and a link on the entry |
| Categories | A list of rows | Tiles | Chips above the results |
| Layout on desktop | List beside the entry, like home | Cards in 2 columns; entry in 2 columns | 1 wide table-like list; entry in 2 columns |
| Density | Medium | Low | High |
| Forms | Stacked list | Stacked list in a card, with jump links | Table; also a quick look in the result list |
| Changes a decided behavior | **Yes:** the focus on arrival from the masthead link (spec section 11.3, rule 7) | **Yes:** a fourth tab | **Yes:** the masthead link of uei.42 becomes a field |
| Build size | Smallest | Medium | Largest |

## The reference tools

The note on the bead requires a way from the dictionary into the family tree, the numbers guide and the script combiner. The note records a proposal and an alternative. They are options A and B here. C is a third way.

These rules are the same in all 3 options:

- A tool opens in the same app view. There is no new browser tab and no new window.
- "Back" returns to the word or the list, with its query (spec section 11.3, rule 10).
- **A link shows only when its tool exists** (screen 10; the human decided this). The app shows no control for a feature that it does not have. So Alpha 1 has no tool links. The other screens show the state after Phase 4.
- An entry links to a tool only when the tool fits the word. The tag `family` gives the family tree. The tag `numbers` gives the numbers guide. The script combiner has no entry link. It is on the dictionary page only.
- A digits query (`30`) keeps the message of the spec, and adds a link to the numbers guide when that tool exists. This gives no search hit, so decision H1 does not change.
- The tool pages are placeholders. Phase 4 designs them.

## What the 3 options share

- **Rows** show the script, the main romanization, the main meaning and "Unverified" when it applies (spec section 7).
- **"Matched:" line.** A row can match on a meaning that is not the main one. For "brother", the row అక్క shows "older sister". Without more text, this looks wrong. So the row adds "Matched: older female cousin (...)". Spec section 7 requires this line.
- **Count of other words.** With "Only learned words" on, the status message gives the count and the number of words that the filter removed. "Show all words" is below it, above the list.
- **Category counts.** "10 of 23 learned" with the filter on, "23 words in all" with it off.
- **Search hint.** "Telugu, romanized or English" shows below the field label. The field points to it with `aria-describedby`.
- **Matched form.** The row shows the headword, then "Matched the plural: కళ్ళు kallu".
- **Matched aksharas** have a fill and a thick underline, so the mark is not color alone. The accessible name of the row holds the whole word (spec section 6, rule 4).
- **Learned.** With "Only learned words" off, a learned row has a check mark and the word "Learned".
- **One search control.** A page with a search field has no second search control in the masthead. This closes one part of an open minor of uei.42: "The Dictionary page has two search boxes".
- **Masthead link (A and B).** Other pages keep the masthead link, for example a category or an entry on a phone. The link looks like a text field. So the other part of that minor, "The search link looks like a text field", **stays open in A and B**. C closes it, because its masthead control is a real field.
- **Audio.** The play button names the word in Telugu and romanization. "Slow all audio on this page (0.75×)" and the text "synthetic voice" are beside it. Screen 6 draws "Slow" pressed. An item with no clip says "No audio for this word".
- **ISO 15919** is hidden. One button shows it.
- **No sources** on the entry page (H11). **No "Romanization" or "English" switches** (H13).
- **Offline.** All screens work offline after the first download. There is no offline banner.
- **Colors.** The tokens of `apps/web/src/app.css`, light and dark.

## Proposed message text

[Spec section 5](../../docs/specs/dictionary.md#5-query-rules) asks for these messages. It does not give their words. This text is **proposed**, for all 3 options. No screen draws these 4 messages as written here.

| Outcome | Proposed text |
|---|---|
| `short` | Type 2 or more letters. |
| `mixed` | Use Telugu or Latin letters, not both. |
| `other-script` | Use Telugu or Latin letters. |
| `digits`, before the numbers guide exists | Type the number as a word, for example "thirty". |

Screen 4 draws the `digits` message with the tool link.

## Option A: List, then page

**Idea:** the dictionary is one calm page: a field, the tools, the categories. A word opens its own page.

**Navigation:** the masthead link goes to `/dictionary`. The focus then moves to the search field (spec section 11.3, rule 7, exception). Results replace the tools and the categories while the learner types. On a phone, the entry is a page with "Back to results". On desktop, the entry is beside the list.

**Strengths**

1. It is the easiest to learn, and it is the smallest build. It follows the list and pane layout of home.
2. The tools are visible on the start page, with their names, and the tabs and the masthead stay as decided.
3. One column with large Telugu reads well with large text and with a screen reader.

**Weaknesses**

1. The masthead control looks like a field, but it is a link. It needs the focus exception to take only 1 tap.
2. While there is a query, the tool links are not on the page. The learner clears the field to see them.
3. On a phone, the learner goes back and forth between the list and the entry. No tab is current, so only the heading says where the learner is.

**Who it suits:** a learner who looks up one word during a talk or a film, then goes back.

## Option B: Reference hub

**Idea:** words and tools are one place, "Reference", with its own tab.

**Navigation:** the tabs are "Lessons", "Script", "Progress" and "Reference". The hub has the field, 3 tool tiles and category tiles. An entry has jump links to its parts. The masthead link stays on other pages, as in A. B was drawn before the focus decision (question 4). With that decision, the masthead link of B also takes 1 tap to type.

**Strengths**

1. The tools are the easiest to find, and there is room for more of them.
2. The current tab says where the learner is.
3. The entry is calm and clear: the word and its audio stay in one block, and each part is a card.

**Weaknesses**

1. It adds a fourth tab, and the tabs were about learning only (uei.42, option C). The tab and the masthead link lead to the same place. The tab needs 2 taps to type.
2. On a phone, the hub is tall: the categories are below 3 large tool tiles. It shows the fewest words on one screen.
3. Until Phase 4 there are no tools, so "Reference" holds only the dictionary. The tab name then says more than the page has.

**Who it suits:** a learner who likes to explore the language, not only to look up a word.

## Option C: Search everywhere

**Idea:** the search field is always there, and the answer comes with the fewest steps.

**Navigation:** the masthead field is a real search field on every page with a masthead. On a dictionary page, typing shows the results. On any other page, typing changes nothing. There, Enter or the "Search" button opens the results (WCAG 3.2.2). "Tools" beside the field opens a menu. Categories are chips on the same page. "Forms" on a row opens the forms in place.

**Strengths**

1. It has the shortest way to a field. The learner also sees a plural or a vocative form without leaving the list.
2. It shows the most words on one screen, most of all on desktop.
3. The tools are 2 taps from every page with a masthead.

**Weaknesses**

1. It is the largest build. One field has 2 behaviors: results while typing in the dictionary, and submit outside it. This needs careful focus, history and keyboard rules.
2. It is the densest. A row has 2 targets (the word and "Forms"). The chips take 3 rows on a phone before the results.
3. The tools are inside a menu, so they are easy to miss. The phone masthead with the field and its hint is tall. At 100% text, it is about 160 px on a 360 px wide screen and 265 px on a 320 px wide screen. At 200% text, it is about 371 px on both widths, and up to 402 px on a 360 px wide screen and 431 px on a 320 px wide screen. It is taller on a page outside the dictionary.

**Who it suits:** a confident learner who looks up many words, on a computer or a phone.

## Recommendation

**Option A.** The audience wants a fast and clear lookup for family talk and films. This option gives that with the fewest new patterns. It keeps the decided tabs and masthead, and it is the smallest build for beads 6l7.72 to 6l7.75. Its tool links follow the proposal in the note of 2026-12-11 on bead 6l7.34.

**The tap cost of A.** With rule 7 as first written, A needed 2 taps to type from another page. The human chose the exception, so A needs 1 tap.

The recommendation named 2 parts of the other options for a mix: the jump links of B and the quick look at forms of C. The human chose to add nothing from B or C.

## Decisions of the human

All on 2026-12-13, in the chat and on bead 6l7.34. The spec records them as H15 to H17.

| # | Question | Answer |
|---|---|---|
| 1 | Which option: A, B, C or a mix? | "I like option A" |
| 2 | Do tool links stay hidden until each tool ships? | "Yes, hide (Recommended)" |
| 3 | Do rows show the "Matched:" line for a meaning that is not the main one? | "Yes, add it (Recommended)" |
| 4 | Does the focus go to the search field on arrival from the masthead link? | "Yes, focus field (Recommended)" |
| 5 | Borrow a part from B or C? | "Nothing (Recommended)" |

**About question 4.** Rule 7 moves the focus to the `h1` of a new route. The exception moves it to the search field when the learner comes from the masthead link. So a screen reader user starts at the field, not at the heading. iOS opens the keyboard only for a focus that comes from a tap. So the app must focus the field in the tap itself, and a builder must test this on a real iPhone. Bead 6l7.72 chooses how, within the initial JS budget (spec section 11.3, rule 7). The exception does not change the look of the link.

### Change after selection: place of "Show all words"

On 2026-12-20 the human accepted a new order (bead 7br0, PR #397). The "Show all words" button is now **above** the status message. The message arrives 1 s after the learner stops typing. When the button was below it, the message moved the button and a click could be lost. This replaces the order in the mockups, in "What the 3 options share" and in the builder note below.

## Notes for builders

- Keep one `role="status"` region for the count and the outcome messages (spec section 5.1). The mockups draw it as a line above the list. It holds the count, and the number of words that the filter removed. The "Show all words" button follows it and is not part of the region.
- The entry `h1` is the script, with `lang="te"`. The mockups use `h3`, because each frame is under the headings of the mockup.
- Telugu sizes are in `rem`, so they follow the text size of the learner. Do not cap them by the screen width. The phone headword is 2.75rem (44px). The headwords in the mockups fit a 320 px screen at that size. The designer did not check the other words in `content/te`.
- A large Telugu word can be wider than its line with large text. Then break it, between aksharas only, as the last resort. Use `overflow-wrap: anywhere` for Telugu only, and `overflow-wrap: break-word` for Latin text. Chromium keeps each akshara whole. Do not trust other browsers to do this. If Firefox or Safari splits a conjunct, use `aksharas()` ([keyboard.md](../../docs/specs/keyboard.md) section 6.2).
- In C, the field and the "Search" button are in one `<form role="search">`. The "Search" button shows only outside the dictionary.
- In C, the forms table stacks into one block for each form when its column is narrow (a container query of 28rem). So it also stacks with large text.
- In C, the result columns have minimum widths in `rem`, and they wrap. The "Forms" button moves below the word when the line is too narrow.
- The words of the form kinds are proposals: "Plural", "Calling the person" (vocative), "Before a noun or an ending" (oblique) and "Short form".
- "Show 50 more" is not drawn: no drawn list has more than 50 rows. It is a full-width button after the list.
- The mockups have `method="dialog"` on the search form of C. It only stops a page load in the static file. Do not copy it.
- The tool pages are placeholders only. Screen 9 of A draws an empty box.
- `/dictionary/category/<tag id>` and `/dictionary/<lexeme id>` stay as in spec section 11.3. In C, a current chip has `aria-current`.

## Mock data

Words, forms, meanings, examples, spellings and tag counts come from `content/te` on 2026-12-13. No native speaker checked them. The search results follow the order of spec section 7, computed by a small script for the mockups, not by the app.

These things are invented:

- The learned words.
- The review states. A word with no "Unverified" label is drawn as checked. Today, 89 of the 182 non-akshara words in `content/te` are `draft`. A `draft` item does not ship.
- The clips and "synthetic voice". The pack has no audio yet.
- The links from నమస్కారం to 2 examples. No lexeme in `content/` lists an example yet.
- The order of the numbers. The spec gives course order (H9). No lesson introduces a number yet. So the app would sort them by the main display form until number lessons exist. The mockups draw the counting order.

## Checks by the designer

These are automated checks of the static files in Chromium. They are not an accessibility review.

- axe-core, WCAG 2.0 to 2.2 A and AA rules (with text contrast): no violations in the 3 files, light and dark.
- Frames: phone at 360 px and 320 px, and desktop. Each at 100% and 200% root font size. No element crosses the left or right edge of its frame. No link or button text is wider than its box.
- At 100%, no Telugu word breaks. At 200%, Telugu at the body size stays whole. Some large words break, between aksharas only (for example the headwords మామయ్య and నమస్కారం).
- At 320 px with 200% text, "Dictionary", "Reference" and "namaskaaram" are longer than their lines, so they break. The other Latin words stay whole.
- Every link, button, search field and checkbox label in the frames is 44 by 44 CSS px or more.
- The Telugu font from `../shared/telugu-font.css` loads, and the files request nothing from the network.
- The designer looked at screenshots of a sample of the phone and desktop frames, light and dark.

## Not tested

- Real phones, screen readers, keyboard use, focus moves and live regions. The files are static.
- Forced colors, text spacing, real browser zoom, landscape, Firefox and Safari.
- A native speaker did not check the Telugu text or the wording of the form kinds.
- Not drawn: "Show 50 more", a query with mixed or other letters, a 1-letter query, a clip that fails to load, ISO 15919 shown, and "Draft audio". The dictionary has no draft audio (spec section 11.2).

## Accessibility notes

Review by the `accessibility` agent, 2026-12-13. **No blockers. 4 majors** (1 shared, 1 in B, 2 in C). **Ranking: A, B, C.** The designer then fixed the 4 majors in the mockups. On 2026-12-13, the accessibility agent checked the fixes: **all 4 are fixed**.

| Major | Options | Fix in the mockups |
|---|---|---|
| Telugu on a phone did not follow the text size (at 200%, the headword stayed at 57px) | A, B, C | Sizes are in `rem`, with no cap by screen width. A word that does not fit breaks between aksharas. |
| The focus ring on a result card was clipped | B | The card no longer hides overflow. |
| Typing in the masthead field replaced any page (WCAG 3.2.2) | C | Outside the dictionary, only Enter or "Search" opens the results. Screen 1, state 3 and screen 9 draw the button. |
| The "Play" button of the forms table had the Telugu word only in `aria-label`, with no `lang="te"` | C | The word and the romanization are visible button text, with `lang` spans, as in A and B. |

Minors also fixed after the first review:

- The count of other words is in the status message, above the list.
- "Slow" has a pressed look and names its scope.
- The search field has a visible hint.
- Category counts say what they count.
- The digits message says where the numbers guide link is.
- In A, "Reference tools" is a heading (`h2` in the app).
- In B, the entry says "Back to results" after a search.

**Changes after the first review panel of PR #270.** The `accessibility` agent checked these in panel run 2:

- A, screen 8 has the masthead link.
- C has a real search form. Its result rows and "Forms" button wrap.
- Latin text does not break inside a word unless the word is longer than its line.
- B tiles use 1 column when the text is large. In B, screen 11, the first 3 states have the heading "Reference".
- The learner text changed on the tool page and on the offline screen. Design notes moved out of the frames.

### Open minors and notes for builders

| Options | Note |
|---|---|
| A, B, C | Put the page content in a `main` landmark, with a skip link before the masthead. |
| A, B, C | Keep the focus order the same as the reading order. The mockups write the masthead in one order for a phone and another for desktop. |
| A, B, C | Forced colors: the current tab must still differ. Use the tab bar rule in `apps/web/src/lib/path/path.css`. |
| A, B | The tool links are not on the page while there is a query. |
| A, B | The masthead link looks like a text field (open minor of uei.42). The focus exception (question 4) does not change the look. |
| B | A jump link must move the focus to its section heading. |
| C | Escape closes the "Tools" menu, and the focus goes back to the "Tools" button. |
| C | The DOM order is: chips, filter, status message, results. So a keyboard user presses Tab on 8 chips before the first result. Keep this order, because it matches the screen. Add a "Skip to results" link before the chips. |

### Checked and not checked

- **Checked by the accessibility agent:** a sample of the accessibility tree, contrast and color vision, Telugu at 200% text, text spacing at 360 px, and a sample of forced colors and the focus ring. In the check of the fixes, it also measured the C phone masthead (see C, weakness 3).
- **Not checked:** screen readers, braille, keyboard flows, switch and voice control, real browser zoom, landscape, Firefox, Safari, real devices, and whether the Telugu is correct. The accessibility agent did not check target sizes. The designer did (see above).

**For the `qa` bead of spec section 13, item 7:** also cover the focus ring on result rows, the Telugu size at 200% text, and the tab bar in forced colors.
