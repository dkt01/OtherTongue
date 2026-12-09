import assert from 'node:assert/strict';
import { describe, it } from 'vitest';
import {
  aksharaDiff,
  aksharas,
  compareAnswer,
  diffText,
  normalizeLatin,
  normalizeTelugu,
  type CompareOptions,
} from '../src/text.ts';

const u = (...cps: number[]): string => String.fromCodePoint(...cps);
const ZWJ = u(0x200d);
const ZWNJ = u(0x200c);

describe('normalizeTelugu (spec 6.1)', () => {
  it('1 NFC', () => assert.equal(normalizeTelugu(u(0x0c46, 0x0c56)), u(0x0c48)));
  it('2 removes ZWNJ and ZWJ', () => {
    assert.equal(normalizeTelugu(`క్${ZWNJ}ష`), 'క్ష');
    assert.equal(normalizeTelugu(`క్${ZWJ}ష`), 'క్ష');
  });
  it('3 removes each invisible format character', () => {
    for (const cp of [0x200b, 0xfeff, 0x200e, 0x200f, 0x00ad]) {
      assert.equal(normalizeTelugu(`క${u(cp)}ష`), 'కష', `U+${cp.toString(16)}`);
    }
  });
  it('4 collapses and trims white space', () => {
    assert.equal(normalizeTelugu('  నా \t\n కు  '), 'నా కు');
  });
  it('5 removes trailing punctuation and danda', () => {
    assert.equal(normalizeTelugu('నా కు?!.,'), 'నా కు');
    assert.equal(normalizeTelugu('నాకు\u0964\u0965'), 'నాకు');
    assert.equal(normalizeTelugu('నా. కు'), 'నా. కు');
  });
  it('6 folds digits unless foldDigits is false', () => {
    assert.equal(normalizeTelugu('౧౨౩౪౫౬౭౮౯౦'), '1234567890');
    assert.equal(normalizeTelugu('౧౨', { foldDigits: false }), '౧౨');
    assert.equal(normalizeTelugu('౧౨', { foldDigits: true }), '12');
  });
  it('is idempotent on generated strings', () => {
    const pool = [
      'క',
      '్',
      'ష',
      'ి',
      u(0x0c46),
      u(0x0c56),
      ZWJ,
      ZWNJ,
      ' ',
      '.',
      '౧',
      '1',
      u(0x200b),
      'a',
      '\u0964',
    ];
    let seed = 7;
    for (let n = 0; n < 500; n++) {
      let s = '';
      for (let k = 0; k < 12; k++) {
        seed = (seed * 1103515245 + 12345) & 0x7fffffff;
        s += pool[seed % pool.length];
      }
      const once = normalizeTelugu(s);
      assert.equal(normalizeTelugu(once), once, JSON.stringify(s));
    }
  });
});

describe('normalizeLatin (spec 6.4, rule 3)', () => {
  it('folds case, marks, spaces, hyphens, apostrophes', () => {
    assert.equal(normalizeLatin(" Tham-'mu du"), 'thammudu');
    assert.equal(normalizeLatin('goṁtu'), 'gomtu');
  });
});

describe('aksharas (spec 6.2), fixed arrays', () => {
  const cases: [string, string[]][] = [
    ['తమ్ముడు', ['త', 'మ్ము', 'డు']],
    ['క్ష', ['క్ష']],
    ['స్త్రీ', ['స్త్రీ']],
    [`క్${ZWJ}ష`, [`క్${ZWJ}ష`]],
    [`క్${ZWNJ}ష`, [`క్${ZWNJ}`, 'ష']],
    ['ఇష్టం', ['ఇ', 'ష్టం']],
    ['అి', ['అి']],
    ['ఆః', ['ఆః']],
    ['ిక', ['ి', 'క']],
    ['నా కు', ['నా', ' ', 'కు']],
    ['amma', ['a', 'm', 'm', 'a']],
    ['', []],
    [`${ZWNJ}క`, [ZWNJ, 'క']],
    [`కా${ZWJ}`, [`కా${ZWJ}`]],
  ];
  for (const [input, want] of cases) {
    it(JSON.stringify(input), () => assert.deepEqual(aksharas(input), want));
  }
  it('segments join back to the NFC input', () => {
    for (const [input] of cases) assert.equal(aksharas(input).join(''), input.normalize('NFC'));
  });
});

