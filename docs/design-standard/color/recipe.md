# 4. Color: the palette recipe

The recipe is an algorithm. It makes the colors of a language skin from 4 numbers. This file states recipe version 1 in full, so that a builder can code it with no other source. It is the algorithm of the generator that made the sample palettes of the mockups, with one change: [step 13](#the-edge-color) tests more surfaces.

**Facts that a reader must know first:**

1. The recipe has **4 inputs**, not 2: the 2 hues, and 2 saturation values for the main color.
2. The recipe gives the 4 sample palettes of the mockups (Hindi, Tamil, Japanese, Spanish) again, with one difference in the 19 colors that the mockups name: `--s-color-line` of the Tamil sample and of the Spanish sample is darker in the light theme ([The edge color](#the-edge-color)). [The 4 sample palettes](../skins/outlines.md#palettes) and [the Telugu palette](../skins/telugu.md#palette) are the expected output of the recipe.
3. **The Telugu palette of this standard is an output of the recipe** (human decision, 2026-12-23). The Telugu palette of the mockups is not: a designer made it by hand, and the constants of the recipe come from it. See [Telugu and the mockups](#telugu-and-the-mockups).
4. The recipe does not make the focus color. That color is core ([Color](README.md#the-focus-color-is-core)).
5. 5 colors of the recipe are not names of the mockups: the 2 colors of a drawing and the 3 shadow colors. The mockups have them as rules. Steps 17 to 21 state them.

## Inputs

| Input | Name in this file | Range | Default |
| --- | --- | --- | --- |
| Main hue | `h1` | 0 to 360 degrees. See [Rules for the inputs](#rules-for-the-inputs) | None |
| Second hue | `h2` | 0 to 360 degrees | None |
| Saturation of the main color, light theme | `sL` | 0 to 98 | 82 |
| Saturation of the main color, dark theme | `sD` | 0 to 100 | 100 |

A skin gives these 4 numbers and no color.

## Functions

**`hsl(h, s, l)`** gives a hex color. `h` is in degrees. `s` and `l` are in percent.

1. `S = s / 100`. `L = l / 100`. `a = S × min(L, 1 − L)`.
2. For `n` in 0, 8 and 4: `k = (n + h / 30) mod 12`. `f(n) = L − a × max(−1, min(k − 3, 9 − k, 1))`.
3. Red is `f(0)`, green is `f(8)`, blue is `f(4)`.
4. Each channel is `255 × f`, limited to the range 0 to 255, and rounded to the nearest whole number (a half goes up).
5. The result is `#RRGGBB` in upper case.

**`ratio(a, b)`** is the contrast ratio of [the pair list](pairs.md#how-to-compute-a-ratio). The recipe computes it from the rounded hex values.

**`first(from, to, color, test)`** is a search for a lightness. Start with `l = from`. Go 1 step of 1 toward `to`. Stop at the first `l` for which `test(color(l))` is true. The result is `color(l)`. If no `l` from `from` to `to` passes, the recipe fails: the inputs are not usable.

**`alpha(color, p)`** adds an alpha value to a hex color: 2 hex digits for `p × 255`, rounded.

**`blend(top, under, p)`** gives a hex color with no alpha value. Each channel is `p × top + (1 − p) × under`, rounded to the nearest whole number.

**`faint(top, under)`** is the color of a drawing that text can cross. The percent `n` is a whole number. Start with `n = 16`. Compute `c = blend(top, under, n / 100)`. If `ratio(top, c)` is 4.5 or more, the result is `c`. If not, make `n` smaller by 1 and do the step again. At `n = 0` the result is `under`.

## Light theme

Do the steps in this order. A later step uses the result of an earlier step.

| Step | Token | Value |
| --- | --- | --- |
| 1 | `--s-color-bg` | `hsl(h1, 100, 98.6)` |
| 2 | `--s-color-surface` | `hsl(h1, 62, 94.6)` |
| 3 | `--s-color-card` | `#FFFFFF` |
| 4 | `--s-color-line-soft` | `hsl(h1, 52, 88.5)` |
| 5 | `--s-color-track` | `hsl(h1, 40, 86.5)` |
| 6 | `--s-color-accent-soft` | `hsl(h1, 82, 93.6)` |
| 7 | `--s-color-key-fn` | `hsl(h1, 50, 89)` |
| 8 | `--s-color-second-soft` | `hsl(h2, 55, 90.5)` |
| 9 | `--s-color-text` | `hsl(h1, 45, 13)` |
| 10 | `--s-color-on-accent` | `#FFFFFF` |
| 11 | `--s-color-deco`, `--s-color-deco-2`, `--s-color-deco-line`, `--s-color-deco-soft` | `#FFC233`, `#F59E0B`, `#B45309`, `#FFEDBF` |
| 12 | `--s-color-text-muted` | `first(38, 15, l → hsl(h1, 17, l), test)`. Test: the ratio is 4.7 or more against each of `bg`, `surface`, `accent-soft`, `second-soft` and `deco-soft` |
| 13 | `--s-color-line` | `first(54, 30, l → hsl(h1, 12, l), test)`. Test: 3.2 or more against each of `bg`, `surface`, `#FFFFFF` (`card`), `#DDF5E6` (the light `--c-color-ok-fill`) and `#FDE8E4` (the light `--c-color-wrong-fill`) |
| 14 | `--s-color-accent` | `first(48, 18, l → hsl(h1, sL, l), test)`. Test: `#FFFFFF` has 4.8 or more against the color, and the color has 3.2 or more against `track` |
| 15 | `--s-color-accent-text` | `first(46, 12, l → hsl(h1, sL + 2, l), test)`. Test: 4.8 or more against `accent-soft`, and 4.7 or more against `#DDF5E6` (the light `--c-color-ok-fill`) |
| 16 | `--s-color-second` | `first(42, 10, l → hsl(h2, 80, l), test)`. Test: 4.8 or more against `bg`, and 4.8 or more against `#FFFFFF` |
| 17 | `--s-color-accent-faint` | `faint(on-accent, accent)` |
| 18 | `--s-color-second-faint` | `faint(bg, second)` |
| 19 | `--s-color-shadow` | `alpha(#000000, 0.04)` |
| 20 | `--s-color-shadow-2` | `alpha(accent, 0.12)` |
| 21 | `--s-color-shadow-3` | `alpha(accent, 0.26)` |

## Dark theme

| Step | Token | Value |
| --- | --- | --- |
| 1 | `--s-color-bg` | `hsl(h1, 38, 9.5)` |
| 2 | `--s-color-surface` | `hsl(h1, 35, 14)` |
| 3 | `--s-color-card` | `hsl(h1, 34, 17.3)` |
| 4 | `--s-color-line-soft` | `hsl(h1, 30, 25.5)` |
| 5 | `--s-color-track` | `hsl(h1, 31, 29.5)` |
| 6 | `--s-color-accent-soft` | `hsl(h1, 44, 23)` |
| 7 | `--s-color-key-fn` | The same value as `--s-color-line-soft` |
| 8 | `--s-color-second-soft` | `hsl(h2, 56, 16.5)` |
| 9 | `--s-color-text` | `hsl(h1, 100, 97.6)` |
| 10 | `--s-color-on-accent` | `hsl(h1, 76, 11.5)` |
| 11 | `--s-color-deco`, `--s-color-deco-2`, `--s-color-deco-line`, `--s-color-deco-soft` | `#FFCB52`, `#F59E0B`, `#7A4A00`, `#4A3508` |
| 12 | `--s-color-text-muted` | `first(80, 96, l → hsl(h1, 30, l), test)`. Test: 4.7 or more against each of `bg`, `surface`, `card`, `accent-soft`, `second-soft` and `deco-soft` |
| 13 | `--s-color-line` | `first(60, 90, l → hsl(h1, 18, l), test)`. Test: 3.2 or more against each of `bg`, `surface`, `card`, `#123F27` (the dark `--c-color-ok-fill`) and `#5C1A1A` (the dark `--c-color-wrong-fill`) |
| 14 | `--s-color-accent` | `first(74, 94, l → hsl(h1, sD, l), test)`. Test: `on-accent` has 4.8 or more against the color, and the color has 3.2 or more against `track` |
| 15 | `--s-color-accent-text` | `first(78, 96, l → hsl(h1, sD, l), test)`. Test: 4.8 or more against `accent-soft`, 4.8 or more against `card`, and 4.7 or more against `#123F27` (the dark `--c-color-ok-fill`) |
| 16 | `--s-color-second` | `first(62, 92, l → hsl(h2, 62, l), test)`. Test: `bg` has 4.8 or more against the color, and the color has 4.8 or more against `card` |
| 17 | `--s-color-accent-faint` | `faint(on-accent, accent)` |
| 18 | `--s-color-second-faint` | `faint(bg, second)` |
| 19 | `--s-color-shadow` | `alpha(#000000, 0.25)` |
| 20 | `--s-color-shadow-2` | `alpha(#000000, 0.3)` |
| 21 | `--s-color-shadow-3` | `#00000000` (no shadow) |

### The 2 colors of a drawing

Steps 17 and 18 give the color of the drawing on a next-lesson card. In the mockups, the drawing is the text color of the card at 16% opacity. `faint` keeps 16% where the text then has 4.5:1 on the drawing, and it takes a smaller percent where it does not ([the declared case](pairs.md#the-declared-case)).

### The edge color

Step 13 is the one step that differs from the mockup generator. The generator tests `--s-color-line` against `bg` and `card` only. The recipe also tests `surface`, `--c-color-ok-fill` and `--c-color-wrong-fill`, because the edge of a control is on these surfaces: a key on the keyboard panel (pair 41) and the button "Back" on the result bar (pairs 44 and 45).

The change makes 2 values darker in the light theme:

| Sample | `--s-color-line` of the mockups, light | `--s-color-line` of the recipe, light |
| --- | --- | --- |
| Tamil | `#769393` | `#698686` |
| Spanish | `#7C8B98` | `#738391` |

With the test of the generator, the Tamil sample had 2.87:1 for pair 44 and 2.80:1 for pair 45, and the Spanish sample had 2.97:1 for pair 45, in the light theme. Each is below 3:1. Pair 41 was below 3:1 in the light theme for 5 main hues of the permitted band: 185, 186, 192, 194, 195 degrees. The new test changes no value of the Telugu, Hindi and Japanese palettes, and no value of the dark theme.

### The decoration colors

In version 1, the 4 decoration colors are constants. They are the same in each skin and they come from the Telugu palette of the mockups. They are skin tokens, because a later version of the recipe can make them from a hue.

## Rules for the inputs

CI checks each rule for each skin.

1. `h1` is 25 degrees or more from each meaning hue: 3 (wrong), 40 (draft) and 150 (right). The distance is the shorter way around the circle. `h1` is also not in the band from 65 to 125 degrees, with its 2 ends ([Color](README.md#rules-for-the-colors-of-a-skin), rule 3). Thus `h1` is from 175 to 338 degrees.
2. `h2` is 60 degrees or more from `h1`. New in this standard: the 5 mockup skins obey it.
3. `h2` is 15 degrees or more from each meaning hue. New in this standard: the 5 mockup skins obey it. Reason: `--s-color-second` is a text color, and it must not look like an error or a draft.
4. The recipe does not fail: each `first` search finds a value.
5. Each pair of [the pair list](pairs.md#the-list) has its least ratio, in the 2 themes.

## Inputs and results of the 5 palettes

| Skin | `h1` | `h2` | `sL` | `sD` | Source of the palette |
| --- | --- | --- | --- | --- | --- |
| Telugu | 338 | 185 | 82 | 100 | Recipe. The mockups draw a different palette: see [Telugu and the mockups](#telugu-and-the-mockups) |
| Hindi (sample) | 236 | 24 | 62 | 100 | Recipe |
| Tamil (sample) | 180 | 338 | 82 | 52 | Recipe |
| Japanese (sample) | 272 | 192 | 62 | 100 | Recipe |
| Spanish (sample) | 208 | 18 | 80 | 92 | Recipe |

The table below gives the lowest ratio of each palette, with the number of the pair. The last 2 columns give, for pair 42 and pair 43, the percent that `faint` found and the ratio at that percent. A script made the numbers with the recipe of this file.

| Skin | Theme | Lowest text ratio, pairs 1 to 41 (pair) | Lowest mark ratio (pair) | Pair 42: percent, ratio | Pair 43: percent, ratio |
| --- | --- | --- | --- | --- | --- |
| Telugu | Light | 4.93:1 (11) | 3.08:1 (46) | 9%, 4.53:1 | 6%, 4.52:1 |
| Telugu | Dark | 5.59:1 (23) | 3.75:1 (44) | 16%, 5.50:1 | 16%, 7.36:1 |
| Hindi | Light | 4.98:1 (17) | 3.13:1 (46) | 16%, 5.72:1 | 6%, 4.50:1 |
| Hindi | Dark | 4.75:1 (23) | 3.48:1 (30) | 16%, 4.51:1 | 16%, 5.52:1 |
| Tamil | Light | 4.78:1 (14) | 3.33:1 (45) | 4%, 4.62:1 | 16%, 4.77:1 |
| Tamil | Dark | 4.93:1 (18) | 3.43:1 (46) | 16%, 6.87:1 | 16%, 5.17:1 |
| Japanese | Light | 5.06:1 (17) | 3.11:1 (46) | 16%, 4.90:1 | 6%, 4.52:1 |
| Japanese | Dark | 5.05:1 (23) | 3.64:1 (44) | 16%, 5.00:1 | 16%, 6.63:1 |
| Spanish | Light | 4.81:1 (17) | 3.31:1 (45) | 4%, 4.55:1 | 4%, 4.54:1 |
| Spanish | Dark | 5.08:1 (18) | 3.94:1 (46) | 16%, 6.53:1 | 16%, 4.89:1 |

**Each palette passes the 47 pairs.** For the 32 pairs of the mockups, the lowest text ratios of the samples are 4.75:1 (Hindi), 4.78:1 (Tamil), 5.05:1 (Japanese) and 4.81:1 (Spanish). These are the numbers of SYSTEM.md.

**The drawing is weak in each palette in the light theme.** The percent is 4 for the main card of the Tamil sample and the Spanish sample, and 4 to 6 for the script card of the Hindi, Japanese and Spanish samples. For Telugu it is 9 for the main card and 6 for the script card. At these values the letter of the skin or the festival drawing is hard to see on the card. The cause is step 14 and step 16: they take the lightest color that passes, so the text of the card has a ratio near 4.8:1 and the drawing has no room. The samples are placeholders, but Telugu is the skin that ships. A person must judge the letter on the 2 Telugu cards in the light theme before stage 1 ships. A later version of the recipe can make these 2 colors darker: [L1](../changing-the-standard.md#open-decisions).

## Telugu and the mockups

**The Telugu palette of this standard is the output of the recipe** with the inputs 338, 185, 82 and 100. The human decided this on 2026-12-23 ([D1](../changing-the-standard.md#answered-decisions)). The values are in [the Telugu skin](../skins/telugu.md#palette). The rule of the human thus has no exception: a recipe makes each palette, and CI checks it.

**The Telugu colors of the cdta.1 mockups differ from the standard.** The mockups draw a palette that a designer made by hand. It has 3 hues: the main hue (338), the second hue (185), and a purple hue (288) for the text, the lines and the dark surfaces. Its main color is also darker than the search of step 14 gives. The recipe has one hue for these parts, so it does not give that palette. The [reference page](../../../design/standard/index.html) shows the Telugu colors of the standard, not the colors of the mockups.

What differs:

1. 17 of the 21 UI colors differ. The 4 decoration colors are equal, and the 3 shadow colors follow steps 19 to 21.
2. The largest difference in one color channel (0 to 255) is 38, for `--s-color-accent`. It is 20 or more for 9 colors: `--s-color-text-muted`, `--s-color-line`, `--s-color-line-soft`, `--s-color-accent`, `--s-color-accent-text`, `--s-color-track`, `--s-color-second`, `--s-color-key-fn` and `--s-color-accent-faint`. A difference of 20 or more is clear to the eye.
3. To the eye: the main color is a lighter pink, and the dark theme changes from deep purple to deep maroon. Example: the main color of the mockups is `#B4124E` in the light theme, and the dark page of the mockups is `#1D0F21`.
4. For pairs 1 to 41, the lowest text ratio is 4.93:1 (the mockup palette: 5.95:1).
5. In the light theme, the drawing on the card is at 9% on the card of Learn and at 6% on the card of Script (the mockup palette: 16% and 13%). The letter of the skin is weak there: [L1](../changing-the-standard.md#open-decisions).

Each value of the mockup palette is in `design/OtherTongue-cdta.1/option-b.html`. Do not copy a Telugu color from a mockup file.

## What the build must test

The tests of `packages/design-tokens` are these tests ([building.md](../../building.md#design-token-data)).

1. The code gives each value of [the 4 sample palettes](../skins/outlines.md#palettes) and of [the Telugu palette](../skins/telugu.md#palette) again. The test compares the code with a file of expected values in git. That file is a copy of these tables, and no generator writes it ([ADR-0021](../../adr/0021-design-token-architecture.md), section 5).
2. The 5 palettes do not decide each number of this recipe. Example: a search whose test needs 4.6 and not 4.7 can give the same 5 palettes. Thus the test also compares the palettes of 9 more sets of inputs. For each set, a lightness of a search has a ratio near the ratio that its test needs. A second file in git has the expected values of these palettes. A second program, written from this file and not from the code, made that file one time, and no command of the repository writes it.
3. Items 1 and 2 show that the code gives the results of this recipe for 14 sets of inputs. They are not a proof for each input. Some tests of a search change no palette of the inputs that were tried, so items 1 and 2 do not check them. Examples are the tests of steps 12, 13 and 14 of the dark theme: each one passes at the start value of its search. The comment at the top of the recipe test lists them.
4. Each rule of [Rules for the inputs](#rules-for-the-inputs), for each skin that the app ships.

## How to change the recipe

1. A change of a constant, a search range or a test is a new version of the recipe. It is a change of the standard ([chapter 16](../changing-the-standard.md)).
2. A new version changes each recipe palette. The PR changes the 2 files of expected values and the palette tables of the skin chapters by hand ([What the build must test](#what-the-build-must-test)). For the second file, the PR finds sets of inputs that are near the ratios of the new tests, and a program that is not the code of the recipe gives their values. It also runs the generator (`npm run tokens:generate`). The generated files are in the repository, so the PR shows each changed value.
3. Do not correct one palette by hand. If a palette fails a pair, change the inputs of the skin, or change the recipe for each skin.
4. A person looks at each changed palette in the 2 themes before the merge. The check of CI finds a low ratio. It does not find an ugly color.
