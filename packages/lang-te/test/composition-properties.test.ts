/**
 * Property tests for the keyboard composition (keyboard spec section 12.2, bead KB-3).
 *
 * Every property runs 1000 times with a fixed seed, so a CI run repeats exactly. fast-check
 * shrinks a failing key sequence and prints it (see the last `describe`).
 */

import { readdirSync, readFileSync } from 'node:fs';
import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  applyBackspace,
  applyEdit,
  applyKey,
  teluguComposer,
  teluguLayout,
} from '../src/keyboard.ts';
import type { Composer, EditState } from '../src/keyboard.ts';
import { aksharas, compareAnswer, normalizeLatin, normalizeTelugu } from '../src/text.ts';
import { keysFor, missingKeys } from './helpers/keys-for.ts';

const RUNS = { numRuns: 1000, seed: 20261215 } as const;

const BACKSPACE = '\b';
const cps = (s: string): string[] => [...s];

/** Press one key (or backspace) with the caret at the end of `text`. */
function step(text: string, key: string, c: Composer = teluguComposer): string {
  const s: EditState = { text, start: text.length, end: text.length };
  const edit = key === BACKSPACE ? applyBackspace(s) : applyKey(s, key, c);
  return edit ? applyEdit(s, edit).text : text;
}
const pressAll = (keys: readonly string[], from = ''): string =>
  keys.reduce((t, k) => step(t, k), from);

// Keys of the layout: every pages, optional-row and bottom-row key except "hide".
const layoutKeys = [
  ...teluguLayout.pages.flatMap((p) => p.rows.flat()),
  ...teluguLayout.optionalRows.flatMap((r) => r.keys),
  ...teluguLayout.bottomRow,
]
  .filter((k) => k.role !== 'hide')
  .map((k) => k.output);
const keyArb = fc.constantFrom(...layoutKeys);
const noBackspace = fc.constantFrom(...layoutKeys.filter((k) => k !== BACKSPACE));
const keySeq = fc.array(keyArb, { maxLength: 40 });

// ---------- corpus ----------

const content = new URL('../../../content/te/', import.meta.url);
function scripts(value: unknown, out: string[]): string[] {
  if (Array.isArray(value)) for (const v of value) scripts(v, out);
  else if (value !== null && typeof value === 'object') {
    for (const [k, v] of Object.entries(value)) {
      if (k === 'script' && typeof v === 'string') out.push(v);
      else scripts(v, out);
    }
  }
  return out;
}
const corpus = [
  ...new Set(
    ['lexemes', 'examples'].flatMap((dir) =>
      readdirSync(new URL(`${dir}/`, content))
        .filter((f) => f.endsWith('.json'))
        .flatMap((f) =>
          scripts(JSON.parse(readFileSync(new URL(`${dir}/${f}`, content), 'utf8')), []),
        ),
    ),
  ),
];

// ---------- generators ----------

const CONSONANTS = cps('కఖగఘఙచఛజఝఞటఠడఢణతథదధనపఫబభమయరలవశషసహళఱ');
const VOWELS = cps('అఆఇఈఉఊఋౠఎఏఐఒఓఔ');
const SIGNS = cps('ాిీుూృౄెేైొోౌ');
const MODIFIERS = cps('ంఃఁ');
const VIRAMA = '్';

/** A cluster: consonant, then (virama + consonant) zero to two times. */
const cluster = fc
  .tuple(fc.constantFrom(...CONSONANTS), fc.array(fc.constantFrom(...CONSONANTS), { maxLength: 2 }))
  .map(([c, rest]) => c + rest.map((r) => VIRAMA + r).join(''));
const maybe = (a: fc.Arbitrary<string>): fc.Arbitrary<string> => fc.oneof(fc.constant(''), a);
const consonantSyllable = fc
  .tuple(cluster, maybe(fc.constantFrom(...SIGNS)), maybe(fc.constantFrom(...MODIFIERS)))
  .map((p) => p.join(''));
/** An independent vowel can follow a consonant only as a sign, so it starts a word. */
const vowelSyllable = fc
  .tuple(fc.constantFrom(...VOWELS), maybe(fc.constantFrom(...MODIFIERS)))
  .map((p) => p.join(''));
