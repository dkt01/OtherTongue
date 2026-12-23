// The chapters of the design standard keep their value tables for the reader. The token data is
// the source of each value (ADR-0021, section 2.3, item 5). This test fails if a table of a
// chapter and the data differ, so a change of a value must change the data.
//
// scripts/ci-changes.mjs runs `Web tests` for a change in docs/design-standard/, because this
// test reads these files.
import { describe, expect, test } from 'vitest';

import type { Token } from '../src/data.ts';
import { LEAST_RATIO } from '../src/pairs.ts';
import { THEMES } from '../src/recipe.ts';
import { allSkins, expectedPalettes, plain, sources, tablesOf } from './helpers.ts';

const CHAPTERS = [
  'docs/design-standard/color/README.md',
  'docs/design-standard/tokens.md',
  'docs/design-standard/type.md',
  'docs/design-standard/motion.md',
];
const PAIRS = 'docs/design-standard/color/pairs.md';
const RECIPE = 'docs/design-standard/color/recipe.md';
const TELUGU = 'docs/design-standard/skins/telugu.md';
const OUTLINES = 'docs/design-standard/skins/outlines.md';

const { data, pairs, skin } = sources;
const byName = new Map(data.tokens.map((token) => [token.name, token]));

/** A chapter writes `.2` where the data has `0.2`, and `22 px` in brackets after a value. */
const value = (cell: string): string =>
  plain(cell)
    .replace(/\s*\(\d+ px\)$/, '')
    .replace(/(^|[^0-9.])\.(\d)/g, '$10.$2');

/** The cell texts of a value that the token data does not have. */
const NO_VALUE: Record<string, RegExp> = {
  Value: /^(Skin|The skin gives it: .+)$/,
  Light: /^(Skin|Festival skin)$/,
  Dark: /^(Skin|Festival skin)$/,
  'Forced colors': /^(None|Not used: the drawing is hidden)$/,
};
const FIELD: Record<string, 'value' | 'light' | 'dark' | 'forcedColors'> = {
  Value: 'value',
  Light: 'light',
  Dark: 'dark',
  'Forced colors': 'forcedColors',
};

describe('the value tables of the chapters agree with the token data', () => {
  const seen = new Set<string>();
  const differences: string[] = [];
  for (const chapter of CHAPTERS) {
    for (const { headers, rows } of tablesOf(chapter)) {
      const columns = headers.flatMap((header, index) =>
        header in FIELD ? [[header, index]] : [],
      );
      for (const row of rows) {
        const name = plain(row[0] ?? '');
        if (!/^--[csf]-/.test(name)) continue;
        const token: Token | undefined = byName.get(name);
        if (!token) {
          differences.push(`${chapter}: ${name} is not in the token data.`);
          continue;
        }
        seen.add(name);
        for (const [header, index] of columns as [string, number][]) {
          const cell = row[index] ?? '';
          const expected = token[FIELD[header]!];
          const same =
            expected === undefined ? NO_VALUE[header]!.test(cell) : value(cell) === expected;
          if (!same) {
            differences.push(
              `${chapter}: ${name}, column "${header}": the chapter has ${cell}, and the data has ${expected ?? 'no value'}.`,
            );
          }
        }
      }
    }
  }

  test('each cell of a value column is equal to the data', () => {
    expect(differences).toEqual([]);
  });

  test('each token of the data is in a table of a chapter', () => {
    expect(data.tokens.map((token) => token.name).filter((name) => !seen.has(name))).toEqual([]);
  });

  test('the 2 breakpoints are equal to the data', () => {
    const layout = tablesOf('docs/design-standard/tokens.md').find((t) => t.heading === 'Layout')!;
    const found = layout.rows.flatMap((row) => {
      const name = /^Breakpoint `(\w+)`$/.exec(row[0]!);
      return name ? [{ name: name[1], value: row[1] }] : [];
    });
    expect(found).toEqual(
      data.breakpoints.map(({ name, value: width }) => ({ name, value: width })),
    );
  });
});

describe('the pair list of the chapter agrees with pairs.json', () => {
  test('each row', () => {
    const list = tablesOf(PAIRS).find((t) => t.heading === 'The list')!;
    expect(list.headers).toEqual([
      'No.',
      'Text or mark',
      'Surface',
      'Use',
      'Kind',
      'Least ratio',
      'Source',
    ]);
    expect(list.rows.map((row) => row.map(plain))).toEqual(
      pairs.map((pair) => [
        String(pair.no),
        pair.text,
        pair.surface,
        pair.use,
        pair.kind === 'text' ? 'Text' : 'Mark',
        `${LEAST_RATIO[pair.kind]}:1`,
        pair.source === 'mockup' ? 'Mockup' : 'Added',
      ]),
    );
  });
});

describe('the skin chapters agree with the inputs and the expected palettes', () => {
  const expected = expectedPalettes();

  test('the recipe inputs of the 5 skins', () => {
    const table = tablesOf(RECIPE).find((t) => t.headers[0] === 'Skin' && t.headers[1] === '`h1`')!;
    const inputs = table.rows.map((row) => row.slice(1, 5).map(Number));
    expect(table.rows.map((row) => row[0])).toEqual([
      'Telugu',
      'Hindi (sample)',
      'Tamil (sample)',
      'Japanese (sample)',
      'Spanish (sample)',
    ]);
    // allSkins() has the same order: te, hi, ta, ja, es.
    expect(inputs).toEqual(allSkins().map(([, { h1, h2, sL, sD }]) => [h1, h2, sL, sD]));
  });

  test('the Telugu palette table is equal to the expected palette', () => {
    const table = tablesOf(TELUGU).find(
      (t) => t.heading === 'Palette' && t.headers.join() === 'Token,Light,Dark',
    )!;
    for (const [index, theme] of THEMES.entries()) {
      const column = Object.fromEntries(
        table.rows.map((row) => [plain(row[0]!), plain(row[index + 1]!)]),
      );
      expect(column, theme).toEqual(expected.te![theme]);
    }
  });

  test('the palette table of the 4 samples is equal to the expected palettes', () => {
    const table = tablesOf(OUTLINES).find((t) => t.heading === 'Palettes')!;
    expect(table.headers.slice(1).map((header) => header.split(' ')[0])).toEqual([
      'Hindi',
      'Hindi',
      'Tamil',
      'Tamil',
      'Japanese',
      'Japanese',
      'Spanish',
      'Spanish',
    ]);
    for (const [skinIndex, id] of ['hi', 'ta', 'ja', 'es'].entries()) {
      for (const [themeIndex, theme] of THEMES.entries()) {
        const at = 1 + skinIndex * 2 + themeIndex;
        const column = Object.fromEntries(
          table.rows.map((row) => [plain(row[0]!), plain(row[at]!)]),
        );
        expect(column, `${id} ${theme}`).toEqual(expected[id]![theme]);
      }
    }
  });

  test('the script values and the tile columns of the Telugu chapter are equal to skin.json', () => {
    const script = tablesOf(TELUGU).find((t) => t.heading === 'Script type')!;
    const values = Object.fromEntries(script.rows.map((row) => [plain(row[0]!), value(row[1]!)]));
    const facts = tablesOf(TELUGU)[0]!;
    const columns = facts.rows.find((row) => row[0]!.includes('--s-layout-path-columns'))!;
    values['--s-layout-path-columns'] = columns[1]!;
    expect(values).toEqual(skin.values);
  });
});
