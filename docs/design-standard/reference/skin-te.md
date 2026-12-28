# Token reference: the skin `te`

<!-- Generated file. Do not edit it. Run `npm run tokens:generate` (docs/building.md, "Design token data"). -->

- **Version of the design standard:** 10 (2026-12-27). [Change log](../changing-the-standard.md#change-log).

This file lists each value of the language skin `te`. The sources are `packages/lang-te/skin/skin.json` and [the palette recipe](../color/recipe.md), version 1.

## Inputs of the recipe

| Input | Value |
| --- | --- |
| Main hue `h1` | 338 |
| Second hue `h2` | 185 |
| Saturation of the main color, light theme `sL` | 82 |
| Saturation of the main color, dark theme `sD` | 100 |

## Colors

The recipe makes each color from the 4 inputs.

| Token | Light | Dark |
| --- | --- | --- |
| `--s-color-bg` | `#FFF8FA` | `#210F16` |
| `--s-color-surface` | `#FAE9EF` | `#301720` |
| `--s-color-card` | `#FFFFFF` | `#3B1D28` |
| `--s-color-text` | `#30121D` | `#FFF3F7` |
| `--s-color-text-muted` | `#71505D` | `#DBBDC8` |
| `--s-color-line` | `#987C86` | `#AB8794` |
| `--s-color-line-soft` | `#F1D2DE` | `#552E3C` |
| `--s-color-accent` | `#DA165E` | `#FF7AAB` |
| `--s-color-on-accent` | `#FFFFFF` | `#340717` |
| `--s-color-accent-text` | `#C01151` | `#FF8FB8` |
| `--s-color-accent-soft` | `#FCE1EB` | `#542134` |
| `--s-color-track` | `#EACFD9` | `#633445` |
| `--s-color-second` | `#0E7781` | `#62D0DA` |
| `--s-color-second-soft` | `#D9F2F4` | `#133E42` |
| `--s-color-deco` | `#FFC233` | `#FFCB52` |
| `--s-color-deco-2` | `#F59E0B` | `#F59E0B` |
| `--s-color-deco-line` | `#B45309` | `#7A4A00` |
| `--s-color-deco-soft` | `#FFEDBF` | `#4A3508` |
| `--s-color-key-fn` | `#F1D5DF` | `#552E3C` |
| `--s-color-accent-faint` | `#DD2B6C` | `#DF6893` |
| `--s-color-second-faint` | `#1C7F88` | `#58B1BB` |
| `--s-color-shadow` | `#0000000A` | `#00000040` |
| `--s-color-shadow-2` | `#DA165E1F` | `#0000004D` |
| `--s-color-shadow-3` | `#DA165E42` | `#00000000` |

## Script type and layout

| Token | Value |
| --- | --- |
| `--s-script-font` | `'Noto Sans Telugu', 'Nirmala UI', 'Gautami', sans-serif` |
| `--s-script-scale` | `1` |
| `--s-script-size-min` | `1.375rem` |
| `--s-script-leading` | `1.8` |
| `--s-script-cluster` | `1.3` |
| `--s-layout-path-columns` | `2` |

## Ratios

The contrast ratio of each pair of [the pair list](pairs.md) for this skin. A ratio here has 2 decimals. The pair check does not round a ratio before it compares.

| No. | Use | Kind | Least ratio | Light | Dark |
| --- | --- | --- | --- | --- | --- |
| 1 | Text on the page | Text | 4.5:1 | 16.31:1 | 16.96:1 |
| 2 | Text on a side surface | Text | 4.5:1 | 14.61:1 | 15.30:1 |
| 3 | Text on a card | Text | 4.5:1 | 17.07:1 | 13.94:1 |
| 4 | Muted text on the page | Text | 4.5:1 | 6.67:1 | 10.59:1 |
| 5 | Muted text on a side surface | Text | 4.5:1 | 5.97:1 | 9.55:1 |
| 6 | Muted text on a card | Text | 4.5:1 | 6.98:1 | 8.71:1 |
| 7 | Muted text on a done tile | Text | 4.5:1 | 5.69:1 | 7.37:1 |
| 8 | Accent text on the page | Text | 4.5:1 | 5.83:1 | 8.63:1 |
| 9 | Accent text on a card | Text | 4.5:1 | 6.10:1 | 7.09:1 |
| 10 | Accent text on selected | Text | 4.5:1 | 4.97:1 | 6.01:1 |
| 11 | Text on the main button and the next-lesson card | Text | 4.5:1 | 4.93:1 | 7.25:1 |
| 12 | Text on a done tile and on selected | Text | 4.5:1 | 13.91:1 | 11.81:1 |
| 13 | Text on a unit header with the second soft fill | Text | 4.5:1 | 14.60:1 | 10.81:1 |
| 14 | Muted text on a unit header with the second soft fill | Text | 4.5:1 | 5.97:1 | 6.75:1 |
| 15 | Text on a unit header with the decoration soft fill | Text | 4.5:1 | 14.73:1 | 10.76:1 |
| 16 | Muted text on a unit header with the decoration soft fill | Text | 4.5:1 | 6.02:1 | 6.72:1 |
| 17 | Text in the second color on the page | Text | 4.5:1 | 5.05:1 | 10.09:1 |
| 18 | Text in the second color on a card | Text | 4.5:1 | 5.28:1 | 8.30:1 |
| 19 | Text on the next-lesson card of the Script place | Text | 4.5:1 | 5.05:1 | 10.09:1 |
| 20 | Text on a function key | Text | 4.5:1 | 12.46:1 | 10.54:1 |
| 21 | Right answer | Text | 4.5:1 | 8.15:1 | 10.20:1 |
| 22 | Wrong answer | Text | 4.5:1 | 8.73:1 | 9.97:1 |
| 23 | Link on the right-answer bar | Text | 4.5:1 | 5.31:1 | 5.59:1 |
| 24 | Draft banner | Text | 4.5:1 | 7.70:1 | 9.32:1 |
| 25 | Error text on the page | Text | 4.5:1 | 6.95:1 | 10.73:1 |
| 26 | Error text on a card | Text | 4.5:1 | 7.28:1 | 8.82:1 |
| 27 | Edge of a control and path line on the page | Mark | 3:1 | 3.61:1 | 5.79:1 |
| 28 | Edge of a control on a card | Mark | 3:1 | 3.78:1 | 4.76:1 |
| 29 | Done path line, edge of a selected item | Mark | 3:1 | 4.71:1 | 7.53:1 |
| 30 | Progress fill on its track | Mark | 3:1 | 3.39:1 | 4.09:1 |
| 31 | Focus ring on the page | Mark | 3:1 | 5.95:1 | 12.16:1 |
| 32 | Focus ring on a card | Mark | 3:1 | 6.23:1 | 9.99:1 |
| 33 | Focus ring on a side surface | Mark | 3:1 | 5.33:1 | 10.97:1 |
| 34 | Focus ring on a selected fill | Mark | 3:1 | 5.08:1 | 8.46:1 |
| 35 | Focus ring on a second soft fill | Mark | 3:1 | 5.33:1 | 7.75:1 |
| 36 | Focus ring on a decoration soft fill | Mark | 3:1 | 5.38:1 | 7.71:1 |
| 37 | Focus ring on the bar of a right answer | Mark | 3:1 | 5.42:1 | 7.88:1 |
| 38 | Focus ring on the bar of a wrong answer | Mark | 3:1 | 5.29:1 | 8.60:1 |
| 39 | Focus ring on a draft fill | Mark | 3:1 | 5.55:1 | 7.71:1 |
| 40 | Accent text on a side surface | Text | 4.5:1 | 5.22:1 | 7.78:1 |
| 41 | Key edge on the keyboard panel | Mark | 3:1 | 3.23:1 | 5.22:1 |
| 42 | Text on the drawing of the next-lesson card | Text | 4.5:1 | 4.53:1 | 5.50:1 |
| 43 | Text on the drawing of the next-lesson card of the Script place | Text | 4.5:1 | 4.52:1 | 7.36:1 |
| 44 | Edge of a control on the bar of a right answer | Mark | 3:1 | 3.29:1 | 3.75:1 |
| 45 | Edge of a control on the bar of a wrong answer | Mark | 3:1 | 3.21:1 | 4.10:1 |
| 46 | Edge of a control on a notice and on a selected fill | Mark | 3:1 | 3.08:1 | 4.03:1 |
| 47 | Edge of a selected item on a card | Mark | 3:1 | 4.93:1 | 6.19:1 |
