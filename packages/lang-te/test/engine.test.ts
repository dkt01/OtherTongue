import { describe, expect, it } from 'vitest';
import { applyBackspace, applyEdit, applyKey } from '../src/engine/index.ts';
import type { Composer, Composition, Edit, EditState } from '../src/engine/index.ts';
import { ceilOffset, floorOffset, offsetBefore } from '../src/engine/offsets.ts';

/** One surrogate pair: U+1F600, two UTF-16 code units. */
const PAIR = '\u{1f600}';

/**
 * A made-up composer, so the engine is tested with no language rules.
 * "!" is ignored. "R" replaces one code point, "D" two. "X" deletes one and adds nothing.
 */
const fake: Composer = {
  compose(_before: string, key: string): Composition | null {
    if (key === '!') return null;
    if (key === 'R') return { deleteBefore: 1, insert: 'R' };
    if (key === 'D') return { deleteBefore: 2, insert: 'D' };
    if (key === 'X') return { deleteBefore: 1, insert: '' };
    return { deleteBefore: 0, insert: key };
  },
  accepts: (_before, key) => key !== '!',
  context: () => '',
};

/** "ab|cd" is a caret, "a[bc]d" is a selection. */
function state(marked: string): EditState {
  const caret = marked.indexOf('|');
  if (caret >= 0) return { text: marked.replace('|', ''), start: caret, end: caret };
  const start = marked.indexOf('[');
  const end = marked.indexOf(']') - 1;
  return { text: marked.replace('[', '').replace(']', ''), start, end };
}

function show(s: EditState): string {
  const { text, start, end } = s;
  if (start === end) return `${text.slice(0, start)}|${text.slice(start)}`;
  return `${text.slice(0, start)}[${text.slice(start, end)}]${text.slice(end)}`;
}

/** The field after the edit. A null edit leaves it as it is. */
function after(s: EditState, e: Edit | null): string {
  return show(e === null ? s : applyEdit(s, e));
}

const key = (marked: string, k: string) => applyKey(state(marked), k, fake);
const typed = (marked: string, k: string) => after(state(marked), key(marked, k));
const erased = (marked: string) => after(state(marked), applyBackspace(state(marked)));

describe('applyKey', () => {
  it.each([
    ['|', 'x', 'x|'],
    ['ab|', 'x', 'abx|'],
    ['|ab', 'x', 'x|ab'],
    ['ab|cd', 'x', 'abx|cd'],
    ['ab|cd', 'R', 'aR|cd'],
    ['abc|d', 'D', 'aD|d'],
    ['a[bc]d', 'x', 'ax|d'],
    ['[abcd]', 'x', 'x|'],
    ['ab[cd]e', 'R', 'aR|e'],
    ['a[bc]d', '!', 'a|d'],
    ['ab|cd', '!', 'ab|cd'],
  ])('%s + %s gives %s', (marked, k, expected) => {
    expect(typed(marked, k)).toBe(expected);
  });

  it('gives the composer only the text before the selection start', () => {
    const seen: string[] = [];
    const spy: Composer = {
      ...fake,
      compose(before, k) {
        seen.push(before);
        return fake.compose(before, k);
      },
    };
    applyKey(state('ab|cd'), 'x', spy);
    applyKey(state('a[bc]d'), 'x', spy);
    expect(seen).toEqual(['ab', 'a']);
  });

  it('returns null for an ignored key with no selection', () => {
    expect(key('ab|cd', '!')).toBeNull();
    expect(key('|', '!')).toBeNull();
  });

  it('only deletes the selection for an ignored key', () => {
    expect(key('a[bc]d', '!')).toEqual({ from: 1, to: 3, insert: '', caret: 1, replaces: false });
  });

  it('returns one edit for a selection and deleteBefore together', () => {
    expect(key('ab[cd]e', 'R')).toEqual({ from: 1, to: 4, insert: 'R', caret: 2, replaces: true });
  });

  it.each([
    ['plain insert', 'ab|', 'x', false],
    ['selection and insert', 'a[b]', 'x', true],
    ['deleteBefore and insert', 'ab|', 'R', true],
    ['deleteBefore with no insert', 'ab|', 'X', false],
    ['selection and an ignored key', 'a[b]', '!', false],
    ['deleteBefore with nothing to delete', '|', 'R', false],
  ])('sets replaces for %s', (_name, marked, k, replaces) => {
    expect(key(marked, k)?.replaces).toBe(replaces);
  });

  it('stops deleteBefore at offset 0', () => {
    expect(typed('a|b', 'D')).toBe('D|b');
    expect(typed('|ab', 'R')).toBe('R|ab');
  });
});

