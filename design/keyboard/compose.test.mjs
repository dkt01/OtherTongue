import test from 'node:test';
import assert from 'node:assert/strict';
import { pressAll, press, backspace, backspaceCluster, clusters, insertVowel } from './compose.mjs';

const typed = (keys) => pressAll('', keys);

test('seed words typed key by key', () => {
  assert.equal(typed('అమ్మ'), 'అమ్మ');
  assert.equal(typed(['అ', 'మ', '్', 'మ']), 'అమ్మ');
  assert.equal(typed(['త', 'మ', '్', 'మ', 'ఉ', 'డ', 'ఉ']), 'తమ్ముడు');
  assert.equal(typed(['మ', 'ఉ', 'క', '్', 'క', 'ఉ']), 'ముక్కు');
  assert.equal(typed(['న', 'ఉ', 'వ', '్', 'వ', 'ఉ']), 'నువ్వు');
  assert.equal(typed(['న', 'ఆ', 'క', 'ఉ']), 'నాకు');
  assert.equal(typed(['అ', 'ం', 'ట', 'ఏ']), 'అంటే');
  assert.equal(typed(['చ', 'ఆ', 'ల', 'ఆ']), 'చాలా');
  assert.equal(typed(['ఇ', 'ష', '్', 'ట', 'ం']), 'ఇష్టం');
});

test('seed sentence', () => {
  const keys = [
    'న','ఉ','వ','్','వ','ఉ',' ', 'అ','ం','ట','ఏ',' ', 'న','ఆ','క','ఉ',' ',
    'చ','ఆ','ల','ఆ',' ', 'ఇ','ష','్','ట','ం',
  ];
  assert.equal(typed(keys), 'నువ్వు అంటే నాకు చాలా ఇష్టం');
});

test('vowel: independent at start, after space, after sign, after vowel', () => {
  assert.equal(insertVowel('', 'ఆ'), 'ఆ');
  assert.equal(insertVowel('క ', 'ఇ'), 'క ఇ');
  assert.equal(insertVowel('కా', 'ఇ'), 'కాఇ');
  assert.equal(insertVowel('అ', 'ఇ'), 'అఇ');
});

test('vowel: sign after consonant, inherent a adds nothing', () => {
  assert.equal(insertVowel('క', 'ఐ'), 'కై');
  assert.equal(insertVowel('క', 'ఔ'), 'కౌ');
  assert.equal(insertVowel('క', 'అ'), 'క');
});

test('vowel after virama replaces the virama', () => {
  assert.equal(typed(['క', '్', 'ఇ']), 'కి');
  assert.equal(typed(['క', '్', 'అ']), 'క');
});

test('virama, modifier and joiner guards', () => {
  assert.equal(press('', '్'), '');
  assert.equal(press('క్', '్'), 'క్');
  assert.equal(press('కా', '్'), 'కా');
  assert.equal(press('', 'ం'), '');
  assert.equal(press('కం', 'ః'), 'కం');
  assert.equal(press('కా', 'ః'), 'కాః');
  assert.equal(press('క', '‍'), 'క');
  assert.equal(press('క్', '‌'), 'క్‌');
  assert.equal(press('క్', '‍'), 'క్‍');
});

test('backspace removes one code point and undoes the key press', () => {
  assert.equal(backspace('కు'), 'క');
  assert.equal(backspace('క్ష'), 'క్');
  assert.equal(backspace('క్'), 'క');
  assert.equal(backspace('క్‌'), 'క్');
  assert.equal(backspace('అం'), 'అ');
  assert.equal(backspace(''), '');
  assert.equal(backspace('ఇష్టం'), 'ఇష్ట');
});

test('backspace keeps surrogate pairs whole', () => {
  assert.equal(backspace('a😀'), 'a');
});

test('backspace to empty, key by key', () => {
  let t = 'తమ్ముడు';
  const steps = [];
  while (t) { t = backspace(t); steps.push(t); }
  assert.deepEqual(steps, ['తమ్ముడ', 'తమ్ము', 'తమ్మ', 'తమ్', 'తమ', 'త', '']);
  // 7 code points, 7 presses: nothing is skipped
});

test('grapheme cluster segmentation and cluster backspace', () => {
  const c = clusters('తమ్ముడు');
  // Record the engine result. Older engines split conjuncts, newer ones (Unicode 15.1) keep them.
  assert.ok(c.join('') === 'తమ్ముడు');
  assert.ok(c.length >= 3 && c.length <= 5, `got ${c.length}: ${JSON.stringify(c)}`);
  assert.equal(backspaceCluster('కు'), '');
  assert.equal(backspaceCluster(''), '');
});
