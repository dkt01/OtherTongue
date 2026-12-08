/** Key, backspace and edit application (keyboard spec section 3.2, behaviour table). */

import { ceilOffset, floorOffset, offsetBefore } from './offsets.ts';
import type { Composer, Edit, EditState } from './types.ts';

/**
 * The selection of `s`, widened so that no end is inside a surrogate pair. A caret inside
 * a pair moves to the end of the pair and stays a caret.
 */
function selectionOf(s: EditState): { start: number; end: number } {
  const end = ceilOffset(s.text, s.end);
  return { start: s.start === s.end ? end : floorOffset(s.text, s.start), end };
}

function deletion(from: number, to: number): Edit {
  return { from, to, insert: '', caret: from, replaces: false };
}

/** The edit for one key, or null if the field must not change. */
export function applyKey(s: EditState, key: string, c: Composer): Edit | null {
  const { start, end } = selectionOf(s);
  const before = s.text.slice(0, start);
  const composition = c.compose(before, key);
  if (composition === null) return start < end ? deletion(start, end) : null;
  const from = offsetBefore(before, start, composition.deleteBefore);
  const { insert } = composition;
  return {
    from,
    to: end,
    insert,
    caret: from + insert.length,
    replaces: end > from && insert.length > 0,
  };
}

/**
 * Delete the selection, or else one code point before the caret. This is by code point on
 * purpose: it undoes one key press. Returns null at offset 0.
 */
export function applyBackspace(s: EditState): Edit | null {
  const { start, end } = selectionOf(s);
  if (start < end) return deletion(start, end);
  if (start === 0) return null;
  return deletion(offsetBefore(s.text, start, 1), start);
}

/** The state after `e`, with a caret at `e.caret`. */
export function applyEdit(s: EditState, e: Edit): EditState {
  const text = s.text.slice(0, e.from) + e.insert + s.text.slice(e.to);
  return { text, start: e.caret, end: e.caret };
}