describe('applyBackspace', () => {
  it.each([
    ['ab|', 'a|'],
    ['ab|cd', 'a|cd'],
    ['a|', '|'],
    ['a[bc]d', 'a|d'],
    ['[ab]cd', '|cd'],
    ['కి|', 'క|'],
  ])('%s gives %s', (marked, expected) => {
    expect(erased(marked)).toBe(expected);
  });

  it('returns null at offset 0', () => {
    expect(applyBackspace(state('|'))).toBeNull();
    expect(applyBackspace(state('|ab'))).toBeNull();
  });

  it('returns a deletion that does not replace', () => {
    expect(applyBackspace(state('ab|'))).toEqual({
      from: 1,
      to: 2,
      insert: '',
      caret: 1,
      replaces: false,
    });
  });
});

describe('applyEdit', () => {
  it('splices the text, puts the caret at edit.caret and keeps the input state', () => {
    const before = state('a[bc]d');
    const next = applyEdit(before, { from: 1, to: 3, insert: 'xyz', caret: 4, replaces: true });
    expect(next).toEqual({ text: 'axyzd', start: 4, end: 4 });
    expect(before).toEqual({ text: 'abcd', start: 1, end: 3 });
  });
});

describe('surrogate pairs', () => {
  it('backspace removes the whole pair', () => {
    expect(erased(`a${PAIR}|b`)).toBe('a|b');
  });

  it('deleteBefore counts a pair as one code point', () => {
    expect(typed(`a${PAIR}|`, 'R')).toBe('aR|');
    expect(typed(`a${PAIR}${PAIR}|`, 'D')).toBe('aD|');
  });

  it('puts the caret after an inserted pair', () => {
    expect(typed('a|b', PAIR)).toBe(`a${PAIR}|b`);
  });

  // The DOM allows an offset between the two code units.
  const text = `a${PAIR}b`;
  const insidePair: EditState = { text, start: 2, end: 2 };

  it('treats a caret inside a pair as a caret after the pair', () => {
    expect(after(insidePair, applyBackspace(insidePair))).toBe('a|b');
    expect(after(insidePair, applyKey(insidePair, 'x', fake))).toBe(`a${PAIR}x|b`);
    expect(applyKey(insidePair, '!', fake)).toBeNull();
  });

  it.each([
    ['starts', { text, start: 2, end: 4 }, 'a|'],
    ['ends', { text, start: 0, end: 2 }, '|b'],
  ])('widens a selection that %s inside a pair', (_name, s, expected) => {
    expect(after(s, applyBackspace(s))).toBe(expected);
    expect(after(s, applyKey(s, '!', fake))).toBe(expected);
  });
});

describe('offset helpers', () => {
  const text = `a${PAIR}b`;

  it('moves an offset out of a pair', () => {
    expect([0, 1, 2, 3, 4].map((i) => floorOffset(text, i))).toEqual([0, 1, 1, 3, 4]);
    expect([0, 1, 2, 3, 4].map((i) => ceilOffset(text, i))).toEqual([0, 1, 3, 3, 4]);
  });

  it('counts code points back from an offset', () => {
    expect([0, 1, 2, 3, 9].map((n) => offsetBefore(text, 4, n))).toEqual([4, 3, 1, 0, 0]);
  });

  it('treats a lone surrogate as one code point', () => {
    expect(offsetBefore('a\ud83d', 2, 1)).toBe(1);
    expect(offsetBefore('a\ude00', 2, 1)).toBe(1);
    expect(floorOffset('\ude00\ud83d', 1)).toBe(1);
  });
});
