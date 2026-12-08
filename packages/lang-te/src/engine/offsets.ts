/**
 * The one place that converts between code points and UTF-16 offsets (spec section 3.2).
 * The engine never splits a string inside a surrogate pair.
 */

/** True if `offset` is between the two code units of a surrogate pair. */
function splitsPair(text: string, offset: number): boolean {
  // codePointAt gives a value above U+FFFF only at the first unit of a complete pair.
  return offset > 0 && (text.codePointAt(offset - 1) ?? 0) > 0xffff;
}

/** `offset`, moved back to the start of its surrogate pair if it is inside one. */
export function floorOffset(text: string, offset: number): number {
  return splitsPair(text, offset) ? offset - 1 : offset;
}

/** `offset`, moved on to the end of its surrogate pair if it is inside one. */
export function ceilOffset(text: string, offset: number): number {
  return splitsPair(text, offset) ? offset + 1 : offset;
}

/**
 * The offset that is `count` code points before `offset`, or 0 if the text starts sooner.
 * `offset` must be on a code point boundary.
 */
export function offsetBefore(text: string, offset: number, count: number): number {
  let at = offset;
  for (let i = 0; i < count && at > 0; i += 1) at = floorOffset(text, at - 1);
  return at;
}
