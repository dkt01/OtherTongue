/**
 * Splits a text before its last word: the words before it with their space, then the last word.
 * A part that must stay in the line of the last word goes in one `nowrap` span with that word.
 */
export function splitLastWord(text: string): [start: string, last: string] {
  const at = text.lastIndexOf(' ') + 1;
  return [text.slice(0, at), text.slice(at)];
}
