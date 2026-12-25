/**
 * Telugu akshara helpers (`@othertongue/lang-te/akshara`): the script items of ADR-0010
 * section 4. The lesson spec (docs/specs/lessons.md, section 3) gives the tables.
 */

import { FORBIDDEN_INVISIBLE, ZWJ, ZWNJ } from './text.ts';

export const AKSHARA_KINDS = [
  'vowel',
  'consonant',
  'syllable',
  'vowel-sign',
  'anusvara',
  'visarga',
  'virama',
  'doubled',
  'conjunct',
] as const;
export type AksharaKind = (typeof AKSHARA_KINDS)[number];

const VIRAMA = '్';

/** ISO 15919 of the independent vowels and of their signs (romanization spec section 2.2). */
const VOWELS: Record<string, string> = {
  అ: 'a',
  ఆ: 'ā',
  ఇ: 'i',
  ఈ: 'ī',
  ఉ: 'u',
  ఊ: 'ū',
  ఋ: 'r̥',
  ౠ: 'r̥̄',
  ఌ: 'l̥',
  ౡ: 'l̥̄',
  ఎ: 'e',
  ఏ: 'ē',
  ఐ: 'ai',
  ఒ: 'o',
  ఓ: 'ō',
  ఔ: 'au',
};

const SIGNS: Record<string, string> = {
  'ా': 'ā',
  'ి': 'i',
  'ీ': 'ī',
  'ు': 'u',
  'ూ': 'ū',
  'ృ': 'r̥',
  'ౄ': 'r̥̄',
  'ౢ': 'l̥',
  'ౣ': 'l̥̄',
  'ె': 'e',
  'ే': 'ē',
  'ై': 'ai',
  'ొ': 'o',
  'ో': 'ō',
  'ౌ': 'au',
};

/** Romanization spec section 2.3, with the archaic letters of its note 3. */
const CONSONANTS: Record<string, string> = {
  క: 'k',
  ఖ: 'kh',
  గ: 'g',
  ఘ: 'gh',
  ఙ: 'ṅ',
  చ: 'c',
  ఛ: 'ch',
  జ: 'j',
  ఝ: 'jh',
  ఞ: 'ñ',
  ట: 'ṭ',
  ఠ: 'ṭh',
  డ: 'ḍ',
  ఢ: 'ḍh',
  ణ: 'ṇ',
  త: 't',
  థ: 'th',
  ద: 'd',
  ధ: 'dh',
  న: 'n',
  ప: 'p',
  ఫ: 'ph',
  బ: 'b',
  భ: 'bh',
  మ: 'm',
  య: 'y',
  ర: 'r',
  ఱ: 'ṟ',
  ల: 'l',
  ళ: 'ḷ',
  ఴ: 'ḻ',
  వ: 'v',
  శ: 'ś',
  ష: 'ṣ',
  స: 's',
  హ: 'h',
  ౘ: 'ĉ',
  ౙ: 'ẑ',
  ౚ: 'ḏ',
};

/** Candrabindu (U+0C01), anusvara (U+0C02) and visarga (U+0C03). */
const MODIFIERS: Record<string, string> = {
  'ఁ': 'm̐',
  'ం': 'ṁ',
  'ః': 'ḥ',
};

/** Consonants whose ISO form reads as an aspirate when a bare `h` follows (spec 2.1, rule 9). */
const COLON_BEFORE_H = ['క', 'గ', 'చ', 'జ', 'ట', 'డ', 'త', 'ద', 'ప', 'బ'];

const INVISIBLE = new Set([ZWNJ, ZWJ, ...Object.keys(FORBIDDEN_INVISIBLE)]);

/** `s` in NFC, with U+0C46 U+0C55, which NFC does not join, as the one long e sign. */
function composed(s: string): string {
  return s.normalize('NFC').replaceAll('\u0c46\u0c55', '\u0c47');
}

/**
 * ISO 15919 of Telugu text (romanization spec sections 2.1 to 2.4), in NFC. The input is put in
 * NFC, and joiners and other invisible characters are removed first (rule 2.1.1). U+0C46 U+0C55,
 * which NFC does not join, reads as ē (section 2.4). It writes the colon where the standard needs
 * it. A character with no rule stays as it is.
 */
