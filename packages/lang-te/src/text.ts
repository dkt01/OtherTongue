/**
 * Telugu and Latin text helpers (`@othertongue/lang-te/text`).
 *
 * ADR-0008 sections 12 and 14 and keyboard spec section 6 name this module as the one
 * implementation of the Telugu text rules, for the content validator and the app. Today it
 * holds the validator helpers and the answer path (`normalizeTelugu`, `aksharas`, `compareAnswer`).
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
  return s !== s.trim() || / {2,}/.test(s);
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

/**
 * Keyboard spec 6.1: NFC, remove ZWNJ, ZWJ and the invisible format characters, collapse white
 * space, trim, remove trailing `. ? ! ,` and danda marks, fold Telugu digits (unless `foldDigits`
 * is false). Pure and idempotent. A second NFC follows the removals, so that removing a joiner
 * between U+0C46 and U+0C56 still gives U+0C48.
 */
export function normalizeTelugu(s: string, opts: { foldDigits?: boolean } = {}): string {
  const t = s
    .normalize('NFC')
    .replace(/[\u200b-\u200f\ufeff\u00ad]/g, '')
    .normalize('NFC')
    .replace(/\s+/g, ' ')
    .replace(/^ | $/g, '')
    .replace(/[\s.?!,\u0964\u0965]+$/, '');
  return opts.foldDigits === false
    ? t
    : t.replace(/[\u0c66-\u0c6f]/g, (d) => String((d.codePointAt(0) as number) - 0xc66));
}

const VIRAMA = 0x0c4d;
const isConsonant = (cp: number): boolean =>
  (cp >= 0x0c15 && cp <= 0x0c39) || (cp >= 0x0c58 && cp <= 0x0c5a);

/**
 * Keyboard spec 6.2: split text into aksharas by rule, in NFC. It does not use `Intl.Segmenter`,
 * so every engine gives the same result.
 */
export function aksharas(s: string): string[] {
  const out: string[] = [];
  let joinable = false; // the open segment is a consonant stack that ends in a virama (or virama + ZWJ)
  let lastVirama = false;
  for (const ch of s.normalize('NFC')) {
    const cp = ch.codePointAt(0) as number;
    const joiner = ch === ZWNJ || ch === ZWJ;
    if (joiner || /^\p{M}$/u.test(ch)) {
      if (out.length === 0) out.push(ch);
      else out[out.length - 1] += ch;
      const virama = cp === VIRAMA;
      // ZWNJ after a virama closes the segment. ZWJ keeps it open.
      joinable = virama || (ch === ZWJ && lastVirama && joinable);
      lastVirama = virama || (ch === ZWJ && lastVirama);
      continue;
    }
    if (joinable && isConsonant(cp)) out[out.length - 1] += ch;
    else out.push(ch);
    joinable = false;
    lastVirama = false;
  }
  return out;
}

export type AksharaDiff =
  | { op: 'wrong'; index: number; typed: string; expected: string }
  | { op: 'missing'; index: number; expected: string }
  | { op: 'extra'; index: number; typed: string };

/** Akshara edit script from `typed` to `expected`. `index` is the 1-based akshara position. */
export function aksharaDiff(typed: string, expected: string): AksharaDiff[] {
  const a = aksharas(typed);
  const b = aksharas(expected);
  const d: number[][] = [];
  for (let i = 0; i <= a.length; i++) {
    d[i] = [];
    for (let j = 0; j <= b.length; j++) {
      d[i]![j] =
        i === 0
          ? j
          : j === 0
            ? i
            : Math.min(
                d[i - 1]![j]! + 1,
                d[i]![j - 1]! + 1,
                d[i - 1]![j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1),
              );
    }
  }
  const out: AksharaDiff[] = [];
  let i = a.length;
  let j = b.length;
  while (i > 0 || j > 0) {
    const t = a[i - 1] as string;
    const e = b[j - 1] as string;
    if (i > 0 && j > 0 && d[i]![j] === d[i - 1]![j - 1]! + (t === e ? 0 : 1)) {
      if (t !== e) out.push({ op: 'wrong', index: j, typed: t, expected: e });
      i--;
      j--;
    } else if (i > 0 && d[i]![j] === d[i - 1]![j]! + 1) {
      out.push({ op: 'extra', index: i, typed: t });
      i--;
    } else {
      out.push({ op: 'missing', index: j, expected: e });
      j--;
    }
  }
  return out.reverse();
}

/** Plain-text form of a diff for the UI and screen readers (spec 6.3, rule 7). */
export function diffText(expected: string, diff: readonly AksharaDiff[]): string {
  const lines = diff.map((x) =>
    x.op === 'wrong'
      ? `Akshara ${x.index}: you typed ${x.typed}, expected ${x.expected}.`
      : x.op === 'missing'
        ? `Akshara ${x.index}: missing, expected ${x.expected}.`
        : `Akshara ${x.index}: extra ${x.typed}.`,
  );
  return [`Expected ${expected}.`, ...lines].join(' ');
}

export type AnswerResult =
  | { kind: 'exact' }
  | { kind: 'variant'; matched: string; otherForms?: string[] }
  | { kind: 'ambiguous'; siblings: string[]; inTarget: boolean }
  | { kind: 'near'; expected: string; diff: AksharaDiff[] }
  | { kind: 'wrong'; expected: string; diff: AksharaDiff[] }
  | { kind: 'wrong-script' };

export interface CompareOptions {
  allowRomanized: boolean;
  romanizations: string[];
  iso?: string;
  otherAcceptSets?: { id: string; romanizations: string[] }[];
  requireTeluguDigits?: boolean;
}

/** Keyboard spec 6.3 and 6.4. */
export function compareAnswer(
  input: string,
  expected: string,
  accepted: string[],
  opts: CompareOptions,
): AnswerResult {
  const norm = (s: string): string =>
    normalizeTelugu(s, { foldDigits: opts.requireTeluguDigits !== true });
  const typed = norm(input);
  const want = norm(expected);
  const latin = /\p{Script=Latin}/u.test(typed);
  const telugu = hasTelugu(typed);
  if (latin && !telugu) {
    if (!opts.allowRomanized) return { kind: 'wrong-script' };
    return compareRomanized(typed, want, opts);
  }
  if (!latin && typed === want) return { kind: 'exact' };
  if (!latin) {
    const hit = accepted.find((f) => norm(f) === typed);
    if (hit !== undefined) return { kind: 'variant', matched: hit };
  }
  const diff = aksharaDiff(typed, want);
  const near = diff.length === 1 && aksharas(want).length >= 3;
  return { kind: near && !latin ? 'near' : 'wrong', expected: want, diff };
}

function compareRomanized(typed: string, want: string, opts: CompareOptions): AnswerResult {
  const key = normalizeLatin(typed);
  const same = (f: string): boolean => key !== '' && normalizeLatin(f) === key;
  const inTarget = opts.romanizations.some(same) || (opts.iso !== undefined && same(opts.iso));
  const siblings = (opts.otherAcceptSets ?? []).filter((o) => o.romanizations.some(same));
  if (siblings.length > 0) {
    return { kind: 'ambiguous', siblings: siblings.map((o) => o.id), inTarget };
  }
  if (!inTarget) return { kind: 'wrong', expected: want, diff: aksharaDiff(typed, want) };
  const at = opts.romanizations.findIndex(same);
  if (at === 0) return { kind: 'variant', matched: opts.romanizations[0] as string };
  const matched = at >= 0 ? (opts.romanizations[at] as string) : (opts.iso as string);
  return {
    kind: 'variant',
    matched,
    otherForms: opts.romanizations.filter((f) => f !== matched),
  };
}
