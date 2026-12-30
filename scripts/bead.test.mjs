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

function run(ids, result) {
  const lines = { args: [], out: [], err: [] };
  const code = main(ids, {
    run: (args) => {
      lines.args.push(args);
      return result;
    },
    out: (text) => lines.out.push(text),
    err: (text) => lines.err.push(text),
  });
  return { code, ...lines };
}

test('fails and keeps the error text of bd when an id is missing', () => {
  const some = run(['x', 'nope'], {
    status: 0,
    stdout: JSON.stringify([bead]),
    stderr: 'Issue nope not found\n',
  });
  assert.equal(some.code, 1);
  assert.deepEqual(some.err, ['Issue nope not found']);
  assert.equal(some.out.length, 1);

  const none = run(['nope'], { status: 1, stdout: '{"error":"no issues"}', stderr: '' });
  assert.equal(none.code, 1);
  assert.deepEqual(none.err, ['{"error":"no issues"}']);
});

test('asks bd for the dependents and the comments', () => {
  const { code, args } = run(['x'], { status: 0, stdout: JSON.stringify([bead]), stderr: '' });
  assert.equal(code, 0);
  assert.deepEqual(args, [['show', 'x', '--json', '--include-dependents', '--include-comments']]);
});

const timeout = { error: { code: 'ETIMEDOUT' } };

/** Runs main with a list of results for bd. Counts the calls to bd. */
function runCounted(results) {
  const seen = { out: [], err: [], calls: 0 };
  const code = main(['x'], {
    run: () => {
      const result = results[seen.calls];
      seen.calls += 1;
      return result;
    },
    out: (text) => seen.out.push(text),
    err: (text) => seen.err.push(text),
  });
  return { ...seen, code };
}

test('tries again once when bd times out, then succeeds', () => {
  const seen = runCounted([timeout, { status: 0, stdout: JSON.stringify([bead]), stderr: '' }]);
  assert.equal(seen.code, 0);
  assert.equal(seen.calls, 2);
  assert.equal(seen.out.length, 1);
});

test('exits with 1 after two timeouts', () => {
  const seen = runCounted([timeout, timeout]);
  assert.equal(seen.code, 1);
  assert.equal(seen.calls, 2);
  assert.equal(seen.out.length, 0);
  assert.equal(
    seen.err.at(-1),
    'bead: bd timed out twice (55 s each). Run bd show x to see the problem.',
  );
});

test('gives a clear error when bd prints no JSON', () => {
  const empty = run(['x'], { status: 0, stdout: '', stderr: '' });
  assert.equal(empty.code, 1);
  assert.deepEqual(empty.out, []);
  assert.match(empty.err[0], /^bead: bd did not print valid JSON\. Run bd show x /);
});

test('gives help and refuses a flag', () => {
  assert.equal(run(['--help']).code, 0);
  assert.equal(run([]).code, 2);
  assert.equal(run(['x', '--json']).code, 2);
});