export function toIso15919(s: string): string {
  const chars = [...composed(s)].filter((ch) => !INVISIBLE.has(ch));
  let out = '';
  for (let i = 0; i < chars.length; i++) {
    const ch = chars[i] as string;
    const consonant = CONSONANTS[ch];
    if (consonant !== undefined) {
      const colon =
        ch === 'హ' && chars[i - 1] === VIRAMA && COLON_BEFORE_H.includes(chars[i - 2] ?? '');
      out += (colon ? ':' : '') + consonant;
      const next = chars[i + 1] ?? '';
      if (next === VIRAMA) i++;
      else if (SIGNS[next] !== undefined) {
        out += SIGNS[next];
        i++;
      } else out += 'a';
      // The virama stays in view for the colon rule at the next letter.
      continue;
    }
    const vowel = VOWELS[ch];
    if (vowel !== undefined) {
      // `a` then an independent `i` or `u` must not read as `ai` or `au`.
      out += (out.endsWith('a') && (vowel === 'i' || vowel === 'u') ? ':' : '') + vowel;
      continue;
    }
    out += MODIFIERS[ch] ?? SIGNS[ch] ?? ch;
  }
  return out.normalize('NFC');
}

/** The marks that an ID can fold (ADR-0010 section 4, rule 5). */
const FOLD_MARKS: Record<string, string> = {
  '̣': 'x', // dot below
  '̇': 'z', // dot above
  '́': 'q', // acute
  '̃': 'f', // tilde
  '̥': 'w', // ring below
};
const MACRON = '̄';

/** Fold an ISO 15919 form to ASCII. Null for a colon or for a mark with no fold. */
export function foldIso(iso: string): string | null {
  let out = '';
  for (const ch of iso.normalize('NFD')) {
    if (ch >= 'a' && ch <= 'z') out += ch;
    else if (ch === MACRON && out !== '') out += out.at(-1);
    else if (FOLD_MARKS[ch] !== undefined) out += FOLD_MARKS[ch];
    else return null;
  }
  return out;
}

const C = '[\\u0c15-\\u0c28\\u0c2a-\\u0c39\\u0c58-\\u0c5a]';
// v1 does not teach ఌ, ౡ or their signs (curriculum A5), so no script item can hold them.
const V = '[\\u0c05-\\u0c0b\\u0c0e-\\u0c10\\u0c12-\\u0c14\\u0c60]';
const S = '[\\u0c3e-\\u0c44\\u0c46-\\u0c48\\u0c4a-\\u0c4c]';

const SHAPES: Record<AksharaKind, RegExp> = {
  vowel: new RegExp(`^${V}$`, 'u'),
  consonant: new RegExp(`^${C}$`, 'u'),
  syllable: new RegExp(`^${C}${S}$`, 'u'),
  'vowel-sign': new RegExp(`^క${S}$`, 'u'),
  anusvara: /^అం$/u,
  visarga: /^అః$/u,
  virama: /^క్$/u,
  doubled: new RegExp(`^(${C})\\u0c4d\\1$`, 'u'),
  conjunct: new RegExp(`^${C}(?:\\u0c4d${C})+$`, 'u'),
};

/** True when `script` holds what the `akshara_kind` says (ADR-0010 section 4, the kind table). */
export function fitsKind(script: string, kind: AksharaKind): boolean {
  if (!SHAPES[kind].test(script)) return false;
  return kind !== 'conjunct' || !SHAPES.doubled.test(script);
}

export type AksharaId =
  { ok: true; id: string } | { ok: false; reason: 'shape' | 'colon' | 'mark' };

/** The item ID of an akshara, from its script and kind (ADR-0010 section 4, rules 4 and 5). */
export function aksharaId(language: string, script: string, kind: AksharaKind): AksharaId {
  if (!fitsKind(script, kind)) return { ok: false, reason: 'shape' };
  const prefix = `${language}-akshara-`;
  if (kind === 'virama') return { ok: true, id: `${prefix}sign-virama` };
  const sign = kind === 'vowel-sign' || kind === 'anusvara' || kind === 'visarga';
  const iso = toIso15919(sign ? ([...script].at(-1) as string) : script);
  if (iso.includes(':')) return { ok: false, reason: 'colon' };
  const folded = foldIso(iso);
  if (folded === null) return { ok: false, reason: 'mark' };
  return { ok: true, id: `${prefix}${sign ? 'sign-' : ''}${folded}` };
}

