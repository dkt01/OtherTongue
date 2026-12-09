import assert from 'node:assert/strict';
import { describe, it } from 'vitest';
import {
  aksharaDiff,
  aksharas,
  compareAnswer,
  diffText,
  normalizeLatin,
  normalizeTelugu,
  type AnswerResult,
  type CompareOptions,
} from '../src/text.ts';

const u = (...cps: number[]): string => String.fromCodePoint(...cps);
const ZWJ = u(0x200d);
const ZWNJ = u(0x200c);

/** Seeded generator of strings from a pool of characters, so a failure repeats. */
function randomStrings(pool: string[], count: number, length: number, seed = 7): string[] {
  const out: string[] = [];
  let state = seed;
  for (let n = 0; n < count; n++) {
    let s = '';
    for (let k = 0; k < length; k++) {
      state = (state * 1103515245 + 12345) & 0x7fffffff;
      s += pool[state % pool.length];
    }
    out.push(s);
  }
  return out;
}

/** Telugu-script characters, digits, joiners and invisible characters. No Latin letters. */
const TELUGU_POOL = [
  'క',
  'త',
  'మ',
  'డ',
  'ష',
  '్',
  'ి',
  'ా',
  'ం',
  u(0x0c46),
  u(0x0c56),
  'అ',
  ' ',
  '౧',
  '1',
  ZWJ,
  ZWNJ,
  u(0x200b),
];

