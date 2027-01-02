# Other Tongue design standard

- **Version:** 24 (2027-01-02). [Change log](changing-the-standard.md#change-log).
- **Origin:** option B "Word path" of bead OtherTongue-cdta.1. The mockups are in [design/OtherTongue-cdta.1](../../design/OtherTongue-cdta.1/README.md).
- **Readers:** each designer and each builder of the app. A later design bead starts from this standard and extends it. It does not start a new style.
- **Language text:** each Telugu word, festival name, greeting and culture note in this standard is a draft. No native speaker has verified it. No native speaker has confirmed a festival drawing or a festival color. The Hindi, Tamil, Japanese and Spanish words are sample text.

## What the human decided

Only these points are decisions of the human. The date is 2026-12-23, if a point gives no other date. Each other point in this standard is a rule of the designer or an open decision.

1. The design is option B "Word path".
2. The 3 rules for option B:
   - A recipe in code makes the palette of a language, and CI checks each color pair.
   - Each language gives the count of tile columns on a phone.
   - The tokens are split into core, language skin and festival skin before the redesign is built (stage 0).
3. The main color is a part of the language skin. The brand is the shape, the type and the name.
4. The navigation of option B: the places Learn, Script, Dictionary and You.
5. The standard is these markdown chapters, plus one hand-made static reference page. Later, [ADR-0021](../adr/0021-design-token-architecture.md) added the token data and the generated tables of [`reference/`](reference/README.md) ([A1](changing-the-standard.md#answered-decisions), [Where each value is](#where-each-value-is)).
6. The Telugu palette is the output of the recipe ("Recipe output instead"). The Telugu colors of the cdta.1 mockups are a hand-made palette, and they differ from this standard ([Telugu and the mockups](color/recipe.md#telugu-and-the-mockups)).
7. In stage 2, the app gets the days practiced and the daily goal ("Both"). The app also gets a streak, which is a count of days in a row ("Add a streak", 2026-12-25). The text "Welcome back." stays ("Keep it", 2026-12-25). The streak and "Welcome back." are exceptions to the "no pressure" rule ([Exceptions by the human](principles.md#exceptions-by-the-human)). The answers to D2, D3, D4, D5 and D23 are in [Answered decisions](changing-the-standard.md#answered-decisions). The design of the streak is option A, "In the day chip", of bead OtherTongue-cdta.74.3. In that design, the streak is the second fact of the day count. The human selected it on 2026-12-26: "I choose option a for 6l7.271.3 and option a for cdta.74.3." On the same day the human decided 4 more points:
   - At a rise of the streak, the old number goes up and out, and then the new number comes in ("Yes, old then new").
   - The marigold ships in the day chip, on the "Today" card and in the note "New: days practiced" before a native speaker confirms it ("Yes, ship it").
   - The small marigold ships in the day line at an end in the same way ("Yes, I agree with the recommendation to include the marigold.").
   - 3 values sync: the daily goal, the choice of "Show the day count", and the state "the learner saw the note" ("Sync across devices").

   The answers to L8 and D25 are in [Answered decisions](changing-the-standard.md#answered-decisions).
8. "What's new". The app shows a popup with the changes of a release after an update of the app. The human asked for it on 2026-12-25: "they should get a "what's new" popup explaining major user-facing changes since they were last using the app". The design is option A, "Sheet", of bead OtherTongue-6l7.271.3. The human selected it on 2026-12-26: "I choose option a for 6l7.271.3 and option a for cdta.74.3." The popup ignores a press for a short time after it opens (2026-12-26: "Yes, ignore briefly"). The time of 500 ms is a rule of the designer ([R12](changing-the-standard.md#open-decisions)). The rules are in [What's new](components/feedback.md#whats-new).
9. The festival feature.
   - On 2026-12-23 the human answered questions Q1 to Q10 of [the festival spec](../specs/festivals.md) (its section 16). The answers to D11, D12 and D13 are in [Answered decisions](changing-the-standard.md#answered-decisions). [Festivals](festivals.md) has the rules.
   - On 2026-12-27 the human selected the drawings of the 8 decorated festivals of Telugu, from the options of bead OtherTongue-cdta.34: "I agree with the recommendations except I like A better for Dasara". The choices are in [the Telugu skin](skins/telugu.md#drawings-of-the-drawn-skins).
   - On the same day the human accepted the 36 new color values ("Accept all"), the rule for the drawing sheet of a reader ("Accept as written (Recommended)") and the fix for the notice at large text ("Accept fix"). The human also decided that bead OtherTongue-cdta.38 puts the selected skins into the standard ("cdta.38").
   - No reader has confirmed a drawing or a color. The selection is not a confirmation.
10. The dictionary word list. With an empty search field, the Dictionary shows the words in one list that the learner can scroll. The human asked for it on 2026-12-24: "I would like the dictionary landing page to have a scrollable alphabetical list of all learned (or include unlearned based on the check box state) so a learner can scroll through and tap a word to review it without searching." The human also asked: "Make sure the page loads in an aesthetically pleasing manner". The design is option A, "Sticky letters", of bead OtherTongue-cdta.73.1. The human selected it on 2026-12-25: "I choose option a for cdta.73.1". On the same day the human answered 7 points of the design. [Dictionary word list](components/content.md#dictionary-word-list) has the answers. One older decision applies to the list also: the lists of the Dictionary always show the romanization and the meaning (2026-12-13, [Helpers](patterns/README.md#helpers), rule 9). That decision also names the entry page, and the standard differs there: [D26](changing-the-standard.md#open-decisions) is open.
11. The word tile. A script word that is wider than its box in a link or a button gets smaller until it fits, but never below its size at 100% text: "Shrink to fit" ([L6](changing-the-standard.md#answered-decisions)). The tile of a lesson that the learner started and did not complete keeps the text of the app, "Started, not finished": "Keep "Started, not finished"" ([Word tile](components/learning.md#word-tile), rule 10).
12. Use without an account. On 2026-12-31 the human selected option A, "Same places", of bead OtherTongue-oacy.4: "I like option A". On the same day the human asked for a sign-out on the question about guest progress ("Yes, add a sign out option"). The human also asked for a link to the privacy note on it ("Yes, make sure there's a link to the privacy note"). The rules are in [Use without an account](patterns/guest-mode.md).

One point about the festival skins is not a decision of the human. It is a proposal: a festival skin decorates the app only after a reader confirms it ([D15](changing-the-standard.md#open-decisions)).

The build order of option B is stage 0, then stage 1, then stage 2. Stage 2 is the days practiced, the streak and the daily goal ([Motivation](patterns/motivation.md#stage-2)). The look of these parts is in [Day count and daily goal](components/learning.md#day-count-and-daily-goal).

Each open decision is in one list: [Open decisions](changing-the-standard.md#open-decisions).

## Chapters

Read the chapters in this order. A file name has no number, so a new chapter renames no file.

| No. | Chapter | Content | State |
| --- | --- | --- | --- |
| 1 | [Principles](principles.md) | What each screen must obey. The "no pressure" rule | Complete |
| 2 | [Layers](layers.md) | Core, language skin, festival skin, theme, user settings | Complete |
| 3 | [Tokens](tokens.md) | Names, owners, groups. The values for space, size, shape, elevation, layout and icons | Complete |
| 4 | [Color](color/README.md) | Color tokens, contrast rules, light, dark and forced colors. [Pairs](color/pairs.md). [Recipe](color/recipe.md) | Complete. Open: L1, R1, R2, R5, R9, R10 |
| 5 | [Type](type.md) | Type scale for Latin text. Script type. The fit rule and the wrap rule | Complete. Open: A5, D10 |
| 6 | [Layout and navigation](layout-navigation.md) | Places, breakpoints, page templates, pinned parts | Complete for phone and desktop. Interim rules for the widths between. Open: R31 |
| 7 | [Components](components/README.md) | Each component with its states | Complete for the drawn components. Open: L7, L11, L12, R12, R13, R16, R19, R20, R21, R22, R24, R25, R26, R27, R29, R30, R31, R32, R33 |
| 8 | [Patterns](patterns/README.md) | Helpers, first run, draft content, sound, offline, "Report a problem". [Use without an account](patterns/guest-mode.md). [Motivation](patterns/motivation.md). [Easter eggs](patterns/easter-eggs.md) | Complete. Open: D26, R31, R34 |
| 9 | [Motifs and drawings](motifs.md) | Slots, drawing rules, the lesson-end drawing, rules of respect | Complete. Open: R18 |
| 10 | [Festivals](festivals.md) | Decoration, notice, culture note, data | Proposal, with the answers of 2026-12-23. Open: D14 to D16, A3 |
| 11 | [Motion](motion.md) | Motion tokens, named motions, reduced motion | Complete. Open: R23 |
| 12 | [Words in the interface](words.md) | Voice, fixed terms, text budgets | Complete |
| 13 | [Accessibility](accessibility.md) | The checks for each component and each page | Complete. Open: R2, R28, R33 |
| 14 | [Add a language](add-a-language.md) | Check list for a language skin | Complete |
| 15 | [Add a festival](add-a-festival.md) | Check list for a festival | Complete |
| 16 | [Change the standard](changing-the-standard.md) | Who decides, versions, change log, open decisions | Proposal for the owner |

Skins:

| Skin | Content | State |
| --- | --- | --- |
| [Telugu](skins/telugu.md) | The first skin, complete: palette, script type, helpers, script page, keyboard, motif, festivals | Complete. Not native-verified |
| [Outlines](skins/outlines.md) | Worked outlines for Hindi, Tamil, Japanese and Spanish | Placeholders. Not native-verified |

[`reference/`](reference/README.md) holds the tables that a build generates from the token data. Do not edit a file of that folder. Each table shows the version and the date of this file.

## Views

A view shows the standard. It is never a source. If a view and a chapter differ, the chapter is correct.

| View | Path | State |
| --- | --- | --- |
| [Static reference page](../../design/standard/index.html): colors, type, components and motion, with the token names of this standard | `design/standard/index.html`, with [its README](../../design/standard/README.md) | Made by hand from these chapters. It shows version 3, and 2 parts of version 9: the 8 festival skins of Telugu (their colors and their drawings) and the narrow festival notice. Thus it does not show the retype of version 4, the answers of version 5, the streak, the named exception of version 6, "What's new" of version 7, the design of the streak of version 8, the other festival rules of version 9, the dictionary word list of version 10, the correction of the day line of version 11, the parts in the window of motion 16 of version 12, rule 8 of the quiz choice of version 13, the badge pages of version 14, the method of the letter heading of version 15, focus rule 12 of version 16, the nouns of the review line and of the table of words of version 17, the icon of a sync state in the place "You" of version 18, the 3 parts of version 19, the 4 parts of version 20, the rule of version 21, the rule of version 22, the guest mode parts of version 23 or the 2 changes of version 24. The 3 parts of version 19 are the answer to L6, the tile state "Started" and the end of the line in a path of 2 columns. The 4 parts of version 20 are the home page with 0 items due, the unit header of a new learner, the error text of the page of a lesson and the home page from 48 rem to below 60 rem. The rule of version 21 is for a step with the on-screen keys. It gives the place of the message and of the focus when "Check" gives only a message. The rule of version 22 is for "Next word" and "Back" in a "new words" step. It gives the place of the focus while the bars are not pinned. The 2 changes of version 24 are for the kind of an item in the review line of a lesson end: a form has the kind of its lexeme, and a numeral is a word. Bead OtherTongue-cdta.79 updates the page. The Telugu colors on the page are the colors of this standard, not the colors of the mockups |

The reference page shows the version and the date of the standard that it shows.

## Where each value is

Each value is in one table only. The other chapters give the token name.

| Value | The one table |
| --- | --- |
| Color tokens: owner, use, forced-colors value. Values of the core colors | [Color](color/README.md#color-tokens) |
| Colors of a language skin | [Telugu skin](skins/telugu.md#palette), [outlines](skins/outlines.md#palettes) |
| Colors of a festival skin | [Telugu skin](skins/telugu.md#festival-skins) |
| Type for Latin text | [Type](type.md#type-for-latin-text) |
| Script type of a language | The skin file. Top sizes: [Type](type.md#script-sizes) |
| Space, size, shape, elevation, layout, icons | [Tokens](tokens.md#value-tables) |
| Motion and easing | [Motion](motion.md#motion-tokens) |

The token data is the source of each value of these tables ([ADR-0021](../adr/0021-design-token-architecture.md), section 2.3). The data is `packages/design-tokens` (the core values, the pair list and the recipe) and `packages/lang-te/skin/skin.json` (the inputs of the Telugu skin). The one exception is the colors of a festival skin: the table of the skin chapter is their source. A build generates the tables of [`reference/`](reference/README.md) from the data. The tables of the chapters stay for the reader. A test fails if a table of a chapter and the data differ ([building.md](../building.md#design-token-data)).

## Sources

- The mockups and their documents: [README](../../design/OtherTongue-cdta.1/README.md) and [SYSTEM](../../design/OtherTongue-cdta.1/SYSTEM.md) of bead OtherTongue-cdta.1. A value in this standard comes from `option-b.html` or `option-b-system.html`, if the text does not say "not drawn". The one exception is the Telugu palette: it is recipe output, and the mockups draw other Telugu colors.
- Binding decisions: [ADR-0003](../adr/0003-telugu-fonts.md) (Telugu font and line height), [ADR-0002](../adr/0002-offline-storage-and-sync.md) (values on the device), [ADR-0008](../adr/0008-content-schema.md) (content records), [ADR-0012](../adr/0012-alpha-mode-draft-lessons-and-draft-audio.md) (draft banner).
- Code structure of the tokens: [ADR-0021](../adr/0021-design-token-architecture.md).
- The server sends `default-src 'self'`. Thus the app has no inline style, no `style` attribute in markup and no `data:` image.
- The guide for project documents is [writing-guide.md](../writing-guide.md). The guide for the words in the app is [chapter 12](words.md).
