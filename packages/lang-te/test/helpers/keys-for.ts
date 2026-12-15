/**
 * `keysFor(word)`: the key presses that type `word` on the Telugu keyboard (keyboard spec
 * section 12.2).
 *
 * The table below is hand-written. This file has no imports on purpose: it must not use the
 * composer or the layout data, so that the round-trip test does not test the code against
 * itself. `composition-properties.test.ts` checks that this file stays free of imports.
 */

/** Keys that type their own character: letters, marks, joiners and white space. */
const OWN_KEY = [
  // independent vowels (after a consonant the key adds the vowel sign instead)
  'అ',
  'ఆ',
  'ఇ',
  'ఈ',
  'ఉ',
  'ఊ',
  'ఋ',
  'ౠ',
  'ఎ',
  'ఏ',
  'ఐ',
  'ఒ',
  'ఓ',
  'ఔ',
  // consonants
  ...'కఖగఘఙచఛజఝఞటఠడఢణతథదధనపఫబభమయరలవశషసహళఱ',
  // anusvara, visarga, candrabindu, virama, ZWNJ, ZWJ, space, newline
  'ం',
  'ః',
  'ఁ',
  '్',
  '\u200c',
  '\u200d',
  ' ',
  '\n',
] as const;

/** A vowel sign has no key of its own: the key of its independent vowel adds it. */
const SIGN_KEY: Readonly<Record<string, string>> = {
  'ా': 'ఆ',
  'ి': 'ఇ',
  'ీ': 'ఈ',
  'ు': 'ఉ',
  'ూ': 'ఊ',
  'ృ': 'ఋ',
  'ౄ': 'ౠ',
  'ె': 'ఎ',
  'ే': 'ఏ',
  'ై': 'ఐ',
  'ొ': 'ఒ',
  'ో': 'ఓ',
  'ౌ': 'ఔ',
};

const KEY_OF: ReadonlyMap<string, string> = new Map([
  ...OWN_KEY.map((c): [string, string] => [c, c]),
  ...Object.entries(SIGN_KEY),
]);

/** The key presses for `word`, or null if a code point of `word` has no key. */
export function keysFor(word: string): string[] | null {
  const keys: string[] = [];
  for (const ch of word.normalize('NFC')) {
    const key = KEY_OF.get(ch);
    if (key === undefined) return null;
    keys.push(key);
  }
  return keys;
}

/** The code points of `word` that have no key (for the skipped-word report). */
export function missingKeys(word: string): string[] {
  return [...word.normalize('NFC')].filter((ch) => !KEY_OF.has(ch));
}
