# 4. Color: the pair list

A pair is 2 color tokens that are in view together: a text or a mark, and the surface that it is on. CI computes the contrast ratio of each pair, for each language skin, in the light and the dark theme. The pair test of `packages/design-tokens` is this check ([Recipe](recipe.md#what-the-build-must-test)). The rules are in [Color](README.md#contrast-rules).

## How to compute a ratio

Use the WCAG 2.x formula with the hex values of the 2 tokens.

1. For each channel `v` of a color (0 to 255): `c = v / 255`. If `c <= 0.03928`, the linear value is `c / 12.92`. If not, it is `((c + 0.055) / 1.055) ^ 2.4`.
2. Luminance: `L = 0.2126 R + 0.7152 G + 0.0722 B`, with the linear values.
3. Ratio: `(L1 + 0.05) / (L2 + 0.05)`, where `L1` is the larger luminance.
4. Do not round the ratio before you compare it with the least ratio.

## The list

This version has 47 pairs. Pairs 1 to 32 are the pairs of the mockups. Pairs 33 to 47 are new in this standard.

- **Kind "Text":** the least ratio is 4.5:1.
- **Kind "Mark":** the least ratio is 3:1.

| No. | Text or mark | Surface | Use | Kind | Least ratio | Source |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | `--s-color-text` | `--s-color-bg` | Text on the page | Text | 4.5:1 | Mockup |
| 2 | `--s-color-text` | `--s-color-surface` | Text on a side surface | Text | 4.5:1 | Mockup |
| 3 | `--s-color-text` | `--s-color-card` | Text on a card | Text | 4.5:1 | Mockup |
| 4 | `--s-color-text-muted` | `--s-color-bg` | Muted text on the page | Text | 4.5:1 | Mockup |
| 5 | `--s-color-text-muted` | `--s-color-surface` | Muted text on a side surface | Text | 4.5:1 | Mockup |
| 6 | `--s-color-text-muted` | `--s-color-card` | Muted text on a card | Text | 4.5:1 | Mockup |
| 7 | `--s-color-text-muted` | `--s-color-accent-soft` | Muted text on a done tile | Text | 4.5:1 | Mockup |
| 8 | `--s-color-accent-text` | `--s-color-bg` | Accent text on the page | Text | 4.5:1 | Mockup |
| 9 | `--s-color-accent-text` | `--s-color-card` | Accent text on a card | Text | 4.5:1 | Mockup |
| 10 | `--s-color-accent-text` | `--s-color-accent-soft` | Accent text on selected | Text | 4.5:1 | Mockup |
| 11 | `--s-color-on-accent` | `--s-color-accent` | Text on the main button and the next-lesson card | Text | 4.5:1 | Mockup |
| 12 | `--s-color-text` | `--s-color-accent-soft` | Text on a done tile and on selected | Text | 4.5:1 | Mockup |
| 13 | `--s-color-text` | `--s-color-second-soft` | Text on a unit header with the second soft fill | Text | 4.5:1 | Mockup |
| 14 | `--s-color-text-muted` | `--s-color-second-soft` | Muted text on a unit header with the second soft fill | Text | 4.5:1 | Mockup |
| 15 | `--s-color-text` | `--s-color-deco-soft` | Text on a unit header with the decoration soft fill | Text | 4.5:1 | Mockup |
| 16 | `--s-color-text-muted` | `--s-color-deco-soft` | Muted text on a unit header with the decoration soft fill | Text | 4.5:1 | Mockup |
| 17 | `--s-color-second` | `--s-color-bg` | Text in the second color on the page | Text | 4.5:1 | Mockup |
| 18 | `--s-color-second` | `--s-color-card` | Text in the second color on a card | Text | 4.5:1 | Mockup |
| 19 | `--s-color-bg` | `--s-color-second` | Text on the next-lesson card of the Script place | Text | 4.5:1 | Mockup |
| 20 | `--s-color-text` | `--s-color-key-fn` | Text on a function key | Text | 4.5:1 | Mockup |
| 21 | `--c-color-ok` | `--c-color-ok-fill` | Right answer | Text | 4.5:1 | Mockup |
| 22 | `--c-color-wrong` | `--c-color-wrong-fill` | Wrong answer | Text | 4.5:1 | Mockup |
| 23 | `--s-color-accent-text` | `--c-color-ok-fill` | Link on the right-answer bar | Text | 4.5:1 | Mockup |
| 24 | `--c-color-draft` | `--c-color-draft-fill` | Draft banner | Text | 4.5:1 | Mockup |
| 25 | `--c-color-wrong-text` | `--s-color-bg` | Error text on the page | Text | 4.5:1 | Mockup |
| 26 | `--c-color-wrong-text` | `--s-color-card` | Error text on a card | Text | 4.5:1 | Mockup |
| 27 | `--s-color-line` | `--s-color-bg` | Edge of a control and path line on the page | Mark | 3:1 | Mockup |
| 28 | `--s-color-line` | `--s-color-card` | Edge of a control on a card | Mark | 3:1 | Mockup |
| 29 | `--s-color-accent` | `--s-color-bg` | Done path line, edge of a selected item | Mark | 3:1 | Mockup |
| 30 | `--s-color-accent` | `--s-color-track` | Progress fill on its track | Mark | 3:1 | Mockup |
| 31 | `--c-color-focus` | `--s-color-bg` | Focus ring on the page | Mark | 3:1 | Mockup |
| 32 | `--c-color-focus` | `--s-color-card` | Focus ring on a card | Mark | 3:1 | Mockup |
| 33 | `--c-color-focus` | `--s-color-surface` | Focus ring on a side surface | Mark | 3:1 | Added |
| 34 | `--c-color-focus` | `--s-color-accent-soft` | Focus ring on a selected fill | Mark | 3:1 | Added |
| 35 | `--c-color-focus` | `--s-color-second-soft` | Focus ring on a second soft fill | Mark | 3:1 | Added |
| 36 | `--c-color-focus` | `--s-color-deco-soft` | Focus ring on a decoration soft fill | Mark | 3:1 | Added |
| 37 | `--c-color-focus` | `--c-color-ok-fill` | Focus ring on the bar of a right answer | Mark | 3:1 | Added |
| 38 | `--c-color-focus` | `--c-color-wrong-fill` | Focus ring on the bar of a wrong answer | Mark | 3:1 | Added |
| 39 | `--c-color-focus` | `--c-color-draft-fill` | Focus ring on a draft fill | Mark | 3:1 | Added |
| 40 | `--s-color-accent-text` | `--s-color-surface` | Accent text on a side surface | Text | 4.5:1 | Added |
| 41 | `--s-color-line` | `--s-color-surface` | Key edge on the keyboard panel | Mark | 3:1 | Added |
| 42 | `--s-color-on-accent` | `--s-color-accent-faint` | Text on the drawing of the next-lesson card | Text | 4.5:1 | Added |
| 43 | `--s-color-bg` | `--s-color-second-faint` | Text on the drawing of the next-lesson card of the Script place | Text | 4.5:1 | Added |
| 44 | `--s-color-line` | `--c-color-ok-fill` | Edge of a control on the bar of a right answer | Mark | 3:1 | Added |
| 45 | `--s-color-line` | `--c-color-wrong-fill` | Edge of a control on the bar of a wrong answer | Mark | 3:1 | Added |
| 46 | `--s-color-line` | `--s-color-accent-soft` | Edge of a control on a notice and on a selected fill | Mark | 3:1 | Added |
| 47 | `--s-color-accent` | `--s-color-card` | Edge of a selected item on a card | Mark | 3:1 | Added |

Notes:

- Pairs 31 to 39 check `--c-color-focus`. It is a core color, but each surface below it is a skin color or a meaning fill. Thus the check runs for each skin.
- Pairs 33 to 39 are new because the focus ring can be on each of these surfaces. Example: the heading of a result takes the focus in the bar of the result.
- Pair 40 is new because a quiet button can be in a tip box.
- Pair 41 is new because the edge of a key is the one sign of the key area on the keyboard panel.
- Pairs 42 and 43 are [the declared case](#the-declared-case).
- Pairs 44 and 45 are new because the button "Back" is on the result bar. It is a second button, and its edge is `--s-color-line` ([Result bar](../components/feedback.md#result-bar)).
- Pair 46 is new because a second button can be on a [notice](../components/feedback.md#notice) and in the head of an open [portal card](../components/content.md#review-portal-card). The 2 have a fill of `--s-color-accent-soft`. Step 13 of the recipe does not test this surface. A script computed the pair for each main hue from 175 to 338 degrees: the lowest ratio is 3.07:1, at 333 degrees in the light theme.
- Pair 47 is new because a selected box can be on a card: a choice of a setting ([Check box and radio group](../components/input.md#check-box-and-radio-group)).
- Pair 30 applies to each progress bar. The bar of a unit header has the same track, `--s-color-track`.
- On a fill of `--s-color-accent`, the focus ring is `--s-color-on-accent` (pair 11). On a fill of `--s-color-second`, the ring is `--s-color-bg` (pair 19).

## The declared case

The next-lesson card has a drawing behind its text: the letter of the skin, or the festival drawing. This is the one case where text can cross a drawing ([Festivals](../festivals.md#the-declared-case)).

In the mockups, the drawing is the text color of the card at 16% opacity. The mockup generator computed the worst case, as if the full drawing is behind the text. It did this only for the main card of the hand-made Telugu palette of the mockups: 5.23:1 in the light theme and 6.18:1 in the dark theme. A script computed the other cases for this standard. At 16%, these cases are below 4.5:1 in the light theme:

- The Telugu palette of this standard (recipe output): 4.15:1 on the main card and 3.76:1 on the card of the Script place.
- The main card of the Tamil sample and of the Spanish sample: 3.71:1.
- The card of the Script place of the Hindi, Japanese and Spanish samples: 3.72:1 to 3.78:1.

Thus the standard makes the drawing a color token, so that the pair list has the case:

| Token | The drawing is on | The text on the card |
| --- | --- | --- |
| `--s-color-accent-faint` | `--s-color-accent`: the next-lesson card of Learn | `--s-color-on-accent` (pair 42) |
| `--s-color-second-faint` | `--s-color-second`: the next-lesson card of Script | `--s-color-bg` (pair 43) |

The value is the text color of the card at 16% opacity or less, blended over the fill of the card ([Recipe](recipe.md#the-2-colors-of-a-drawing)). The percent goes down until the text has 4.5:1 on the drawing. So the drawing gets weaker in a palette that has a low contrast between the text and the card. For the Telugu palette, the percent in the light theme is 9 on the card of Learn (4.53:1) and 6 on the card of Script (4.52:1). In the dark theme it is 16 on the 2 cards.

Rules:

1. The drawing has one flat color: the token. It has no opacity of its own.
2. No other drawing is behind text.
3. The 2 pairs are text pairs, because text can cross the drawing.

## How to add a pair

1. Find the text token and the surface token of the new use.
2. If the list has the pair, the design needs no change of the list.
3. If the list does not have the pair, add a row with the next number. Do not change the number of an old pair.
4. Run the check for each skin. If a recipe palette fails, the design changes, or the recipe changes ([Recipe](recipe.md#how-to-change-the-recipe)). Do not change one palette by hand.
5. The source of the list is the file `packages/design-tokens/tokens/pairs.json` of the token data. Add the row to that file and to the table of this chapter. Then run `npm run tokens:generate`: a build generates [the table of the reference](../reference/pairs.md). A test fails if the table of this chapter and the file differ.
