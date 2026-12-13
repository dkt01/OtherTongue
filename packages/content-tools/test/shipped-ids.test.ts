import assert from 'node:assert/strict';
import { test } from 'node:test';
import { validateContent } from '../src/validate.ts';
import { FILES, rec, reusedTree, schemaDir, validTree } from './helpers.ts';
import type { Tree } from './helpers.ts';

const entry = { id: 'te-no-such-item', first_pack: { packId: 'te-core', version: 1 } };

/** The validator problems of a tree whose `shipped-ids.json` holds `content`. */
function problems(content: unknown, edit: (tree: Tree) => void = () => {}): string[] {
  const tree = validTree();
  edit(tree);
  tree.set('shipped-ids.json', typeof content === 'string' ? content : JSON.stringify(content));
  const { errors } = validateContent({ root: reusedTree(tree), schemaDir });
  return errors.map((error) => error.problem);
}

test('an ID with no record or form is reported', () => {
  assert.ok(problems([entry]).some((p) => /no record or form/.test(p)));
});

test('a record ID and a form ID are accepted', () => {
  const ids = ['te-kannu', 'te-kannu-plural'].map((id) => ({ ...entry, id }));
  assert.deepEqual(problems(ids), []);
});

test('an ID of a record that fails its schema is not reported as missing', () => {
  const ids = [{ ...entry, id: 'te-kannu' }];
  const found = problems(ids, (tree) => {
    rec(tree, FILES.kannu).gloss_en = 42;
  });
  assert.ok(!found.some((p) => /no record or form/.test(p)), found.join('\n'));
});

test('a duplicate ID is reported', () => {
  assert.ok(problems([entry, entry]).some((p) => /duplicate ID/.test(p)));
});

test('a version below 1 is reported', () => {
  const bad = { ...entry, first_pack: { packId: 'te-core', version: 0 } };
  assert.ok(problems([bad]).some((p) => /positive version/.test(p)));
});

test('a file that is not an array is reported', () => {
  assert.ok(problems({}).some((p) => /must be an array/.test(p)));
});

test('invalid JSON is reported', () => {
  assert.ok(problems('{').some((p) => /invalid JSON/.test(p)));
});

test('an entry with an extra key or a bad pack ID is reported', () => {
  const extra = { ...entry, note: 'x' };
  const badPack = { ...entry, first_pack: { packId: 'Telugu', version: 1 } };
  for (const bad of [extra, badPack, 'te-kannu', null]) {
    assert.ok(
      problems([bad]).some((p) => /each entry needs/.test(p)),
      JSON.stringify(bad),
    );
  }
});
