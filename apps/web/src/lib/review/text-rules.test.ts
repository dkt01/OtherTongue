// docs/specs/review-portal.md section 7, rules 1 to 4 and 6, as the client applies them.
import { describe, expect, it } from 'vitest';
import { checkText, MAX_TEXT_CHARS } from './text-rules';

const char = (code: number) => String.fromCodePoint(code);
const ZWNJ = char(0x200c);
const ZWJ = char(0x200d);

describe('the text of an answer or a comment', () => {
  it('is sent as NFC, trimmed, with line breaks as spaces', () => {
    const nfd = 'e' + char(0x0301);
    expect(checkText(`  caf${nfd}\r\nsecond\nthird  `)).toEqual({
      ok: true,
      text: `caf${char(0xe9)} second third`,
    });
  });

  it.each([ZWNJ, ZWJ])('keeps a joiner, also at the end', (joiner) => {
    const word = `అమ్మ${joiner}`;
    expect(checkText(word)).toEqual({ ok: true, text: word });
  });

  it('counts characters, not code units', () => {
    expect(checkText('త'.repeat(MAX_TEXT_CHARS)).ok).toBe(true);
    expect(checkText(char(0x1f600).repeat(MAX_TEXT_CHARS)).ok).toBe(true);
    expect(checkText('a'.repeat(MAX_TEXT_CHARS + 1))).toEqual({ ok: false, problem: 'tooLong' });
  });

  it.each([
    0x0, 0x9, 0x1f, 0x7f, 0x9f, 0xad, 0x61c, 0x200b, 0x200e, 0x200f, 0x2028, 0x2029, 0x202a, 0x202e,
    0x2060, 0x2064, 0x2066, 0x2069, 0xfeff, 0xe0000, 0xe0041, 0xe007f, 0xd800, 0xdfff,
  ])('refuses the character %i', (code) => {
    expect(checkText(`a${char(code)}b`)).toEqual({ ok: false, problem: 'characters' });
  });

  it.each([
    '',
    '   ',
    '?',
    '-',
    '  Not   sure. ',
    'UNKNOWN',
    'skipped .',
    ZWNJ,
    `${ZWNJ}${ZWJ}`,
    `${ZWNJ} ${ZWNJ}`,
    `?${ZWJ}`,
  ])('refuses "%s", which gives no answer', (text) => {
    expect(checkText(text)).toEqual({ ok: false, problem: 'noAnswer' });
  });
});