const word = fc
  .tuple(maybe(vowelSyllable), fc.array(consonantSyllable, { maxLength: 3 }))
  .filter(([v, rest]) => v !== '' || rest.length > 0)
  .map(([v, rest]) => v + rest.join(''));
/** Well-formed Telugu: words with a space between them. */
const wellFormed = fc.array(word, { minLength: 1, maxLength: 4 }).map((words) => words.join(' '));

const POOL = cps(
  `${CONSONANTS.join('')}${VOWELS.join('')}${SIGNS.join('')}${MODIFIERS.join('')}్` +
    ` \t\n\u00a0\u200b\u200c\u200d\ufeff\u00ad.,?!।॥౦౧౯09aeA\u0301é😀`,
);
/** Strings with many of the characters that the rules treat in a special way. */
const poolString = fc.array(fc.constantFrom(...POOL), { maxLength: 30 }).map((a) => a.join(''));
const anyString = fc.oneof(poolString, fc.string({ unit: 'binary', maxLength: 30 }));

// ---------- the properties ----------

describe('keysFor (independent table)', () => {
  it('has no import: it does not use the composer or the layout', () => {
    const source = readFileSync(new URL('./helpers/keys-for.ts', import.meta.url), 'utf8');
    expect(source).not.toMatch(/^\s*(import|export)\b[^;]*\bfrom\b/m);
    expect(source).not.toMatch(/\bimport\s*\(/);
    expect(source).not.toMatch(/\brequire\s*\(/);
  });

  it('gives the layout keys for a known word', () => {
    expect(keysFor('తమ్ముడు')).toEqual(['త', 'మ', '్', 'మ', 'ఉ', 'డ', 'ఉ']);
    expect(keysFor('😀')).toBeNull();
    expect(missingKeys('క😀౦')).toEqual(['😀', '౦']);
  });
});

describe('key round trip from text', () => {
  /**
   * Corpus words whose spelling is malformed in the source, copied as received: a vowel sign
   * follows a vowel sign, so no key sequence types them. The test checks that each one still
   * fails, so that a content fix removes it from this list (te-mogudu, romanization spec R10).
   */
  const MALFORMED = ['\u0c2e\u0c46\u0c41\u0c17\u0c41\u0c21\u0c41'];
  const typable = corpus.filter((w) => keysFor(w) !== null && !MALFORMED.includes(w));
  const skipped = corpus.filter((w) => keysFor(w) === null);

  it('types every corpus word that has keys', () => {
    const missing = [...new Set(skipped.flatMap(missingKeys))];
    console.info(
      `corpus: ${corpus.length} words, ${typable.length} typed, ${skipped.length} skipped,` +
        ` ${MALFORMED.length} malformed in the source` +
        ` (code points with no key: ${missing.map((c) => 'U+' + (c.codePointAt(0) ?? 0).toString(16).toUpperCase().padStart(4, '0')).join(' ') || 'none'})`,
    );
    expect(typable.length).toBeGreaterThan(100);
    const failures = typable.filter((w) => pressAll(keysFor(w) ?? []) !== w.normalize('NFC'));
    expect(failures).toEqual([]);
    for (const w of MALFORMED) {
      expect(corpus).toContain(w); // gone from the content: remove it from MALFORMED
      expect(pressAll(keysFor(w) ?? [])).not.toBe(w);
    }
  });

  it('types random well-formed strings', () => {
    fc.assert(
      fc.property(wellFormed, (w) => {
        const keys = keysFor(w);
        return keys !== null && pressAll(keys) === w.normalize('NFC');
      }),
      RUNS,
    );
  });
});

describe('backspace', () => {
  it('undoes a plain insert', () => {
    fc.assert(
      fc.property(keySeq, noBackspace, (seq, key) => {
        const before = pressAll(seq);
        const s: EditState = { text: before, start: before.length, end: before.length };
        const edit = applyKey(s, key, teluguComposer);
        if (!edit || edit.from !== edit.to || cps(edit.insert).length !== 1) return true;
        const after = applyEdit(s, edit).text;
        return step(after, BACKSPACE) === before;
      }),
      RUNS,
    );
  });

  it('reaches the empty string after one press for each code point, and never throws', () => {
    fc.assert(
      fc.property(keySeq, (seq) => {
        let text = pressAll(seq);
        for (let n = cps(text).length; n > 0; n--) text = step(text, BACKSPACE);
        return text === '';
      }),
      RUNS,
    );
  });
});

describe('output form', () => {
  it('is NFC after any key sequence', () => {
    fc.assert(
      fc.property(keySeq, (seq) => {
        const text = pressAll(seq);
        return text === text.normalize('NFC');
      }),
      RUNS,
    );
  });

  it('is well formed: no sign, virama or modifier after a space, the start or a joiner', () => {
    const MARK = /^[\u0c01-\u0c03\u0c3e-\u0c4d]$/u;
    const BREAK = /^[\s\u200c\u200d]$/u;
    fc.assert(
      fc.property(keySeq, (seq) => {
        const chars = cps(pressAll(seq));
        return chars.every(
          (ch, i) => !MARK.test(ch) || (i > 0 && !BREAK.test(chars[i - 1] ?? ' ')),
        );
      }),
      RUNS,
    );
  });
});

describe('caret independence', () => {
  const after = fc
    .array(fc.constantFrom(...cps('కాి్ a😀\n౧')), { maxLength: 8 })
    .map((a) => a.join(''));

  it('gives composed(before) + after for keys at a caret in the middle', () => {
    fc.assert(
      fc.property(keySeq, keySeq, after, (first, more, tail) => {
        const before = pressAll(first);
        let s: EditState = { text: before + tail, start: before.length, end: before.length };
        for (const key of more) {
          const edit = key === BACKSPACE ? applyBackspace(s) : applyKey(s, key, teluguComposer);
          if (edit) s = applyEdit(s, edit);
        }
        return s.text === pressAll(more, before) + tail && s.start === s.text.length - tail.length;
      }),
      RUNS,
    );
  });
});

describe('text rules', () => {
  it('segments without loss: aksharas(s).join("") is s (in NFC)', () => {
    fc.assert(
      fc.property(anyString, (s) => {
        const nfc = s.normalize('NFC');
        return aksharas(nfc).join('') === nfc && aksharas(s).join('') === nfc;
      }),
      RUNS,
    );
  });

  it('normalizeTelugu is idempotent', () => {
    fc.assert(
      fc.property(anyString, fc.boolean(), (s, foldDigits) => {
        const once = normalizeTelugu(s, { foldDigits });
        return normalizeTelugu(once, { foldDigits }) === once;
      }),
      RUNS,
    );
  });

  it('normalizeLatin is idempotent', () => {
    fc.assert(
      fc.property(anyString, (s) => {
        const once = normalizeLatin(s);
        return normalizeLatin(once) === once;
      }),
      RUNS,
    );
  });

  it('compareAnswer(x, x) is exact for every normalized Telugu x', () => {
    fc.assert(
      fc.property(poolString, fc.boolean(), fc.boolean(), (s, requireTeluguDigits, allow) => {
        const x = normalizeTelugu(s, { foldDigits: !requireTeluguDigits });
        if (/\p{Script=Latin}/u.test(x)) return true; // the romanized path has its own rules
        const result = compareAnswer(x, x, [], {
          allowRomanized: allow,
          romanizations: [],
          requireTeluguDigits,
        });
        return result.kind === 'exact';
      }),
      RUNS,
    );
  });
});

describe('a failing property', () => {
  it('prints the shrunk key sequence', () => {
    // A broken composer: the consonant key adds a sequence that is not NFC (U+0C46 U+0C56).
    const broken: Composer = {
      ...teluguComposer,
      compose: (before, key) =>
        key === 'క'
          ? { deleteBefore: 0, insert: 'క\u0c46\u0c56' }
          : teluguComposer.compose(before, key),
    };
    const run = fc.check(
      fc.property(keySeq, (seq) => {
        const text = seq.reduce((t, k) => step(t, k, broken), '');
        return text === text.normalize('NFC');
      }),
      RUNS,
    );
    expect(run.failed).toBe(true);
    expect(run.counterexample?.[0]).toEqual(['క']); // shrunk to one key
    expect(fc.defaultReportMessage(run)).toContain('Counterexample: [["క"]]');
  });
});
