import { describe, expect, it } from 'vitest';
import { applyBackspace, applyEdit, applyKey, teluguComposer } from '../src/keyboard.ts';
import type { EditState } from '../src/keyboard.ts';

/** Apply one key to text with the caret at the end (the spike model). */
function press(text: string, key: string): string {
  const s: EditState = { text, start: text.length, end: text.length };
  const edit = applyKey(s, key, teluguComposer);
  return edit ? applyEdit(s, edit).text : text;
}
const pressAll = (text: string, keys: Iterable<string>): string => [...keys].reduce(press, text);
const typed = (keys: Iterable<string>): string => pressAll('', keys);

function backspace(text: string): string {
  const s: EditState = { text, start: text.length, end: text.length };
  const edit = applyBackspace(s);
  return edit ? applyEdit(s, edit).text : text;
}

const VIRAMA = '్';
const ZWNJ = '‌';
const ZWJ = '‍';

// Port of the 10 tests in design/keyboard/compose.test.mjs.
describe('port of design/keyboard/compose.test.mjs', () => {
  it('1. seed words typed key by key', () => {
    expect(typed('అమ్మ')).toBe('అమ్మ');
    expect(typed(['అ', 'మ', VIRAMA, 'మ'])).toBe('అమ్మ');
    expect(typed(['త', 'మ', VIRAMA, 'మ', 'ఉ', 'డ', 'ఉ'])).toBe('తమ్ముడు');
    expect(typed(['మ', 'ఉ', 'క', VIRAMA, 'క', 'ఉ'])).toBe('ముక్కు');
    expect(typed(['న', 'ఉ', 'వ', VIRAMA, 'వ', 'ఉ'])).toBe('నువ్వు');
    expect(typed(['న', 'ఆ', 'క', 'ఉ'])).toBe('నాకు');
    expect(typed(['అ', 'ం', 'ట', 'ఏ'])).toBe('అంటే');
    expect(typed(['చ', 'ఆ', 'ల', 'ఆ'])).toBe('చాలా');
    expect(typed(['ఇ', 'ష', VIRAMA, 'ట', 'ం'])).toBe('ఇష్టం');
  });

  it('2. seed sentence', () => {
    const keys = [
      ...['న', 'ఉ', 'వ', VIRAMA, 'వ', 'ఉ', ' '],
      ...['అ', 'ం', 'ట', 'ఏ', ' '],
      ...['న', 'ఆ', 'క', 'ఉ', ' '],
      ...['చ', 'ఆ', 'ల', 'ఆ', ' '],
      ...['ఇ', 'ష', VIRAMA, 'ట', 'ం'],
    ];
    expect(typed(keys)).toBe('నువ్వు అంటే నాకు చాలా ఇష్టం');
  });

  it('3. vowel: independent at start, after space, after sign, after vowel', () => {
    expect(press('', 'ఆ')).toBe('ఆ');
    expect(press('క ', 'ఇ')).toBe('క ఇ');
    expect(press('కా', 'ఇ')).toBe('కాఇ');
    expect(press('అ', 'ఇ')).toBe('అఇ');
  });

  it('4. vowel: sign after consonant, inherent a adds nothing', () => {
    expect(press('క', 'ఐ')).toBe('కై');
    expect(press('క', 'ఔ')).toBe('కౌ');
    expect(press('క', 'అ')).toBe('క');
  });

  it('5. vowel after virama replaces the virama', () => {
    expect(typed(['క', VIRAMA, 'ఇ'])).toBe('కి');
    expect(typed(['క', VIRAMA, 'అ'])).toBe('క');
  });

  it('6. virama, modifier and joiner guards', () => {
    expect(press('', VIRAMA)).toBe('');
    expect(press('క్', VIRAMA)).toBe('క్');
    expect(press('కా', VIRAMA)).toBe('కా');
    expect(press('', 'ం')).toBe('');
    expect(press('కం', 'ః')).toBe('కం');
    expect(press('కా', 'ః')).toBe('కాః');
    expect(press('క', ZWJ)).toBe('క');
    expect(press('క్', ZWNJ)).toBe(`క్${ZWNJ}`);
    expect(press('క్', ZWJ)).toBe(`క్${ZWJ}`);
  });

  it('7. backspace removes one code point and undoes the key press', () => {
    expect(backspace('కు')).toBe('క');
    expect(backspace('క్ష')).toBe('క్');
    expect(backspace('క్')).toBe('క');
    expect(backspace(`క్${ZWNJ}`)).toBe('క్');
    expect(backspace('అం')).toBe('అ');
    expect(backspace('')).toBe('');
    expect(backspace('ఇష్టం')).toBe('ఇష్ట');
  });

  // Not ported from spike test 10: its backspaceCluster asserts. backspaceCluster is a spike
  // comparison function that was dropped (docs/spikes/0003-keyboard.md); the engine's
  // applyBackspace is the behaviour, and tests 6 to 9 cover it.
  it('8. backspace keeps surrogate pairs whole', () => {
    expect(backspace('a😀')).toBe('a');
  });

  it('9. backspace to empty, key by key', () => {
    let t = 'తమ్ముడు';
    const steps: string[] = [];
    while (t) {
      t = backspace(t);
      steps.push(t);
    }
    expect(steps).toEqual(['తమ్ముడ', 'తమ్ము', 'తమ్మ', 'తమ్', 'తమ', 'త', '']);
  });

  it('10. grapheme cluster segmentation (record, do not assert one engine result)', () => {
    const c = [...new Intl.Segmenter('te', { granularity: 'grapheme' }).segment('తమ్ముడు')].map(
      (s) => s.segment,
    );
    expect(c.join('')).toBe('తమ్ముడు');
    expect(c.length).toBeGreaterThanOrEqual(3);
    expect(c.length).toBeLessThanOrEqual(5);
  });
});

