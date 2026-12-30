// The last line of the "Today" card (docs/design-standard/words.md, "Texts of the day counts and
// the daily goal").
import { describe, expect, it } from 'vitest';
import { lastFacts } from './card-text';

describe('the last line of the "Today" card', () => {
  it('has the items in review, then the lessons done', () => {
    expect(lastFacts(44, 21, 127)).toEqual(['44 items in review', '21 of 127 lessons done']);
  });

  it('has the singular for 1 item, and the lessons keep the plural of their total', () => {
    expect(lastFacts(1, 1, 127)).toEqual(['1 item in review', '1 of 127 lessons done']);
    expect(lastFacts(1, 1, 1)).toEqual(['1 item in review', '1 of 1 lesson done']);
  });

  it('has no fact for a count of 0: the card shows no zero', () => {
    expect(lastFacts(0, 21, 127)).toEqual(['21 of 127 lessons done']);
    expect(lastFacts(44, 0, 127)).toEqual(['44 items in review']);
    expect(lastFacts(0, 0, 127)).toEqual([]);
  });
});
