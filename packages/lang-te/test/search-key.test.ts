import { describe, it } from 'vitest';
import assert from 'node:assert/strict';
import { compareAnswer, searchKey } from '../src/text.ts';

describe('romanization search key', () => {
  it('matches the examples without changing quiz answers', () => {
    for (const [a, b] of [
      ['tammudu', 'thamudu'],
      ['kalu', 'kallu'],
      ['wanda', 'vanda'],
      ['carman', 'carman'],
      ['mudu', 'mudu'],
      ['moodu', 'modu'],
    ] as const)
      assert.equal(searchKey(a), searchKey(b));
    assert.notEqual(searchKey('midu'), searchKey('mudu'));
    assert.equal(
      compareAnswer('thamudu', 'తమ్ముడు', [], { allowRomanized: true, romanizations: ['tammudu'] })
        .kind,
      'wrong',
    );
    assert.equal(
      compareAnswer('carman', 'చర్మం', [], { allowRomanized: true, romanizations: ['charmam'] })
        .kind,
      'wrong',
    );
    for (const [input, expected, romanization, result] of [
      ['tammudu', 'తమ్ముడు', 'tammudu', 'variant'],
      ['kalu', 'కాలు', 'kalu', 'variant'],
      ['kalu', 'కళ్ళు', 'kallu', 'wrong'],
      ['wanda', 'వంద', 'vanda', 'wrong'],
      ['mudu', 'మూడు', 'mudu', 'variant'],
      ['midu', 'మూడు', 'mudu', 'wrong'],
    ] as const) {
      assert.equal(
        compareAnswer(input, expected, [], { allowRomanized: true, romanizations: [romanization] })
          .kind,
        result,
      );
    }
    const collision = [{ id: 'kallu', romanizations: ['kalu'] }];
    assert.equal(
      compareAnswer('kalu', 'కాలు', [], {
        allowRomanized: true,
        romanizations: ['kalu'],
        otherAcceptSets: collision,
      }).kind,
      'ambiguous',
    );
    assert.equal(
      compareAnswer('kalu', 'కళ్ళు', [], {
        allowRomanized: true,
        romanizations: ['kallu'],
        otherAcceptSets: [{ id: 'kaalu', romanizations: ['kalu'] }],
      }).kind,
      'ambiguous',
    );
  });
  it('is idempotent, including repeated letters before h', () => {
    for (const s of ['Thammudu', 'bbh', 'hhh', 'www', 'kalu', 'pādam'])
      assert.equal(searchKey(searchKey(s)), searchKey(s));
  });
});
