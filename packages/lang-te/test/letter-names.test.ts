import { describe, expect, it } from 'vitest';
import { fitsKind } from '../src/akshara.ts';
import { keyNames, letterName, VOWEL_SIGN } from '../src/keyboard.ts';
import { contentScripts } from './helpers/content-scripts.ts';

/** The Telugu Unicode block, U+0C00 to U+0C7F. */
const TELUGU_BLOCK = Array.from({ length: 0x80 }, (_, i) => String.fromCodePoint(0x0c00 + i));

const code = (ch: string): string => `U+${ch.codePointAt(0)?.toString(16).padStart(4, '0')} ${ch}`;
const unnamed = (chars: Iterable<string>): string[] =>
  [...new Set(chars)].filter((ch) => !letterName(ch)).map(code);

describe('letter names', () => {
  it('name every code point of every script in the content', () => {
    const all = contentScripts();
    expect(all.length).toBeGreaterThan(0);
    expect(unnamed(all.flatMap((s) => [...s]))).toEqual([]);
  });

  it('name every code point that an akshara item can hold', () => {
    const letters = TELUGU_BLOCK.filter(
      (c) => fitsKind(c, 'vowel') || fitsKind(c, 'consonant') || fitsKind(`క${c}`, 'syllable'),
    );
    expect(letters).toContain('ృ');
    expect(unnamed([...letters, 'ం', 'ః', '్'])).toEqual([]);
  });

  it('give a sign its own name, not the name of its vowel', () => {
    expect(letterName('ా')?.text).toBe('vowel sign long aa');
    expect(letterName('ీ')?.text).toBe('vowel sign long ii');
    expect(letterName('ఈ')?.text).toBe('long ii');
    expect(letterName(' ')?.text).toBe('space');
    expect(letterName('a')).toBeUndefined();
  });

  it('put "long" in the name of each sign of a long vowel', () => {
    // A long vowel has "long" in its own name (keyboard spec section 8.2).
    const long = Object.entries(VOWEL_SIGN).filter(
      ([vowel, sign]) => sign && letterName(vowel)?.text.includes('long'),
    );
    expect(long.map(([vowel]) => vowel)).toEqual(
      expect.arrayContaining(['ఆ', 'ఈ', 'ఊ', 'ౠ', 'ఏ', 'ఓ']),
    );
    const missing = long
      .map(([, sign]) => sign)
      .filter((sign) => !letterName(sign)?.text.includes('long'))
      .map(code);
    expect(missing).toEqual([]);
  });

  it('are different, also without aspiration and doubled letters', () => {
    // A rough model of an English voice: "kha" sounds like "ka", "ee" like "e".
    const spoken = (name: string): string =>
      name.replace(/(ch|[kgjdtpb])h/g, '$1').replace(/([a-z])\1+/g, '$1');
    const names = [...TELUGU_BLOCK, ' ', '.', ',', '?', '!', '\u200c', '\u200d'].flatMap(
      (c) => letterName(c)?.text ?? [],
    );
    expect(new Set(names.map(spoken)).size).toBe(names.length);
  });

  it('are draft', () => {
    expect(letterName('ృ')?.verification).toBe('draft');
    expect(letterName('ా')?.verification).toBe('draft');
  });

  it('use the key name for a code point that has a key', () => {
    expect(letterName('క')).toBe(keyNames['te-ka']?.en);
  });
});