const opts = (o: Partial<CompareOptions> = {}): CompareOptions => ({
  allowRomanized: true,
  romanizations: [],
  ...o,
});

describe('compareAnswer script path (spec 6.3)', () => {
  const word = 'తమ్ముడు';
  it('2 exact', () => assert.deepEqual(compareAnswer(word, word, [], opts()), { kind: 'exact' }));
  it('3 variant from accepted forms only', () => {
    assert.deepEqual(compareAnswer('అన్టే', 'అంటే', ['అన్టే'], opts()), {
      kind: 'variant',
      matched: 'అన్టే',
    });
    assert.equal(compareAnswer('అన్టే', 'అంటే', [], opts()).kind, 'wrong');
  });
  it('4 near for one wrong akshara in 3 or more', () => {
    const r = compareAnswer('తమ్మడు', word, [], opts());
    assert.equal(r.kind, 'near');
    const missing = compareAnswer('తముడు', word, [], opts());
    assert.equal(missing.kind, 'near');
    const extra = compareAnswer('తమ్ముడుగా', word, [], opts());
    assert.equal(extra.kind, 'near');
  });
  it('4 a 2-akshara answer with one wrong akshara is wrong', () => {
    assert.equal(compareAnswer('కలు', 'కాలు', [], opts()).kind, 'wrong');
    assert.equal(compareAnswer('నీల', 'నీరు', [], opts()).kind, 'wrong');
  });
  it('5 wrong for two or more differences', () => {
    assert.equal(compareAnswer('కకకక', word, [], opts()).kind, 'wrong');
  });
  it('6 diff is by akshara', () => {
    const r = compareAnswer('తమ్మడు', word, [], opts());
    assert.deepEqual(r.kind === 'near' && r.diff, [
      { op: 'wrong', index: 2, typed: 'మ్మ', expected: 'మ్ము' },
    ]);
  });
  it('7 text form of the diff', () => {
    assert.equal(
      diffText(word, aksharaDiff('తమ్మడు', word)),
      'Expected తమ్ముడు. Akshara 2: you typed మ్మ, expected మ్ము.',
    );
    assert.equal(
      diffText('కలు', aksharaDiff('క', 'కలు')),
      'Expected కలు. Akshara 2: missing, expected లు.',
    );
    assert.equal(
      diffText('కలు', aksharaDiff('కలుకు', 'కలు')),
      'Expected కలు. Akshara 3: extra కు.',
    );
  });
  it('8 panel and OS keyboard strings give exact', () => {
    const panel = 'కైకలు';
    const os = [
      `క${u(0x0c46, 0x0c56)}కలు`,
      `కై${ZWJ}కలు`,
      `కై${ZWNJ}కలు`,
      `కై${u(0x200b)}కలు`,
      `క${u(0x0c46)}${ZWJ}${u(0x0c56)}కలు`,
    ];
    for (const s of os) assert.deepEqual(compareAnswer(s, panel, [], opts()), { kind: 'exact' });
  });
  it('9 digits', () => {
    const f = (i: string, flag?: boolean): string =>
      compareAnswer(i, '౧౨', [], opts({ requireTeluguDigits: flag })).kind;
    assert.equal(f('12'), 'exact');
    assert.equal(f('౧2'), 'exact');
    assert.notEqual(f('12', true), 'exact');
    assert.notEqual(f('12', true), 'variant');
    assert.notEqual(f('౧2', true), 'exact');
    assert.notEqual(f('౧2', true), 'variant');
    assert.equal(f('౧౨', true), 'exact');
  });
  it('comparison is symmetric in kind', () => {
    const pairs = [
      ['తమ్ముడు', 'తమ్మడు'],
      ['కలు', 'కాలు'],
      ['నాకు', 'నా'],
      ['తమ్ముడు', 'తమ్ముడు'],
      ['ఇష్టం', 'ఇష్టము'],
    ];
    for (const [a, b] of pairs) {
      assert.equal(compareAnswer(a!, b!, [], opts()).kind, compareAnswer(b!, a!, [], opts()).kind);
    }
  });
});

