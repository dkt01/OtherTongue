import assert from 'node:assert/strict';
import { test } from 'node:test';
import { compareLocks } from '../src/pack/check-base.ts';

test('pack versions preserve entries and increase when content changes', () => {
  const base = { 'te-core': { version: 3, sha256: 'a' } };
  assert.equal(compareLocks(base, {}).length, 1);
  assert.equal(compareLocks(base, { 'te-core': { version: 2, sha256: 'a' } }).length, 1);
  assert.equal(compareLocks(base, { 'te-core': { version: 3, sha256: 'b' } }).length, 1);
  assert.deepEqual(compareLocks(base, { 'te-core': { version: 4, sha256: 'b' } }), []);
  assert.deepEqual(compareLocks(base, base), []);
});
