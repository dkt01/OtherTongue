/**
 * Minimal Telugu and Latin text helpers for the content checks.
 *
 * ADR-0008 section 14 says these checks come from `@othertongue/lang-te/text`. That package
 * does not exist yet (bead OtherTongue-uei.* builds it). This module is the stand-in. It holds
 * only what the validator needs. When the package exists, replace this file with imports from
 * it, and keep the tests in `test/text.test.ts`, so the two cannot disagree.
 */

/** Characters that are an error anywhere in Telugu text (ADR-0008 section 12, rule 2). */
export const FORBIDDEN_INVISIBLE: Readonly<Record<string, string>> = {
  '\u200b': 'U+200B (zero width space)',
  '\ufeff': 'U+FEFF (byte order mark)',
  '\u200e': 'U+200E (left-to-right mark)',
  '\u200f': 'U+200F (right-to-left mark)',
  '\u00ad': 'U+00AD (soft hyphen)',
};

export const ZWNJ = '\u200c';
export const ZWJ = '\u200d';

export function isNfc(s: string): boolean {
  return s === s.normalize('NFC');
}

export function isTeluguChar(ch: string): boolean {
  const cp = ch.codePointAt(0) ?? 0;
  return cp >= 0x0c00 && cp <= 0x0c7f;
}

/** True when the string has a character of the Telugu block. */
export function hasTelugu(s: string): boolean {
  for (const ch of s) if (isTeluguChar(ch)) return true;
  return false;
}

/** The forbidden invisible characters found in `s`, each named once, in order of first use. */
export function findForbidden(s: string): string[] {
  const out: string[] = [];
  for (const ch of s) {
    const name = FORBIDDEN_INVISIBLE[ch];
    if (name !== undefined && !out.includes(name)) out.push(name);
  }
  return out;
}

export function hasJoiner(s: string): boolean {
  return s.includes(ZWNJ) || s.includes(ZWJ);
}

/** A space at the start or end, or a run of two or more spaces (section 12, rule 4). */
export function hasBadSpacing(s: string): boolean {
  return s !== s.trim() || / {2,}/.test(s) || /^ | $/.test(s);
}

export type ScriptKind = 'word' | 'sentence' | 'tts';

const SENTENCE_PUNCTUATION = '.,?!';

/**
 * Characters of `s` that the field may not have (section 12, rule 5). `word` is a lexeme or
 * form `script`, `sentence` an example `script` or a `phrase` lexeme, `tts` a `tts_text`.
 * The joiners ZWNJ and ZWJ and the forbidden invisible characters are judged elsewhere.
 */
export function disallowedScriptChars(s: string, kind: ScriptKind): string[] {
  const extra = kind === 'word' ? '' : kind === 'sentence' ? SENTENCE_PUNCTUATION : '.,?!-';
  const bad: string[] = [];
  for (const ch of s) {
    if (isTeluguChar(ch) || ch === ' ' || ch === ZWNJ || ch === ZWJ) continue;
    if (extra.includes(ch) || ch in FORBIDDEN_INVISIBLE) continue;
    if (!bad.includes(ch)) bad.push(ch);
  }
  return bad;
}

/** The Telugu letters of `s` only: no spaces, punctuation or joiners (for the `tts_text` rule). */
export function teluguLetters(s: string): string {
  let out = '';
  for (const ch of s) if (isTeluguChar(ch)) out += ch;
  return out;
}

/** Keyboard spec 6.4: NFKD, remove combining marks, lower case, remove spaces, hyphens, apostrophes. */
export function normalizeLatin(s: string): string {
  return s
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[\s\-'\u2019]/g, '');
}

/** Casual romanization: lower-case ASCII letters, space, hyphen and apostrophe only (section 12, rule 6). */
export function isCasualRomanization(s: string): boolean {
  return /^[a-z '-]+$/.test(s);
}

/** Printable form of one character for an error message. */
export function describeChar(ch: string): string {
  const cp = (ch.codePointAt(0) ?? 0).toString(16).toUpperCase().padStart(4, '0');
  return `U+${cp}`;
}
