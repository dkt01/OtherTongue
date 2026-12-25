import { describe, expect, it, vi } from 'vitest';
import * as lang from '@othertongue/lang-te/text';
import { buildIndex, type Lexeme } from './search';
import { buildIndexInSlices } from './slices';

const rows: Lexeme[] = Array.from({ length: 45 }, (_, i) => ({
  id: `word-${i}`,
  script: 'తమ్ముడు',
  romanization_casual: ['tammudu'],
  romanization_iso15919: 'tammuḍu',
  gloss_en: [`brother ${i % 3}`],
  part_of_speech: 'noun',
}));

/** Each look at the clock is this much later than the last one. */
const clock = (step: number) => {
  let at = 0;
  return () => (at += step);
};

describe('buildIndexInSlices', () => {
  it('gives the same index as buildIndex, and pauses when a slice is over', async () => {
    const pause = vi.fn(() => Promise.resolve());
    expect(await buildIndexInSlices(rows, lang, clock(100), pause)).toEqual(buildIndex(rows, lang));
    // One before the work. Then one for each yield: 4 in the entries, 5 in each of the 2 walks
    // and 1 before the sort.
    expect(pause).toHaveBeenCalledTimes(16);
  });

  it('pauses one time, before the work, when the build is fast', async () => {
    const pause = vi.fn(() => Promise.resolve());
    await buildIndexInSlices(rows, lang, clock(0), pause);
    expect(pause).toHaveBeenCalledTimes(1);
  });

  it('works with its own clock and pause', async () => {
    expect(await buildIndexInSlices(rows, lang)).toEqual(buildIndex(rows, lang));
  });
});