describe('compareAnswer romanized path (spec 6.4)', () => {
  const tam = opts({ romanizations: ['thammudu', 'tammudu'], iso: 'tam̐mudu' });
  it('1 and 6 route by script', () => {
    assert.equal(compareAnswer('తమ్ముడు', 'తమ్ముడు', [], tam).kind, 'exact');
    assert.equal(compareAnswer('తమ్ముడు a', 'తమ్ముడు', [], tam).kind, 'wrong');
  });
  it('2 wrong-script when romanized is not allowed', () => {
    assert.deepEqual(compareAnswer('thammudu', 'తమ్ముడు', [], { ...tam, allowRomanized: false }), {
      kind: 'wrong-script',
    });
  });
  it('3 and 4 normalizes input and listed forms (test 7 of romanization.md)', () => {
    for (const s of ['Thammudu', ' thammudu ', 'tham-mudu', "tham'mudu"]) {
      assert.deepEqual(compareAnswer(s, 'తమ్ముడు', [], tam), {
        kind: 'variant',
        matched: 'thammudu',
      });
    }
  });
  it('5 listed forms only', () => {
    assert.equal(compareAnswer('thamudu', 'తమ్ముడు', [], tam).kind, 'wrong');
    assert.equal(
      compareAnswer('kaalu', 'కలు', [], opts({ romanizations: ['kalu'] })).kind,
      'wrong',
    );
    assert.equal(
      compareAnswer('thammudu', 'తమ్ముళ్ళు', [], opts({ romanizations: ['tammullu'] })).kind,
      'wrong',
    );
  });
  it('7 main form has no otherForms; an alternative carries them', () => {
    assert.deepEqual(compareAnswer('tammudu', 'తమ్ముడు', [], tam), {
      kind: 'variant',
      matched: 'tammudu',
      otherForms: ['thammudu'],
    });
  });
  it('7 ISO form typed is a non-main match', () => {
    const gontu = opts({ romanizations: ['gontu', 'gonthu'], iso: 'goṁtu' });
    assert.deepEqual(compareAnswer('goṁtu', 'గొంతు', [], gontu), {
      kind: 'variant',
      matched: 'goṁtu',
      otherForms: ['gontu', 'gonthu'],
    });
    assert.equal(compareAnswer('gontu', 'గొంతు', [], gontu).kind, 'variant');
  });
  it('empty string does not match', () => {
    assert.equal(compareAnswer('', 'తమ్ముడు', [], tam).kind, 'wrong');
  });
  it('8 ambiguous with siblings, and inTarget', () => {
    const kallu = opts({
      romanizations: ['kallu', 'kalu'],
      otherAcceptSets: [{ id: 'kaalu', romanizations: ['kalu', 'kaalu'] }],
    });
    assert.deepEqual(compareAnswer('kalu', 'కళ్ళు', [], kallu), {
      kind: 'ambiguous',
      siblings: ['kaalu'],
      inTarget: true,
    });
    const velu = opts({
      romanizations: ['vellu'],
      otherAcceptSets: [
        { id: 'velu', romanizations: ['velu'] },
        { id: 'other', romanizations: ['x'] },
      ],
    });
    assert.deepEqual(compareAnswer('velu', 'వేళ్ళు', [], velu), {
      kind: 'ambiguous',
      siblings: ['velu'],
      inTarget: false,
    });
    assert.equal(compareAnswer('vellu', 'వేళ్ళు', [], velu).kind, 'variant');
  });
  it('8 true collision and script answers skip the pool', () => {
    const padam = opts({
      romanizations: ['padam'],
      otherAcceptSets: [{ id: 'paadam', romanizations: ['padam', 'paadam'] }],
    });
    const r = compareAnswer('padam', 'పదం', [], padam);
    assert.deepEqual(r, { kind: 'ambiguous', siblings: ['paadam'], inTarget: true });
    assert.equal(compareAnswer('పదం', 'పదం', [], padam).kind, 'exact');
  });
});
