import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, test } from 'vitest';

import {
  DataError,
  parsePairs,
  parseRecipeInputs,
  parseSkin,
  parseStandardVersion,
  parseTokenData,
  readJson,
  ROOT,
  SOURCES,
  STANDARD_INDEX,
  themeColors,
} from '../src/data.ts';
import type { Token } from '../src/data.ts';
import { recipe, RECIPE_TOKENS } from '../src/recipe.ts';
import { sources } from './helpers.ts';

/** The problems of a `DataError` that `run` throws. */
function problemsOf(run: () => unknown): string[] {
  try {
    run();
  } catch (error) {
    if (error instanceof DataError) return error.problems;
    throw error;
  }
  throw new Error('The data was accepted.');
}

const token = (fields: Record<string, unknown>): unknown => ({
  tokens: [
    ...RECIPE_TOKENS.map((name) => ({ name, use: 'A skin color' })),
    { use: 'A test token', ...fields },
  ],
  breakpoints: [],
});

describe('the token data of the repository', () => {
  const { data, pairs, skin } = sources;

  test('has the tokens of the 3 owners', () => {
    const count = (owner: string): number => data.tokens.filter((t) => t.owner === owner).length;
    // ADR-0021, section 2.2: 110 core tokens and 30 skin tokens. The 3 festival colors are names
    // only: no file declares them yet.
    expect([count('c'), count('s'), count('f')]).toEqual([110, 30, 3]);
    expect(data.breakpoints.map((b) => `${b.name} ${b.value}`)).toEqual([
      'desktop 48rem',
      'wide 60rem',
    ]);
  });

  test('has 36 color tokens: 30 with a system color, and none for a shadow or a festival', () => {
    const colors = data.tokens.filter((t) => t.group === 'color');
    expect(colors).toHaveLength(36);
    const none = colors.filter((t) => t.forcedColors === undefined).map((t) => t.name);
    expect(none).toEqual([
      '--s-color-shadow',
      '--s-color-shadow-2',
      '--s-color-shadow-3',
      '--f-color-1',
      '--f-color-2',
      '--f-color-3',
    ]);
    const elev = data.tokens.filter((t) => t.group === 'elev');
    expect(elev.map((t) => t.forcedColors)).toEqual(['none', 'none']);
  });

  test('the forced-colors value of the scrim is Canvas, with no opacity', () => {
    const scrim = data.tokens.find((t) => t.name === '--c-color-scrim');
    expect(scrim).toMatchObject({ light: '#0000008C', dark: '#0000008C', forcedColors: 'Canvas' });
  });

  test('the skin gives each skin token that the recipe does not make', () => {
    expect(Object.keys(skin.values)).toEqual([
      '--s-script-font',
      '--s-script-scale',
      '--s-script-size-min',
      '--s-script-leading',
      '--s-script-cluster',
      '--s-layout-path-columns',
    ]);
    expect(skin).toMatchObject({ id: 'te', lang: 'te' });
  });

  test('themeColors gives each core color and each skin color of a theme', () => {
    const colors = themeColors(data, recipe(skin.recipe).dark, 'dark');
    expect(Object.keys(colors)).toHaveLength(33);
    expect(colors['--c-color-focus']).toBe('#FFCB52');
    expect(colors['--s-color-bg']).toBe('#210F16');
    for (const pair of pairs) {
      expect(colors[pair.text], `pair ${pair.no}`).toBeDefined();
      expect(colors[pair.surface], `pair ${pair.no}`).toBeDefined();
    }
  });
});

describe('the version of the standard', () => {
  test('is the version line of the index of the standard', () => {
    expect(
      parseStandardVersion('# Title\n\n- **Version:** 12 (2027-01-05). [Change log](x).\n'),
    ).toEqual({ version: 12, date: '2027-01-05' });
    expect(sources.standard.version).toBeGreaterThanOrEqual(3);
    expect(sources.standard.date).toMatch(/^\d{4}-\d\d-\d\d$/);
  });

  test('a file with no version line is refused', () => {
    expect(problemsOf(() => parseStandardVersion('- **Version:** 3\n'))).toEqual([
      'The file has no version line of the form "- **Version:** 3 (2026-12-23)".',
    ]);
    expect(() => parseStandardVersion('')).toThrow(STANDARD_INDEX);
  });
});