/** One row for each row of the composition rules table (docs/spikes/0003-keyboard.md). */
describe('composition rules table', () => {
  const rows: { rule: string; before: string; key: string; after: string; accepted: boolean }[] = [
    // Independent vowel: start, after a space, a vowel, a sign, a modifier -> independent vowel
    { rule: 'vowel at start', before: '', key: 'ఇ', after: 'ఇ', accepted: true },
    { rule: 'vowel after space', before: 'క ', key: 'ఇ', after: 'క ఇ', accepted: true },
    { rule: 'vowel after vowel', before: 'అ', key: 'ఇ', after: 'అఇ', accepted: true },
    { rule: 'vowel after sign', before: 'కా', key: 'ఇ', after: 'కాఇ', accepted: true },
    { rule: 'vowel after modifier', before: 'కం', key: 'ఇ', after: 'కంఇ', accepted: true },
    // Independent vowel after a consonant -> sign; అ adds nothing
    { rule: 'vowel after consonant', before: 'క', key: 'ఇ', after: 'కి', accepted: true },
    { rule: 'inherent a after consonant', before: 'క', key: 'అ', after: 'క', accepted: true },
    // Independent vowel after consonant + virama -> sign replaces the virama
    { rule: 'vowel after consonant + virama', before: 'క్', key: 'ఉ', after: 'కు', accepted: true },
    {
      rule: 'inherent a after consonant + virama',
      before: 'క్',
      key: 'అ',
      after: 'క',
      accepted: true,
    },
    // Consonant: any
    { rule: 'consonant at start', before: '', key: 'క', after: 'క', accepted: true },
    { rule: 'consonant after virama', before: 'క్', key: 'ష', after: 'క్ష', accepted: true },
    { rule: 'consonant after vowel', before: 'అ', key: 'మ', after: 'అమ', accepted: true },
    // Virama: after a consonant adds; elsewhere ignored
    { rule: 'virama after consonant', before: 'క', key: VIRAMA, after: 'క్', accepted: true },
    { rule: 'virama at start', before: '', key: VIRAMA, after: '', accepted: false },
    { rule: 'virama after virama', before: 'క్', key: VIRAMA, after: 'క్', accepted: false },
    { rule: 'virama after sign', before: 'కా', key: VIRAMA, after: 'కా', accepted: false },
    { rule: 'virama after space', before: 'క ', key: VIRAMA, after: 'క ', accepted: false },
    // Modifier: after a consonant, a sign or a vowel adds; elsewhere ignored
    { rule: 'anusvara after consonant', before: 'క', key: 'ం', after: 'కం', accepted: true },
    { rule: 'visarga after sign', before: 'కా', key: 'ః', after: 'కాః', accepted: true },
    { rule: 'candrabindu after vowel', before: 'అ', key: 'ఁ', after: 'అఁ', accepted: true },
    { rule: 'modifier at start', before: '', key: 'ం', after: '', accepted: false },
    { rule: 'modifier after modifier', before: 'కం', key: 'ః', after: 'కం', accepted: false },
    { rule: 'modifier after virama', before: 'క్', key: 'ం', after: 'క్', accepted: false },
    { rule: 'modifier after space', before: 'క ', key: 'ం', after: 'క ', accepted: false },
    // Joiner: after a virama adds; elsewhere ignored
    { rule: 'ZWNJ after virama', before: 'క్', key: ZWNJ, after: `క్${ZWNJ}`, accepted: true },
    { rule: 'ZWJ after virama', before: 'క్', key: ZWJ, after: `క్${ZWJ}`, accepted: true },
    { rule: 'ZWNJ after consonant', before: 'క', key: ZWNJ, after: 'క', accepted: false },
    { rule: 'ZWJ at start', before: '', key: ZWJ, after: '', accepted: false },
    // Other: space, digit, punctuation add
    { rule: 'space', before: 'క', key: ' ', after: 'క ', accepted: true },
    { rule: 'digit', before: 'క', key: '1', after: 'క1', accepted: true },
    { rule: 'punctuation', before: '', key: '.', after: '.', accepted: true },
    { rule: 'newline', before: 'క', key: '\n', after: 'క\n', accepted: true },
    // Decision: a sign after a sign adds the independent vowel
    { rule: 'sign key after sign', before: 'కా', key: 'ఈ', after: 'కాఈ', accepted: true },
  ];

  it.each(rows)('$rule', ({ before, key, after, accepted }) => {
    expect(press(before, key)).toBe(after);
    expect(teluguComposer.accepts(before, key)).toBe(accepted);
  });

  it('output is NFC', () => {
    for (const { before, key } of rows) {
      const out = press(before, key);
      expect(out.normalize('NFC')).toBe(out);
    }
  });
});

