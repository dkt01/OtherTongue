// The check that the code is the recipe of docs/design-standard/color/recipe.md: the code gives
// each expected color of the 5 palettes again. The expected colors are in
// expected-palettes.json, a copy of the chapter tables that no generator writes
// (ADR-0021, section 5, item 5). This test has no update mode.
//
// The 5 palettes do not decide each number of the recipe. A study, made one time with scripts
// that are not in the repository, changed each number of the 2 themes and of `faint` by one step:
// 0.1 for a limit and for a number with a decimal, 1 for a whole number. It also removed each
// test and each surface of a test. Of these 213 changes, 96 still gave the 5 palettes. Thus
// limit-palettes.json has 9 more sets of inputs, which are near the limits. With them, 63 changes
// still give each expected palette. The study tried about 5 400 sets of inputs, and none of them
// gives another palette for one of these 63:
// - the end value of each search: no search of these inputs goes to its end. A test of `first`
//   below checks that the end value is a part of the range;
// - `n > 0` in `faint`. A test of `faint` below checks it;
// - dark theme: each limit and each surface of steps 12, 13 and 14, `card` in step 15 and `bg` in
//   step 16. Steps 12, 13 and 14 pass at the start value of the search;
// - light theme: `bg`, `surface` and `accent-soft` in step 12; `bg`, `surface`, `card` and the ok
//   fill in step 13; a lower limit for `#FFFFFF` in step 16. Another surface of the step decides;
// - 3 constants, where the changed number gives the same hex colors: the saturation 101 in step 1
//   of the light theme and in step 9 of the dark theme, and the lightness 17.4 in step 3 of the
//   dark theme.
import { describe, expect, test } from 'vitest';

import { hsl, ratio } from '../src/color.ts';
import { themeColors } from '../src/data.ts';
import {
  CORE_FILLS,
  faint,
  first,
  hueDistance,
  inputProblems,
  recipe,
  RECIPE_TOKENS,
  RecipeError,
  THEMES,
} from '../src/recipe.ts';
import type { Theme } from '../src/recipe.ts';
import { allSkins, expectedPalettes, limitPalettes, sources } from './helpers.ts';

const expected = expectedPalettes();

describe('the recipe gives the expected palettes', () => {
  test('the expected values have the 5 skins, the 2 themes and the 24 colors', () => {
    expect(Object.keys(expected).sort()).toEqual(['es', 'hi', 'ja', 'ta', 'te']);
    for (const palettes of Object.values(expected)) {
      for (const theme of THEMES) {
        expect(Object.keys(palettes[theme])).toEqual([...RECIPE_TOKENS]);
      }
    }
  });

  test('each skin with inputs has expected values', () => {
    expect(
      allSkins()
        .map(([id]) => id)
        .sort(),
    ).toEqual(Object.keys(expected).sort());
  });

  for (const [id, inputs] of allSkins()) {
    for (const theme of THEMES) {
      test(`${id}, ${theme}: each of the 24 colors`, () => {
        const palette = recipe(inputs)[theme];
        // One comparison for each value, so that a failure names each color that differs.
        const differences = RECIPE_TOKENS.filter(
          (name) => palette[name] !== expected[id]![theme][name],
        ).map((name) => `${name}: expected ${expected[id]![theme][name]}, got ${palette[name]}`);
        expect(differences).toEqual([]);
        expect(Object.keys(palette)).toEqual([...RECIPE_TOKENS]);
      });
    }
  }

  test('step 13 gives the darker edge color of the Tamil and the Spanish sample', () => {
    const inputs = Object.fromEntries(allSkins());
    expect(recipe(inputs.ta!).light['--s-color-line']).toBe('#698686');
    expect(recipe(inputs.es!).light['--s-color-line']).toBe('#738391');
  });
});

