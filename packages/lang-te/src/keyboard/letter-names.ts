/**
 * The English name of one code point, for a script quiz that a screen reader can do (keyboard spec
 * section 8.2, item 4). A code point with a key has the name of that key. Every name is draft.
 */

import { VOWEL_SIGN } from './composer.ts';
import { teluguLayout } from './layout.ts';
import { keyNames, type KeyName } from './names.ts';

/** Code points of script items that have no key. */
const NO_KEY: Readonly<Record<string, string>> = {
  'ృ': 'vowel sign vocalic r',
  'ౄ': 'vowel sign long vocalic rr',
  ఴ: 'archaic zha',
  ౘ: 'archaic tsa',
  ౙ: 'archaic dza',
  ౚ: 'archaic rrra',
  '౦': 'digit zero',
  '౧': 'digit one',
  '౨': 'digit two',
  '౩': 'digit three',
  '౪': 'digit four',
  '౫': 'digit five',
  '౬': 'digit six',
  '౭': 'digit seven',
  '౮': 'digit eight',
  '౯': 'digit nine',
  '.': 'full stop',
  ',': 'comma',
  '?': 'question mark',
  '!': 'exclamation mark',
};

let table: Map<string, KeyName> | undefined;

function build(): Map<string, KeyName> {
  const out = new Map<string, KeyName>(
    Object.entries(NO_KEY).map(([ch, text]) => [ch, { text, verification: 'draft' }]),
  );
  const keys = [
    ...teluguLayout.pages.flatMap((p) => p.rows.flat()),
    ...teluguLayout.optionalRows.flatMap((r) => r.keys),
    ...teluguLayout.bottomRow,
  ];
  for (const k of keys) {
    // A sign key sends the independent vowel. The sign is the code point that the name is for.
    const ch = k.role === 'sign' ? (VOWEL_SIGN[k.output] ?? '') : k.output;
    const name = keyNames[k.nameId]?.en;
    if (ch && name && k.role !== 'backspace' && k.role !== 'enter' && k.role !== 'hide') {
      out.set(ch, name);
    }
  }
  return out;
}

/** The name of `ch` (one code point), or undefined if it has none. */
export function letterName(ch: string): KeyName | undefined {
  table ??= build();
  return table.get(ch);
}
