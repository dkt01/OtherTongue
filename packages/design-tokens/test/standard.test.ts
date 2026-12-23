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
import { allSkins, expectedPalettes, plain, repoFile, sources, tablesOf } from './helpers.ts';
import type { MarkdownTable } from './helpers.ts';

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
const CHANGING = 'docs/design-standard/changing-the-standard.md';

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

/** The column that has the use of a token. "Meaning" is its header in the script table of type.md. */
const USE_HEADERS = ['Use', 'Meaning'];
/** The column of type.md that has the value that the Telugu skin gives. */
const SKIN_HEADER = 'Telugu';
/** The text of a cell with no link: `[On-screen keys](a.md#b)` is `On-screen keys`. */
const noLinks = (cell: string): string => cell.replace(/\[([^\]]+)\]\([^)]+\)/g, '$1');
/**
 * A second row of a token, in a table for another subject, has its own text in the "Use" column.
 * The first row of the token has the use of the data. The key is `heading: token`.
 */
const OTHER_USE = new Set(['Script sizes: --s-script-size-min']);

interface Comparison {
  differences: string[];
  /** The tokens with one compared value cell or more. */
  valueSeen: Set<string>;
  /** The tokens with a compared use cell. */
  useSeen: Set<string>;
}

/** Compares each token row of the tables of one chapter with the token data and the skin. */
function compare(chapter: string, tables: MarkdownTable[], into: Comparison): void {
  const { differences, valueSeen, useSeen } = into;
  for (const { heading, headers, rows } of tables) {
    const columns = headers.flatMap((header, index): [string, number][] =>
      header in FIELD ? [[header, index]] : [],
    );
    const useAt = headers.findIndex((header) => USE_HEADERS.includes(header));
    const skinAt = headers.indexOf(SKIN_HEADER);
    for (const row of rows) {
      const name = plain(row[0] ?? '');
      if (!/^--[csf]-/.test(name)) continue;
      const token: Token | undefined = byName.get(name);
      if (!token) {
        differences.push(`${chapter}: ${name} is not in the token data.`);
        continue;
      }
      const differ = (header: string, cell: string, expected: string | undefined): void =>
        void differences.push(
          `${chapter}: ${name}, column "${header}": the chapter has ${cell}, and the data has ${expected ?? 'no value'}.`,
        );
      for (const [header, index] of columns) {
        const cell = row[index] ?? '';
        const expected = token[FIELD[header]!];
        const same =
          expected === undefined ? NO_VALUE[header]!.test(cell) : value(cell) === expected;
        if (!same) differ(header, cell, expected);
      }
      if (skinAt >= 0) {
        const cell = row[skinAt] ?? '';
        const expected = skin.values[name];
        if (expected === undefined || value(cell) !== expected) differ(SKIN_HEADER, cell, expected);
      }
      // A row with no value cell does not count: a token must have its value in a table.
      if (columns.length > 0 || skinAt >= 0) valueSeen.add(name);
      if (useAt >= 0 && !OTHER_USE.has(`${heading}: ${name}`)) {
        const cell = row[useAt] ?? '';
        if (noLinks(cell) !== token.use) differ(headers[useAt]!, cell, token.use);
        useSeen.add(name);
      }
    }
  }
}

describe('the value tables of the chapters agree with the token data', () => {
  const found: Comparison = { differences: [], valueSeen: new Set(), useSeen: new Set() };
  for (const chapter of CHAPTERS) compare(chapter, tablesOf(chapter), found);
  const names = data.tokens.map((token) => token.name);

  test('each cell of a value column and of a use column is equal to the data', () => {
    expect(found.differences).toEqual([]);
  });

  test('each token of the data has a value cell in a table of a chapter', () => {
    expect(names.filter((name) => !found.valueSeen.has(name))).toEqual([]);
  });

  test('each token of the data has its use in a table of a chapter', () => {
    expect(names.filter((name) => !found.useSeen.has(name))).toEqual([]);
  });

  test('the comparison finds a wrong value, a wrong skin value and a wrong use', () => {
    const table = (headers: string[], row: string[]): MarkdownTable[] => [
      { heading: 'A test', headers, rows: [row] },
    ];
    const run = (headers: string[], row: string[]): Comparison => {
      const result: Comparison = { differences: [], valueSeen: new Set(), useSeen: new Set() };
      compare('test.md', table(headers, row), result);
      return result;
    };
    const space = byName.get('--c-space-1')!;
    const good = run(['Token', 'Value', 'Use'], [`\`${space.name}\``, space.value!, space.use]);
    expect(good.differences).toEqual([]);
    expect([...good.valueSeen, ...good.useSeen]).toEqual([space.name, space.name]);

    expect(
      run(['Token', 'Value', 'Use'], [space.name, '99rem', space.use]).differences,
    ).toHaveLength(1);
    expect(
      run(['Token', 'Value', 'Use'], [space.name, space.value!, 'Another use']).differences,
    ).toEqual([expect.stringContaining('column "Use": the chapter has Another use')]);
    expect(
      run(
        ['Token', 'Meaning', 'Telugu'],
        ['--s-script-leading', 'Line height of script text', '1.2'],
      ).differences,
    ).toEqual([
      expect.stringContaining('column "Telugu": the chapter has 1.2, and the data has 1.8'),
    ]);
    // The skin gives no value for a core token.
    expect(run(['Token', 'Telugu'], [space.name, '1']).differences).toHaveLength(1);
    expect(run(['Token', 'Value'], ['--c-space-99', '1rem']).differences).toEqual([
      'test.md: --c-space-99 is not in the token data.',
    ]);
  });

  test('a row with no value column does not count as the value of a token', () => {
    const result: Comparison = { differences: [], valueSeen: new Set(), useSeen: new Set() };
    const rows = [['`--c-space-1`', 'A note']];
    compare('test.md', [{ heading: 'A test', headers: ['Token', 'Note'], rows }], result);
    expect(result).toEqual({ differences: [], valueSeen: new Set(), useSeen: new Set() });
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

describe('the version of the standard', () => {
  // The generated tables show the version of the index (reference.test.ts).
  test('the index, rule 1 of "Versions" and the change log give one version and one date', () => {
    const { version, date } = sources.standard;
    expect(repoFile(CHANGING)).toContain(`This is version ${version}.`);
    const log = tablesOf(CHANGING).find((t) => t.heading === 'Change log')!;
    expect(log.rows[0]!.slice(0, 2)).toEqual([String(version), date]);
    // The newest version is first, and no version is missing.
    expect(log.rows.map((row) => Number(row[0]))).toEqual(
      Array.from({ length: version }, (_, index) => version - index),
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
