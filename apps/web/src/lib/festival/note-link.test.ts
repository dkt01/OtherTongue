import { describe, expect, it } from 'vitest';
import { BACK_LABELS } from '../culture/view';
import * as dictionary from '../dictionary/view';
import { NOTE_FROM, notePath } from './note-link';

describe('the link to a culture note from a festival part', () => {
  it('has the address and the history mark of the dictionary', () => {
    expect(NOTE_FROM).toBe(dictionary.NOTE_FROM);
    for (const id of ['te-fest-sankranti', 'te-fest-new-year'])
      expect(notePath(id)).toBe(dictionary.notePath(id));
  });

  it('has a way back for each Home page that opens a note', () => {
    expect(BACK_LABELS.learn).toBe('Back to Learn');
    expect(BACK_LABELS.script).toBe('Back to Script');
  });
});
