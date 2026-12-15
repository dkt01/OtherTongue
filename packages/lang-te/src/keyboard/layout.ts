/**
 * The Telugu keyboard layout (keyboard spec section 3.3). Plain data. The order of pages, rows
 * and keys is binding (`design/keyboard/README.md`, section "Binding behaviour").
 */

import type { KeyboardLayout, KeyDef } from '../engine/index.ts';
import { ANUSVARA, CANDRABINDU, VIRAMA, VISARGA, ZWJ, ZWNJ } from './composer.ts';

/** [id suffix, character] */
type Pair = readonly [string, string];

const VOWEL_ROWS: Pair[][] = [
  [
    ['a', 'అ'],
    ['aa', 'ఆ'],
    ['i', 'ఇ'],
    ['ii', 'ఈ'],
    ['u', 'ఉ'],
    ['uu', 'ఊ'],
    ['r', 'ఋ'],
  ],
  [
    ['e', 'ఎ'],
    ['ee', 'ఏ'],
    ['ai', 'ఐ'],
    ['o', 'ఒ'],
    ['oo', 'ఓ'],
    ['au', 'ఔ'],
    ['rr', 'ౠ'],
  ],
];

const CONSONANT_ROWS: Pair[][] = [
  [
    ['ka', 'క'],
    ['kha', 'ఖ'],
    ['ga', 'గ'],
    ['gha', 'ఘ'],
    ['nga', 'ఙ'],
    ['ca', 'చ'],
    ['cha', 'ఛ'],
  ],
  [
    ['ja', 'జ'],
    ['jha', 'ఝ'],
    ['nya', 'ఞ'],
    ['tta', 'ట'],
    ['ttha', 'ఠ'],
    ['dda', 'డ'],
    ['ddha', 'ఢ'],
  ],
  [
    ['nna', 'ణ'],
    ['ta', 'త'],
    ['tha', 'థ'],
    ['da', 'ద'],
    ['dha', 'ధ'],
    ['na', 'న'],
    ['pa', 'ప'],
  ],
  [
    ['pha', 'ఫ'],
    ['ba', 'బ'],
    ['bha', 'భ'],
    ['ma', 'మ'],
    ['ya', 'య'],
    ['ra', 'ర'],
    ['la', 'ల'],
  ],
  [
    ['va', 'వ'],
    ['sha', 'శ'],
    ['ssa', 'ష'],
    ['sa', 'స'],
    ['ha', 'హ'],
    ['lla', 'ళ'],
    ['rra', 'ఱ'],
  ],
];

/** Sign row order: ా ి ీ ు ూ ె ే ై ొ ో ౌ, then the virama. Each key sends the independent vowel. */
const SIGN_ROW: Pair[] = [
  ['aa', 'ఆ'],
  ['i', 'ఇ'],
  ['ii', 'ఈ'],
  ['u', 'ఉ'],
  ['uu', 'ఊ'],
  ['e', 'ఎ'],
  ['ee', 'ఏ'],
  ['ai', 'ఐ'],
  ['o', 'ఒ'],
  ['oo', 'ఓ'],
  ['au', 'ఔ'],
];

/** Dotted circle: the sign attaches to it. The font subset must include U+25CC. */
const DOTTED = '◌';

const letter = (p: Pair): KeyDef => ({
  id: `te-${p[0]}`,
  output: p[1],
  glyph: p[1],
  nameId: `te-${p[0]}`,
  role: 'letter',
});

const signKey = (p: Pair, sign: string): KeyDef => ({
  id: `te-sign-${p[0]}`,
  output: p[1],
  glyph: DOTTED + sign,
  nameId: `te-sign-${p[0]}`,
  role: 'sign',
});

const viramaKey: KeyDef = {
  id: 'te-virama',
  output: VIRAMA,
  glyph: DOTTED + VIRAMA,
  nameId: 'te-virama',
  role: 'mark',
};

const markKey = (id: string, ch: string): KeyDef => ({
  id: `te-${id}`,
  output: ch,
  glyph: DOTTED + ch,
  nameId: `te-${id}`,
  role: 'mark',
});

const MODIFIER_KEYS: KeyDef[] = [
  markKey('anusvara', ANUSVARA),
  markKey('visarga', VISARGA),
  markKey('candrabindu', CANDRABINDU),
];

const SIGN_OF: Readonly<Record<string, string>> = {
  ఆ: 'ా',
  ఇ: 'ి',
  ఈ: 'ీ',
  ఉ: 'ు',
  ఊ: 'ూ',
  ఎ: 'ె',
  ఏ: 'ే',
  ఐ: 'ై',
  ఒ: 'ొ',
  ఓ: 'ో',
  ఔ: 'ౌ',
};

export const teluguLayout: KeyboardLayout = {
  lang: 'te',
  defaultPage: 'consonants',
  pages: [
    {
      id: 'vowels',
      tabNameId: 'te-tab-vowels',
      tabGlyph: 'అ ఆ',
      rows: [...VOWEL_ROWS.map((r) => r.map(letter)), MODIFIER_KEYS],
    },
    {
      id: 'consonants',
      tabNameId: 'te-tab-consonants',
      tabGlyph: 'క ఖ',
      rows: [
        ...CONSONANT_ROWS.map((r) => r.map(letter)),
        [
          viramaKey,
          ...MODIFIER_KEYS,
          { id: 'te-zwnj', output: ZWNJ, glyph: 'ZWNJ', nameId: 'te-zwnj', role: 'joiner' },
          { id: 'te-zwj', output: ZWJ, glyph: 'ZWJ', nameId: 'te-zwj', role: 'joiner' },
        ],
      ],
    },
  ],
  optionalRows: [
    {
      context: ['after-consonant', 'after-virama'],
      keys: [
        ...SIGN_ROW.map((p) => signKey(p, SIGN_OF[p[1]] ?? '')),
        { ...viramaKey, id: 'te-sign-virama', nameId: 'te-virama' },
      ],
    },
  ],
  bottomRow: [
    { id: 'te-space', output: ' ', glyph: 'space', nameId: 'te-space', role: 'space', width: 4 },
    { id: 'te-backspace', output: '\b', glyph: '⌫', nameId: 'te-backspace', role: 'backspace' },
    { id: 'te-enter', output: '\n', glyph: '⏎', nameId: 'te-enter', role: 'enter' },
    { id: 'te-hide', output: '', glyph: '⌄', nameId: 'te-hide', role: 'hide' },
  ],
};
