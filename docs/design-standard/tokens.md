# 3. Tokens

A token is a named value. In the app, a token is a CSS custom property on the root element, if this chapter does not say otherwise. A component reads tokens. It does not write a color, a size, a duration or an easing as a number.

## Names

**Scheme:** `--<layer>-<group>-<role>[-<variant>]`

| Part | Values | Rule |
| --- | --- | --- |
| Layer | `c`, `s`, `f` | The owner: core, language skin or festival skin ([Layers](layers.md#the-owner-rule)) |
| Group | `color`, `type`, `script`, `space`, `size`, `shape`, `elev`, `layout`, `icon`, `motion`, `ease`, `motif` | The list is closed. A new group is a change of the standard ([chapter 16](changing-the-standard.md)) |
| Role | A word for the job of the value | No hue word, no culture word and no component name. Not `teal`, `mango`, `kumkum` |
| Variant | 1 part or 2 parts: `fill` in `--c-color-wrong-fill`, `thin` in `--c-shape-line-thin` | Optional. It makes the role more exact |
| State | `hover`, `pressed`, `selected`, `off`, `busy` | This standard keeps the fourth part after the layer letter for a state (rule 4). The list is closed |

Rules:

1. A name is lowercase ASCII with hyphens. It has at most 4 parts after the layer letter.
2. A number is used only in a scale (`--c-space-4`, `--f-color-1`, `--s-color-deco-2`).
3. The role must stay true in each skin. The one exception is `--s-color-key-fn`: only the keyboard uses that fill.
4. **A state token exists only if the state needs a color that no role gives.** This version has no state token. Each state of [chapter 7](components/README.md#states-of-a-control) uses a role. Reason: each state color adds pairs to the contrast check in each skin and theme.
5. A private property of one component starts with `--_` (`--_panel`). It is not a token, and this standard does not list it. It gets its value from tokens.
6. A breakpoint is a token in the data, but it is not a custom property, because `@media (min-width: var(--x))` does not work in CSS. A style file writes the value (`48rem`). A check must accept only the values of [the layout table](#layout). The name check of stage 0 does not test them, and no bead builds this check yet ([ADR-0021](../adr/0021-design-token-architecture.md), section 4, rule 5, and section 6).
7. A motif is the id of a drawing file, not a custom property: `s-motif-letter`, `s-motif-end`, `f-motif-card`, `f-motif-badge`, `f-motif-tile` ([Motifs](motifs.md#slots)).

Units:

| Group | Unit | Reason |
| --- | --- | --- |
| `type`, `script`, `space`, `size`, `layout` | `rem` | The value follows the text size of the user, up to 200% |
| `shape` (radius, lines, focus), shadows | `px` | A line and a corner do not grow with the text |
| Line heights, scale factors | No unit | |
| `motion` durations | `ms` | |
| `icon` size in text | `em` | An icon in a line of text has the size of that text |

## Groups and owners

| Group | Owner | Pattern | Table |
| --- | --- | --- | --- |
| `color` | `c`: meaning colors, focus, scrim. `s`: each other UI color and the shadow colors. `f`: 3 decoration colors | `--<l>-color-<role>[-<variant>]` | [Color](color/README.md#color-tokens) |
| `type` | `c` | `--c-type-font`, `--c-type-size-<role>`, `--c-type-leading-<role>`, `--c-type-weight-<role>` | [Type](type.md#type-for-latin-text) |
| `script` | `s`: the 5 values. `c`: the top sizes | `--s-script-font`, `-scale`, `-size-min`, `-leading`, `-cluster`. `--c-script-size-<role>` | [Type](type.md#script-type) |
| `space` | `c` | `--c-space-<n>` | [Space](#space) |
| `size` | `c` | `--c-size-<role>` | [Size](#size) |
| `shape` | `c` | `--c-shape-radius-<role>`, `--c-shape-line[-<variant>]`, `--c-shape-focus-<role>` | [Shape](#shape) |
| `elev` | `c` | `--c-elev-<role>` | [Elevation](#elevation) |
| `layout` | `c`: widths, breakpoints. `s`: tile columns | `--c-layout-width-<role>`, `--s-layout-path-columns` | [Layout](#layout) |
| `icon` | `c` | `--c-icon-size-<role>`, `--c-icon-line` | [Icons](#icons) |
| `motion`, `ease` | `c` | `--c-motion-<name>`, `--c-ease-<name>` | [Motion](motion.md#motion-tokens) |
| `motif` | `s`, `f` | An id, not a custom property | [Motifs](motifs.md#slots) |

## Value tables

The mockups have these values in their rules, with no names. This chapter gives the names. The token data (`packages/design-tokens/tokens/tokens.json`) is the source of the values. A test fails if a table of this chapter and the data differ ([Where each value is](README.md#where-each-value-is)).

### Space

`--c-space-<n>`: `n` is the count of 0.25 rem. So the name says the value. A new step never renames an old step.

| Token | Value | Use |
| --- | --- | --- |
| `--c-space-1` | 0.25rem | Gap between a word and its helper line. Gap between keys |
| `--c-space-2` | 0.5rem | Gap between an icon and its label. Gap between chips |
| `--c-space-3` | 0.75rem | Padding of a small box. Gap between the rows of a group |
| `--c-space-4` | 1rem | Padding of a card and of a page on a phone. Gap between cards |
| `--c-space-5` | 1.25rem | Padding of the large word card |
| `--c-space-6` | 1.5rem | Gap between the sections of a page |
| `--c-space-8` | 2rem | Padding of a page on desktop. Gap between 2 columns |
| `--c-space-12` | 3rem | Padding of the sign-in panel on desktop |

The mockups have distances on a grid of 0.125 rem (0.375, 0.625, 0.875, 1.125 rem). The standard has a grid of 0.25 rem. A distance of a mockup that is between 2 steps takes the smaller step. The one exception: a distance of 0.125 rem takes `--c-space-1`, because the scale has no smaller step. The largest difference to a mockup is 2 px. A component of chapter 7 gives its padding and its gap as tokens.

### Size

| Token | Value | Use |
| --- | --- | --- |
| `--c-size-target` | 2.75rem | The smallest width and height of a control: 44 px at 100% text |
| `--c-size-target-portal` | 3rem | The smallest width and height of a control in the review portal: 48 px |
| `--c-size-control` | 3rem | Smallest height of a button and a text field. The round close button |
| `--c-size-control-large` | 3.5rem | Large button, play button of a word card, place button on a phone, typed answer field, result row |
| `--c-size-choice` | 4rem | Smallest height of a quiz choice and of an open unit header |
| `--c-size-key` | 2.5rem | Height of a key in a panel with more than 4 key rows on a phone ([On-screen keys](components/input.md#on-screen-keys)) |
| `--c-size-check` | 1.375rem | Check box and radio button |
| `--c-size-logo` | 2.5rem | The logo tile |
| `--c-size-mark` | 1.75rem | The round "done" mark on a tile |
| `--c-size-bar-thin` | 0.5rem | Progress bar in a unit header. Review segments |
| `--c-size-bar` | 0.625rem | Progress bar. Step dots |
| `--c-size-bar-strong` | 0.875rem | Progress bar in the header of a lesson step |

### Shape

| Token | Value | Use |
| --- | --- | --- |
| `--c-shape-radius-card` | 22px | Card, tile, unit header, quiz choice, sheet (top corners) |
| `--c-shape-radius-medium` | 18px | Place button of the bar and the rail |
| `--c-shape-radius-small` | 14px | Text field, banner, small box, logo tile, Help button |
| `--c-shape-radius-key` | 12px | Key |
| `--c-shape-radius-control` | 999px | Button: a pill |
| `--c-shape-radius-chip` | 999px | Chip, tag, switch, progress bar: a pill |
| `--c-shape-line-thin` | 1px | A rule between rows. The edge of a quiet card. The edge of a key |
| `--c-shape-line` | 2px | The edge of a control, a tile and a card with weight |
| `--c-shape-line-strong` | 3px | The edge of the "Next" tile and of the open portal card. The path line. The top edge of a result |
| `--c-shape-focus-width` | 3px | Width of the focus ring |
| `--c-shape-focus-gap` | 2px | Gap between a control and its focus ring |

The logo tile is turned 6 degrees to the left. A unit stamp is turned 10 degrees to the left. No other part is turned.

### Elevation

The value is a full shadow. Its colors are skin colors, because the shadow of option B has the hue of the main color.

| Token | Value | Forced colors | Use |
| --- | --- | --- | --- |
| `--c-elev-card` | `0 2px 0 var(--s-color-shadow), 0 10px 24px var(--s-color-shadow-2)` | `none` | Card, next-lesson card, large word card |
| `--c-elev-action` | `0 6px 16px var(--s-color-shadow-3)` | `none` | Main button |

The design has 2 levels only. A tile, a chip, a key and a sheet have no shadow: an edge separates them from the page.

### Layout

| Token | Value | Use |
| --- | --- | --- |
| Breakpoint `desktop` | 48rem | From this width, the app has the rail. Below it, the app has the place bar at the bottom edge |
| Breakpoint `wide` | 60rem | From this width, the home page has its side column. Not drawn: see [Widths between](layout-navigation.md#widths-between-a-phone-and-a-desktop) |
| `--c-layout-width-columns` | 20rem | The path has 2 columns only if its box has this width or more |
| `--c-layout-width-task` | 36rem | Largest width of a lesson step and of the action bar content |
| `--c-layout-width-page` | 44rem | Largest width of a page with one column, and of the keyboard on desktop |
| `--c-layout-width-head` | 52rem | Largest width of the header of a lesson step on desktop |
| `--c-layout-width-form` | 34rem | Largest width of a sign-in form on desktop |
| `--c-layout-width-text` | 40rem | Largest width of a paragraph of a culture note |
| `--c-layout-width-rail` | 14rem | Width of the rail |
| `--c-layout-width-side` | 19rem | Width of the side column of the home page |
| `--c-layout-width-sheet` | 26rem | Width of a side panel on desktop |
| `--s-layout-path-columns` | The skin gives it: 1 or 2 | The count of tile columns on a phone |

### Icons

| Token | Value | Use |
| --- | --- | --- |
| `--c-icon-size-text` | 1.25em | An icon in a line of text or in a button |
| `--c-icon-size-control` | 1.25rem | The icon of the Help button |
| `--c-icon-size-place` | 1.375rem | The icon of a place. The icon of a notice |
| `--c-icon-size-large` | 1.5rem | The icon of a line in the list of gains |
| `--c-icon-line` | 2 | Line width, on the grid of 24 units |

The rules for icons are in [Components](components/README.md#icons).

## Names of the mockups and of the app before stage 0

The middle column gives the names that the app had before stage 0. Stage 0 replaced each shared name with the name of the standard, with no alias. Some private names stay, for example those of the keyboard panel: `scripts/token-names-old.txt` lists them ([Token name check](../building.md#token-name-check)).

| Mockup B | App before stage 0 | Standard |
| --- | --- | --- |
| `--bg`, `--surface`, `--card` | `--bg`, `--surface`, none | `--s-color-bg`, `--s-color-surface`, `--s-color-card` |
| `--fg`, `--muted` | `--fg`, `--muted` | `--s-color-text`, `--s-color-text-muted` |
| `--line`, `--hair` | `--line`, none | `--s-color-line`, `--s-color-line-soft` |
| `--accent`, `--on-accent`, `--accent-text` | `--accent`, `--on-accent`, none | `--s-color-accent`, `--s-color-on-accent`, `--s-color-accent-text` |
| `--soft`, `--track` | `--selected`, none | `--s-color-accent-soft`, `--s-color-track` |
| `--teal`, `--teal-soft` | none | `--s-color-second`, `--s-color-second-soft` |
| `--deco`, `--deco2`, `--deco-line`, `--mango-soft` | none | `--s-color-deco`, `--s-color-deco-2`, `--s-color-deco-line`, `--s-color-deco-soft` |
| `--key-fn` | `--fn-bg` (private) | `--s-color-key-fn` |
| `--kb-bg`, `--key-line` | private | No token. The keyboard reads `--s-color-surface` and `--s-color-line` |
| `--focus` | `--focus` (keyboard only) | `--c-color-focus` ([reason](color/README.md#the-focus-color-is-core)) |
| `--ok`, `--ok-bg` | the same | `--c-color-ok`, `--c-color-ok-fill` |
| `--bad`, `--bad-bg`, `--bad-text` | the same | `--c-color-wrong`, `--c-color-wrong-fill`, `--c-color-wrong-text` |
| `--warn`, `--warn-bg` | the same | `--c-color-draft`, `--c-color-draft-fill` |
| `--fest-1` to `--fest-3` | none | `--f-color-1` to `--f-color-3` |
| `--shadow` | none | `--c-elev-card`, with `--s-color-shadow` and `--s-color-shadow-2` |
| The drawing on the next-lesson card: `opacity: .16` | none | `--s-color-accent-faint`, `--s-color-second-faint` ([reason](color/pairs.md#the-declared-case)) |
| `--sf`, `--sk`, `--smin`, `--slh`, `--cw` | `--font-te`, none, `--te`, none, none | `--s-script-font`, `--s-script-scale`, `--s-script-size-min`, `--s-script-leading`, `--s-script-cluster` |
| Sizes in the rules | `--te-mid`, `--te-big`, `--te-huge` | `--c-script-size-list`, `--c-script-size-grid`, `--c-script-size-hero` |
| `--ui` | `--font-ui` | `--c-type-font` |
| `--r`, `--r-sm`, `--r-btn`, `--r-chip`, `--r-key` | `--radius` | `--c-shape-radius-card`, `-small`, `-control`, `-chip`, `-key` |
| `--mo-*`, `--ease-*` | none | `--c-motion-*`, `--c-ease-*` |

The mockup of B has 29 color names. 2 of them are copies (`--kb-bg`, `--key-line`). The standard has 27 UI colors from these names: 8 core and 19 skin. It adds 6 colors that the mockup has in its rules with no name: 2 colors for the drawing on a card and 3 shadow colors (skin), and the scrim (core). The total is 33 color tokens: 9 core and 24 skin. The 3 festival colors are in addition.
