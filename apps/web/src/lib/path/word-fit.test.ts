import { describe, expect, it } from 'vitest';
import { longestWordClusters, shrunkSize } from './word-fit';

describe('longestWordClusters', () => {
  it('counts a conjunct and a vowel sign as one cluster', () => {
    // అ + మ్మ
    expect(longestWordClusters('అమ్మ')).toBe(2);
    // న + మ + స్కా + రం
    expect(longestWordClusters('నమస్కారం')).toBe(4);
  });

  it('takes the longest word of a phrase, because a line breaks between words', () => {
    // మీరు (2), ఎలా (2), ఉన్నారు (3)
    expect(longestWordClusters('మీరు ఎలా ఉన్నారు')).toBe(3);
  });

  it('is 1 or more, so that the style sheet never divides by 0', () => {
    expect(longestWordClusters('')).toBe(1);
    expect(longestWordClusters('  ')).toBe(1);
  });
});

describe('shrunkSize', () => {
  it('does nothing for a word that fits', () => {
    expect(shrunkSize({ size: 30, box: 128, wide: 128 })).toBeUndefined();
    expect(shrunkSize({ size: 30, box: 128, wide: 90 })).toBeUndefined();
  });

  it('makes a word that is too wide small enough for its box', () => {
    expect(shrunkSize({ size: 22, box: 128, wide: 176 })).toBe(16);
  });

  it('goes below the smallest size of script text: the word of a link cannot scroll', () => {
    // 22 px is --s-script-size-min at 100% text.
    expect(shrunkSize({ size: 22, box: 100, wide: 400 })).toBe(5.5);
  });

  it('rounds the size down, so that the word is never wider than the box', () => {
    const size = shrunkSize({ size: 44, box: 264, wide: 437 })!;
    expect((437 * size) / 44).toBeLessThanOrEqual(264);
    expect(size).toBe(26.5);
  });

  it('gives the same size at 100% and at 200% text for the same box', () => {
    // The word is twice as wide at twice the size. The box does not change with the text.
    expect(shrunkSize({ size: 44, box: 128, wide: 352 })).toBe(
      shrunkSize({ size: 22, box: 128, wide: 176 }),
    );
  });

  it('does nothing before the page has a layout', () => {
    expect(shrunkSize({ size: 22, box: 0, wide: 0 })).toBeUndefined();
    expect(shrunkSize({ size: NaN, box: 100, wide: 200 })).toBeUndefined();
  });
});
