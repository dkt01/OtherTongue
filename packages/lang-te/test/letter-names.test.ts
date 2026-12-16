import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { fitsKind } from '../src/akshara.ts';
import { keyNames, letterName } from '../src/keyboard.ts';

const content = new URL('../../../content/te/', import.meta.url);

/** Every `script` value of a lexeme, a form or an example: what a script facet can show. */
function scripts(value: unknown, out: string[]): string[] {
  if (Array.isArray(value)) for (const v of value) scripts(v, out);
  else if (value !== null && typeof value === 'object') {
    for (const [k, v] of Object.entries(value)) {
      if (k === 'script' && typeof v === 'string') out.push(v);
      else scripts(v, out);
    }
  }
  return out;
}

const code = (ch: string): string => `U+${ch.codePointAt(0)?.toString(16).padStart(4, '0')} ${ch}`;
const unnamed = (chars: Iterable<string>): string[] =>
  [...new Set(chars)].filter((ch) => !letterName(ch)).map(code);

describe('letter names', () => {
  it('name every code point of every script in the content', () => {
    const all = ['lexemes', 'examples'].flatMap((dir) =>
      readdirSync(new URL(`${dir}/`, content))
        .filter((f) => f.endsWith('.json'))
        .flatMap((f) =>
          scripts(JSON.parse(readFileSync(new URL(`${dir}/${f}`, content), 'utf8')), []),
        ),
    );
    expect(all.length).toBeGreaterThan(0);
    expect(unnamed(all.flatMap((s) => [...s]))).toEqual([]);
  });

  it('name every code point that an akshara item can hold', () => {
    const block = Array.from({ length: 0x80 }, (_, i) => String.fromCodePoint(0x0c00 + i));
    const letters = block.filter(
      (c) => fitsKind(c, 'vowel') || fitsKind(c, 'consonant') || fitsKind(`క${c}`, 'syllable'),
    );
    expect(letters).toContain('ృ');
    expect(unnamed([...letters, 'ం', 'ః', '్'])).toEqual([]);
  });

  it('give a sign its own name, not the name of its vowel', () => {
    expect(letterName('ీ')?.text).toBe('vowel sign long ii');
    expect(letterName('ఈ')?.text).toBe('long ii');
    expect(letterName(' ')?.text).toBe('space');
    expect(letterName('a')).toBeUndefined();
  });

  it('are different, also without aspiration and doubled letters', () => {
    // A rough model of an English voice: "kha" sounds like "ka", "ee" like "e".
    const spoken = (name: string): string =>
      name.replace(/(ch|[kgjdtpb])h/g, '$1').replace(/([a-z])\1+/g, '$1');
    const block = Array.from({ length: 0x80 }, (_, i) => String.fromCodePoint(0x0c00 + i));
    const names = [...block, ' ', '.', ',', '?', '!', '\u200c', '\u200d'].flatMap(
      (c) => letterName(c)?.text ?? [],
    );
    expect(new Set(names.map(spoken)).size).toBe(names.length);
  });

  it('are draft', () => {
    expect(letterName('ృ')?.verification).toBe('draft');
    expect(letterName('క')).toBe(keyNames['te-ka']?.en);
  });
});
