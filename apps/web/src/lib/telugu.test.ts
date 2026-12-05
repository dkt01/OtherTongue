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

  it('keeps a three-consonant conjunct together', () => {
    // క్ష్మ = క + ్ + ష + ్ + మ
    expect(graphemes('క్ష్మ')).toEqual(['క్ష్మ']);
  });

  it('keeps ZWNJ (explicit half form) with its consonant', () => {
    // క్‌ = క + ్ + ZWNJ: shown as క with a visible virama.
    expect(graphemes('క్‌')).toHaveLength(1);
  });

  it('returns an empty array for empty text', () => {
    expect(graphemes('')).toEqual([]);
  });
});