describe('the recipe gives the palettes of the inputs near a limit', () => {
  const cases = limitPalettes();

  test('the file has 9 sets of inputs, each with the 2 themes and the 24 colors', () => {
    expect(cases).toHaveLength(9);
    for (const item of cases) {
      // Each input is in its range (recipe.md, "Inputs"). The inputs are test data, not skins.
      const { h1, h2, sL, sD } = item.inputs;
      for (const [value, most] of [
        [h1, 360],
        [h2, 360],
        [sL, 98],
        [sD, 100],
      ] as const) {
        expect(value).toBeGreaterThanOrEqual(0);
        expect(value).toBeLessThanOrEqual(most);
      }
      expect(item.near.length).toBeGreaterThan(0);
      for (const theme of THEMES) expect(Object.keys(item[theme])).toEqual([...RECIPE_TOKENS]);
    }
  });

  for (const item of cases) {
    const { h1, h2, sL, sD } = item.inputs;
    for (const theme of THEMES) {
      test(`${h1}, ${h2}, ${sL}, ${sD}, ${theme}: each of the 24 colors`, () => {
        const palette = recipe(item.inputs)[theme];
        const differences = RECIPE_TOKENS.filter((name) => palette[name] !== item[theme][name]).map(
          (name) => `${name}: expected ${item[theme][name]}, got ${palette[name]}`,
        );
        expect(differences).toEqual([]);
      });
    }
  }

  // The lightness that a search stops at, for 8 limits that the 5 palettes do not decide. Each
  // limit is in the step tables of recipe.md, and each ratio is in "near" of limit-palettes.json.
  // With a limit that is 0.1 lower or higher, the search stops at another lightness.
  test('a search stops at the first lightness that has the least ratio of recipe.md', () => {
    const color = (h1: number, theme: Theme, name: string): string =>
      recipe(cases.find((item) => item.inputs.h1 === h1)!.inputs)[theme][name]!;
    // Light, step 12, 4.7: lightness 38 has 4.602:1 against deco-soft, so the result is 37.
    expect(color(177, 'light', '--s-color-text-muted')).toBe(hsl(177, 17, 37));
    // Light, step 14, 3.2 against track: lightness 45 has 3.187:1, so the result is 44.
    expect(color(254, 'light', '--s-color-accent')).toBe(hsl(254, 1, 44));
    // Light, step 14, 3.2 against track: lightness 45 has 3.258:1, so it is the result.
    expect(color(237, 'light', '--s-color-accent')).toBe(hsl(237, 3, 45));
    // Light, step 15, 4.7 against the ok fill: lightness 29 has 4.699:1, so the result is 28.
    expect(color(177, 'light', '--s-color-accent-text')).toBe(hsl(177, 60, 28));
    // Light, step 16, 4.8: lightness 27 has 4.806:1 against bg and 4.866:1 against #FFFFFF.
    expect(color(179, 'light', '--s-color-second')).toBe(hsl(55, 80, 27));
    // Dark, step 15, 4.7 against the ok fill: lightness 78 has 4.601:1, so the result is 79.
    expect(color(237, 'dark', '--s-color-accent-text')).toBe(hsl(237, 93, 79));
    // Dark, step 15, 4.8 against accent-soft: lightness 78 has 4.721:1, and 79 has 4.820:1.
    expect(color(65, 'dark', '--s-color-accent-text')).toBe(hsl(65, 0, 79));
    // Dark, step 16, 4.8 against card: lightness 69 has 4.741:1, and 70 has 4.894:1.
    expect(color(184, 'dark', '--s-color-second')).toBe(hsl(316, 62, 70));
  });
});

describe('the parts of the recipe', () => {
  test('the core fills of steps 13 and 15 are the values of the token data', () => {
    for (const theme of THEMES) {
      const colors = themeColors(sources.data, {}, theme);
      expect(CORE_FILLS[theme].ok).toBe(colors['--c-color-ok-fill']);
      expect(CORE_FILLS[theme].wrong).toBe(colors['--c-color-wrong-fill']);
    }
  });

  test('first takes the first lightness that passes, from the start value', () => {
    const tried: number[] = [];
    const gray = (l: number): string => {
      tried.push(l);
      return `l${l}`;
    };
    expect(first('down', 48, 18, gray, (c) => c === 'l46')).toBe('l46');
    expect(tried).toEqual([48, 47, 46]);
    tried.length = 0;
    expect(first('up', 74, 94, gray, (c) => c === 'l74')).toBe('l74');
    expect(tried).toEqual([74]);
    // The end value is a part of the range.
    expect(first('end', 60, 62, gray, (c) => c === 'l62')).toBe('l62');
  });

  test('first fails if no lightness passes: the inputs are not usable', () => {
    expect(() => first('--s-color-line (light)', 54, 30, String, () => false)).toThrow(RecipeError);
    expect(() => first('--s-color-line (light)', 54, 30, String, () => false)).toThrow(
      /no color for --s-color-line \(light\): no lightness from 54 to 30/,
    );
  });

  test('faint keeps 16% where the text then has 4.5:1 on the drawing', () => {
    // The dark Telugu card: 16% (recipe.md, "Inputs and results of the 5 palettes").
    expect(faint('#340717', '#FF7AAB')).toBe('#DF6893');
  });

  test('faint takes a smaller percent where 16% gives less than 4.5:1', () => {
    // The light Telugu card: 9%.
    const color = faint('#FFFFFF', '#DA165E');
    expect(color).toBe('#DD2B6C');
    expect(ratio('#FFFFFF', color)).toBeGreaterThanOrEqual(4.5);
  });

  test('faint gives the color below if no percent passes', () => {
    expect(faint('#FFFFFF', '#EEEEEE')).toBe('#EEEEEE');
  });

  test('faint tries each whole percent down to 1', () => {
    // #767676 is the lightest gray with 4.5:1 on white. White at 1% over #757575 is #767676, and
    // white at 2% is #787878, which has less than 4.5:1.
    expect(faint('#FFFFFF', '#757575')).toBe('#767676');
    expect(ratio('#FFFFFF', '#787878')).toBeLessThan(4.5);
  });
});

