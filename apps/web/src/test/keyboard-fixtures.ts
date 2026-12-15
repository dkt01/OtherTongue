/**
 * A stand-in language module for the keyboard tests, until bead 6l7.5 adds the Telugu composer,
 * layout and names. Its rules are not the Telugu rules: a key inserts its own character, and the
 * virama needs a character before it. Do not ship it.
 */

import type { KeyDef } from '@othertongue/lang-te/keyboard';
import type { KeyboardLanguage } from '../lib/keyboard/languages';

const NAMES: Record<string, string> = {
  ka: 'ka',
  'sign-i': 'vowel sign i',
  virama: 'virama',
  zwnj: 'zero width non-joiner',
  space: 'Space',
  backspace: 'Backspace',
  enter: 'Enter',
};

function key(nameId: string, output: string, glyph: string, role: KeyDef['role']): KeyDef {
  return { id: `te-${nameId}`, output, glyph, nameId, role };
}

export const KEYS = {
  ka: key('ka', 'క', 'క', 'letter'),
  sign: key('sign-i', 'ి', '◌ి', 'sign'),
  virama: key('virama', '్', '◌్', 'mark'),
  zwnj: key('zwnj', '‌', 'ZWNJ', 'joiner'),
  space: key('space', ' ', '', 'space'),
  backspace: key('backspace', '\b', '', 'backspace'),
  enter: key('enter', '\n', '', 'enter'),
};

const accepts = (before: string, output: string) => output !== '్' || before !== '';

export const fakeLanguage: KeyboardLanguage = {
  composer: {
    compose: (before, output) =>
      accepts(before, output) ? { deleteBefore: 0, insert: output } : null,
    accepts,
    context: (before) => (/[క-హ]$/.test(before) ? 'after-consonant' : 'start'),
  },
  layout: {
    lang: 'te',
    pages: [
      {
        id: 'consonants',
        tabNameId: 'consonants',
        tabGlyph: 'క',
        rows: [[KEYS.ka, KEYS.sign, KEYS.virama, KEYS.zwnj]],
      },
    ],
    defaultPage: 'consonants',
    optionalRows: [],
    bottomRow: [KEYS.space, KEYS.backspace, KEYS.enter],
  },
  keyName: (nameId) => NAMES[nameId],
};
