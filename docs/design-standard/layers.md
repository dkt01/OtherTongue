# 2. Layers

The design has 3 layers that own tokens, and 2 things that only select a value.

| Layer | Letter | What it is | The same for |
| --- | --- | --- | --- |
| Core | `c` | Structure, type for Latin text, space, shape, motion, meaning colors, focus color | Each language and each day |
| Language skin | `s` | The colors, the script type, the tile columns and the drawings of one language | Each day, for one language |
| Festival skin | `f` | 3 decoration colors and 3 drawings for one festival of one language | The days of that festival |
| Theme | none | Light, dark, forced colors | It selects a value. It owns no token |
| User settings | none | The color choice, the festival switch | They select attributes. They own no token |

## The owner rule

**Each token has one owner: the one layer whose files can give it a value.** The letter in the token name is the owner ([Tokens](tokens.md#names)).

1. Core, language skin and festival skin never set the same token. Thus the layers have no override order.
2. The style sheets do not use CSS cascade layers (`@layer`) for tokens.
3. A token is `s` if its value differs between 2 skins in a theme.
4. A component reads a token by its role. It does not know which skin or which festival is active.

## How each layer applies

| Step | Layer | How it applies | What it can do |
| --- | --- | --- | --- |
| 1 | Core | `:root` | Gives each `c` token its value |
| 2 | Language skin: colors, tile columns | `:root[data-skin='te']` | Gives each `s` color token and each `s` layout token its value |
| 2 | Language skin: script type | `:root[data-skin='te']` and `:lang(te)`. `:lang(te-Latn)` puts the type for Latin text back | Gives the 5 `--s-script-*` values to text of that language (rule 2), and to an element with no `lang`, for example a text field |
| 3 | Festival skin | `:root[data-skin='te'][data-festival='<id>']`. Also `data-festival` on the drawing box of a culture note: `:root[data-skin='te'] [data-festival='<id>']` (rule 9) | Gives `--f-color-1` to `--f-color-3`. Fills the motif slots |
| 4 | Theme: light, dark | `data-theme` and `prefers-color-scheme`, as in the app today | Selects 1 of the 2 values that the owner gave to a color token |
| 5 | Theme: forced colors | `@media (forced-colors: active)`, the last block of each token file. Its selector must win against each theme block of the file (rule 3) | Selects the forced-colors value of each token that has one (rule 3). Hides each festival drawing. Removes shadows |
| 6 | User settings | Attributes on the root element | Selects the theme. Turns the festival skin off (no `data-festival`, on the root element and on the drawing box of a culture note) |

Rules:

1. **`data-skin`, not `data-lang`.** The `lang` attribute is the language of a text, and a screen reader uses it. The skin attribute must not look like it.
2. **Script type follows the text, not the active language.** The sheet "Your languages" shows each language name in its own script. A Telugu name on a Hindi page gets the Telugu values, because `:lang()` selects them.
3. **Core decides the forced-colors value of each token that has one.** The value of a color token is its cell in the column "Forced colors" of [the token table](color/README.md#color-tokens). 30 of the 36 color tokens have a value there. The 3 shadow colors and the 3 festival colors have none. The value of the 2 elevation tokens is `none` ([Tokens](tokens.md#elevation)). The token file of the owner holds the value, in its own `@media (forced-colors: active)` block ([For stage 0](#for-stage-0)). That block is the last block of the file. Its selector must win against each theme block of the file. To be the last block is not sufficient. A skin has no input for the value. This is not an exception to the owner rule.
4. **Reduced motion belongs to core only.** A skin and a festival cannot change a motion.
5. **No setting writes a token value.**
6. **A skin and a festival skin are static files of the app shell.** They work offline, and they need no inline style.
7. **The app sets `data-festival` on the root element after it reads the dates and loads the files of the festival skin.**
   - On a Home page (Learn or Script), this is before the first paint of the page content. The card drawing, the notice and the last line are in that paint, or that page view has none of them ([The notice](festivals.md#the-notice), rule 6). The notice is a box, so it is never added to a page that is in view.
   - On a page with only the badge, this can be later than the first paint. It is safe, because the badge adds no box ([Festivals](festivals.md#rules), rule 2).
8. **A task page and the review portal read no `--f-*` token and no festival motif.**
9. **The drawing box of a culture note has `data-festival` with the skin of its own festival, on each day of the year.** The box gives the 3 festival colors to the drawing beside the name ([Culture note](components/content.md#culture-note)). This drawing is not a decoration of a day, and it does not depend on the festival of the day. Thus one page can have 2 festival skins: the culture note of one festival, with the badge of the festival of the day. Each other page has 1 festival skin at most.

## What each layer can set

| Token group | Core | Language skin | Festival skin |
| --- | --- | --- | --- |
| `color` | 9 colors: 7 meaning colors, the focus color, the scrim. Core also decides the forced-colors value of each color token that has one ([rule 3](#how-each-layer-applies)) | 24 colors: 21 UI colors and 3 shadow colors | 3 decoration colors. Never a text color |
| `script` | The top sizes | The 5 values | Nothing |
| `layout` | Breakpoints, widths | The count of tile columns on a phone | Nothing |
| `motif` | The slots: count, size, place | The letter, the lesson-end drawing | The drawing in each festival slot |
| `type`, `space`, `size`, `shape`, `elev`, `icon`, `motion`, `ease` | All | Nothing | Nothing |

A language skin also gives data that is not a token: the helper list, the script place and its name, and the keyboard kind. See [Add a language](add-a-language.md).

## What changes and what stays

| Event | Changes | Stays |
| --- | --- | --- |
| The learner changes the language | The skin, the helper list, the places, the home data. The festival skin is the one of the new language | The theme, the festival switch, the account, each core token |
| A festival starts | The 3 festival colors and the badge, on each page that shows the logo tile. On Learn and Script also: the card drawing, the notice and the last line | Each core token, each language skin token, each control and its place, the theme. A task page and the review portal |
| The learner changes the color choice | The value of each color token | Each other token |
| The device asks for forced colors | Each color token that has a forced-colors value takes it (rule 3). Each festival drawing is hidden. Shadows are removed | Layout, type, the notice |
| The device asks for reduced motion | Nothing moves ([Motion](motion.md#reduced-motion)) | Each other token |

## For stage 0

The code layout is not a part of this standard. [ADR-0021](../adr/0021-design-token-architecture.md) decides it.

The token values of the app are in 2 token files: one for core and one for the Telugu skin.

- `apps/web/src/tokens/core.css` declares only `--c-*` tokens.
- `apps/web/src/tokens/skin-te.css` declares only `--s-*` tokens.

The 2 files are generator output: do not edit them ([building.md](../building.md#design-token-data)). Stage 0 wrote them by hand. Bead OtherTongue-cdta.21 added the token data (`packages/design-tokens`), the generator, the generated tables ([`reference/`](reference/README.md)) and the pair check. Bead OtherTongue-cdta.11 put the generator output into the 2 files. Their paths did not change.

Stage 0 changed nothing that the learner sees. It renamed the 22 global custom properties of the app, with no alias. Each color that a rule read in stage 0 was the color of the app before stage 0, under the new name. Stage 0 had 16 new skin colors. A new shadow color was transparent (`#00000000`). Each other new skin color had the value of the old color with the nearest role ([ADR-0021](../adr/0021-design-token-architecture.md), section 2.2). `--c-color-focus` and `--c-color-scrim` had the values of the standard, and no rule read them in stage 0. The palette of the skin and the 2 forced-colors blocks came when the generator wrote the 2 token files (bead OtherTongue-cdta.11). [ADR-0021](../adr/0021-design-token-architecture.md) gives the order of this work.