describe('the rules of tokens.json', () => {
  test('a name that does not obey the name rule is refused', () => {
    for (const name of [
      '--c-colour-ok',
      '--c-color-ok-fill-soft-2',
      '--x-color-ok',
      'c-color-ok',
    ]) {
      expect(problemsOf(() => parseTokenData(token({ name, value: '1px' })))).toEqual([
        expect.stringContaining('does not obey the name rule'),
      ]);
    }
  });

  test('a name that is in the list 2 times is refused', () => {
    const json = { tokens: [], breakpoints: [] } as { tokens: unknown[]; breakpoints: unknown[] };
    json.tokens.push(...RECIPE_TOKENS.map((name) => ({ name, use: 'A skin color' })));
    json.tokens.push({ name: '--s-color-bg', use: 'Again' });
    expect(problemsOf(() => parseTokenData(json))).toEqual([
      '--s-color-bg: The name is in the list 2 times.',
    ]);
  });

  test('a core color needs a light and a dark hex value', () => {
    expect(
      problemsOf(() => parseTokenData(token({ name: '--c-color-new', light: '#000000' }))),
    ).toEqual([expect.stringContaining('A core color has the values "light" and "dark"')]);
    expect(
      problemsOf(() =>
        parseTokenData(token({ name: '--c-color-new', light: '#000000', dark: 'white' })),
      ),
    ).toEqual([expect.stringContaining('The dark value white is not a hex color')]);
    // Lower case is refused, so that each value has one form.
    expect(
      problemsOf(() =>
        parseTokenData(token({ name: '--c-color-new', light: '#00000a', dark: '#FFFFFF' })),
      ),
    ).toHaveLength(1);
  });

  test('a color function that the browser list does not permit is refused', () => {
    for (const value of [
      'light-dark(#000, #fff)',
      'color-mix(in srgb, red, blue)',
      'oklch(0.5 0 0)',
    ]) {
      expect(problemsOf(() => parseTokenData(token({ name: '--c-elev-new', value })))).toEqual([
        '--c-elev-new: The value uses a color function that is not permitted.',
      ]);
    }
  });

  test('a value that can end its declaration is refused', () => {
    for (const value of ['1rem; color: red', '1rem\\3b', "'Noto Sans", '"a', '1rem /* x']) {
      expect(
        problemsOf(() => parseTokenData(token({ name: '--c-space-9', value }))),
        value,
      ).toEqual([expect.stringContaining('a character that a CSS value cannot have')]);
    }
    // A text in quotes with its 2 quotes is a value.
    expect(
      parseTokenData(token({ name: '--c-type-font-9', value: "'A font', serif" })),
    ).toBeTruthy();
  });

  test('a value with url() is refused', () => {
    expect(
      problemsOf(() =>
        parseTokenData(token({ name: '--c-icon-9', value: 'URL(https://x.test/a)' })),
      ),
    ).toEqual(['--c-icon-9: The value uses url(), which is not permitted.']);
  });

  test('a skin token and a festival token have no value in this file', () => {
    expect(problemsOf(() => parseTokenData(token({ name: '--s-layout-new', value: '2' })))).toEqual(
      [expect.stringContaining('Only a core token has a value in this file')],
    );
    expect(
      problemsOf(() =>
        parseTokenData(token({ name: '--f-color-9', light: '#000000', dark: '#FFFFFF' })),
      ),
    ).toEqual([expect.stringContaining('Only a core token has a value in this file')]);
  });

  test('a forced-colors value is a system color, or none for an elevation token', () => {
    const color = { name: '--c-color-new', light: '#000000', dark: '#FFFFFF' };
    expect(
      problemsOf(() => parseTokenData(token({ ...color, forcedColors: 'Canvas, at 70% opacity' }))),
    ).toEqual([expect.stringContaining('is not a system color')]);
    expect(
      problemsOf(() =>
        parseTokenData(token({ name: '--c-elev-new', value: '0 0 0', forcedColors: 'Canvas' })),
      ),
    ).toEqual([expect.stringContaining('of an elevation token is "none"')]);
    expect(
      problemsOf(() =>
        parseTokenData(token({ name: '--c-space-9', value: '1rem', forcedColors: 'Canvas' })),
      ),
    ).toEqual([expect.stringContaining('Only a color token and an elevation token')]);
    expect(
      problemsOf(() => parseTokenData(token({ name: '--f-color-9', forcedColors: 'Canvas' }))),
    ).toEqual([expect.stringContaining('A festival color has no forced-colors value')]);
  });

  test('a key that is not known and a token with no use are refused', () => {
    expect(
      problemsOf(() =>
        parseTokenData(token({ name: '--c-space-9', value: '1rem', forcedColor: 'Canvas' })),
      ),
    ).toEqual(['--c-space-9: The key "forcedColor" is not known.']);
    expect(
      problemsOf(() => parseTokenData(token({ name: '--c-space-9', value: '1rem', use: '' }))),
    ).toEqual(['--c-space-9: The token has no use.']);
  });

  test('the skin colors of the list are the colors that the recipe makes', () => {
    expect(problemsOf(() => parseTokenData(token({ name: '--s-color-accent-hover' })))).toEqual([
      '--s-color-accent-hover: The recipe does not make this skin color.',
    ]);
    expect(problemsOf(() => parseTokenData({ tokens: [], breakpoints: [] }))).toHaveLength(24);
  });

  test('a breakpoint is a width in rem', () => {
    const json = token({ name: '--c-space-9', value: '1rem' }) as { breakpoints: unknown[] };
    json.breakpoints.push({ name: 'desktop', value: '768px', use: 'The rail' });
    expect(problemsOf(() => parseTokenData(json))).toEqual([
      'Breakpoint desktop: The value 768px is not a width in rem.',
    ]);
  });
});

