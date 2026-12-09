import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import { audioId, canonicalize } from '../src/audio/key.ts';

test('audio IDs match the shared vectors', () => {
  const file = fileURLToPath(new URL('../../../content/audio/key-vectors.json', import.meta.url));
  const { vectors } = JSON.parse(readFileSync(file, 'utf8')) as {
    vectors: { name: string; recipe: unknown; expected_id: string }[];
  };
  for (const vector of vectors)
    assert.equal(audioId(vector.recipe), vector.expected_id, vector.name);
});

test('canonicalization uses UTF-16 order and JSON escaping', () => {
  assert.equal(canonicalize({ '\ue000': 1, '😀': 2, a: '\n' }), '{"a":"\\n","😀":2,"":1}');
  assert.equal(audioId({ b: 2, a: 1 }), audioId({ a: 1, b: 2 }));
});

test('rejects values outside the recipe JSON domain', () => {
  for (const value of [1.5, NaN, Infinity, undefined, '\ud800', 'e\u0301']) {
    assert.throws(() => canonicalize(value));
  }
});
