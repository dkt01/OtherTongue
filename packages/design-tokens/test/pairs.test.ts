// The pair check of ADR-0021, section 5: each pair of pairs.json, for the Telugu skin and the 4
// sample skins, in the 2 themes. It computes each ratio from the hex values and does not round.
import { describe, expect, test } from 'vitest';

import { themeColors } from '../src/data.ts';
import { LEAST_RATIO, pairProblems, pairResults } from '../src/pairs.ts';
import type { Pair } from '../src/pairs.ts';
import { recipe, THEMES } from '../src/recipe.ts';
import { allSkins, sources } from './helpers.ts';

describe('each pair of the list has its least ratio', () => {
  test('the list has the 47 pairs of version 1 of the standard, or more', () => {
    expect(sources.pairs.length).toBeGreaterThanOrEqual(47);
    expect(LEAST_RATIO).toEqual({ text: 4.5, mark: 3 });
  });

  for (const [id, inputs] of allSkins()) {
    for (const theme of THEMES) {
      test(`${id}, ${theme}`, () => {
        const colors = themeColors(sources.data, recipe(inputs)[theme], theme);
        expect(pairProblems(sources.pairs, colors)).toEqual([]);
        const results = pairResults(sources.pairs, colors);
        expect(results).toHaveLength(sources.pairs.length);
        for (const result of results) expect(result.ratio >= result.least).toBe(true);
      });
    }
  }
});

// Test colors, not a palette that ships (ADR-0021, section 5, item 6).
describe('the pair check fails for a pair below its least ratio', () => {
  const pair = (kind: Pair['kind']): Pair => ({
    no: 1,
    text: '--s-color-text',
    surface: '--s-color-bg',
    kind,
    source: 'added',
    use: 'A test pair',
  });

  test('a text pair below 4.5:1 fails, also when the rounded ratio is 4.5', () => {
    const colors = { '--s-color-text': '#777777', '--s-color-bg': '#FFFFFF' };
    const [result] = pairResults([pair('text')], colors);
    expect(result!.ratio).toBeLessThan(4.5);
    expect(result!.ratio.toFixed(1)).toBe('4.5');
    expect(result!.pass).toBe(false);
    expect(pairProblems([pair('text')], colors)).toEqual([
      'Pair 1 (A test pair): --s-color-text (#777777) on --s-color-bg (#FFFFFF) has 4.478:1. The least ratio of a text is 4.5:1.',
    ]);
  });

  test('a mark pair below 3:1 fails, also when the rounded ratio is 3.0', () => {
    const colors = { '--s-color-text': '#959595', '--s-color-bg': '#FFFFFF' };
    const [result] = pairResults([pair('mark')], colors);
    expect(result!.ratio).toBeLessThan(3);
    expect(result!.ratio.toFixed(1)).toBe('3.0');
    expect(result!.pass).toBe(false);
    expect(pairProblems([pair('mark')], colors)).toEqual([
      expect.stringMatching(/^Pair 1 .* has 2\.9\d\d:1\. The least ratio of a mark is 3:1\.$/),
    ]);
  });

  test('the kind decides the least ratio: 3.5:1 passes for a mark and fails for a text', () => {
    const colors = { '--s-color-text': '#888888', '--s-color-bg': '#FFFFFF' };
    expect(pairProblems([pair('mark')], colors)).toEqual([]);
    expect(pairProblems([pair('text')], colors)).toHaveLength(1);
  });

  test('a pair at its least ratio or more passes', () => {
    const colors = { '--s-color-text': '#767676', '--s-color-bg': '#FFFFFF' };
    expect(pairProblems([pair('text')], colors)).toEqual([]);
  });

  test('a token with no value, or with an alpha value, is an error and not a pass', () => {
    expect(() => pairResults([pair('text')], { '--s-color-text': '#000000' })).toThrow(
      /Pair 1: --s-color-bg has no value/,
    );
    expect(() =>
      pairResults([pair('text')], { '--s-color-text': '#000000', '--s-color-bg': '#FFFFFF80' }),
    ).toThrow(/alpha value/);
  });

  test('the check finds a low pair in a full palette', () => {
    const [, inputs] = allSkins()[0]!;
    const colors = themeColors(sources.data, recipe(inputs).light, 'light');
    // A muted text that is too light for the page.
    const low = { ...colors, '--s-color-text-muted': '#9A8088' };
    const failed = pairResults(sources.pairs, low).filter((result) => !result.pass);
    expect(failed.map((result) => result.pair.no)).toEqual([4, 5, 6, 7, 14, 16]);
  });
});