describe('the rules of pairs.json', () => {
  const { data } = sources;
  const pair = (fields: Record<string, unknown>): unknown => ({
    pairs: [
      {
        no: 1,
        text: '--s-color-text',
        surface: '--s-color-bg',
        kind: 'text',
        source: 'added',
        use: 'A test pair',
        ...fields,
      },
    ],
  });

  test('a good pair is accepted', () => {
    expect(parsePairs(pair({}), data)).toHaveLength(1);
  });

  test('a pair names 2 core or skin colors of the token data', () => {
    for (const fields of [
      { text: '--s-color-accent-hover' },
      { surface: '--c-space-4' },
      { text: '--f-color-1' },
    ]) {
      expect(problemsOf(() => parsePairs(pair(fields), data))).toEqual([
        expect.stringContaining('is not a core color or a skin color of the token data'),
      ]);
    }
  });

  test('a core color with an alpha value cannot be in a pair', () => {
    expect(problemsOf(() => parsePairs(pair({ surface: '--c-color-scrim' }), data))).toEqual([
      'Pair 1: --c-color-scrim has an alpha value, so it has no contrast ratio.',
    ]);
  });

  test('an alpha value in one theme only is also refused', () => {
    for (const values of [
      { light: '#000000', dark: '#0000008C' },
      { light: '#0000008C', dark: '#000000' },
    ]) {
      const veil = { name: '--c-color-veil', owner: 'c', group: 'color', use: 'A test', ...values };
      const withVeil = { ...data, tokens: [...data.tokens, veil as Token] };
      expect(problemsOf(() => parsePairs(pair({ surface: veil.name }), withVeil))).toEqual([
        'Pair 1: --c-color-veil has an alpha value, so it has no contrast ratio.',
      ]);
    }
  });

  test('the numbers count from 1 with no gap, so an old pair keeps its number', () => {
    expect(problemsOf(() => parsePairs(pair({ no: 2 }), data))).toEqual([
      'Pair 1 has the number 2.',
    ]);
  });

  test('the kind is text or mark', () => {
    expect(problemsOf(() => parsePairs(pair({ kind: 'large-text' }), data))).toEqual([
      'Pair 1: "kind" is not text or mark.',
    ]);
  });
});

describe('the rules of skin.json', () => {
  const { data } = sources;
  const good = readJson(SOURCES.skin) as Record<string, unknown>;
  const values = good.values as Record<string, string>;

  test('a skin with a color in its values is refused: the recipe makes each color', () => {
    const json = { ...good, values: { ...values, '--s-color-accent': '#B4124E' } };
    expect(problemsOf(() => parseSkin(json, data))).toEqual([
      '--s-color-accent is not a skin token that a skin gives. The recipe makes each color.',
    ]);
  });

  test('a skin that does not give a script value is refused', () => {
    const rest = { ...values };
    delete rest['--s-script-cluster'];
    expect(problemsOf(() => parseSkin({ ...good, values: rest }, data))).toEqual([
      '"values" has no text for --s-script-cluster.',
    ]);
  });

  test('the id is the value of data-skin', () => {
    expect(problemsOf(() => parseSkin({ ...good, id: "te'] *" }, data))).toHaveLength(1);
    expect(problemsOf(() => parseSkin({ ...good, lang: 'te)' }, data))).toHaveLength(1);
  });

  // The loader, the pair check and the generator read one skin file. A second language adds
  // `packages/lang-<id>/skin/skin.json`. This test then fails, so that the skin does not ship
  // before the loader reads it and CI checks its pairs.
  test('the loader reads each skin file of the repository', () => {
    const found = readdirSync(join(ROOT, 'packages'))
      .map((name) => `packages/${name}/skin/skin.json`)
      .filter((path) => existsSync(join(ROOT, path)));
    expect(found).toEqual([SOURCES.skin]);
  });

  test('the recipe inputs are 4 numbers', () => {
    expect(problemsOf(() => parseRecipeInputs({ h1: 338, h2: 185, sL: 82 }, 'test'))).toHaveLength(
      1,
    );
    expect(
      problemsOf(() => parseRecipeInputs({ h1: 338, h2: 185, sL: 82, sD: '100' }, 'test')),
    ).toHaveLength(1);
    expect(
      problemsOf(() => parseRecipeInputs({ h1: 338, h2: 185, sL: 82, sD: 100, h3: 288 }, 'test')),
    ).toEqual(['The key "h3" is not a recipe input.']);
  });
});
