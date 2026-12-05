import { describe, expect, it } from 'vitest';
import { graphemes } from './telugu';

describe('graphemes', () => {
  it('keeps a conjunct together', () => {
    // అ + మ్మ: 4 code points, 2 grapheme clusters.
    expect(graphemes('అమ్మ')).toEqual(['అ', 'మ్మ']);
  });

  it('keeps a consonant with its vowel sign', () => {
    expect(graphemes('ము')).toEqual(['ము']);
  });

  it('returns an empty array for empty text', () => {
    expect(graphemes('')).toEqual([]);
  });
});
