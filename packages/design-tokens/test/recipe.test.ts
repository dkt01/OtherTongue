// The proof that the code is the recipe of docs/design-standard/color/recipe.md: the code gives
// each expected color of the 5 palettes again. The expected colors are in
// expected-palettes.json, a copy of the chapter tables that no generator writes
// (ADR-0021, section 5, item 5). This test has no update mode.
import { describe, expect, test } from 'vitest';

import { ratio } from '../src/color.ts';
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
import { allSkins, expectedPalettes, sources } from './helpers.ts';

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
