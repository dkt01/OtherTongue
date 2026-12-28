# 4. Color

This chapter has 3 files:

- This file: the color tokens, the rules for their use, the contrast rules, and the rules for light, dark and forced colors.
- [Pairs](pairs.md): the list of text pairs and mark pairs that CI checks.
- [Recipe](recipe.md): the algorithm that makes the palette of a language.

## Color tokens

One row for each token. A core color has its values here. A skin color has its values in the file of the skin ([Telugu](../skins/telugu.md#palette), [outlines](../skins/outlines.md#palettes)). A festival color has its values with its festival skin ([Telugu](../skins/telugu.md#festival-skins)).

| Token | Owner | Light | Dark | Forced colors | Use |
| --- | --- | --- | --- | --- | --- |
| `--s-color-bg` | Skin | Skin | Skin | `Canvas` | The page |
| `--s-color-surface` | Skin | Skin | Skin | `Canvas` | A side surface: a tip box, the keyboard panel, a loading block |
| `--s-color-card` | Skin | Skin | Skin | `Canvas` | A card, a tile, the fill of a control, the place bar |
| `--s-color-text` | Skin | Skin | Skin | `CanvasText` | Text |
| `--s-color-text-muted` | Skin | Skin | Skin | `CanvasText` | Second-level text: a meaning, a hint, a count, a place that is not current |
| `--s-color-line` | Skin | Skin | Skin | `CanvasText` | The edge of a control and of an open tile. The path line to a lesson that is not done |
| `--s-color-line-soft` | Skin | Skin | Skin | `CanvasText` | A rule between rows. The edge of a quiet card |
| `--s-color-accent` | Skin | Skin | Skin | `Highlight` | The main button, the next-lesson card, the current place, a progress fill, the edge of a selected or done item, the done path line |
| `--s-color-on-accent` | Skin | Skin | Skin | `HighlightText` | Text and icons on `--s-color-accent` |
| `--s-color-accent-text` | Skin | Skin | Skin | `CanvasText` | Text in the main hue: a quiet button, a link, a kicker, the icon of an action |
| `--s-color-accent-soft` | Skin | Skin | Skin | `Canvas` | The fill of a selected item and of a done tile. The prompt box. A unit header |
| `--s-color-track` | Skin | Skin | Skin | `Canvas` | The empty part of a progress bar. A dot that is not done |
| `--s-color-second` | Skin | Skin | Skin | `CanvasText` | The color of the script: the next-lesson card of the Script place, and text in the second hue |
| `--s-color-second-soft` | Skin | Skin | Skin | `Canvas` | A unit header |
| `--s-color-deco` | Skin | Skin | Skin | `Canvas` | Decoration only: the lesson-end drawing, the small flower |
| `--s-color-deco-2` | Skin | Skin | Skin | `Canvas` | Decoration only: the second ring of the lesson-end drawing |
| `--s-color-deco-line` | Skin | Skin | Skin | `CanvasText` | Decoration only: the outlines of the lesson-end drawing |
| `--s-color-deco-soft` | Skin | Skin | Skin | `Canvas` | A unit header. The note for a new feature |
| `--s-color-key-fn` | Skin | Skin | Skin | `ButtonFace` | The fill of a function key |
| `--s-color-accent-faint` | Skin | Skin | Skin | `Canvas` | Decoration only: the drawing on the next-lesson card (the letter of the skin, or the festival drawing) |
| `--s-color-second-faint` | Skin | Skin | Skin | `Canvas` | Decoration only: the drawing on the next-lesson card of the Script place |
| `--s-color-shadow` | Skin | Skin | Skin | None | The near layer of `--c-elev-card` |
| `--s-color-shadow-2` | Skin | Skin | Skin | None | The wide layer of `--c-elev-card` |
| `--s-color-shadow-3` | Skin | Skin | Skin | None | The shadow of the main button, `--c-elev-action` |
| `--c-color-ok` | Core | `#0F5132` | `#CFF7DE` | `CanvasText` | Text, icon and edge of "right" |
| `--c-color-ok-fill` | Core | `#DDF5E6` | `#123F27` | `Canvas` | The fill of "right" |
| `--c-color-wrong` | Core | `#7A1F1F` | `#FFD9D4` | `CanvasText` | Text, icon and dashed edge of a wrong answer |
| `--c-color-wrong-fill` | Core | `#FDE8E4` | `#5C1A1A` | `Canvas` | The fill of a wrong answer |
| `--c-color-wrong-text` | Core | `#A8201A` | `#FFB3AA` | `CanvasText` | Error text on the page or on a card |
| `--c-color-draft` | Core | `#6B4300` | `#FFE49A` | `CanvasText` | Text, icon and dashed edge of "draft" and "take care" |
| `--c-color-draft-fill` | Core | `#FFF1CC` | `#4A3508` | `Canvas` | The fill of "draft" |
| `--c-color-focus` | Core | `#0B6B74` | `#FFCB52` | `CanvasText` | The focus ring |
| `--c-color-scrim` | Core | `#0000008C` | `#0000008C` | `Canvas` | The layer between a sheet and the page |
| `--f-color-1` | Festival | Festival skin | Festival skin | Not used: the drawing is hidden | Festival decoration only |
| `--f-color-2` | Festival | Festival skin | Festival skin | Not used: the drawing is hidden | Festival decoration only |
| `--f-color-3` | Festival | Festival skin | Festival skin | Not used: the drawing is hidden | Festival decoration only |

`--c-color-scrim` and the 3 shadow colors have an alpha value (8 digits). Each other color has no alpha value.

## Rules for the use of a color

1. **Text uses only these tokens:** `--s-color-text`, `--s-color-text-muted`, `--s-color-accent-text`, `--s-color-on-accent`, `--s-color-second`, `--s-color-bg` (on a `second` fill only), and the meaning colors `--c-color-ok`, `--c-color-wrong`, `--c-color-wrong-text` and `--c-color-draft`.
2. **A decoration color is never text and never the one sign of a state.** This applies to `--s-color-deco`, `--s-color-deco-2`, `--s-color-deco-line` and each `--f-color-*`.
3. **A meaning color keeps its meaning.** Do not use it for a brand part or a decoration. Do not add a color for a use that has the same meaning.

| Meaning | Tokens | Each use |
| --- | --- | --- |
| Right, done, safe | `--c-color-ok`, `--c-color-ok-fill` | The result "Right" and the right choice. The tag "Done". The sync panel when all is synced |
| Wrong answer | `--c-color-wrong`, `--c-color-wrong-fill` | The result "Not quite" and the choice that the learner gave. The edge is dashed |
| Error | `--c-color-wrong-text` | Error text of a form and the edge of its field. The text and the edge of a danger button ("Sign out"). The line "audio failed". The message "Choose an answer." |
| Draft, take care | `--c-color-draft`, `--c-color-draft-fill` | The draft banner (dashed edge). The tags "Draft" and "Unverified". The sync panel when changes wait. The warning box of "Report a problem" |

4. **The 3 soft fills are not states.** The unit headers use `--s-color-accent-soft`, `--s-color-second-soft` and `--s-color-deco-soft` in turn. The fill only helps the eye to find a unit. It has no meaning.
5. **`--s-color-second` is the color of the script.** The next-lesson card of the Script place has this fill. No other large surface has it.
6. **Selected** is a fill of `--s-color-accent-soft` with an edge of `--s-color-accent`. **Current place** is a fill of `--s-color-accent` with text of `--s-color-on-accent`.

## The focus color is core

The mockup generator took the light focus color from the second hue of each skin. Its dark focus color was the same in each skin. This standard makes the focus color one core token, `--c-color-focus`, with the Telugu values of the mockups in each skin. The 2 values are core values. The change of the Telugu palette to recipe output does not change them.

Reasons:

1. The focus ring is a signal with one meaning, as the meaning colors are: "you are here". A learner who uses a keyboard or has low vision learns it one time. It must not change with the language or with a festival.
2. A skin author cannot make a weak ring. The recipe gives each light surface a lightness of 86.5% or more and each dark surface a lightness of 29.5% or less. So one fixed ring color has 3:1 or more against each surface of each recipe palette. CI checks this for each skin ([pairs 31 to 39](pairs.md#the-list)).
3. The documents that the human read (SYSTEM.md, the table "Core and language skin") gave the focus ring to the core for each option.

Results:

- The 4 sample skins of the mockups draw a ring in their second hue in the light theme. The standard does not keep these 4 values.
- The recipe does not make a focus color.
- Weak point: `--c-color-focus` has a hue of 185 degrees in the light theme. A skin with a main hue near 185 (the Tamil sample: 180) has a ring near the main color. The gap of the ring separates them: see rule 2 below.
- The same applies to the second color of the Telugu skin. The light ring color and the light `--s-color-second` have a ratio of 1.18:1, so the color does not separate them. The gap and the shape of the ring do.

Rules for the ring:

1. The ring is an outline of `--c-shape-focus-width` in `--c-color-focus`, at a distance of `--c-shape-focus-gap`.
2. The gap shows the surface below the control. The ring needs 3:1 against that surface, not against the control.
3. On a fill of `--s-color-accent`, the ring is `--s-color-on-accent`. On a fill of `--s-color-second`, the ring is `--s-color-bg`. Pairs 11 and 19 give these rings 4.5:1 or more.
4. No component removes the ring, and no box clips it. A festival and a skin cannot change it.

The `accessibility` agent accepted this decision in its review of 2026-12-23 ([R1](../changing-the-standard.md#decisions-of-the-designer-for-review)).

## Contrast rules

The rules are WCAG 2.2 level AA or stricter, in the light and the dark theme.

1. **Text has 4.5:1 or more** against each surface that it can be on. This also applies to large text: the standard does not use the 3:1 exception for large text.
2. **A mark has 3:1 or more** against the surface beside it. A mark is the edge of a control, the focus ring, a progress fill on its track, or the done line of the path.
3. **Each pair is in [the pair list](pairs.md).** If a design puts a text token on a surface token that is not a pair of the list, the designer adds the pair first. CI then checks it in each skin and theme.
4. **The recipe has a margin.** It makes a text color with 4.7:1 or 4.8:1 and a mark with 3.2:1. Reason: the pair check uses the rounded hex values.
5. **A decoration needs no ratio**, because it carries no meaning ([rule 2 of the use of a color](#rules-for-the-use-of-a-color)). The track of a progress bar and a soft edge (`--s-color-line-soft`) need no ratio: the fill and the words carry the state.
6. **A drawing behind text is not permitted.** The one declared case is the drawing on the next-lesson card. It has its own color tokens and its own pairs ([Pairs](pairs.md#the-declared-case)).

## Rules for the colors of a skin

CI checks these rules for each skin ([Recipe](recipe.md#rules-for-the-inputs)).

1. No palette is made by hand. The recipe makes it from the inputs of the skin. This applies to the Telugu palette also ([D1](../changing-the-standard.md#answered-decisions)). The Telugu colors of the cdta.1 mockups are a hand-made palette, and they differ from the standard ([Telugu and the mockups](recipe.md#telugu-and-the-mockups)).
2. The main hue is 25 degrees or more from each meaning hue: wrong (3 degrees), draft (40) and right (150). This leaves 2 bands: 65 to 125 degrees, and 175 to 338 degrees.
3. Do not use the band from 65 to 125 degrees for a main hue. To the eye it is near the green of "right", and white text on it has a low contrast.
4. A person can tell 5 or 6 hues apart in the band from 175 to 338 degrees. Thus **color is not the identity of a language**. The name of the language is the identity, and it is always in words ([Navigation](../layout-navigation.md#the-active-language)). With 7 languages or more, 2 of them have hues that a person cannot tell apart.

## Light and dark

1. The learner selects System, Light or Dark in Settings. The choice is saved on the device ([ADR-0002](../../adr/0002-offline-storage-and-sync.md), key `otTheme`).
2. Each color token has 2 values. A theme selects one. No component has a color rule for one theme only.
3. A component is drawn and checked in the 2 themes. A screenshot of a PR shows both.
4. In the dark theme, a card is lighter than the page: `--s-color-bg`, then `--s-color-surface`, then `--s-color-card`. In the light theme, the card is white, and the page has a tint of the main hue.
5. In the dark theme, the shadows have no hue, and the main button has no shadow.
6. A festival, a skin and a setting other than the color choice do not change the theme.

## Forced colors

Forced colors is the state `forced-colors: active` (Windows contrast themes). The user has selected the colors. The app obeys.

1. Core decides the forced-colors value of each token that has one. The token file of the owner holds the value, in its own block for forced colors. That block is the last block of the file. Its selector must win against each theme block of the file. A skin has no input for the value ([Layers](../layers.md#how-each-layer-applies), rule 3).
2. The column "Forced colors" of the token table gives the value of each color token that has one. 30 of the 36 color tokens have one system color. The 3 shadow colors and the 3 festival colors have none.
3. **A fill that shows progress uses `Highlight`:** the fill of a progress bar, a done step dot, a done review segment. An empty track or dot is `Canvas` with an edge of `CanvasText`. The current dot also has an outline.
4. **The current item uses `Highlight` with `HighlightText`, and an underline of 3 px.** The current item is the current place, the current view of a segmented control, the current keyboard page, or the current letter of the sheet ["Go to a letter"](../components/content.md#sheet-go-to-a-letter). Only the current item has these marks.
5. **A selected item has an edge of `Highlight`:** a switch that is on, a selected letter, the "Next" tile, the open portal card. A selected quiz choice has an inner outline of 3 px.
6. A box that has only a fill in the usual themes gets an edge of 1 px in `CanvasText`: the next-lesson card, a unit header, the prompt box, a tip box.
7. A sheet has an edge of 2 px in `CanvasText`. The scrim token is `Canvas`, and the sheet sets an opacity of 70% on its scrim layer ([Sheet and side panel](../components/feedback.md#sheet-and-side-panel), rule 5).
8. Shadows are removed. An icon takes the color of its text.
9. Each festival drawing is hidden. The festival notice stays and has an edge.
10. The lesson-end drawing and the logo letter stay. The drawing shows as outlines: its fills are `Canvas` and its lines are `CanvasText`. This rule is not drawn in the mockups.
11. The right result, the wrong result and the draft banner keep their words, their icon and their edge style: solid for right, dashed for wrong and for draft.
12. `forced-color-adjust: none` is permitted only on a part that must show a `Highlight` fill (rules 3 and 4) and on a color sample of a style sheet page.
13. **An off control uses `GrayText`** for its text and its edge: a key that is not available now, a read-only field ([Off](../components/README.md#off)). Thus it does not look like a control that is on.

A palette variant for `prefers-contrast: more` is not in this version ([Accessibility](../accessibility.md#not-in-this-version)).
