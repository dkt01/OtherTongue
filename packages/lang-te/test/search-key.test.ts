import { describe, it } from 'vitest';
import assert from 'node:assert/strict';
import { compareAnswer, searchKey } from '../src/text.ts';

describe('romanization search key', () => {
  it('matches the examples without changing quiz answers', () => {
    for (const [a, b] of [
      ['tammudu', 'thamudu'],
      ['kalu', 'kallu'],
      ['wanda', 'vanda'],
      ['moodu', 'modu'],
    ] as const)
      assert.equal(searchKey(a), searchKey(b));
    assert.notEqual(searchKey('midu'), searchKey('mudu'));
    assert.equal(
      compareAnswer('thamudu', 'తమ్ముడు', [], { allowRomanized: true, romanizations: ['tammudu'] })
        .kind,
      'wrong',
    );
  });
  it('is idempotent, including repeated letters before h', () => {
    for (const s of ['Thammudu', 'bbh', 'hhh', 'www', 'kalu', 'pādam'])
      assert.equal(searchKey(searchKey(s)), searchKey(s));
  });
});