/** Each long vowel letter or sign, and its short partner. Short a has no sign, so ా folds away. */
const SHORT_VOWELS: Record<string, string> = {
  ఆ: 'అ',
  ఈ: 'ఇ',
  ఊ: 'ఉ',
  ౠ: 'ఋ',
  ౡ: 'ఌ',
  ఏ: 'ఎ',
  ఓ: 'ఒ',
  'ా': '',
  'ీ': 'ి',
  'ూ': 'ు',
  'ౄ': 'ృ',
  'ౣ': 'ౢ',
  'ే': 'ె',
  'ో': 'ొ',
};

/**
 * `script` with each long vowel replaced by its short partner. Two texts with the same result and
 * a different `script` differ only in vowel length (lesson spec, section 3).
 */
export function foldVowelLength(script: string): string {
  return [...composed(script)].map((ch) => SHORT_VOWELS[ch] ?? ch).join('');
}

/** Curriculum A5: recognition only (ADR-0010 section 4, rule 14). */
export const RARE_LETTERS = ['ఋ', 'ృ', 'ఘ', 'ఝ', 'ఠ', 'ఢ', 'ఙ', 'ఞ'] as const;

export function hasRareLetter(script: string): boolean {
  return RARE_LETTERS.some((letter) => script.includes(letter));
}

export interface MetAkshara {
  kind: AksharaKind;
  script: string;
}

const CLUSTER = new RegExp(`(${V})([ంః])?|(${C}(?:\\u0c4d${C})*)(${S}|\\u0c4d)?([ంః])?`, 'uy');

/**
 * True when every akshara of `word` is in `met`, so a learner can read the word (ADR-0010
 * section 3, rule 5). The lesson spec, section 3, gives the rules.
 */
export function isDecodable(word: string, met: readonly MetAkshara[]): boolean {
  const has = (kind: AksharaKind, script?: string): boolean =>
    met.some((m) => m.kind === kind && (script === undefined || m.script === script));
  const sign = (s: string): boolean => has('vowel-sign', `క${s}`);
  // A ZWNJ shows the virama, so it ends a cluster. A ZWJ has no effect here.
  const chunks = word
    .replaceAll(ZWJ, '')
    .split(/[\s.,?!\u200c]+/u)
    .filter((c) => c !== '');
  if (chunks.length === 0) return false;
  for (const chunk of chunks) {
    let at = 0;
    while (at < chunk.length) {
      CLUSTER.lastIndex = at;
      const m = CLUSTER.exec(chunk);
      if (m === null) return false;
      at = CLUSTER.lastIndex;
      const [, vowel, vowelMod, cluster, mark, clusterMod] = m;
      if (vowel !== undefined && !has('vowel', vowel)) return false;
      if (cluster !== undefined) {
        const single = [...cluster].length === 1;
        if (mark === VIRAMA) {
          const base = single ? has('consonant', cluster) : hasStack(met, cluster);
          if (!base || !has('virama')) return false;
        } else if (single && mark !== undefined) {
          const unit = cluster + mark;
          const whole = has('syllable', unit) || has('vowel-sign', unit);
          if (!whole && !(has('consonant', cluster) && sign(mark))) return false;
        } else if (single) {
          if (!has('consonant', cluster)) return false;
        } else if (!hasStack(met, cluster) || (mark !== undefined && !sign(mark))) {
          return false;
        }
      }
      const modifier = vowelMod ?? clusterMod;
      if (modifier === 'ం' && !has('anusvara')) return false;
      if (modifier === 'ః' && !has('visarga')) return false;
    }
  }
  return true;
}

function hasStack(met: readonly MetAkshara[], cluster: string): boolean {
  return met.some((m) => (m.kind === 'doubled' || m.kind === 'conjunct') && m.script === cluster);
}
