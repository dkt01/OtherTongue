/** The test helpers reuse folders and repositories. These tests show that no case sees another. */
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { compare } from './base-helpers.ts';
import { FILES, rec, reusedTree, validTree, writeTree } from './helpers.ts';

const BATCH = 'review/2026-12-05-seed-batch.md';

const filesOf = (root: string) =>
  readdirSync(root, { recursive: true, withFileTypes: true }).filter((e) => e.isFile()).length;

test('the reused folder drops the edits, the added files and the folders of the last case', () => {
  const edited = validTree();
  rec(edited, FILES.kannu).note = 'changed';
  edited.set('te/extra/x.json', '{}');
  edited.set(BATCH, 'another batch\n');
  edited.delete(FILES.tinu);
  const root = reusedTree(edited);
  writeFileSync(join(root, 'stray.json'), '{}');
  mkdirSync(join(root, 'empty'));

  const tree = validTree();
  assert.equal(reusedTree(tree), root);
  assert.equal(filesOf(root), tree.size);
  assert.ok(!existsSync(join(root, 'te/extra')));
  assert.ok(!existsSync(join(root, 'empty')));
  assert.deepEqual(
    JSON.parse(readFileSync(join(root, FILES.kannu), 'utf8')),
    tree.get(FILES.kannu),
  );
  assert.equal(readFileSync(join(root, BATCH), 'utf8'), tree.get(BATCH));
  assert.ok(existsSync(join(root, FILES.tinu)));
});

test('a write in place into a shared batch file fails loudly', () => {
  const tree = validTree();
  // A text of its own, so that the other tests of this file keep a good copy.
  tree.set(BATCH, 'a batch for this test\n');
  const root = writeTree(tree);
  writeFileSync(join(root, BATCH), 'changed in place\n');
  assert.throws(() => writeTree(tree), /hard link that other trees share/);
});

test('compare does not see the base or the head of the last call', () => {
  const ships = JSON.stringify([{ id: 'te-kannu', first_pack: { packId: 'te-core', version: 1 } }]);
  const clean = () => assert.deepEqual(compare(() => {}).errorLines, []);
  const withShipped = compare(
    () => {},
    (base) => void base.set('shipped-ids.json', ships),
  );
  assert.deepEqual(withShipped.errorLines, []);
  // The shipped list of the base above is gone: else its removal would be an error.
  clean();
  assert.notDeepEqual(compare((head) => void (rec(head, FILES.kannu).note = 'x')).errorLines, []);
  clean();
});
