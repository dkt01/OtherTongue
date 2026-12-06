import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  disallowedScriptChars,
  findForbidden,
  hasBadSpacing,
  isCasualRomanization,
  isNfc,
  normalizeLatin,
  teluguLetters,
} from '../src/text.ts';

describe('text helpers (stand-in for @othertongue/lang-te/text)', () => {
  it('isNfc', () => {
    assert.equal(isNfc('కన్ను'), true);
    assert.equal(isNfc(String.fromCodePoint(0x0c46, 0x0c56)), false);
  });

  it('findForbidden names each character once', () => {
    const s = String.fromCodePoint(0x200b, 0x200b, 0xfeff, 0x200e, 0x200f, 0xad);
    assert.equal(findForbidden(s).length, 5);
    assert.deepEqual(findForbidden('కన్ను'), []);
  });

  it('hasBadSpacing', () => {
    assert.equal(hasBadSpacing(' a'), true);
    assert.equal(hasBadSpacing('a '), true);
    assert.equal(hasBadSpacing('a  b'), true);
    assert.equal(hasBadSpacing('a b'), false);
  });

  it('disallowedScriptChars by field kind', () => {
    assert.deepEqual(disallowedScriptChars('కన్ను', 'word'), []);
    assert.deepEqual(disallowedScriptChars('కన్ను.', 'word'), ['.']);
    assert.deepEqual(disallowedScriptChars('కన్ను.,?!', 'sentence'), []);
    assert.deepEqual(disallowedScriptChars('కన్ను-', 'sentence'), ['-']);
    assert.deepEqual(disallowedScriptChars('కన్ను-.', 'tts'), []);
  });

  it('teluguLetters keeps the Telugu block only', () => {
    assert.equal(teluguLetters('కన్ను, x-'), 'కన్ను');
  });

  it('normalizeLatin follows keyboard spec 6.4', () => {
    assert.equal(normalizeLatin("Kan-nu's"), 'kannus');
    assert.equal(normalizeLatin('kann' + String.fromCodePoint(0x75, 0x304)), 'kannu');
    assert.equal(normalizeLatin('kannu'), normalizeLatin(normalizeLatin('kannu')));
  });

  it('isCasualRomanization', () => {
    assert.equal(isCasualRomanization("kan-nu x'"), true);
    assert.equal(isCasualRomanization('Kannu'), false);
    assert.equal(isCasualRomanization(''), false);
  });
});