describe('composer in context', () => {
  it('compose returns null for an ignored key and a replace for a vowel after a virama', () => {
    expect(teluguComposer.compose('', VIRAMA)).toBeNull();
    expect(teluguComposer.compose('క్', 'ఇ')).toEqual({ deleteBefore: 1, insert: 'ి' });
    expect(teluguComposer.compose('క', 'ఇ')).toEqual({ deleteBefore: 0, insert: 'ి' });
  });

  it('backspace key is not composed', () => {
    expect(teluguComposer.compose('క', '\b')).toBeNull();
  });

  it('context names select the sign row', () => {
    expect(teluguComposer.context('క')).toBe('after-consonant');
    expect(teluguComposer.context('క్')).toBe('after-virama');
    expect(teluguComposer.context('')).toBe('default');
    expect(teluguComposer.context('కా')).toBe('default');
    expect(teluguComposer.context('క ')).toBe('default');
  });

  it('uses only the text before the caret (caret in the middle)', () => {
    const s: EditState = { text: 'కా', start: 1, end: 1 };
    const edit = applyKey(s, 'ఇ', teluguComposer);
    expect(edit && applyEdit(s, edit).text).toBe('కిా');
  });

  it('smoke test: a context key at a surrogate pair does not break', () => {
    expect(press('😀', VIRAMA)).toBe('😀');
    expect(press('😀', 'క')).toBe('😀క');
  });
});
