# 16. Change the standard

This chapter says how the standard changes, and it holds the change log and the one list of open decisions.

**State: proposal.** The human did not decide who owns the standard and who approves a change ([D19](#open-decisions)). Until then, the rules of [docs/factory.md](../factory.md) apply: a change is a pull request, a review panel reviews it, and the human merges it.

## A design bead starts from the standard

1. A later design bead starts from this standard and extends it. It does not start a new style.
2. A design uses the tokens, the components, the templates and the patterns of the standard. A mockup of a later bead uses the token names of the standard.
3. If the standard answers a design question, the designer applies the answer. The designer does not make options for it.
4. If the standard does not answer a design question, the designer makes 3 options for that question, as the factory requires. Each option obeys the standard. The options differ in the answer to the question, not in the style.
5. The option that the human selects becomes a part of the standard in the same bead or in the next bead: the designer adds the rule, the component or the token to its chapter and adds a line to the change log.
6. A part that is "Not in this version" needs a design bead before a builder builds it.

## Kinds of change

| Kind | Examples | Needs |
| --- | --- | --- |
| Correction | A broken link. An example that conflicts with its rule. A value that differs from the mockup with no reason | A PR. No design bead |
| Extension | A new component or variant. A new state. A new named motion. A new pair. A new fixed term. A part that was "Not in this version" | A design bead. A review by the `accessibility` agent. The human selects or approves |
| New skin | A language skin. A festival skin | The check list of [chapter 14](add-a-language.md) or [chapter 15](add-a-festival.md). A native speaker. The human |
| Change of a base | A principle. The "no pressure" rule. The places. The layers and the owner rule. A token group. The recipe. A core color | A design bead with the reason and the effect on each skin. An ADR if the code structure changes. The human decides |

Rules:

1. One file owns each rule and each value ([Where each value is](README.md#where-each-value-is)). A change edits the owner file. The other files link.
2. A change of a value changes the token data ([Where each value is](README.md#where-each-value-is)) and the one table of its chapter. A build generates the tables of [`reference/`](reference/README.md) from the data. A test fails if the table of the chapter and the data differ.
3. A change of the recipe or of a core color lists each palette that changes ([Recipe](color/recipe.md#how-to-change-the-recipe)).
4. A rename of a token has no alias. The PR that renames it changes each use.
5. A change that removes an accessibility rule needs the `accessibility` agent and the human.
6. A view (the reference page) changes after the chapter, in the same PR or the next. A view is never changed alone.
7. A builder who finds that a rule cannot be built does not build something different. The builder reports it, and a correction or an extension follows.

## Versions

1. The standard has one version number: a whole number. This is version 7.
2. Each merged PR that changes a rule, a token name or a value raises the version by 1 and adds a line to the change log. A correction of words does not raise it.
3. The index and each view show the version and the date. Each generated table of [`reference/`](reference/README.md) shows them also: the generator reads them from the index. Thus a PR that raises the version also runs the generator (`npm run tokens:generate`).
4. An open decision that gets its answer is a change: the answer goes to its chapter, the line leaves the list below, and the change log names it.

## Change log

| Version | Date | Change | Bead |
| --- | --- | --- | --- |
| 7 | 2026-12-26 | "What's new": the sheet that shows the changes of a release after an update of the app. The human asked for a popup on 2026-12-25. On 2026-12-26 the human selected option A, "Sheet", of bead OtherTongue-6l7.271.3. The words of the human were "I choose option a for 6l7.271.3 and option a for cdta.74.3." The human also decided that the popup ignores a press for a short time after it opens ("Yes, ignore briefly"). This is an extension. The part ["What's new"](components/feedback.md#whats-new) is new, with its list of changes, its tests and its fixed texts. The fixed term "What's new" and the text budget of a change are new. The group "About" of Settings is new, with its row. The [sheet](components/feedback.md#sheet-and-side-panel) has 3 changed rules and 2 new rules. Rule 2 gives the place of the focus when no control opened the sheet. Rule 3 says that a press on the scrim does not close the sheet. Rule 6 says that it gives the result and not the method, and it names 2 methods. Rule 8 is new: only "What's new" opens by itself. Rule 9 is new: the side padding does not grow with the text. Rule 7 of the focus rules has the same change as rule 2 of the sheet. Rule 8 of "The first run" names "What's new" as a dialog by decision of the human. Rule 7 and rule 8 of the motion rules have the same new exception. "What's new" ignores a press of a pointer for 500 ms after it opens, and that time is not a token. Motion 11 also applies to a sheet that opens by itself. There is no new motion, no new token and no new pair. R12 and R13 are new decisions of the designer, and the `accessibility` agent accepted them. D6 stays open, and the popup uses the fade. The static reference page (`design/standard/index.html`) stays at version 3 and does not show the popup. The generated tables of `reference/` show version 7 | OtherTongue-6l7.271.11 |
| 6 | 2026-12-25 | The human decided that 3 parts of the Telugu skin ship before a native speaker confirms them. The parts are the marigold of the lesson end, the small marigold in the result "Right" and the letter అ in each of its places. The words of the human were "Ship it unconfirmed", "Yes, all ship (Recommended)" and "Yes, ship all 3 (Recommended)". This is a [named exception](motifs.md#named-exception-the-telugu-skin). It is an exception to rule 9 of [Slots](motifs.md#slots) and to rule 5 of [Which motif a language gets](motifs.md#which-motif-a-language-gets). The general rule did not change for any other motif or language. No native speaker has confirmed the marigold or the letter అ. Bead OtherTongue-cdta.76 gets the confirmation. No token changed. The static reference page (`design/standard/index.html`) stays at version 3. The generated tables of `reference/` show version 6 | OtherTongue-cdta.75 |
| 5 | 2026-12-25 | The human answered D2, D3, D4, D5 and D23. The app gets the days practiced, the daily goal and a streak (a count of days in a row). The text "Welcome back." stays. The streak and "Welcome back." are named exceptions to the "no pressure" rule. This is a change of a base, and the reason is the answer of the human. The row "A count of days in a row" left the table of the "no pressure" rule, and no other row changed. Rule 1 of "More rules" names the streak as its one exception. Rule 3 of "More rules" has 2 new sentences that say what it is about, and its first sentence did not change. The effect on each skin: none, because no token and no skin value changed. No element shows the end of a streak. A change of time zone can change a count of days by more than 1, and the human confirmed the answer to D4 with that effect known. After a missed day, a start at 1 shows only the new count, 1: the human decided it. The look of the streak is not in this version (L8). The static reference page (`design/standard/index.html`) stays at version 3. It does not show the answers of version 5 or the streak, and bead OtherTongue-cdta.79 updates it. The generated tables of `reference/` show version 5 | OtherTongue-cdta.74.1 |
| 4 | 2026-12-24 | The retype after a miss on a typed step: a field in the result bar, its texts, buttons, focus and tab order, and the named exception to the rule that "Right" and "Not quite" have the same actions. The added parts of the result bar have the text color of the bar. No token changed. The static reference page (`design/standard/index.html`) does not show the retype and stays at version 3. The generated tables of `reference/` show version 4 | OtherTongue-cdta.55 |
| 3 | 2026-12-23 | The token data is the source of each value: `packages/design-tokens` and the skin file of a language. A change of a value changes the data and the one table of its chapter, and a test fails if they differ. A build generates the tables of `reference/`, and each one shows the version. The source of the pair list is `pairs.json`. The recipe is in code, and its tests are built. The check of the recipe inputs refuses a main hue in the band from 65 to 125 degrees. No token changed its name or its value | OtherTongue-cdta.21 |
| 2 | 2026-12-23 | The standard agrees with ADR-0021, and A1 has its answer. The forced-colors value of the scrim token is `Canvas`, and the sheet sets its opacity. A scrim in a `::backdrop` rule has a fallback value. A forced-colors block wins against each theme block. The floor of a key glyph wins against its cap. No token changed its name | OtherTongue-cdta.28 |
| 1 | 2026-12-23 | First version, from option B "Word path" of the redesign mockups. D1, D22 and L3 have their answers in this version: the Telugu palette is the output of the recipe, the comparison with other products is done, and a script word at 200% text is never smaller than at 100% text. The `accessibility` agent reviewed R1 to R11 in panel run 1 of PR 490 | OtherTongue-cdta.3 |

## Open decisions

This is the one list. A chapter links here and does not repeat the question. Each line has the proposal of the designer. A proposal is not a decision.

### Open: the human decides

| Id | Question | Proposal | Chapter |
| --- | --- | --- | --- |
| D6 | Reduced motion: one fade of 120 ms, or no motion at all? | The fade | [Motion](motion.md#reduced-motion) |
| D7 | A switch "Reduce motion" in the settings of the app? | No. The app obeys the device | [Motion](motion.md#reduced-motion) |
| D8 | Which Easter eggs does the app get? | The 2 with no Telugu text first. The others after the native speaker check | [Easter eggs](patterns/easter-eggs.md) |
| D9 | The mockups of the home page show stage 2 parts. Is a drawing of the home page for stage 1 necessary? | No. Stage 1 is the same page with no chip and no "Today" card | [Learning](components/learning.md#day-count-and-daily-goal) |
| D10 | A Latin font that the app hosts, so that each device has the same look? | No for now: device fonts | [Type](type.md#font) |
| D11 | Is the festival feature in the first build, or later? | Later than stage 1. The slots are in stage 1 | [Festivals](festivals.md) |
| D12 | Who confirms the festival list and the notes? Can a second reader confirm a festival outside the tradition of the first reader? | Only a festival that the first reader confirms gets a decoration, until a second reader is there | [Festivals](festivals.md#rules-of-respect) |
| D13 | Where is the decoration: on the main pages, or on the home page only? | The main pages. Never a task page | [Festivals](festivals.md#rules) |
| D14 | How many days is a festival on? | 3 days in a row or less | [Festivals](festivals.md#rules-of-respect) |
| D15 | Does an unverified festival ship? | The note can ship with the tag "Unverified". The decoration waits for the native speaker | [Festivals](festivals.md#data) |
| D16 | Does the lesson-end drawing change on a festival day? | No, in version 1 | [Motifs](motifs.md#the-lesson-end-drawing) |
| D17 | When is the second language planned? | No proposal. If it is far, stage 0 can be smaller | [Add a language](add-a-language.md) |
| D18 | Will the interface be translated? | No proposal. If yes, the text budgets become a rule that CI checks | [Words](words.md#text-budgets) |
| D19 | Who owns the standard, and who approves a change? | The human owns it. The `ux-designer` agent keeps it. The `accessibility` agent reviews each change | This chapter |
| D20 | Which are the oldest browsers that the app supports? No document says it | No proposal. It decides `light-dark()`, `color-mix()` and container queries | None |
| D21 | Do the public site and e-mail follow the standard? | Yes for the core colors, the type and the voice. No skin and no festival | [Layout](layout-navigation.md#not-in-this-version) |
| D24 | The first quiz of lesson 1 has a romanization prompt and shows no script. A content question, not a design question | The curriculum agents look at it | None |

### Open: needs an ADR

| Id | Question | Chapter |
| --- | --- | --- |
| A2 | The `festival` record and its date table: an amendment of ADR-0008 | [Festivals](festivals.md#data) |
| A3 | New values on the device: the switch "Show festival decorations", the "Close" flag of a notice, and a copy of the active skin for the first paint with 2 languages. An amendment of ADR-0002 | [Festivals](festivals.md#setting) |
| A4 | Language 2 and later: a hosted font or the device font, how the cluster width is measured, and where the font and the skin load (ADR-0003, "Revisit when") | [Add a language](add-a-language.md#script-type) |
| A5 | The line height of large Telugu text. The mockups have 1.2 to 1.7, and ADR-0003 says 1.8 or more. Until an amendment, the build uses 1.8 | [Type](type.md#line-height-of-large-script-text) |

### Decisions of the designer, for review

The designer made these rules. No mockup shows them, or the mockups differ. The human can change each rule. The last column gives the result of the review by the `accessibility` agent.

R1 to R11 are from bead OtherTongue-cdta.3. The `accessibility` agent reviewed each one in panel run 1 of PR 490, on 2026-12-23. The panel comment of that run on PR 490 has the reasons. R12 and R13 are from bead OtherTongue-6l7.271.11. The `accessibility` agent reviewed them in panel run 1 of PR 561, on 2026-12-26.

| Id | Decision | Chapter | Review by the `accessibility` agent |
| --- | --- | --- | --- |
| R1 | The focus color is a core token with one light and one dark value. The sample skins lose their own focus color | [Color](color/README.md#the-focus-color-is-core) | Accepted. Pairs 31 to 39 pass. With 2 corrections. The next-lesson ring uses the text color of the card. No box cuts the review portal ring |
| R2 | No palette variant for `prefers-contrast: more` in version 1. The rule of the keys for `prefers-contrast: more` stays | [Accessibility](accessibility.md#not-in-this-version) | Accepted, with one change: the text says that the standard adds no palette variant and that the rule of the keys stays |
| R3 | A key is 44 px high. The exception is 40 px for a panel with more than 4 rows of keys on a phone | [Input](components/input.md#the-height-of-a-key) | Accepted |
| R4 | The space scale has 8 steps. A mockup value between 2 steps takes the smaller step | [Tokens](tokens.md#space) | Accepted |
| R5 | The second hue is 60 degrees or more from the main hue and 15 degrees or more from each meaning hue. Pairs 33 to 41 are new | [Recipe](color/recipe.md#rules-for-the-inputs), [Pairs](color/pairs.md#the-list) | Accepted |
| R6 | Interim layout for the widths from 48 rem to 60 rem: the rail and one column | [Layout](layout-navigation.md#widths-between-a-phone-and-a-desktop) | Accepted |
| R7 | The looks of the states hover, pressed (with reduced motion), off and busy. The states "Playing" and "Audio failed" of the audio button | [Components](components/README.md#states-of-a-control), [Actions](components/actions.md#audio-button) | Accepted, with 2 changes. With forced colors, the off state is `GrayText`. The busy text and "Choose an answer." are in a polite status region |
| R8 | The large letter on a card is the letter of the skin, not the first letter of the word of the card | [Motifs](motifs.md#slots) | Accepted |
| R9 | The drawing on the next-lesson card is a color token (`--s-color-accent-faint`, `--s-color-second-faint`) and not an opacity of 16%. Pairs 42 and 43 check it. For Telugu in the light theme, the drawing is then at 9% on the card of Learn and at 6% on the card of Script | [Pairs](color/pairs.md#the-declared-case) | Accepted |
| R10 | The forced-colors value of each color token, and the lesson-end drawing as an outline with forced colors | [Color](color/README.md#forced-colors) | Accepted, with one change: with forced colors the off state is `GrayText` |
| R11 | The voice rules, the column "Do not write" of the fixed terms, and the text budgets | [Words](words.md) | Accepted |
| R12 | "What's new" ignores a press of a pointer for 500 ms after it opens, each time it opens. The keys, a click with no press of a pointer, and a scroll work at once. The buttons keep their look. The human decided that the popup ignores a press for a short time. The time and these limits are from the designer. The mockups show no such time | [Feedback](components/feedback.md#a-late-press) | Accepted (review of PR 561, 2026-12-26). The keys and a scroll work at once, the buttons keep their look, and the learner has no time limit. A screen reader can send pointer events with its click, and the popup can then ignore one activation in the first 500 ms |
| R13 | The group "About" is the last group of Settings. A group with no row is not in the page. The mockups draw the group, but not its place among the other groups | [Content](components/content.md#settings-group) | Accepted (review of PR 561, 2026-12-26). The group is last, so the other groups keep their order, and its `h2` "About" lets a screen reader user go to it |

### Open: a later bead

| Id | Work | Chapter |
| --- | --- | --- |
| L1 | Recipe version 2: in the light theme the drawing on the card is at 4% to 9% and is weak or not in view. This includes Telugu: 9% on the card of Learn and 6% on the card of Script. The recipe must make the main color and the second color dark enough for the drawing. Until then, a person judges the letter on the 2 Telugu cards before stage 1 ships | [Recipe](color/recipe.md#inputs-and-results-of-the-5-palettes) |
| L2 | The values of stage 0, where the app looks as it does today with the new token names. [ADR-0021](../adr/0021-design-token-architecture.md), section 2.2, decides them, and bead OtherTongue-cdta.10 writes them | [Layers](layers.md#for-stage-0) |
| L4 | Large text on a phone: "Next word" when no bar is pinned, the button "Helpers", and 320 px with 200% text | [Layout](layout-navigation.md#small-windows-and-large-text) |
| L5 | Each part that is "Not in this version": the page "You", the leave dialog, the sound check, the install prompt, account recovery, the step types listening, matching and tracing, the notes for new features of stage 1, the widths from 600 px to 1000 px, a phone on its side, right to left, a translated interface, input for Japanese, the second level of "Writing", a construction guide for a motif | [Layout](layout-navigation.md#not-in-this-version), [Motifs](motifs.md#drawing-rules) |
| L7 | Where the px floor of the glyph of a key is for each skin: a new skin token, or a value that the build computes. No bead has this work yet. The bead that restyles the on-screen keys must have the answer before it builds them | [Input](components/input.md#rules) |
| L8 | The streak: its look, its texts, its states, and its place beside the days practiced and the daily goal. Also the motion of its count, and its accessible name and its announcement for a screen reader. The chapter gives the limits of the name and the announcement. The text of each one shows the new count. A screen reader says a change of the count one time and politely, and the focus does not move. Bead OtherTongue-cdta.74.3 makes 3 options. The human selects one in bead OtherTongue-cdta.74.4. Bead OtherTongue-cdta.74.5 adds the selected design to the standard, with the text of the hint of the shared control and the place of "Welcome back." | [Motivation](patterns/motivation.md#the-streak) |

## Answered decisions

A decision that has its answer leaves the list of open decisions. Its id is not used again.

| Id | Question | Answer of the human | Date | Chapter |
| --- | --- | --- | --- | --- |
| D1 | The Telugu palette of the mockups is made by hand. Does Telugu keep it, or take the output of the recipe? | "Recipe output instead". The text of that choice: "Telugu colors will differ from the mockups and the recipe must be built first. Alpha.3 very likely misses today." Thus the Telugu palette is the output of the recipe with the inputs 338, 185, 82 and 100. The recipe is built in alpha.3 | 2026-12-23 | [Telugu skin](skins/telugu.md#palette), [Recipe](color/recipe.md#telugu-and-the-mockups) |
| A1 | The token architecture in code, before stage 0 | The human accepted the decision record: "I accept the ADR-0021". PR 491 merged the ADR. [ADR-0021](../adr/0021-design-token-architecture.md) decides the code structure. It leaves `data-festival` to later work | 2026-12-23 | [Layers](layers.md#for-stage-0) |
| D22 | A comparison of the design with other products by a person, before the build | "Yes, close D22". The human accepted the trade dress report in the notes of bead OtherTongue-cdta.9 as the comparison. The report has 0 high risks | 2026-12-23 | [Principles](principles.md#own-identity) |
| L6 | A script word that is wider than its box at `--s-script-size-min`, in a link or a button. A box in a link cannot take the focus, so a keyboard user cannot scroll it | "Shrink to fit". The text of that choice: "Designer proposal, accessibility liked it: shrink the word until it fits, never below its size at 100% text." Thus in a link or a button the box of the word does not scroll. The size of the word goes below `--s-script-size-min` until the word fits, but never below its size at 100% text. Bead OtherTongue-cdta.13 builds this rule for the word tile | 2026-12-23 | [Type](type.md#the-wrap-rule) |
| D2 | Stage 2: does the app get a day count ("days practiced") and a daily goal at all? | "Both". Thus the app gets the days practiced and the daily goal. The answer does not give the default of the goal. "The goal is Off by default" is the proposal of the designer, and the `accessibility` agent requires it ([Motivation](patterns/motivation.md#stage-2), rule 1) | 2026-12-23 | [Motivation](patterns/motivation.md#stage-2), [Learning](components/learning.md#day-count-and-daily-goal) |
| D3 | A count of days in a row, in addition? | "Add a streak". The answer differs from the proposal of the designer ("No. The number falls after a missed day"). Thus the app shows a streak, in addition to the days practiced. The streak is a named exception to the "no pressure" rule. Its look is not in this version ([L8](#open-decisions)). The human also answered 3 points on the streak and on "Welcome back." in bead OtherTongue-cdta.74.2, and a fourth point on a start at 1: [Motivation](patterns/motivation.md#the-streak) has the exact words | 2026-12-25 | [Principles](principles.md#exceptions-by-the-human), [Motivation](patterns/motivation.md#the-streak) |
| D4 | Local days: convert on the device (a count can change by 1 with the time zone), or store the local day in each event (new data)? | "Convert on device (Recommended)". Thus the device converts each UTC time to its local day. No event gets new data. The designer added one note after this first answer. The effect can be larger than the "change by 1" of the question ([Motivation](patterns/motivation.md#stage-2), rule 7). The human got the question again on 2026-12-25, with the larger effect. A streak can end although the learner practiced on each day. 2 streaks can join. The days practiced can go down by more than 1. The second answer: "Keep convert on device (Recommended)". Thus the human confirmed the first answer, and the human knew the larger effect | 2026-12-25 | [Motivation](patterns/motivation.md#stage-2) |
| D5 | The note "New: days practiced" when the chip comes in: a note, or no note? | "One note (Recommended)". Thus one note shows when the chip comes in | 2026-12-25 | [Motivation](patterns/motivation.md#stage-2), [Feedback](components/feedback.md#note-for-a-new-feature) |
| D23 | The text "Welcome back." at the first lesson end after missed days | "Keep it". The answer differs from the proposal of the designer ("Remove it. It is the one text that depends on missed days"). Thus the text stays. It is a named exception to the "no pressure" rule | 2026-12-25 | [Principles](principles.md#exceptions-by-the-human), [Motivation](patterns/motivation.md#stage-2) |

The `accessibility` agent answered this one in its review:

| Id | Question | Answer of the `accessibility` agent | Date | Chapter |
| --- | --- | --- | --- | --- |
| L3 | A check of the large script text against WCAG 1.4.4 by the `accessibility` agent | Not accepted (panel run 1 of PR 490). The rule let a large word get smaller at 200% text. The rule is now: a script word at 200% text is never smaller than at 100% text, and the side paddings around script words do not grow with the text | 2026-12-23 | [Type](type.md#large-text-and-200) |
