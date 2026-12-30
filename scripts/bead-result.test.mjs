import assert from 'node:assert/strict';
import { test } from 'node:test';
import { main } from './bead-result.mjs';

const AT = '2026-12-30T12:00:00.000Z';

/** Runs main with a stub bd. `record` is an object, or the raw text of the file. */
function call(
  record,
  { argv = ['OtherTongue-x', 'r.json'], env, read, reply = { status: 0 } } = {},
) {
  const calls = [];
  const errors = [];
  const code = main(argv, {
    run: (args) => (calls.push(args), reply),
    out: () => {},
    err: (line) => errors.push(line),
    env: env ?? { CLAUDE_CODE_SESSION_ID: 'claude-1', CODEX_THREAD_ID: 'codex-1' },
    now: () => new Date(AT),
    read: read ?? (() => (typeof record === 'string' ? record : JSON.stringify(record))),
  });
  return { code, calls, errors: errors.join('\n') };
}

/** The metadata and the note of the only bd call. */
function written({ code, calls, errors }) {
  assert.equal(code, 0, errors);
  assert.equal(calls.length, 1);
  const [command, id, ...rest] = calls[0];
  assert.deepEqual([command, id], ['update', 'OtherTongue-x']);
  const metadata = {};
  let note = null;
  for (let i = 0; i < rest.length; i += 2) {
    if (rest[i] === '--append-notes') note = rest[i + 1];
    else {
      assert.equal(rest[i], '--set-metadata');
      const [key, value] = rest[i + 1].split('=');
      metadata[key] = value;
    }
  }
  return { metadata, note };
}

const ready = { result: 'ready', pr: 7, after_merge: [] };
const question = {
  result: 'question',
  question: 'Which\none?\n\n  Say.',
  options: ['A', 'B'],
  recommendation: 'A',
};
const stopped = { result: 'stopped', reason: 'The gate fails.' };

const keys = (result, pr, after) => ({
  result,
  result_pr: pr,
  result_session: 'claude-1',
  result_at: AT,
  result_after_merge: after,
});

test('a ready record with no step left has metadata and no note', () => {
  const { metadata, note } = written(call(ready));
  assert.deepEqual(metadata, keys('ready', '7', 'none'));
  assert.equal(note, null);
});

test('a ready record lists each step after the merge', () => {
  const { metadata, note } = written(call({ ...ready, after_merge: ['Run\nit', 'Check it'] }));
  assert.equal(metadata.result_after_merge, 'steps');
  assert.equal(note, `result ${AT}\nAfter merge: Run it\nAfter merge: Check it\nend result`);
});

test('a question record has one line for each field', () => {
  const { metadata, note } = written(
    call({ ...question, pr: null, unsaved: ['src/a.rs'], after_merge: ['Deploy'] }),
  );
  assert.deepEqual(metadata, keys('question', 'none', 'steps'));
  assert.equal(
    note,
    [
      `result ${AT}`,
      'Question: Which one? Say.',
      'Option 1: A',
      'Option 2: B',
      'Recommendation: A',
      'Not saved: src/a.rs',
      'After merge: Deploy',
      'end result',
    ].join('\n'),
  );
});

test('a stopped record has the reason', () => {
  const { metadata, note } = written(call({ ...stopped, pr: 9 }));
  assert.deepEqual(metadata, keys('stopped', '9', 'none'));
  assert.equal(note, `result ${AT}\nReason: The gate fails.\nend result`);
});

test('takes the session id from --session, then Claude Code, then Codex', () => {
  const session = (options) => written(call(ready, options)).metadata.result_session;
  assert.equal(session({ argv: ['OtherTongue-x', 'r.json', '--session', 's-9'] }), 's-9');
  assert.equal(session({}), 'claude-1');
  assert.equal(session({ env: { CODEX_THREAD_ID: 'codex-1' } }), 'codex-1');
});

test('accepts a file with a byte order mark', () => {
  written(call(`\uFEFF${JSON.stringify(ready)}`));
});

test('refuses an invalid record and does not call bd', () => {
  const invalid = [
    'not json',
    '[]',
    'null',
    {},
    { result: 'done' },
    { result: 'toString' },
    { ...ready, extra: 1 },
    { ...ready, reason: 'x' },
    { ...ready, unsaved: [] },
    { ...ready, pr: null },
    { ...ready, pr: '7' },
    { ...ready, pr: 0 },
    { ...ready, pr: 1.5 },
    { result: 'ready', pr: 7 },
    { ...ready, after_merge: 'none' },
    { ...ready, after_merge: [' '] },
    { ...ready, after_merge: null },
    { ...question, reason: 'x' },
    { ...question, question: ' \n ' },
    { ...question, recommendation: undefined },
    { ...question, options: undefined },
    { ...question, options: ['A'] },
    { ...question, options: ['A', 'B', 'C', 'D', 'E'] },
    { ...question, options: ['A', ' A '] },
    { ...question, options: ['A', ''] },
    { ...question, options: ['A', 2] },
    { ...stopped, reason: '' },
    { ...stopped, question: 'x' },
    { ...stopped, unsaved: 'x' },
  ];
  for (const record of invalid) {
    const { code, calls } = call(record);
    assert.deepEqual([code, calls.length], [2, 0], JSON.stringify(record));
  }
});

test('refuses wrong arguments and a missing session id', () => {
  const wrong = [
    { argv: [] },
    { argv: ['OtherTongue-x'] },
    { argv: ['bad id', 'r.json'] },
    { argv: ['OtherTongue-x', 'r.json', 'more'] },
    { argv: ['OtherTongue-x', 'r.json', '--force'] },
    { argv: ['OtherTongue-x', 'r.json', '--session', 'a b'] },
    { argv: ['OtherTongue-x', 'r.json', '--session='] },
    { env: {} },
  ];
  for (const options of wrong) {
    const { code, calls } = call(ready, options);
    assert.deepEqual([code, calls.length], [2, 0], JSON.stringify(options));
  }
});

test('says "as JSON" only for a parse error', () => {
  const read = () => {
    throw new Error('ENOENT');
  };
  const missing = call(ready, { read });
  assert.deepEqual([missing.code, missing.calls.length], [2, 0]);
  assert.match(missing.errors, /cannot read r\.json: ENOENT/);
  assert.match(call('not json').errors, /cannot read r\.json as JSON:/);
});

test('gives an error when bd fails or times out', () => {
  const failed = call(ready, { reply: { status: 1, stderr: 'no issue found\n' } });
  assert.equal(failed.code, 1);
  assert.match(failed.errors, /bd failed: no issue found/);
  const slow = call(ready, { reply: { error: { code: 'ETIMEDOUT' } } });
  assert.equal(slow.code, 1);
  assert.match(slow.errors, /timed out/);
  assert.equal(call(ready, { reply: { error: { code: 'ENOENT' } } }).code, 1);
});

test('prints the help', () => {
  const { code, calls } = call(ready, { argv: ['--help'] });
  assert.deepEqual([code, calls.length], [0, 0]);
});
