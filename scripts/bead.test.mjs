import assert from 'node:assert/strict';
import { test } from 'node:test';
import { formatBead, main } from './bead.mjs';
// PR 634 owned package.json when this was added, so test:scripts runs these tests from here.
// Remove this import when test:scripts lists bead-result.test.mjs.
import './bead-result.test.mjs';

const bead = {
  id: 'OtherTongue-x',
  title: 'A title',
  status: 'open',
  priority: 2,
  issue_type: 'task',
  labels: ['human', 'factory'],
  defer_until: '2027-01-01T00:00:00Z',
  description: 'Line one   \n\n\n\nLine two',
  design: 'Decision record',
  acceptance_criteria: '- criterion',
  notes: [
    'dispatched 2026-11-30T00:00:00Z claude session ccc (stacked on OtherTongue-z)',
    'dispatched 2026-12-01T00:00:00Z claude session aaa',
    'Human 2026-12-01: "yes"',
    'dispatched 2026-12-02T00:00:00Z codex session bbb',
  ].join('\n'),
  dependencies: [
    { id: 'OtherTongue-e', title: 'Epic', status: 'open', dependency_type: 'parent-child' },
    { id: 'OtherTongue-a', title: 'Done work', status: 'closed', dependency_type: 'blocks' },
    { id: 'OtherTongue-b', title: 'Open blocker', status: 'open', dependency_type: 'blocks' },
  ],
  dependents: [
    { id: 'OtherTongue-c', title: 'Later', status: 'closed', dependency_type: 'discovered-from' },
  ],
  comments: [{ author: 'dkt01', created_at: '2026-12-02T00:00:00Z', text: 'a comment' }],
};

test('prints every text field in full, without padding', () => {
  const text = formatBead(bead);
  assert.match(text, /^# OtherTongue-x \| open \| P2 \| task\nA title\n/);
  assert.match(text, /## Description\nLine one\n\nLine two\n## Design\nDecision record/);
  assert.match(text, /## Acceptance criteria\n- criterion/);
  assert.match(text, /Human 2026-12-01: "yes"/);
  assert.match(text, /dkt01 2026-12-02T00:00:00Z: a comment/);
  assert.match(text, /^labels: human, factory$/m);
  assert.match(text, /^defer_until: 2027-01-01T00:00:00Z$/m);
});

test('shows the title of an open link and only the id of a closed one', () => {
  const text = formatBead(bead);
  assert.match(text, /^parent: OtherTongue-e \[open\] Epic$/m);
  assert.match(text, /^depends on: OtherTongue-b \[open\] Open blocker$/m);
  assert.match(text, /^depends on \(closed\): OtherTongue-a$/m);
  assert.match(text, /^discovered here \(closed\): OtherTongue-c$/m);
  assert.doesNotMatch(text, /Done work|Later/);
});

test('shows only the last dispatch line', () => {
  const text = formatBead(bead);
  assert.doesNotMatch(text, /session aaa/);
  assert.match(text, /codex session bbb/);
  // A dispatch line with more text can hold a fact, so it stays.
  assert.match(text, /session ccc \(stacked on OtherTongue-z\)/);
  assert.match(text, /\(1 earlier dispatch lines not shown: bd show OtherTongue-x\)/);
});

const ok = (b = bead) => ({ status: 0, stdout: JSON.stringify([b]), stderr: '' });
const missing = { status: 1, stdout: '{"error":"no issues"}', stderr: '' };
const timeout = { error: { code: 'ETIMEDOUT' } };

/** Runs main with one result of bd for each call. A call takes `ms` of a false clock. */
function runSteps(ids, steps) {
  const seen = { args: [], timeouts: [], out: [], err: [] };
  let clock = 0;
  seen.code = main(ids, {
    run: (args, limit) => {
      const [result, ms = 0] = steps[seen.args.length];
      seen.args.push(args);
      seen.timeouts.push(limit);
      clock += ms;
      return result;
    },
    out: (text) => seen.out.push(text),
    err: (text) => seen.err.push(text),
    now: () => clock,
  });
  return seen;
}

test('reads one bead in each call, with the dependents and the comments', () => {
  const seen = runSteps(['x', 'y'], [[ok()], [ok({ ...bead, id: 'OtherTongue-y' })]]);
  assert.equal(seen.code, 0);
  assert.deepEqual(seen.args, [
    ['show', 'x', '--json', '--include-dependents', '--include-comments'],
    ['show', 'y', '--json', '--include-dependents', '--include-comments'],
  ]);
  assert.match(seen.out[0], /^# OtherTongue-x /);
  assert.match(seen.out[1], /^\n# OtherTongue-y /);
});

test('reads the other beads when an id is missing', () => {
  const noted = { ...missing, stderr: 'Issue nope not found\n' };
  const seen = runSteps(['nope', 'x'], [[noted], [ok()]]);
  assert.equal(seen.code, 1);
  assert.deepEqual(seen.err, ['Issue nope not found']);
  assert.equal(seen.out.length, 1);

  assert.deepEqual(runSteps(['nope'], [[missing]]).err, ['{"error":"no issues"}']);
});

test('tries again once when bd times out, then succeeds', () => {
  const seen = runSteps(['x'], [[timeout, 55_000], [ok()]]);
  assert.equal(seen.code, 0);
  assert.deepEqual(seen.timeouts, [55_000, 55_000]);
  assert.equal(seen.out.length, 1);
});

test('keeps the beads that it read and names the others when bd is slow', () => {
  const seen = runSteps(
    ['x', 'y', 'z'],
    [
      [ok(), 20_000],
      [timeout, 55_000],
      [timeout, 35_000],
    ],
  );
  assert.equal(seen.code, 1);
  assert.deepEqual(seen.timeouts, [55_000, 55_000, 35_000]);
  assert.equal(seen.out.length, 1);
  assert.equal(
    seen.err.at(-1),
    'bead: no time left. Not read: y z. Run node scripts/bead.mjs y z again. ' +
      'If it fails again, run bd show y to see the problem.',
  );
});

test('starts no call when the time is almost used', () => {
  const seen = runSteps(['x', 'y'], [[ok(), 106_000]]);
  assert.equal(seen.code, 1);
  assert.equal(seen.args.length, 1);
  assert.match(seen.err.at(-1), /Not read: y\./);
});

test('gives a clear error when bd prints no JSON', () => {
  const seen = runSteps(['x'], [[{ status: 0, stdout: '', stderr: '' }]]);
  assert.equal(seen.code, 1);
  assert.deepEqual(seen.out, []);
  assert.match(seen.err[0], /^bead: bd did not print valid JSON\. Run bd show x /);
});

test('says that bd found no bead when the reply is an empty list', () => {
  const seen = runSteps(['x'], [[{ status: 0, stdout: '[]', stderr: '' }]]);
  assert.equal(seen.code, 1);
  assert.deepEqual(seen.out, []);
  assert.deepEqual(seen.err, ['bead: bd found no bead for x.']);
});

test('stops at the first id when bd cannot start', () => {
  const seen = runSteps(['x', 'y'], [[{ error: { code: 'ENOENT' } }]]);
  assert.equal(seen.code, 1);
  assert.equal(seen.args.length, 1);
  assert.deepEqual(seen.err, ['bead: could not run bd (ENOENT)']);
});

test('gives help and refuses a flag', () => {
  assert.equal(runSteps(['--help'], []).code, 0);
  assert.equal(runSteps([], []).code, 2);
  assert.equal(runSteps(['x', '--json'], []).code, 2);
});
