# Design standard: the static reference page (2026-12-23)

- **Bead:** OtherTongue-cdta.3.
- **File:** [index.html](index.html). One file, made by hand.
- **Status:** the page shows version 1 of the [design standard](../../docs/design-standard/README.md), of 2026-12-23. The human did not look at the page yet. The `accessibility` agent did not review the page yet.
- **Not verified by a native speaker:** each Telugu word, the festival list and the culture notes on the page. The words of the 4 sample skins are sample text.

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
| Festival day | Selects no festival, Sankranti or Deepavali. A festival skin is a part of the Telugu skin only |
| Show reduced motion | Shows the rule for reduced motion on a device that has the setting off |

Forced colors have no tool. The page follows the device (`@media (forced-colors: active)`). On Windows, set a contrast theme to see them.

Reduced motion also follows the device (`prefers-reduced-motion`).

## What the page shows

Each part has a link to its chapter. The link text is the name of the chapter.

| Part of the page | Content | Chapter |
| --- | --- | --- |
| Color | Each color token: name, owner layer, use, light value, dark value, value with forced colors. The 43 pairs, each with its ratio in the 2 themes | [Color](../../docs/design-standard/color/README.md), [Pairs](../../docs/design-standard/color/pairs.md) |
| Type | The Latin scale and the script scale, with real script text. The fit rule and the wrap rule | [Type](../../docs/design-standard/type.md) |
| Space, size and shape | Space, size, shape, elevation and layout widths | [Tokens](../../docs/design-standard/tokens.md) |
| Icons | The 34 icons, the 4 icon sizes and the line width | [Tokens, "Icons"](../../docs/design-standard/tokens.md#icons), [Components, "Icons"](../../docs/design-standard/components/README.md#icons) |
| Components | Each component of `components/`, with each state that the standard gives | [Components](../../docs/design-standard/components/README.md) |
| Navigation and page templates | The 9 templates, as plans for phone and for desktop | [Layout and navigation](../../docs/design-standard/layout-navigation.md) |
| Motion | The motion tokens and the 14 named motions. Each motion has a button that plays it | [Motion](../../docs/design-standard/motion.md) |
| Skins | The Telugu skin and the 4 sample skins | [Layers](../../docs/design-standard/layers.md), [Telugu skin](../../docs/design-standard/skins/telugu.md), [Outlines](../../docs/design-standard/skins/outlines.md) |
| Festival skin | The notice, the last line of a decorated page, the culture note and the 3 slots, for Sankranti and Deepavali | [Festivals](../../docs/design-standard/festivals.md) |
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
- The page "You", the leave dialog of a lesson, the sound check, the install prompt and "Add a language".
- A right-to-left language.
- Sound. No button on the page plays a sound.

## How the page is made

1. **Tokens.** Each token of the standard is a CSS custom property with the name of the standard. The style sheet sets the tokens in the order of [Layers](../../docs/design-standard/layers.md): core, language skin, festival skin, theme, forced colors.
2. **One definition for each component.** The style sheet defines a component one time. The markup shows the states. No screen is copied for a theme or for a skin.
3. **No color as a number in a component.** A hex color is only in a layer rule.
4. **Private properties.** A name that starts with `--_` is private to one rule of the page. It is not a token.
5. **No `style` attribute.** The script gives a value to the style sheet with `element.style.setProperty()`, as the app does.
6. **The lists show the values of the style sheet.** The script reads each value from the style sheet and writes it into the list. The script also computes the ratio of each pair. Thus a list cannot show a value that the page does not use.
7. **Sample words.** The words of each skin are in the list of the part "Skins" (`id="words"`). The script copies them into the samples when you select a skin.

A media query and a container query cannot read a custom property. Thus 3 widths of the standard are literals in the style sheet: `48rem` (the breakpoint `desktop`), `20rem` (`--c-layout-width-columns`) and `22rem` (the table of words). A comment marks each one.

The count of tile columns goes from `--s-layout-path-columns` to the attribute `data-columns` of a path. The script copies it.

The other widths in a media query or a container query (`15rem`, `24.5rem`, `30rem`) are for the layout of this page only. They are not values of the standard.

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
| A new version of the standard | The version and the date in the first comment, in `<title>` and in the first paragraph of the page. The status line of this README |

After each change:

1. Run the checks of the next section.
2. Open the page in the 2 themes, at 360 px and at 1280 px.
3. Update the results in this README.

Keep these rules: no outside file, no `style` attribute, no image file, and a size below 500 KB (the limit of the pre-commit hook).

## Checks and results

The designer ran each check on 2026-12-23 with Chromium (Playwright) and axe-core, on one Windows computer. The page was 302,615 bytes.

The check scripts are in `scratchpad/cdta.3/` of the worktree of bead OtherTongue-cdta.3. Git ignores that folder, so the scripts are not in the repository. CI does not run them.

| Check | Script | Result |
| --- | --- | --- |
| The tokens of the page against the tables of the standard | `check-tokens.mjs` | 0 differences. 567 values compared: core, the 2 copies of the dark values, 5 skins, 2 festivals, forced colors. 144 token rows, 43 pair rows, 14 named motions and 89 script texts compared. 1,068 uses of `var()`, each with a token of the standard |
| The ratios of the pairs, from the colors of the page | `check-tokens.mjs` | 430 ratios (5 skins, 2 themes, 43 pairs): 0 below the least ratio. The 86 Telugu ratios are equal to the table of the Telugu skin |
| axe (WCAG 2.0, 2.1 and 2.2, levels A and AA) | `a11y.mjs axe` | 0 violations in 10 runs: light and dark at 360 px and 1280 px, the 4 sample skins, and the open sheet in 2 runs |
| Targets below 44 px | `a11y.mjs layout` | 0 of 318 targets (360 px) and 0 of 377 targets (1280 px). Not counted: 53 Telugu keys of the phone panel. They are 40 px high, which the standard permits ([open point R3](../../docs/design-standard/changing-the-standard.md#open-decisions)) |
| Sideways scroll at 100% text | `a11y.mjs layout` | 0 at 320 px, 360 px, 768 px and 1280 px. 0 parts past the edge, 0 boxes that scroll sideways, 0 cut texts |
| 200% text at 360 px | `a11y.mjs layout` | The page does not scroll sideways. 0 cut texts. 1 box scrolls sideways: see the note below the table |
| Script words on 2 lines | `a11y.mjs layout` | 0 split words of 166 (360 px) and of 217 (1280 px), at 100% and at 200% text, and with each sample skin |
| Forced colors | `a11y.mjs forced` | 0 problems in 7 runs (Telugu, the 2 festivals, the 4 sample skins), 432 to 641 checks in each run. Each control has an edge. Each current item has the Highlight color and an underline, or an edge of 6 px. The focus ring shows on 40 of 40 tab stops |
| Keyboard | `a11y.mjs keyboard` | 367 tab stops, in the order of the page. 0 with no focus ring, 0 not fully in view. The other 18 controls are radio buttons, which the arrow keys reach. 50 actions with the keyboard: 0 problems. 0 script errors |
| Reduced motion | `a11y.mjs keyboard reduce` | 66 checks, 0 problems. Motions 1 to 4, 11 and 14 use the fade of `--c-motion-fade`. No other part moves. A pressed control does not change size |
| A state by color only | `a11y.mjs state` | 27 pairs of states: 0 differ by color only |
| Links | `page-links.mjs` | 57 links in the page, 99 links to files, 32 references to an id: each one resolves |
| Outside requests | each run | 0 |

axe cannot compute the contrast of 8 texts at 360 px and of 6 texts at 1280 px (a text on a drawing, a text of one letter, a word that touches the mark of its tile). The ratio check covers these colors.

**The box that scrolls at 200% text.** The Tamil sample word "இருக்கிறீர்கள்?" in the part "Skins" is 352 px wide at the smallest script size. Its row is 296 px wide. The page applies rule 4 of [the wrap rule](../../docs/design-standard/type.md#the-wrap-rule): the box of that word scrolls sideways, and it can get the focus. With the Tamil skin selected, 5 boxes scroll. No Telugu word is in a box that scrolls.

## Known limits

1. **A tile word can be wider than the text box of its tile.** With the fonts of the test computer, 2 Telugu words in a tile of a 360 px phone use a part of the tile padding: "ధన్యవాదాలు" and "నమస్కారం". At 200% text, "ధన్యవాదాలు" goes past the edge of its tile. No text is cut. The cause is in the values of the fit rule, not in the page. The designer reported it to the orchestrator.
2. **A word box that scrolls in a tile.** The standard does not say how a keyboard user scrolls a word box that is in a tile link. On the page, the browser decides.
3. **The keys type nothing.** The key panel shows the layout and the states only.
4. **The cluster widths are measured values.** A different font gives a different width. See [Type](../../docs/design-standard/type.md#the-fit-rule).
5. **The page was tested in Chromium only.**
