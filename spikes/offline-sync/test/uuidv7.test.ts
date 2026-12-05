import { test } from 'node:test';
import assert from 'node:assert/strict';
import { uuidv7, UUIDV7_RE } from '../src/uuidv7.ts';

test('uuidv7: RFC 9562 format', () => {
  for (let i = 0; i < 100; i++) assert.match(uuidv7(), UUIDV7_RE);
});

test('uuidv7: strictly increasing within one ms and when the clock steps back', () => {
  const t = Date.now();
  const ids = [uuidv7(t), uuidv7(t), uuidv7(t), uuidv7(t - 5000), uuidv7(t + 1)];
  const sorted = [...ids].sort();
  assert.deepEqual(ids, sorted);
  assert.equal(new Set(ids).size, ids.length);
});

test('uuidv7: 10 000 IDs are unique', () => {
  const s = new Set<string>();
  for (let i = 0; i < 10_000; i++) s.add(uuidv7());
  assert.equal(s.size, 10_000);
});
