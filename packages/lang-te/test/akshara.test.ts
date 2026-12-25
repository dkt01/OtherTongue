import assert from 'node:assert/strict';
import { describe, expect, test } from 'vitest';
import {
  aksharaId,
  fitsKind,
  foldIso,
  foldVowelLength,
  hasRareLetter,
  isDecodable,
  toIso15919,
} from '../src/akshara.ts';
import type { AksharaKind, MetAkshara } from '../src/akshara.ts';

describe('ISO 15919 and the ID fold', () => {
  test('writes ISO 15919 with the colon where the standard needs it', () => {
    assert.equal(toIso15919('తమ్ముడు'), 'tammuḍu');
    assert.equal(toIso15919('పాదం'), 'pādaṁ');
    assert.equal(toIso15919('బాబాయ్'), 'bābāy');
    assert.equal(toIso15919('క్హ'), 'k:ha');
    assert.equal(toIso15919('అఇ'), 'a:i');
    assert.equal(toIso15919('ఐ'), 'ai');
    assert.equal(toIso15919('శ్ర'), 'śra');
  });

  test('removes invisible characters and reads U+0C46 U+0C55 as the long e', () => {
    assert.equal(toIso15919('క్\u200cష'), 'kṣa');
    assert.equal(toIso15919('క్\u200dహ'), 'k:ha');
    assert.equal(toIso15919('మ\u200b'), 'ma');
    assert.equal(toIso15919('క\u0c46\u0c55'), 'kē');
  });

  test('folds each mark', () => {
    const table = [
      ['ṭ', 'tx'],
      ['ḥ', 'hx'],
      ['ṁ', 'mz'],
      ['ṅ', 'nz'],
      ['ś', 'sq'],
      ['ñ', 'nf'],
      ['r̥', 'rw'],
      ['l̥', 'lw'],
      ['ā', 'aa'],
      ['ē', 'ee'],
      ['r̥̄', 'rww'],
      ['l̥̄', 'lww'],
    ] as const;
    for (const [iso, folded] of table) assert.equal(foldIso(iso), folded, iso);
  });

  test('refuses a colon and a mark with no fold', () => {
    assert.equal(foldIso('k:ha'), null);
    assert.equal(foldIso('ṟa'), null);
    assert.equal(foldIso('m̐'), null);
  });
});

describe('script item IDs', () => {
  const cases: [string, AksharaKind, string][] = [
    ['అ', 'vowel', 'te-akshara-a'],
    ['ఈ', 'vowel', 'te-akshara-ii'],
    ['క', 'consonant', 'te-akshara-ka'],
    ['ట', 'consonant', 'te-akshara-txa'],
    ['మా', 'syllable', 'te-akshara-maa'],
    ['కా', 'vowel-sign', 'te-akshara-sign-aa'],
    ['కృ', 'vowel-sign', 'te-akshara-sign-rw'],
    ['అం', 'anusvara', 'te-akshara-sign-mz'],
    ['అః', 'visarga', 'te-akshara-sign-hx'],
    ['క్', 'virama', 'te-akshara-sign-virama'],
    ['క్క', 'doubled', 'te-akshara-kka'],
    ['స్త', 'conjunct', 'te-akshara-sta'],
    ['స్త్ర', 'conjunct', 'te-akshara-stra'],
  ];
  for (const [script, kind, id] of cases) {
    test(`${script} (${kind}) is ${id}`, () => {
      assert.deepEqual(aksharaId('te', script, kind), { ok: true, id });
    });
  }

  test('the script must fit the kind', () => {
    assert.equal(fitsKind('కా', 'consonant'), false);
    assert.equal(fitsKind('మా', 'vowel-sign'), false);
    assert.equal(fitsKind('క్క', 'conjunct'), false);
    assert.equal(fitsKind('స్త', 'doubled'), false);
    assert.deepEqual(aksharaId('te', 'అమ', 'vowel'), { ok: false, reason: 'shape' });
  });

  test('knows the rare letters', () => {
    assert.equal(hasRareLetter('ఘ'), true);
    assert.equal(hasRareLetter('కృ'), true);
    assert.equal(hasRareLetter('క'), false);
  });
});

describe('decodable words', () => {
  const met: MetAkshara[] = [
    { kind: 'vowel', script: 'అ' },
    { kind: 'consonant', script: 'మ' },
    { kind: 'consonant', script: 'క' },
    { kind: 'vowel-sign', script: 'కా' },
    { kind: 'syllable', script: 'తి' },
    { kind: 'doubled', script: 'మ్మ' },
    { kind: 'anusvara', script: 'అం' },
  ];

  test('reads a word whose akshara are all met', () => {
    for (const word of ['అమ్మ', 'మా', 'కామ', 'తి', 'అమ్మా', 'మం', 'అం', 'మమ అమ్మ?']) {
      assert.equal(isDecodable(word, met), true, word);
    }
  });

  test('refuses a word with an akshara that is not met', () => {
    // త alone, మి (no sign), క్క (no doubled item), final virama, visarga, a Latin letter.
    for (const word of ['త', 'మి', 'అక్క', 'మక్', 'మః', 'ఆమ', 'ma', '']) {
      assert.equal(isDecodable(word, met), false, word);
    }
  });

  test('a visible virama needs the virama item; a ZWNJ shows it', () => {
    const more: MetAkshara[] = [...met, { kind: 'virama', script: 'క్' }];
    assert.equal(isDecodable('మక్', more), true);
    assert.equal(isDecodable('క్\u200cమ', more), true);
    assert.equal(isDecodable('క్\u200cమ', met), false);
    assert.equal(isDecodable('క్మ', more), false);
  });

  test('a ZWJ has no effect', () => {
    assert.equal(isDecodable('అమ్\u200dమ', met), true);
  });
});

describe('foldVowelLength', () => {
  test.each([
    ['అ', 'ఆ'],
    ['ఇ', 'ఈ'],
    ['ఉ', 'ఊ'],
    ['ఋ', 'ౠ'],
    ['ఎ', 'ఏ'],
    ['ఒ', 'ఓ'],
    ['క', 'కా'],
    ['కి', 'కీ'],
    ['కు', 'కూ'],
    ['కృ', 'కౄ'],
    ['కె', 'కే'],
    ['కొ', 'కో'],
  ])('%s and %s differ only in vowel length', (short, long) => {
    expect(foldVowelLength(long)).toBe(foldVowelLength(short));
  });

  test('reads U+0C46 U+0C55 as the long e', () => {
    expect(foldVowelLength('క\u0c46\u0c55')).toBe(foldVowelLength('కె'));
  });

  test.each([
    ['అ', 'ఇ'],
    ['ఎ', 'ఐ'],
    ['ఒ', 'ఔ'],
    ['కి', 'కు'],
    ['కా', 'గా'],
  ])('%s and %s differ in more than vowel length', (one, other) => {
    expect(foldVowelLength(one)).not.toBe(foldVowelLength(other));
  });
});
