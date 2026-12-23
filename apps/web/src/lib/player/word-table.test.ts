// When the table of words of the lesson end counts as a table with long words.
import { describe, expect, it } from 'vitest';

import { hasLongWords, longestWord, SHORT_WORD_CLUSTERS } from './word-table';

describe('longestWord', () => {
  it('counts clusters, not code units', () => {
    // అమ్మ has 4 code points and 2 clusters.
    expect('అమ్మ'.length).toBe(4);
    expect(longestWord(['అమ్మ'])).toBe(2);
    // న, మ, స్కా, రం
    expect(longestWord(['నమస్కారం'])).toBe(4);
  });

  it('counts each word of a phrase alone, because a phrase breaks at its spaces', () => {
    expect(longestWord(['మీ పేరు ఏమిటి?'])).toBe(4);
  });

  it('gives the longest of all the rows, and 0 for no row', () => {
    expect(longestWord(['అమ్మ', 'నమస్కారం', 'అ'])).toBe(4);
    expect(longestWord([])).toBe(0);
  });
});

describe('hasLongWords', () => {
  it('is false up to the limit and true above it', () => {
    expect(SHORT_WORD_CLUSTERS).toBe(3);
    expect(hasLongWords(['అమ్మ', 'అక్క', 'అన్న'])).toBe(false);
    // తె, లు, గు
    expect(hasLongWords(['తెలుగు'])).toBe(false);
    expect(hasLongWords(['అమ్మ', 'నమస్కారం'])).toBe(true);
  });

  it('is false for a phrase of short words', () => {
    expect(hasLongWords(['మీ పేరు'])).toBe(false);
  });

  it('is false for no words', () => {
    expect(hasLongWords([])).toBe(false);
  });
});
