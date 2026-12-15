/**
 * The Telugu composer (keyboard spec section 3.4). A TypeScript port of
 * `design/keyboard/compose.mjs`. Context comes only from `before`, the text before the caret.
 * The output is NFC by construction: the rules only add or remove whole code points.
 */

import type { Composer, Composition } from '../engine/index.ts';

export const VIRAMA = '్';
export const ZWJ = '‍';
export const ZWNJ = '‌';
export const ANUSVARA = 'ం';
export const VISARGA = 'ః';
export const CANDRABINDU = 'ఁ';

/** Independent vowel -> vowel sign. 'అ' has no sign: the consonant already holds it. */
export const VOWEL_SIGN: Readonly<Record<string, string>> = {
  అ: '',
  ఆ: 'ా',
  ఇ: 'ి',
  ఈ: 'ీ',
  ఉ: 'ు',
  ఊ: 'ూ',
  ఋ: 'ృ',
  ౠ: 'ౄ',
  ఌ: 'ౢ',
  ౡ: 'ౣ',
  ఎ: 'ె',
  ఏ: 'ే',
  ఐ: 'ై',
  ఒ: 'ొ',
  ఓ: 'ో',
  ఔ: 'ౌ',
};

export type KeyClass = 'consonant' | 'vowel' | 'sign' | 'modifier' | 'virama' | 'joiner' | 'other';

const isConsonant = (c: string): boolean =>
  (c >= 'క' && c <= 'హ') || c === 'ౘ' || c === 'ౙ' || c === 'ౚ';
const isIndependentVowel = (c: string): boolean => c in VOWEL_SIGN;
const isVowelSign = (c: string): boolean => (c >= 'ా' && c <= 'ౌ') || c === 'ౢ' || c === 'ౣ';
const isModifier = (c: string): boolean => c === ANUSVARA || c === VISARGA || c === CANDRABINDU;

/** Last code point of `text`, or '' (never half of a surrogate pair). */
function lastOf(text: string, back = 0): string {
  // Read only the tail: 2 code units per wanted code point is enough, even for surrogate pairs.
  const cps = [...text.slice(-2 * (back + 1))];
  return cps[cps.length - 1 - back] ?? '';
}

export function classify(ch: string): KeyClass {
  if (isConsonant(ch)) return 'consonant';
  if (isIndependentVowel(ch)) return 'vowel';
  if (isVowelSign(ch)) return 'sign';
  if (isModifier(ch)) return 'modifier';
  if (ch === VIRAMA) return 'virama';
  if (ch === ZWJ || ch === ZWNJ) return 'joiner';
  return 'other';
}

const add = (insert: string): Composition => ({ deleteBefore: 0, insert });

function compose(before: string, key: string): Composition | null {
  const last = lastOf(before);
  switch (classify(key)) {
    case 'consonant':
      return add(key);
    case 'vowel': {
      const sign = VOWEL_SIGN[key] ?? '';
      // After a consonant: add the sign. The inherent 'అ' adds nothing.
      if (isConsonant(last)) return add(sign);
      // After consonant + virama: the sign replaces the virama.
      if (last === VIRAMA && isConsonant(lastOf(before, 1))) {
        return { deleteBefore: 1, insert: sign };
      }
      // Anywhere else (start, space, after a vowel, a sign or a modifier): the independent vowel.
      return add(key);
    }
    case 'virama':
      return isConsonant(last) ? add(key) : null;
    case 'modifier':
      return isConsonant(last) || isVowelSign(last) || isIndependentVowel(last) ? add(key) : null;
    case 'joiner':
      return last === VIRAMA ? add(key) : null;
    default:
      // A vowel sign typed directly, space, digit, punctuation, newline.
      // Backspace ("\b") is not composed: the controller calls applyBackspace.
      return key === '\b' || key === '' ? null : add(key);
  }
}

/** Name of the context that selects the optional sign row (keyboard spec section 3.3). */
function context(before: string): string {
  const last = lastOf(before);
  if (isConsonant(last)) return 'after-consonant';
  if (last === VIRAMA) return 'after-virama';
  return 'default';
}

/**
 * `accepts()` applies to keys with the roles letter, sign, mark, joiner, space and enter. It is
 * not asked for backspace or hide keys. The glyph of the space, ZWNJ and ZWJ keys is Latin text;
 * KB-6 takes the visible labels from its message catalog.
 */
export const teluguComposer: Composer = {
  compose,
  accepts: (before, key) => compose(before, key) !== null,
  context,
};
