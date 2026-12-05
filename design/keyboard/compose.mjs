// Spike iq3.9: pure Telugu text composition. No dependencies. Throwaway code.
// All functions take the current text and return the new text. The cursor is always at the end.

export const VIRAMA = '్';
export const ZWJ = '‍';
export const ZWNJ = '‌';
export const ANUSVARA = 'ం';
export const VISARGA = 'ః';
export const CANDRABINDU = 'ఁ';

// Independent vowel -> vowel sign. 'అ' has no sign: the consonant already holds it.
export const VOWEL_SIGN = {
  'అ': '', 'ఆ': 'ా', 'ఇ': 'ి', 'ఈ': 'ీ', 'ఉ': 'ు', 'ఊ': 'ూ',
  'ఋ': 'ృ', 'ౠ': 'ౄ', 'ఌ': 'ౢ', 'ౡ': 'ౣ',
  'ఎ': 'ె', 'ఏ': 'ే', 'ఐ': 'ై', 'ఒ': 'ొ', 'ఓ': 'ో', 'ఔ': 'ౌ',
};

const isConsonant = (c) => c >= 'క' && c <= 'హ' || c === 'ౘ' || c === 'ౙ' || c === 'ౚ';
const isIndependentVowel = (c) => c in VOWEL_SIGN || c === 'ౠ';
const isVowelSign = (c) => (c >= 'ా' && c <= 'ౌ') || c === 'ౢ' || c === 'ౣ';
const isModifier = (c) => c === ANUSVARA || c === VISARGA || c === CANDRABINDU;

const last = (t) => (t.length ? t[t.length - 1] : '');

export function classify(ch) {
  if (isConsonant(ch)) return 'consonant';
  if (isIndependentVowel(ch)) return 'vowel';
  if (isVowelSign(ch)) return 'sign';
  if (isModifier(ch)) return 'modifier';
  if (ch === VIRAMA) return 'virama';
  if (ch === ZWJ || ch === ZWNJ) return 'joiner';
  return 'other';
}

export function insertConsonant(text, c) {
  return text + c;
}

// After a consonant: add the vowel sign. After a virama: the vowel replaces the virama.
// Anywhere else (start, space, after a vowel or sign or modifier): add the independent vowel.
export function insertVowel(text, v) {
  const l = last(text);
  const sign = VOWEL_SIGN[v];
  if (sign !== undefined && isConsonant(l)) return text + sign;
  if (sign !== undefined && l === VIRAMA && isConsonant(text[text.length - 2] ?? '')) {
    return text.slice(0, -1) + sign;
  }
  return text + v;
}

// Virama only follows a consonant. Elsewhere it does nothing.
export function insertVirama(text) {
  return isConsonant(last(text)) ? text + VIRAMA : text;
}

// Anusvara, visarga and candrabindu follow a consonant, a vowel sign or an independent vowel.
export function insertModifier(text, m) {
  const l = last(text);
  return isConsonant(l) || isVowelSign(l) || isIndependentVowel(l) ? text + m : text;
}

// ZWNJ and ZWJ only make sense after a virama. Elsewhere they do nothing.
export function insertJoiner(text, j) {
  return last(text) === VIRAMA ? text + j : text;
}

// One key press. `key` is one character from the keyboard.
export function press(text, key) {
  switch (classify(key)) {
    case 'consonant': return insertConsonant(text, key);
    case 'vowel': return insertVowel(text, key);
    case 'virama': return insertVirama(text);
    case 'modifier': return insertModifier(text, key);
    case 'joiner': return insertJoiner(text, key);
    default: return text + key;
  }
}

export const pressAll = (text, keys) => [...keys].reduce(press, text);

// Grapheme clusters (Intl.Segmenter).
export function clusters(text, locale = 'te') {
  return [...new Intl.Segmenter(locale, { granularity: 'grapheme' }).segment(text)].map((s) => s.segment);
}

// DECISION: backspace removes one code point. It undoes the last key press.
// Removing the vowel sign leaves the consonant. Removing the virama leaves the consonant.
// A whole-cluster delete would remove a full conjunct plus sign with one press.
export function backspace(text) {
  const cps = [...text];
  cps.pop();
  return cps.join('');
}

// Alternative, kept for comparison: remove the last grapheme cluster.
export function backspaceCluster(text, locale = 'te') {
  const cl = clusters(text, locale);
  cl.pop();
  return cl.join('');
}
