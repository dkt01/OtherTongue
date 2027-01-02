# Design standard: the static reference page (2026-12-23)

- **Bead:** OtherTongue-cdta.3.
- **File:** [index.html](index.html). One file, made by hand.
- **Status:** the page shows version 3 of the [design standard](../../docs/design-standard/README.md), of 2026-12-23. Version 3 changed only the version number on the page. The human did not look at the page yet. The `accessibility` agent reviewed the standard and the page in panel run 1 of PR 490 on 2026-12-23. It accepted the proposals R1 to R11, some with changes, and it did not accept the first form of the rule for large text (L3). [Change the standard](../../docs/design-standard/changing-the-standard.md#decisions-of-the-designer-for-review) has the result for each one. The same agent reviewed the corrections in panel run 2. The page of this commit has the corrections of the 2 reviews.
- **Newer parts (2026-12-27, bead OtherTongue-cdta.38):** 3 parts of the page are those of version 9 of the standard: the 8 festival skins of Telugu, the festival notice in a narrow box, and the audio button of a greeting with its long label. Each other part is that of version 3. Bead OtherTongue-cdta.79 brings the page to the current version. Until then, `check-tokens.mjs` ends with "FAIL": see [Results of 2026-12-27](#results-of-2026-12-27).
- **Not verified by a native speaker:** each Telugu word, the festival list, the culture notes, and each festival drawing and festival color on the page. The human selected the drawings and accepted the colors on 2026-12-27. No reader has confirmed one. The words of the 4 sample skins are sample text.

## The standard wins

The page is a view. The chapters in `docs/design-standard/` are the source.

**If the page and a chapter differ, the chapter is correct.** Then correct the page, or make a bead for it.

The page adds no rule, no value, no state and no screen to the standard.

## Open the page

Open `design/standard/index.html` in a browser. The page needs no server and no build step.

The page has no outside file. It makes no network request, it uses no web font, and it keeps no data on the device.

Without its script, the page shows each part with the Telugu skin. The page tools, the lists of values and the play buttons need the script.

## The page tools

| Tool | What it does |
| --- | --- |
| Language skin | Selects the Telugu skin or 1 of 4 sample skins: Hindi, Tamil, Japanese, Spanish. Each sample has the mark "(sample)" |
| Colors | "System" follows the device. "Light" and "Dark" set the theme |
| Festival day | Selects no festival, or 1 of the 8 festival skins of Telugu: Sankranti, Ugadi, Ramzan, Bathukamma, Dasara, Deepavali, Christmas, New Year's Day. A festival skin is a part of the Telugu skin only |
| Show reduced motion | Shows the rule for reduced motion on a device that has the setting off |

Forced colors have no tool. The page follows the device (`@media (forced-colors: active)`). On Windows, set a contrast theme to see them.

Reduced motion also follows the device (`prefers-reduced-motion`).

## What the page shows

Each part has a link to its chapter. The link text is the name of the chapter.

| Part of the page | Content | Chapter |
| --- | --- | --- |
| Color | Each color token: name, owner layer, use, light value, dark value, value with forced colors. The 47 pairs, each with its ratio in the 2 themes | [Color](../../docs/design-standard/color/README.md), [Pairs](../../docs/design-standard/color/pairs.md) |
| Type | The Latin scale and the script scale, with real script text. The fit rule and the wrap rule | [Type](../../docs/design-standard/type.md) |
| Space, size and shape | Space, size, shape, elevation and layout widths | [Tokens](../../docs/design-standard/tokens.md) |
| Icons | The 34 icons, the 4 icon sizes and the line width | [Tokens, "Icons"](../../docs/design-standard/tokens.md#icons), [Components, "Icons"](../../docs/design-standard/components/README.md#icons) |
| Components | Each component of `components/`, with each state that the standard gives | [Components](../../docs/design-standard/components/README.md) |
| Navigation and page templates | The 9 templates, as plans for phone and for desktop | [Layout and navigation](../../docs/design-standard/layout-navigation.md) |
| Motion | The motion tokens and the 14 named motions. Each motion has a button that plays it | [Motion](../../docs/design-standard/motion.md) |
| Skins | The Telugu skin and the 4 sample skins | [Layers](../../docs/design-standard/layers.md), [Telugu skin](../../docs/design-standard/skins/telugu.md), [Outlines](../../docs/design-standard/skins/outlines.md) |
| Festival skin | The 3 drawings and the 3 colors of each of the 8 festival skins, in the 3 slots. The notice, also in a narrow box. The last line of a decorated page. The culture note of Sankranti, with the long label of the audio button of its greeting. The list of the 8 decorated festivals | [Festivals](../../docs/design-standard/festivals.md), [Telugu skin, "Festival skins"](../../docs/design-standard/skins/telugu.md#festival-skins) |
| Not on this page | The list below | |

The Telugu colors on the page are the colors of the standard. They are the output of the palette recipe. The Telugu colors of the mockups of bead OtherTongue-cdta.1 differ from them.

## What the page does not show

- Whole pages. The [mockups](../OtherTongue-cdta.1/README.md) of bead OtherTongue-cdta.1 have them.
- The form of the draft banner for large text in a narrow box. The standard does not give the width at which it starts.
- The layout from 48 rem to below 60 rem, and a phone on its side.
- The rule for pinned parts. It needs a real page that scrolls. The template plans only name the pinned parts.
- The page "Vowels" of the Telugu keys, and the composition rules of the keys.
- Furigana, and the keys of the Hindi, Tamil and Japanese samples.
- The "Today" card and the lines of stage 2 at the lesson end. Stage 2 is not decided.
- The Easter eggs.
- These festival rules of version 9: the drawing beside the name of a culture note on each day of the year, the 2 fixed texts of a culture note, the rule for 2 festivals on one day, the tag "About now" in the list of culture notes, and a note with 0 or 2 greetings.
- The page "You", the leave dialog of a lesson, the sound check, the install prompt and "Add a language".
- A right-to-left language.
- Sound. No button on the page plays a sound.

## How the page is made

1. **Tokens.** Each token of the standard is a CSS custom property with the name of the standard. The style sheet sets the tokens in the order of [Layers](../../docs/design-standard/layers.md): core, language skin, festival skin, theme, forced colors. The page has one style sheet, not the 2 token files of the app. Thus one block holds each forced-colors value, with `!important`. The page gives the 5 script values with `:lang()` only, because each script text of the page has a `lang`.
2. **One definition for each component.** The style sheet defines a component one time. The markup shows the states. No screen is copied for a theme or for a skin.
3. **No color as a number in a component.** A hex color is only in a layer rule. The one exception is the fallback value of the scrim in `::backdrop`.
4. **Private properties.** A name that starts with `--_` is private to one rule of the page. It is not a token.
5. **No `style` attribute.** The script gives a value to the style sheet with `element.style.setProperty()`, as the app does.
6. **The lists show the values of the style sheet.** The script reads each value from the style sheet and writes it into the list. The script also computes the ratio of each pair. Thus a list cannot show a value that the page does not use.
7. **Sample words.** The words of each skin are in the list of the part "Skins" (`id="words"`). The script copies them into the samples when you select a skin.
8. **Festival drawings.** Each drawing is one `<symbol>` in the hidden `<svg>` at the top of `<body>`. It is an exact copy of a symbol of the design files in `design/OtherTongue-cdta.34/`. Its `id` is the skin, the slot and the letter of the option: `sankranti-tile-b`. A slot shows a drawing with `<use data-fx="tile">`. The script sets its `href` from the selected skin. The texts of the notice come from the rows of the list of the 8 decorated festivals (`data-fest`, `data-option`, `data-when`). The sentence of each notice is the draft sentence of the design files, not the sentence of the festival record.
9. **A long label.** 2 buttons of the page can have a label of more than 2 lines: the audio button of the greeting, and "Read about …" of the notice. The script counts the lines of each label, also when the size of the button changes (`ResizeObserver`). With more than 2 lines it gives the class `is-tall`, and the button has `--c-shape-radius-card`. For the audio button of the greeting, the script also measures each script word of the label. If a word is wider than the label box, the script sets the private property `--_word` to the size at which the word fits. This is rule 3 of [Button](../../docs/design-standard/components/actions.md#button) and rule 3 of [Audio button](../../docs/design-standard/components/actions.md#audio-button).

A media query and a container query cannot read a custom property. Thus 3 widths of the standard are literals in the style sheet: `48rem` (the breakpoint `desktop`), `20rem` (`--c-layout-width-columns`) and `22rem` (the table of words). A comment marks each one.

The count of tile columns goes from `--s-layout-path-columns` to the attribute `data-columns` of a path. The script copies it.

The other widths in a media query or a container query (`15rem`, `24.5rem`, `30rem`) are for the layout of this page only. They are not values of the standard.

A side padding between the edge of the window and a large script word has the form `min(var(--c-space-4), 16px)`. It keeps its value of 100% text when the text is larger. This is rule 2 of [Large text and 200%](../../docs/design-standard/type.md#large-text-and-200). These boxes have this form:

- the page
- a sample box
- a tile
- a next-lesson card
- a word card
- a card
- a dictionary result
- the body of a portal card

Known limit 7 names the boxes that do not have it.

A key is a container (`container-type: inline-size`). The size of its glyph is `max(22px, min(var(--s-script-size-min), 64cqi))`. The size of its label is `max(13px, min(var(--c-type-size-label), 32cqi))`. Thus the key width caps the glyph, and the glyph is never smaller than at 100% text. This is rule 7 of [On-screen keys](../../docs/design-standard/components/input.md#rules). The 22 px is the floor of the Telugu skin. On the page, only the Telugu keys have this rule.

## Change the page when the standard changes

Change the chapter first. Then edit `index.html` by hand.

| Change in the standard | Edit in the page |
| --- | --- |
| The value of a token | The value in its layer rule, at the top of the `<style>` element. A color has a light value and 2 copies of its dark value |
| A new token, or a token that goes away | The layer rule, and the row `<li data-token="...">` in the list of its part |
| A pair of colors | The row `<li data-fg="..." data-bg="..." data-least="...">` in the list `id="list-pairs"` |
| A component or a state | The rule of the component in the `<style>` element (a comment names the chapter), and its samples in the part "Components" |
| A named motion | The rules `.play.m1` to `.play.m14`, and the block of that motion in the part "Motion" |
| A sample word | The list `id="words"` |
| The colors of a festival skin | The 3 rules of that skin (step 3 of the layers) at the top of the `<style>` element |
| The choice of a festival drawing | The 3 symbols of the skin: copy each one from the design file with no change of a path. Then the attribute `data-option` of its row in the list `id="festival-list"` |
| A new festival skin | Its 3 rules, its 3 symbols, its row in the list `id="festival-list"` and its radio button in the page tools |
| A new version of the standard | The version and the date in the first comment, in `<title>` and in the first paragraph of the page. The status line of this README |

After each change:

1. Run `node design/standard/check-tokens.mjs`. It must end with "PASS".
2. Do the browser checks of the next section.
3. Open the page in the 2 themes, at 360 px and at 1280 px.
4. Update the results in this README.

Keep these rules: no outside file, no `style` attribute, no image file, and a size below 500 KB (the limit of the pre-commit hook).

## Checks and results

### The check in the repository

```bash
node design/standard/check-tokens.mjs
```

Run it from the root of the repository. [check-tokens.mjs](check-tokens.mjs) reads the page and the tables of the chapters. It writes no file, and it needs no browser and no network. It ends with "PASS", or with "FAIL", the list of differences and exit code 1. CI does not run it yet.

It compares:

- each token value of the page with its table: core, the 2 copies of the dark values, the 5 skins, the 8 festival skins and forced colors;
- each festival symbol of the page with the symbol of the design file, for the 3 slots of each choice of the Telugu skin. The 2 texts must be equal. It also finds a festival symbol that is not a choice of the standard, and a symbol with a style, a color value, a text or an inner id;
- each row of the list of the 8 decorated festivals (`data-fest`, `data-option`) with the choices of the Telugu skin. Each row must be a choice, and each choice must have one row. The script of the page makes the `href` of each slot from these 2 attributes, so a wrong `data-option` shows a drawing that is not the choice;
- each token row, each pair row and each named motion of the page with the text of its chapter;
- each ratio of each pair, computed from the colors of the page, with its least ratio, and the Telugu ratios with the table of the Telugu skin;
- each script text of the page with the chapters and the mockups.

It also finds a token that a component rule sets, a `var()` with a name that is not a token, a hex color in a component rule, a `style` attribute, an outside file and a size of 500 KB or more. It finds a line height as a number, in `%` or in `em`, in a rule for a script word (`.word`, `.head`, `[lang]`). It finds a padding of the form `min(<space token>, <px>)` with a px value that is not the value of the token at 100% text. In the 7 rules `.tile`, `.nextcard`, `.wordcard`, `.wordcard.large`, `.card`, `.dres` and `.pbody`, it finds a side padding that does not have the form `min(<space token>, <px>)`. There it also finds `padding-inline`, `padding-left` and `padding-right`. The one hex color that it permits outside a layer rule is the fallback value of the scrim, and only in a `::backdrop` rule. It also finds a `::backdrop` rule that reads `--c-color-scrim` with no fallback value.

### The browser checks

The designer made each browser check with scripts (Playwright with Chromium, and axe-core). Those scripts are not in the repository. CI does not run them. A person can do each check by hand:

| Check | How to do it by hand |
| --- | --- |
| axe | Open the page in Chrome or Edge. Run the axe DevTools extension (WCAG 2.2 AA) in the light theme and in the dark theme, at 360 px and at 1280 px. Do it again with the sheet open (the button "Open the sheet") |
| Targets | In DevTools, select the device toolbar and a width of 360 px. Inspect each control: its box is 44 by 44 px or more. Only the Telugu keys of the phone panel can be 40 px |
| Sideways scroll | Set a width of 320 px, then 360 px. The page must not scroll sideways, and no text can be cut |
| 200% text | Set the default font size of the browser to 32 px (Chrome: Settings, Appearance, "Customize fonts"). At 360 px wide, the page must not scroll sideways. A script word can be in a box that scrolls: see the note below the table of results |
| Size of the script words | At 320 px, 360 px and 1280 px, write down the size of a tile word, of the one large word of a step and of the headword at 16 px text. Compare with 32 px text. No word can get smaller |
| Key glyphs at 200% text | At 320 px and at 360 px, set the default font size of the browser to 32 px. Look at each key of the Telugu phone panel, and at "ZWNJ" and "ZWJ". No glyph and no label can be wider than its key. No glyph can be smaller than at 16 px text. Do it in Chrome and in Firefox |
| Split words | At 360 px, look at each Telugu word at 16 px text and at 32 px text. No word can be on 2 lines |
| A long label | At 320 px and at 360 px, with 16 px text and with 32 px text, look at the audio button of the greeting in the part "Festival skin". Then select "Bathukamma" in the page tools and look at the button "Read about Bathukamma". No part of a label can be outside the edge of its button. A button with a label of more than 2 lines has the corners of a card, and each other button is a pill. No Telugu word can be on 2 lines or cut |
| Forced colors | On Windows, select a contrast theme (Settings, Accessibility, Contrast themes), or in DevTools select "Rendering", then "Emulate CSS media feature forced-colors". Each control has an edge. Each current item differs by more than color. An off key and an off button are gray (`GrayText`) |
| Keyboard and focus ring | Press Tab from the top of the page to the end. Each stop shows a full ring, in the order of the page. Look at the button on each of the 2 next-lesson cards and at the 2 heads of the review portal card. Do it in Chrome and in Firefox |
| Sheet | At 360 by 640 px and 32 px text, open the sheet, and press Tab and Shift+Tab through it. The bar must not cover the control that has the focus |
| Reduced motion | Select "Show reduced motion", or turn on the setting of the device. Press each "Play" button. Only a fade of 120 ms is permitted |
| A screen reader | With NVDA or TalkBack, go to the Telugu keys. Each key has an English name, then its glyph: "ka క". No name has a dotted circle |

### Results

The designer ran each check on 2026-12-23 on one Windows computer, after the corrections of panel run 2 of PR 490. The page is 313,909 bytes. `check-tokens.mjs` and the check of the links ran on this page. The browser checks ran on an earlier state of the page. For version 3, only the version number on the page changed, and the size is the same. `check-tokens.mjs` ran again on that page on 2026-12-23, with the same counts. The other checks did not run again.

| Check | Result |
| --- | --- |
| The tokens of the page against the tables of the standard (`check-tokens.mjs`) | 0 differences. 568 values compared: core, the 2 copies of the dark values, 5 skins, 2 festivals, forced colors. 144 token rows, 47 pair rows, 14 named motions and 88 script texts compared. 1,094 uses of `var()`, each with a token of the standard. 13 padding caps, each with the px value of its token. 7 rules of a box around a large script word, each with a side padding of that form |
| The ratios of the pairs, from the colors of the page (`check-tokens.mjs`) | 470 ratios (5 skins, 2 themes, 47 pairs): 0 below the least ratio. The 94 Telugu ratios are equal to the table of the Telugu skin |
| axe (WCAG 2.0, 2.1 and 2.2, levels A and AA) | 0 violations in 10 runs: light and dark at 360 px and 1280 px, the 4 sample skins, and the open sheet in 2 runs |
| Targets below 44 px | 0 of 318 targets (360 px) and 0 of 377 targets (1280 px). Not counted: 53 Telugu keys of the phone panel. They are 40 px high, which the standard permits ([R3](../../docs/design-standard/changing-the-standard.md#open-decisions)) |
| Sideways scroll at 100% text | 0 at 320 px, 360 px, 768 px and 1280 px. 0 parts past the edge, 0 boxes that scroll sideways, 0 cut texts |
| 200% text at 360 px | The page does not scroll sideways. 0 parts past the edge, 0 cut texts. 4 boxes scroll sideways: see the note below the table. This check does not find a glyph that is wider than its key, because no box cuts such a glyph. The next row is the check for the keys |
| Key glyphs and labels at 100% text and at 200% text | The 57 keys of the Telugu phone panel: 51 glyphs, the labels "ZWNJ", "ZWJ" and "Space", and 3 icons. At 320 px and 360 px, in Chromium and in Firefox: 0 glyphs and 0 labels are wider than their key. 0 are smaller at 200% text than at 100% text. The result is the same with forced colors, in Chromium. At 360 px and 200% text, a letter glyph is 24.3 px in a key of 40 px. A sign glyph is 29.4 px in a key of 48 px, and "ZWNJ" is 14.7 px. At 320 px and 200% text, a letter glyph stays at 22 px in a key of 34.3 px: see known limit 5 |
| Size of the script words at 100% text and at 200% text | 0 words get smaller, at 320 px, 360 px, 412 px, 768 px and 1280 px, in Chromium and in Firefox (158 Telugu words on a phone, 209 on desktop), and with each sample skin. At 320 px: the one large word of a step goes from 64 px to 84.6 px, a tile word from 30 px to 44 px or more, and the headword stays at 51.8 px |
| Script words on 2 lines | 0 split words of 178 (360 px) and of 241 (1280 px), at 100% and at 200% text, and with each sample skin |
| Forced colors | 0 problems in 7 runs (Telugu, the 2 festivals, the 4 sample skins), 432 to 641 checks in each run. Each control has an edge. Each current item has the Highlight color and an underline, or an edge of 6 px. The focus ring shows on 40 of 40 tab stops. The text and the edge of an off key, an off button and a read-only field are `GrayText` |
| Keyboard | 367 tab stops, in the order of the page. 0 with no focus ring, 0 not fully in view. The other 18 controls are radio buttons, which the arrow keys reach. 50 actions with the keyboard: 0 problems. 0 script errors |
| Focus ring on the 2 next-lesson cards | The ring has the text color of the card. 20 rings (5 skins, 2 themes, 2 cards), in Chromium and in Firefox: the lowest ratio against the fill of the card is 4.81:1. For Telugu: 4.93:1 and 5.05:1 in the light theme, 7.25:1 and 10.09:1 in the dark theme |
| Focus ring on the review portal card and on the keys | No box cuts the ring of the closed head, of the open head, or of the first and the last key of a row (360 px and 320 px), in Chromium and in Firefox |
| Sheet bar | The bar does not cover the control that has the focus, in 5 window sizes, in Chromium and in Firefox. At 360 by 640 px and 200% text the bar is 277 px high (46% of the sheet), so it scrolls with the body |
| Names of the keys | 57 keys of the phone panel: each one has an English name, 0 names have a dotted circle. The names come from `packages/lang-te/src/keyboard/names.ts` |
| Reduced motion | 66 checks, 0 problems. Motions 1 to 4, 11 and 14 use the fade of `--c-motion-fade`. No other part moves. A pressed control does not change size |
| A state by color only | 27 pairs of states: 0 differ by color only |
| Links | 57 links in the page, 99 links to files, 36 references to an id: each one resolves |
| Outside requests | 0 in each run |

axe cannot compute the contrast of 32 texts at 360 px and of 52 texts at 1280 px. Of these, 24 at 360 px and 48 at 1280 px are the vowel sign of a key and its dotted circle: axe does not read one mark as text. The others are a text on a drawing, a text of one letter and a word that touches the mark of its tile. The ratio check covers these colors.

**The boxes that scroll at 200% text.** The page applies rule 4 of [the wrap rule](../../docs/design-standard/type.md#the-wrap-rule): a word that is wider than its box scrolls sideways, for that word only.

- The Tamil sample word "இருக்கிறீர்கள்?" in the part "Skins" is 352 px wide at the smallest script size. Its row is 328 px wide. Its box can get the focus. With the Tamil skin selected, 5 boxes scroll.
- The Telugu word "నమస్కారం" in a tile (3 samples). At 200% text the word has a size of 57.7 px and a width of 330 px, and its tile is 324 px wide. On the page, the word does not get smaller. The standard now gives a different rule for a tile word. See known limits 1 and 2.

No script test uses a screen reader. The names of the keys were read from the markup, not heard.

### Results of 2026-12-27

Bead OtherTongue-cdta.38 changed the festival part of the page, the 3 slots and the page tool "Festival day". After panel run 1 of PR 577, the bead also changed 2 buttons: the audio button of the greeting, and each button whose label has more than 2 lines. The designer ran these checks on 2026-12-27 on one Windows computer, on the page with each of these changes. The page is 354,921 bytes. Each check ran in Chromium. The check of the audio button and the check of the shape of a button also ran in Firefox. The other checks of the table of 2026-12-23 did not run again.

| Check | Result |
| --- | --- |
| `check-tokens.mjs` | "FAIL", 4 differences. None is in a part that this bead changed: named motion 11 (text), named motion 15 (not on the page, and its text), and the version text of the page. The same 4 differences are in the page before this bead. Bead OtherTongue-cdta.79 owns them. 622 values compared, with the 8 festival skins. 24 festival symbols: each one is equal to the symbol of its design file. 8 rows of the festival list: each one is a choice of the standard. 90 script texts compared |
| `check-tokens.mjs` with a wrong row | A test with `data-option="c"` in the row of Dasara: the check then ends with 6 differences. The 2 new ones are "festival row dasara-c: not a choice of the standard" and "choice dasara-a: 0 rows in the festival list of the page". The row has `data-option="a"` again |
| The 8 festival skins | 32 states: 8 skins, light and dark, 360 px and 1280 px. Each slot shows a symbol of the selected skin, and each `<use>` finds its symbol. 6 drawings are in view, and 7 with Sankranti. 0 script errors, 0 outside requests, no sideways scroll |
| The notice at 200% text | The 8 names at 320 px, 360 px and 1280 px, at 100% and at 200% text. 0 texts cross the drawing. 0 texts are outside the notice. 0 cut texts. The notice does not scroll sideways. 0 script words on 2 lines. At 320 px and 360 px with 200% text, the drawing has the first row alone. "Bathukamma" breaks inside the word in the heading and in the button. The label of the button has 3 lines or fewer at 360 px and 4 lines or fewer at 320 px |
| The audio button of the greeting | At 320 px and at 360 px, in Chromium and in Firefox, with the same values in the 2 browsers. With 100% text: the label has 3 lines, and each script word has its size of 22 px. With 200% text: the label has 6 lines. The word "శుభాకాంక్షలు" has 44 px with no fit. It gets smaller until it fits: 39 px at 360 px, and 32.1 px at 320 px. At each of the 4 sizes: 0 parts of the label are outside the edge of the button, 0 script words are on 2 lines, and the card does not scroll sideways. With 200% text, the word "shubhaakaankshalu" of the romanization breaks inside the word. At 1280 px the label has 2 lines, at 100% and at 200% text. With the text spacing of WCAG 1.4.12 at 100% text, the label has 4 lines at 320 px and 3 lines at 360 px, and 0 parts of it are outside the edge of the button. Before this change, at 320 px with 200% text, the word was 34 px wider than its button, and the card scrolled 18 px sideways |
| The shape of a button with a long label | The audio button of the greeting, and "Read about …" with Sankranti, Bathukamma and New Year's Day. At 320 px, 360 px and 1280 px, at 100% and at 200% text, in Chromium and in Firefox. Each button with more than 2 lines has a radius of 22 px (`--c-shape-radius-card`). Each button with 1 or 2 lines is a pill. The audio button of the greeting has the radius of a card at 320 px and at 360 px, also at 100% text |
| Sideways scroll of the page at 200% text | 0 at 360 px. At 320 px the page scrolls 14 px sideways. The page before this bead scrolls the same 14 px: a letter box of the next-lesson card and an icon of the part "Motion" cause it |
| Forced colors (emulated) | 16 states: 8 skins, light and dark. 0 drawings in view. The notice keeps its edge |
| axe (WCAG 2.0, 2.1 and 2.2, levels A and AA) | 0 violations in 8 runs: Ramzan and New Year's Day, light and dark, 360 px and 1280 px |

No check used a screen reader or Safari. No person looked at the page.

## Known limits

1. **A tile word can be wider than the text box of its tile.** The fit rule counts 1.3 em for each cluster of a Telugu word. The widths below are from the fonts of the test computer. "నమస్కారం" has 4 clusters and a width of 5.71 em, which is 1.43 em for each cluster. "ధన్యవాదాలు" has 5 clusters and a width of 6.48 em. At 100% text on a 360 px phone, the 2 words use a part of the tile padding. At 200% text they are wider than the tile. On the page, their boxes then scroll. At 360 px, "నమస్కారం" scrolls. At 320 px, the 2 words scroll. The designer reported this to the orchestrator. No text is cut. The cause is in the values of the fit rule, not in the page. The standard does not permit this scroll after the answer to L6 (limit 2).
2. **The page does not have the rule "Shrink to fit" for a tile word.** A keyboard user cannot scroll a word box that is in a tile link. This was the open decision L6. It has its answer, "Shrink to fit" (2026-12-23): [L6](../../docs/design-standard/changing-the-standard.md#answered-decisions). Rule 5 of [the wrap rule](../../docs/design-standard/type.md#the-wrap-rule) has the result. A tile word does not scroll. It gets smaller until it fits its tile. At 200% text, it is never smaller than at 100% text. The page was made before this answer, so on the page the word box of a tile still scrolls. The chapter is correct. The tile of the app obeys rule 5 (bead OtherTongue-cdta.13).
3. **The keys type nothing.** The key panel shows the layout and the states only.
4. **The cluster widths are measured values.** A different font gives a different width. See [Type](../../docs/design-standard/type.md#the-fit-rule).
5. **At 200% text on a 320 px phone, a Telugu key is 34 px wide.** It is 80 px high. The panel has 7 keys in a row. A letter glyph then keeps its size of 100% text (22 px). The 2 widest glyphs (ఝ and య) are 32.7 px wide in a key of 34.3 px, so each leaves about 0.8 px at each side.
6. **Browsers.** The size of the script words, the key glyphs, the focus rings and the sheet bar were tested in Chromium and in Firefox. Each other check was made in Chromium only. No check was made in Safari.
7. **Some side paddings grow with the text.** Rule 2 of [Large text and 200%](../../docs/design-standard/type.md#large-text-and-200) says that a side padding around a large script word does not grow. On the page, 4 kinds of box do not obey it: a letter box, the result bar, a row of the fit samples and a motion sample. No word gets smaller in these boxes.
8. **The drawing of the Sankranti note follows the page tool.** The standard shows the drawing beside the name of a culture note on each day of the year ([Layers](../../docs/design-standard/layers.md#how-each-layer-applies), rule 9). On the page, that drawing shows only with "Sankranti" selected, because the page sets the festival colors only on the root element.
9. **The audio button of the greeting is tall at 200% text on a phone.** Its label has 6 lines. The button is 392 px high at 360 px, and 368 px high at 320 px. The standard keeps the greeting and the romanization in the label, because the label is the name of the button ([R20](../../docs/design-standard/changing-the-standard.md#open-decisions)). On the page, only this button has rule 5 of the wrap rule. A tile word still scrolls (limit 2).
10. **A tile of a path of 2 columns fills its 2 rows.** On the page, the line to a tile ends 1 rem below the tile before it. Since version 19, the standard says where the line ends. A tile has the height of its own content, and it does not fill its rows (rule 6 of [Word tile](../../docs/design-standard/components/learning.md#word-tile)). The line ends at the middle of the side of the next tile (rule 6 of [Path](../../docs/design-standard/components/learning.md#path)). The chapter is correct. The path of the app obeys it (bead OtherTongue-cdta.13).
11. **The page shows no tile with the state "Started".** The standard has this state since version 19: rule 10 of [Word tile](../../docs/design-standard/components/learning.md#word-tile). Its words are "Started, not finished".
12. **The page shows a due card for 0 items due.** The text of the card is "No items are due for review." Since version 20, the standard has no due card for 0 items due (rule 2 of [Due card](../../docs/design-standard/components/learning.md#due-card)). The chapter is correct, and the home page of the app obeys it (bead OtherTongue-cdta.14). The page also does not show the unit header of a new learner, with "4 lessons" and no progress bar (rule 5 of [Unit header](../../docs/design-standard/components/learning.md#unit-header)).