describe('normalizeTelugu (spec 6.1)', () => {
  it('step 1: NFC', () => assert.equal(normalizeTelugu(u(0x0c46, 0x0c56)), u(0x0c48)));
  it('step 2: removes ZWNJ and ZWJ', () => {
    assert.equal(normalizeTelugu(`క్${ZWNJ}ష`), 'క్ష');
    assert.equal(normalizeTelugu(`క్${ZWJ}ష`), 'క్ష');
  });
  it('step 3: removes each invisible format character', () => {
    for (const cp of [0x200b, 0xfeff, 0x200e, 0x200f, 0x00ad]) {
      assert.equal(normalizeTelugu(`క${u(cp)}ష`), 'కష', `U+${cp.toString(16)}`);
    }
  });
  it('step 4: collapses and trims white space', () => {
    assert.equal(normalizeTelugu('  నా \t\n కు  '), 'నా కు');
  });
  it('step 5: removes trailing punctuation and danda', () => {
    assert.equal(normalizeTelugu('నా కు?!.,'), 'నా కు');
    assert.equal(normalizeTelugu('నాకు।॥'), 'నాకు');
    assert.equal(normalizeTelugu('నా. కు'), 'నా. కు');
  });
  it('step 6: folds digits unless foldDigits is false', () => {
    assert.equal(normalizeTelugu('౧౨౩౪౫౬౭౮౯౦'), '1234567890');
    assert.equal(normalizeTelugu('౧౨', { foldDigits: false }), '౧౨');
    assert.equal(normalizeTelugu('౧౨', { foldDigits: true }), '12');
  });
  it('is idempotent on generated strings', () => {
    for (const s of randomStrings([...TELUGU_POOL, '.', 'a', '।'], 500, 12)) {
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
  it('is idempotent on generated strings', () => {
    const pool = ['T', 'a', 'ā', 'ṁ', 'm', ' ', '-', "'", '’', 'ṟ', 'Ḷ', 'ñ', 'k', '́'];
    for (const s of randomStrings(pool, 500, 10)) {
      const once = normalizeLatin(s);
      assert.equal(normalizeLatin(once), once, JSON.stringify(s));
    }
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
    ['్క', ['్', 'క']], // a virama with no consonant before it does not stack
    ['అ్క', ['అ్', 'క']], // nor does a virama after a vowel letter
    ['ౝ్క', ['ౝ్క']], // U+0C5D is a consonant
  ];
  for (const [input, want] of cases) {
    it(JSON.stringify(input), () => assert.deepEqual(aksharas(input), want));
  }
  it('segments join back to the NFC input', () => {
    for (const [input] of cases) assert.equal(aksharas(input).join(''), input.normalize('NFC'));
  });
  it('segments join back to the NFC input for generated strings', () => {
    for (const s of randomStrings([...TELUGU_POOL, 'a', '́'], 500, 12)) {
      assert.equal(aksharas(s).join(''), s.normalize('NFC'), JSON.stringify(s));
    }
  });
});

const opts = (o: Partial<CompareOptions> = {}): CompareOptions => ({
  allowRomanized: true,
  romanizations: [],
  ...o,
});

describe('compareAnswer script path (spec 6.3)', () => {
  const word = 'తమ్ముడు';
  it('rule 2: exact', () =>
    assert.deepEqual(compareAnswer(word, word, [], opts()), { kind: 'exact' }));
  it('rule 3: variant from accepted forms only', () => {
    assert.deepEqual(compareAnswer('అన్టే', 'అంటే', ['అన్టే'], opts()), {
      kind: 'variant',
      matched: 'అన్టే',
    });
    assert.equal(compareAnswer('అన్టే', 'అంటే', [], opts()).kind, 'wrong');
  });
  it('rule 4: near for one wrong akshara in 3 or more', () => {
    const r = compareAnswer('తమ్మడు', word, [], opts());
    assert.equal(r.kind, 'near');
    const missing = compareAnswer('తముడు', word, [], opts());
    assert.equal(missing.kind, 'near');
    const extra = compareAnswer('తమ్ముడుగా', word, [], opts());
    assert.equal(extra.kind, 'near');
  });
  it('rule 4: a 2-akshara answer with one wrong akshara is wrong', () => {
    assert.equal(compareAnswer('కలు', 'కాలు', [], opts()).kind, 'wrong');
    assert.equal(compareAnswer('నీల', 'నీరు', [], opts()).kind, 'wrong');
  });
  it('rule 5: wrong for two or more differences', () => {
    assert.equal(compareAnswer('కకకక', word, [], opts()).kind, 'wrong');
  });
  it('rule 6: diff is by akshara', () => {
    const r = compareAnswer('తమ్మడు', word, [], opts());
    assert.deepEqual(r.kind === 'near' && r.diff, [
      { op: 'wrong', index: 2, typed: 'మ్మ', expected: 'మ్ము' },
    ]);
  });
  it('rule 7: text form of the diff', () => {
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
      'Expected కలు. Your akshara 3 is extra: కు.',
    );
  });
  it('rule 7: a space segment is named', () => {
    assert.equal(
      diffText('నా కు', aksharaDiff('నాకు', 'నా కు')),
      'Expected నా కు. Akshara 2: missing, expected space.',
    );
  });
  it('near and wrong return the expected text as the caller gave it', () => {
    const r = compareAnswer('తమ్మడు', ` ${word}. `, [], opts());
    assert.equal(r.kind === 'near' && r.expected, ` ${word}. `);
    const digits = compareAnswer('౧౩', '౧౨', [], opts());
    assert.equal(digits.kind === 'wrong' && digits.expected, '౧౨');
  });
  it('rule 8: panel and OS keyboard strings give exact', () => {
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
  it('rule 9: digits', () => {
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
  it('compareAnswer(x, x) is exact for generated normalized Telugu-script x (spec 12.2)', () => {
    // Mixed Latin and Telugu text is excluded: it is wrong by spec 6.4, rule 6.
    for (const raw of randomStrings(TELUGU_POOL, 500, 10)) {
      const x = normalizeTelugu(raw);
      assert.deepEqual(compareAnswer(x, x, [], opts()), { kind: 'exact' }, JSON.stringify(raw));
    }
  });
});

describe('compareAnswer romanized path (spec 6.4)', () => {
  const tam = opts({ romanizations: ['thammudu', 'tammudu'], iso: 'tam̐mudu' });
  it('rules 1 and 6: route by script', () => {
    assert.equal(compareAnswer('తమ్ముడు', 'తమ్ముడు', [], tam).kind, 'exact');
    assert.equal(compareAnswer('తమ్ముడు a', 'తమ్ముడు', [], tam).kind, 'wrong');
  });
  it('rule 2: wrong-script when romanized is not allowed', () => {
    assert.deepEqual(compareAnswer('thammudu', 'తమ్ముడు', [], { ...tam, allowRomanized: false }), {
      kind: 'wrong-script',
    });
  });
  it('rules 3 and 4: normalizes input and listed forms (test 7 of romanization.md)', () => {
    for (const s of ['Thammudu', ' thammudu ', 'tham-mudu', "tham'mudu"]) {
      assert.deepEqual(compareAnswer(s, 'తమ్ముడు', [], tam), {
        kind: 'variant',
        matched: 'thammudu',
      });
    }
  });
  it('rule 5: listed forms only', () => {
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
  it('a romanized or mixed-script wrong answer has no akshara diff', () => {
    assert.deepEqual(compareAnswer('thamudu', 'తమ్ముడు', [], tam), {
      kind: 'wrong',
      expected: 'తమ్ముడు',
      diff: [],
    });
    assert.deepEqual(compareAnswer('తమ్ముడు a', 'తమ్ముడు', [], tam), {
      kind: 'wrong',
      expected: 'తమ్ముడు',
      diff: [],
    });
  });
  it('rule 7: the main form has no otherForms; an alternative carries them', () => {
    assert.deepEqual(compareAnswer('tammudu', 'తమ్ముడు', [], tam), {
      kind: 'variant',
      matched: 'tammudu',
      otherForms: ['thammudu'],
    });
  });
  it('rule 7: the ISO form typed is a non-main match', () => {
    const gontu = opts({ romanizations: ['gontu', 'gonthu'], iso: 'goṁtu' });
    assert.deepEqual(compareAnswer('goṁtu', 'గొంతు', [], gontu), {
      kind: 'variant',
      matched: 'goṁtu',
      otherForms: ['gontu', 'gonthu'],
    });
    assert.equal(compareAnswer('gontu', 'గొంతు', [], gontu).kind, 'variant');
  });
  it('an empty string does not match', () => {
    assert.equal(compareAnswer('', 'తమ్ముడు', [], tam).kind, 'wrong');
  });
  it('rule 8: ambiguous with siblings, and inTarget', () => {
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
  it('rule 8: a true collision is ambiguous, and a script answer skips the pool', () => {
    const padam = opts({
      romanizations: ['padam'],
      otherAcceptSets: [{ id: 'paadam', romanizations: ['padam', 'paadam'] }],
    });
    const r = compareAnswer('padam', 'పదం', [], padam);
    assert.deepEqual(r, { kind: 'ambiguous', siblings: ['paadam'], inTarget: true });
    assert.equal(compareAnswer('పదం', 'పదం', [], padam).kind, 'exact');
  });
});

describe('romanization.md section 7, tests 5 and 6 (pool cases)', () => {
  // Listed forms of each word, main form first. The pool holds the words named in each test.
  const forms: Record<string, string[]> = {
    kallu: ['kallu', 'kalu'], // కళ్ళు
    kaalu: ['kaalu', 'kalu'], // కాలు
    vellu: ['vellu', 'velu'], // వేళ్ళు
    velu: ['velu'], // వేలు
    pallu: ['pallu', 'palu'], // పళ్ళు
    paalu: ['paalu', 'palu'], // పాలు
    mokallu: ['mokallu', 'mokalu'], // మోకాళ్ళు
    mokaalu: ['mokaalu', 'mokalu'], // మోకాలు
    padam: ['padam'], // పదం
    paadam: ['paadam'], // పాదం
    bava: ['bava'], // బావ
    bavaa: ['bavaa'], // బావా
  };
  const ask = (id: string, typed: string, pool: string[]): AnswerResult =>
    compareAnswer(typed, 'x', [], {
      allowRomanized: true,
      romanizations: forms[id] ?? [],
      otherAcceptSets: pool.map((o) => ({ id: o, romanizations: forms[o] ?? [] })),
    });

  it('hint case (a): both lexemes in the pool give ambiguous', () => {
    const pairs: [string, string, string][] = [
      ['kallu', 'kalu', 'kaalu'],
      ['vellu', 'velu', 'velu'],
      ['pallu', 'palu', 'paalu'],
      ['mokallu', 'mokalu', 'mokaalu'],
    ];
    for (const [id, typed, sibling] of pairs) {
      const r = ask(id, typed, [sibling]);
      assert.equal(r.kind, 'ambiguous', typed);
      assert.deepEqual(r.kind === 'ambiguous' && r.siblings, [sibling]);
    }
  });
  it('correct case (b): the short form is listed only for its own word', () => {
    // velu for వేలు, and mokalu, kalu, palu for their own words: correct when alone in the pool.
    assert.equal(ask('velu', 'velu', []).kind, 'variant');
    assert.equal(ask('mokaalu', 'mokalu', []).kind, 'variant');
    assert.equal(ask('kaalu', 'kalu', []).kind, 'variant');
    assert.equal(ask('paalu', 'palu', []).kind, 'variant');
  });
  it('true collisions (c)', () => {
    // padam is listed for both పదం and పాదం, so it is ambiguous in a pool with both.
    const both: Record<string, string[]> = {
      ...forms,
      paadam: ['paadam', 'padam'],
      bavaa: ['bavaa', 'bava'],
    };
    const askBoth = (id: string, typed: string, sibling: string): AnswerResult =>
      compareAnswer(typed, 'x', [], {
        allowRomanized: true,
        romanizations: both[id] ?? [],
        otherAcceptSets: [{ id: sibling, romanizations: both[sibling] ?? [] }],
      });
    assert.equal(askBoth('padam', 'padam', 'paadam').kind, 'ambiguous');
    assert.equal(askBoth('bava', 'bava', 'bavaa').kind, 'ambiguous');
    // paadam and bavaa name their own word only.
    assert.equal(ask('paadam', 'paadam', ['padam']).kind, 'variant');
    assert.equal(ask('bavaa', 'bavaa', ['bava']).kind, 'variant');
    assert.equal(ask('bava', 'bavaa', []).kind, 'wrong');
  });
  it('main form and alternatives', () => {
    assert.deepEqual(ask('kallu', 'kallu', []), { kind: 'variant', matched: 'kallu' });
    assert.deepEqual(ask('kallu', 'kalu', []), {
      kind: 'variant',
      matched: 'kalu',
      otherForms: ['kallu'],
    });
  });
});
