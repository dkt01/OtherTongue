import assert from 'node:assert/strict';
import { test } from 'node:test';
import { validateContent } from '../src/validate.ts';
import { schemaDir, validTree, writeTree } from './helpers.ts';

test('the validator reports missing records and malformed or duplicate entries', () => {
  const entry = { id: 'te-no-such-item', first_pack: { packId: 'te-core', version: 1 } };
  for (const [entries, message] of [
    [[entry], /no record or form/],
    [[entry, entry], /duplicate ID/],
    [[{ ...entry, first_pack: { packId: 'te-core', version: 0 } }], /positive version/],
  ] as const) {
    const tree = validTree();
    tree.set('shipped-ids.json', JSON.stringify(entries));
    const { errors } = validateContent({ root: writeTree(tree), schemaDir });
    assert.ok(
      errors.some((error) => message.test(error.problem)),
      JSON.stringify(errors),
    );
  }
});