describe('the rules for the inputs', () => {
  test('each of the 5 skins obeys rules 1 to 3', () => {
    for (const [id, inputs] of allSkins()) expect(inputProblems(inputs), id).toEqual([]);
  });

  test('the distance of 2 hues is the shorter way around the circle', () => {
    expect(hueDistance(338, 3)).toBe(25);
    expect(hueDistance(3, 338)).toBe(25);
    expect(hueDistance(10, 190)).toBe(180);
    expect(hueDistance(0, 360)).toBe(0);
  });

  test('rule 1: a main hue less than 25 degrees from a meaning hue fails', () => {
    expect(inputProblems({ h1: 339, h2: 185, sL: 82, sD: 100 })).toEqual([
      expect.stringMatching(/^Rule 1: h1 \(339\) is 24 degrees from the hue of "wrong" \(3\)/),
    ]);
    expect(inputProblems({ h1: 174, h2: 300, sL: 82, sD: 100 })).toEqual([
      expect.stringMatching(/^Rule 1: .*"right" \(150\)/),
    ]);
    // 20 is near 2 meaning hues.
    expect(inputProblems({ h1: 20, h2: 200, sL: 82, sD: 100 })).toHaveLength(2);
  });

  test('rule 1: a main hue in the band from 65 to 125 degrees fails', () => {
    // 65 and 125 are 25 degrees from a meaning hue, so only the band refuses them.
    for (const h1 of [65, 90, 125]) {
      expect(inputProblems({ h1, h2: 250, sL: 82, sD: 100 }), String(h1)).toEqual([
        `Rule 1: h1 (${h1}) is in the band from 65 to 125 degrees. A main hue does not use this band.`,
      ]);
    }
    // The 2 ends of the band that a main hue can use (color/README.md).
    expect(inputProblems({ h1: 175, h2: 300, sL: 82, sD: 100 })).toEqual([]);
    expect(inputProblems({ h1: 338, h2: 185, sL: 82, sD: 100 })).toEqual([]);
    // The band is for the main hue only.
    expect(inputProblems({ h1: 236, h2: 90, sL: 82, sD: 100 })).toEqual([]);
  });

  test('rule 2: a second hue less than 60 degrees from the main hue fails', () => {
    expect(inputProblems({ h1: 236, h2: 290, sL: 82, sD: 100 })).toEqual([
      expect.stringMatching(/^Rule 2: h2 \(290\) is 54 degrees from h1 \(236\)/),
    ]);
    expect(inputProblems({ h1: 236, h2: 296, sL: 82, sD: 100 })).toEqual([]);
  });

  test('rule 3: a second hue less than 15 degrees from a meaning hue fails', () => {
    expect(inputProblems({ h1: 236, h2: 50, sL: 82, sD: 100 })).toEqual([
      expect.stringMatching(/^Rule 3: h2 \(50\) is 10 degrees from the hue of "draft" \(40\)/),
    ]);
    expect(inputProblems({ h1: 236, h2: 55, sL: 82, sD: 100 })).toEqual([]);
  });

  test('an input outside its range fails', () => {
    expect(inputProblems({ h1: 361, h2: 185, sL: 82, sD: 100 })).toEqual([
      'h1 is 361. It must be from 0 to 360.',
    ]);
    expect(inputProblems({ h1: 338, h2: 185, sL: 99, sD: 100 })).toEqual([
      'sL is 99. It must be from 0 to 98.',
    ]);
    expect(inputProblems({ h1: 338, h2: 185, sL: 82, sD: -1 })).toHaveLength(1);
    expect(inputProblems({ h1: Number.NaN, h2: 185, sL: 82, sD: 100 })).toHaveLength(1);
  });
});
