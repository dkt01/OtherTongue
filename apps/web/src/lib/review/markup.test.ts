import { describe, expect, it } from 'vitest';
import { runs } from './markup';

const short = (text: string) =>
  runs(text).map((r) => [r.text, [r.bold && 'b', r.italic && 'i', r.te && 'te'].filter(Boolean)]);

describe('the text of a set', () => {
  it('makes bold and italic runs, and no markup from other text', () => {
    expect(short('**How to answer:** type *thathayya* <b>x</b>')).toEqual([
      ['How to answer:', ['b']],
      [' type ', []],
      ['thathayya', ['i']],
      [' <b>x</b>', []],
    ]);
  });

  it('marks each run of Telugu script, with its joiners', () => {
    expect(short('Is మళ్ళీ కలుద్దాం right, or క్\u200cష?')).toEqual([
      ['Is ', []],
      ['మళ్ళీ కలుద్దాం', ['te']],
      [' right, or ', []],
      ['క్\u200cష', ['te']],
      ['?', []],
    ]);
  });

  it('keeps the stars of a text of the reviewer', () => {
    expect(runs('**a** అమ్మ', true).map((run) => [run.text, run.bold, run.te])).toEqual([
      ['**a** ', false, false],
      ['అమ్మ', false, true],
    ]);
  });

  it('marks Telugu inside bold text, and keeps a lone star', () => {
    expect(short('**అమ్మ** 2 * 3')).toEqual([
      ['అమ్మ', ['b', 'te']],
      [' 2 * 3', []],
    ]);
  });
});
