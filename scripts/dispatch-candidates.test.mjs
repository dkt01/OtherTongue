import assert from 'node:assert/strict';
import { test } from 'node:test';
import { main, removalReason, split } from './dispatch-candidates.mjs';

const ok = {
  id: 'OtherTongue-a',
  title: 'A',
  priority: 2,
  issue_type: 'task',
  acceptance_criteria: '- done',
};

test('keeps a bead with criteria', () => {
  assert.equal(removalReason(ok), null);
});

test('removes a bead with missing, empty or blank criteria', () => {
  for (const acceptance_criteria of [undefined, null, '', '  \n\t']) {
    assert.match(removalReason({ ...ok, acceptance_criteria }), /no acceptance criteria/);
  }
});

test('removes a human bead, an epic and a milestone', () => {
  assert.equal(removalReason({ ...ok, labels: ['human'] }), 'label human');
  assert.equal(removalReason({ ...ok, issue_type: 'epic' }), 'type epic');
  assert.equal(removalReason({ ...ok, issue_type: 'milestone' }), 'type milestone');
});

test('split gives the candidates and the removed beads with reasons', () => {
  const none = { ...ok, id: 'OtherTongue-b', title: 'B', acceptance_criteria: '' };
  const { candidates, removed } = split([ok, none]);
  assert.deepEqual(candidates, [{ id: 'OtherTongue-a', title: 'A', priority: 2 }]);
  assert.equal(removed.length, 1);
  assert.equal(removed[0].id, 'OtherTongue-b');
});

test('main prints JSON from bd ready and returns 0', () => {
  const lines = [];
  const run = (args) => {
    assert.deepEqual(args, ['ready', '--limit', '0', '--json']);
    return { status: 0, stdout: `Showing 1\n${JSON.stringify([ok])}` };
  };
  assert.equal(main([], { run, out: (t) => lines.push(t) }), 0);
  assert.equal(JSON.parse(lines[0]).candidates[0].id, 'OtherTongue-a');
});

test('main fails when bd fails or prints no JSON', () => {
  const err = () => {};
  assert.equal(main([], { run: () => ({ status: 1, stdout: '' }), err }), 1);
  assert.equal(main([], { run: () => ({ status: 0, stdout: 'x' }), err }), 1);
  assert.equal(main(['--bad'], { err }), 2);
});
