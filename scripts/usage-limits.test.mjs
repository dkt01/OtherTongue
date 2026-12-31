// The fixtures are made here. No test reads the files of a real account.
import assert from 'node:assert/strict';
import { execFile, spawnSync } from 'node:child_process';
import {
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  utimesSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { main, merge, report, save, stateFile } from './usage-limits.mjs';

const SCRIPT = fileURLToPath(new URL('./usage-limits.mjs', import.meta.url));
const NOW = Math.floor(Date.now() / 1000);
const HOUR = 3600;
const DAY = 86400;

function sandbox(t) {
  const root = mkdtempSync(join(tmpdir(), 'usage-limits-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  return {
    root,
    env: { CLAUDE_CONFIG_DIR: join(root, 'claude'), CODEX_HOME: join(root, 'codex') },
  };
}

const win = (used, resets) => ({ used_percentage: used, resets_at: resets });
const stored = (used, resets, seen) => ({ ...win(used, resets), seen_at: seen });

// A transcript line. The content is made up.
const entry = (time, extra = {}, type = 'assistant') =>
  `${JSON.stringify({
    type,
    timestamp: new Date(time * 1000).toISOString(),
    message: { model: 'made-up-model' },
    ...extra,
  })}\n`;

function writeTranscript(file, text, changed) {
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, text);
  if (changed !== undefined) utimesSync(file, changed, changed);
  return file;
}

// A response that is newer than each `now` of a test, so `now` is the activity time.
const transcripts = mkdtempSync(join(tmpdir(), 'usage-limits-transcript-'));
after(() => rmSync(transcripts, { recursive: true, force: true }));
const TRANSCRIPT = join(transcripts, 'transcript.jsonl');
writeTranscript(TRANSCRIPT, entry(NOW + DAY));

const statusline = (rateLimits, extra = {}) =>
  JSON.stringify({
    session_id: 'SECRET-SESSION',
    transcript_path: TRANSCRIPT,
    ...extra,
    rate_limits: rateLimits,
  });

const state = (env) => JSON.parse(readFileSync(stateFile(env), 'utf8'));

function codexLine(seen, primary, secondary, limitId = 'codex') {
  return JSON.stringify({
    timestamp: new Date(seen * 1000).toISOString(),
    type: 'event_msg',
    payload: {
      type: 'token_count',
      rate_limits: { limit_id: limitId, primary, secondary },
    },
  });
}

const codexWindow = (used, minutes, resets) => ({
  used_percent: used,
  window_minutes: minutes,
  resets_at: resets,
});
const five = (used, resets = NOW + HOUR) => codexWindow(used, 300, resets);
const week = (used, resets = NOW + DAY) => codexWindow(used, 10080, resets);

function session(env, day, name, lines, changed = NOW) {
  const file = join(env.CODEX_HOME, 'sessions', ...day.split('-'), `rollout-${name}.jsonl`);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, `${lines.join('\n')}\n`);
  utimesSync(file, changed, changed);
  return file;
}

test('with no files each window is unknown, not 0', (t) => {
  const { env } = sandbox(t);
  const out = report(env, NOW);
  for (const source of [out.claude, out.codex]) {
    for (const name of ['five_hour', 'seven_day']) {
      assert.deepEqual(source[name], {
        used_percentage: 'unknown',
        resets_at: 'unknown',
        age_seconds: 'unknown',
        reason: 'missing',
      });
    }
  }
});

test('a saved reading is reported with its reset time and age', (t) => {
  const { env } = sandbox(t);
  save(statusline({ five_hour: win(42, NOW + HOUR), seven_day: win(0, NOW + DAY) }), env, NOW - 60);
  const { claude } = report(env, NOW);
  assert.deepEqual(claude.five_hour, {
    used_percentage: 42,
    resets_at: new Date((NOW + HOUR) * 1000).toISOString(),
    age_seconds: 60,
  });
  // A real 0 stays 0.
  assert.equal(claude.seven_day.used_percentage, 0);
});

test('the state holds only the rate limits and a time', (t) => {
  const { env } = sandbox(t);
  const limits = { five_hour: { ...win(1, NOW + HOUR), account: 'SECRET' }, other: 'SECRET' };
  save(statusline(limits, { cwd: '/private/SECRET' }), env, NOW);
  assert.deepEqual(state(env), { five_hour: stored(1, NOW + HOUR, NOW) });
});

test('a session with no rate limits keeps the stored reading', (t) => {
  const { env } = sandbox(t);
  save(statusline({ five_hour: win(10, NOW + HOUR), seven_day: win(20, NOW + DAY) }), env, NOW);
  const before = state(env);
  save(JSON.stringify({ session_id: 'x' }), env, NOW + 5);
  save(statusline({}), env, NOW + 5);
  assert.deepEqual(state(env), before);
  // A window that is absent stays too.
  save(statusline({ five_hour: win(11, NOW + HOUR) }), env, NOW + 5);
  assert.deepEqual(state(env).seven_day, before.seven_day);
});

test('a newer reading replaces the stored one, also when it is lower', () => {
  const resets = NOW + HOUR;
  const old = { seven_day: stored(86, resets, NOW - 600) };
  const next = merge(old, { seven_day: win(40, resets) }, NOW, NOW);
  assert.deepEqual(next.seven_day, stored(40, resets, NOW));
});

test('a reading from older activity does not replace a newer one', () => {
  const resets = NOW + HOUR;
  const old = { five_hour: stored(50, resets, NOW - 600) };
  for (const used of [40, 50, 60]) {
    assert.deepEqual(merge(old, { five_hour: win(used, resets) }, NOW - DAY, NOW), old);
  }
});

test('newer activity with an equal value refreshes the time', () => {
  const resets = NOW + HOUR;
  const old = { five_hour: stored(50, resets, NOW - 600) };
  const next = merge(old, { five_hour: win(50, resets) }, NOW, NOW);
  assert.deepEqual(next.five_hour, stored(50, resets, NOW));
});

test('reset times that are 1 s apart are one window', () => {
  const resets = NOW + HOUR;
  const old = { five_hour: stored(50, resets, NOW - 600) };
  assert.deepEqual(merge(old, { five_hour: win(49, resets + 1) }, NOW - DAY, NOW), old);
});

test('with equal activity times the higher value wins', () => {
  const resets = NOW + HOUR;
  const old = { five_hour: stored(50, resets, NOW) };
  const after = (used) => merge(old, { five_hour: win(used, resets) }, NOW, NOW).five_hour;
  assert.deepEqual(after(40), stored(50, resets, NOW));
  assert.deepEqual(after(60), stored(60, resets, NOW));
});

test('a later window replaces the reading and an earlier window does not', () => {
  const resets = NOW + HOUR;
  const old = { five_hour: stored(50, resets, NOW - 600) };
  const after = (value, seen) => merge(old, { five_hour: value }, seen, NOW).five_hour;
  assert.deepEqual(after(win(90, resets - HOUR), NOW), stored(50, resets, NOW - 600));
  assert.deepEqual(
    after(win(2, resets + HOUR / 2), NOW - DAY),
    stored(2, resets + HOUR / 2, NOW - DAY),
  );
});

test('a session with no readable transcript saves nothing', (t) => {
  const { root, env } = sandbox(t);
  const limits = { five_hour: win(5, NOW + HOUR) };
  for (const path of [undefined, join(root, 'absent.jsonl')]) {
    save(statusline(limits, { transcript_path: path }), env, NOW);
  }
  assert.equal(report(env, NOW).claude.five_hour.reason, 'missing');
});

test('an idle session gives the time of its last response', (t) => {
  const { root, env } = sandbox(t);
  const transcript = writeTranscript(join(root, 'transcript.jsonl'), entry(NOW - 2 * HOUR), NOW);
  const limits = { five_hour: win(5, NOW + HOUR) };
  save(statusline(limits, { transcript_path: transcript }), env, NOW);
  const { five_hour: reading } = report(env, NOW).claude;
  assert.equal(reading.age_seconds, 2 * HOUR);
  assert.equal(reading.used_percentage, 'unknown');
  assert.equal(reading.reason, 'old');
});

test('a write with no API response does not replace a newer reading', (t) => {
  const { root, env } = sandbox(t);
  const resets = NOW + HOUR;
  const limits = (used) => ({ five_hour: win(used, resets) });
  save(statusline(limits(86)), env, NOW - 60);
  const synthetic = { message: { model: '<synthetic>' } };
  const text = [
    entry(NOW - HOUR),
    entry(NOW, synthetic),
    entry(NOW, { isApiErrorMessage: true, error: 'rate_limit', apiErrorStatus: 429 }),
    entry(NOW, { content: 'type "assistant"' }, 'user'),
    entry(NOW, {}, 'queue-operation'),
    '{"type":"assistant"',
  ].join('');
  const transcript = writeTranscript(join(root, 'idle.jsonl'), text, NOW);
  save(statusline(limits(40), { transcript_path: transcript }), env, NOW);
  assert.deepEqual(state(env).five_hour, stored(86, resets, NOW - 60));
});

test('a transcript with no API response saves nothing', (t) => {
  const { root, env } = sandbox(t);
  const text = entry(NOW, {}, 'user') + entry(NOW, { timestamp: 'not a time' });
  const transcript = writeTranscript(join(root, 'new.jsonl'), text);
  save(statusline({ five_hour: win(5, NOW + HOUR) }, { transcript_path: transcript }), env, NOW);
  assert.equal(report(env, NOW).claude.five_hour.reason, 'missing');
});

test('a newer response of a subagent counts', (t) => {
  const { root, env } = sandbox(t);
  const transcript = writeTranscript(join(root, 'session.jsonl'), entry(NOW - HOUR), NOW - HOUR);
  const agents = join(root, 'session', 'subagents');
  writeTranscript(join(agents, 'agent-a.jsonl'), entry(NOW - 120), NOW - 100);
  writeTranscript(join(agents, 'workflows', 'wf', 'agent-b.jsonl'), entry(NOW - 30), NOW - 30);
  // Its file is the newest one, but it holds no response.
  writeTranscript(join(agents, 'agent-c.jsonl'), entry(NOW, {}, 'user'), NOW);
  const limits = { five_hour: win(5, NOW + HOUR) };
  save(statusline(limits, { transcript_path: transcript }), env, NOW);
  assert.equal(state(env).five_hour.seen_at, NOW - 30);
});

test('record replaces a high reading with a lower one from a newer response', (t) => {
  const { root, env } = sandbox(t);
  const resets = NOW + DAY;
  save(statusline({ seven_day: win(86, resets) }), env, NOW - 600);
  const transcript = writeTranscript(join(root, 'transcript.jsonl'), entry(NOW - 60));
  const input = statusline({ seven_day: win(40, resets) }, { transcript_path: transcript });
  assert.equal(record(env, input).status, 0);
  assert.deepEqual(state(env).seven_day, stored(40, resets, NOW - 60));
});

test('an old reading and a reset window are not reported as used', (t) => {
  const { env } = sandbox(t);
  save(statusline({ five_hour: win(80, NOW + HOUR), seven_day: win(70, NOW + DAY) }), env, NOW);
  const later = report(env, NOW + 31 * 60).claude;
  assert.equal(later.five_hour.used_percentage, 'unknown');
  assert.equal(later.five_hour.reason, 'old');
  assert.equal(report(env, NOW + 31 * 60, 60).claude.five_hour.used_percentage, 80);
  const reset = report(env, NOW + HOUR, 600).claude;
  assert.equal(reset.five_hour.used_percentage, 'unknown');
  assert.equal(reset.five_hour.reason, 'reset');
  assert.equal(reset.seven_day.used_percentage, 70);
});

test('invalid values are unknown and are replaced', (t) => {
  const { env } = sandbox(t);
  const bad = [
    win(null, NOW + HOUR),
    win('5', NOW + HOUR),
    win(-1, NOW + HOUR),
    win(5, null),
    win(5, NOW + 30 * DAY),
  ];
  for (const value of bad) save(statusline({ five_hour: value }), env, NOW);
  assert.equal(report(env, NOW).claude.five_hour.reason, 'missing');
  mkdirSync(env.CLAUDE_CONFIG_DIR, { recursive: true });
  for (const text of ['not json', '{"five_hour":{"used_percentage":"9"}}']) {
    writeFileSync(stateFile(env), text);
    const reading = report(env, NOW).claude.five_hour;
    assert.equal(reading.used_percentage, 'unknown');
    assert.equal(reading.reason, 'invalid');
  }
  save(statusline({ five_hour: win(3, NOW + HOUR) }), env, NOW);
  assert.equal(report(env, NOW).claude.five_hour.used_percentage, 3);
});

function record(env, input) {
  return spawnSync(process.execPath, [SCRIPT, 'record'], {
    input,
    env: { ...process.env, ...env },
    timeout: 30_000,
  });
}

test('record copies stdin byte for byte and saves the limits', (t) => {
  const { env } = sandbox(t);
  const input = Buffer.from(
    ` {"model":"తె","transcript_path":${JSON.stringify(TRANSCRIPT)},"rate_limits":{"five_hour":{"used_percentage":7,"resets_at":${NOW + HOUR}}}}\r\n\n`,
  );
  const run = record(env, input);
  assert.equal(run.status, 0);
  assert.deepEqual(run.stdout, input);
  assert.equal(run.stderr.length, 0);
  assert.equal(state(env).five_hour.used_percentage, 7);
});

test('record passes bad and large input through and stays silent', (t) => {
  const { env } = sandbox(t);
  for (const input of [Buffer.from('not json {'), Buffer.from([0xff, 0, 0xfe]), Buffer.alloc(0)]) {
    const run = record(env, input);
    assert.deepEqual([run.status, run.stdout, run.stderr.length], [0, input, 0]);
  }
  // Valid input with limits: only its size stops the save.
  const pad = 'a'.repeat(5 * 1024 * 1024);
  const large = Buffer.from(statusline({ five_hour: win(7, NOW + HOUR) }, { pad }));
  const run = spawnSync(process.execPath, [SCRIPT, 'record'], {
    input: large,
    env: { ...process.env, ...env },
    maxBuffer: 2 * large.length,
  });
  assert.equal(run.status, 0);
  assert.ok(run.stdout.equals(large));
  assert.throws(() => state(env), { code: 'ENOENT' });
});

test('record stays silent when it cannot write the state', (t) => {
  const { root, env } = sandbox(t);
  // A file where the folder must be.
  const blocked = join(root, 'blocked');
  writeFileSync(blocked, '');
  const input = Buffer.from(statusline({ five_hour: win(7, NOW + HOUR) }));
  const run = record({ ...env, CLAUDE_CONFIG_DIR: blocked }, input);
  assert.deepEqual([run.status, run.stdout, run.stderr.length], [0, input, 0]);
});

test('many sessions that write at once leave the highest value and no other file', async (t) => {
  const { root, env } = sandbox(t);
  // One activity time for all processes. With equal times the higher value wins,
  // so the result does not depend on the order of the writes.
  const transcript = writeTranscript(join(root, 'transcript.jsonl'), entry(NOW - 60));
  await Promise.all(
    // A process that cannot get the lock in time does not save, so 9 comes often.
    [3, 9, 1, 9, 2, 9, 4, 9].map((used) => {
      const running = promisify(execFile)(process.execPath, [SCRIPT, 'record'], {
        env: { ...process.env, ...env },
      });
      running.child.stdin.end(
        statusline({ five_hour: win(used, NOW + HOUR) }, { transcript_path: transcript }),
      );
      return running;
    }),
  );
  assert.equal(state(env).five_hour.used_percentage, 9);
  assert.deepEqual(readdirSync(env.CLAUDE_CONFIG_DIR), ['othertongue-usage-limits.json']);
});

test('a lock that a stopped process left does not block the save', (t) => {
  const { env } = sandbox(t);
  mkdirSync(env.CLAUDE_CONFIG_DIR, { recursive: true });
  const lock = `${stateFile(env)}.lock`;
  writeFileSync(lock, '');
  utimesSync(lock, NOW - 60, NOW - 60);
  save(statusline({ five_hour: win(7, NOW + HOUR) }), env, NOW);
  assert.equal(state(env).five_hour.used_percentage, 7);
});

test('Codex windows are mapped by length, and other limit ids are ignored', (t) => {
  const { env } = sandbox(t);
  session(env, '2026-01-02', 'a', [
    codexLine(NOW - 120, week(30), five(12)),
    codexLine(NOW - 60, null, null, 'premium'),
  ]);
  const { codex } = report(env, NOW);
  assert.equal(codex.five_hour.used_percentage, 12);
  assert.equal(codex.seven_day.used_percentage, 30);
  assert.equal(codex.five_hour.age_seconds, 120);
});

test('Codex takes the newest reading, also when the newest file has none', (t) => {
  const { env } = sandbox(t);
  // A resumed session in an old date folder.
  session(env, '2026-01-01', 'resumed', [codexLine(NOW - 30, five(55), week(56))], NOW - 30);
  session(env, '2026-09-01', 'other', [codexLine(NOW - 300, five(10), week(11))], NOW - 20);
  session(env, '2026-09-02', 'new', ['{"type":"session_meta","payload":{}}'], NOW);
  const { codex } = report(env, NOW);
  assert.equal(codex.five_hour.used_percentage, 55);
  assert.equal(codex.seven_day.used_percentage, 56);
});

test('Codex reads back over long lines and a half written last line', (t) => {
  const { env } = sandbox(t);
  const long = JSON.stringify({ type: 'response_item', text: 'x'.repeat(700 * 1024) });
  session(env, '2026-01-02', 'long', [codexLine(NOW - 10, five(21), week(22)), long, '{"tok']);
  assert.equal(report(env, NOW).codex.five_hour.used_percentage, 21);
});

test('Codex invalid, reset and old readings are unknown', (t) => {
  const { env } = sandbox(t);
  session(env, '2026-01-02', 'a', [codexLine(NOW - 2 * HOUR, five(90, NOW - HOUR), week('x'))]);
  const { codex } = report(env, NOW);
  assert.equal(codex.five_hour.used_percentage, 'unknown');
  assert.equal(codex.five_hour.reason, 'reset');
  assert.equal(codex.seven_day.used_percentage, 'unknown');
  assert.equal(codex.seven_day.reason, 'invalid');
});

test('the command prints JSON with no path or id', (t) => {
  const { root, env } = sandbox(t);
  save(statusline({ five_hour: win(7, NOW + HOUR) }), env, NOW);
  session(env, '2026-01-02', 'SECRET-SESSION', [codexLine(NOW, five(8), week(9))]);
  const run = spawnSync(process.execPath, [SCRIPT], {
    env: { ...process.env, ...env },
    encoding: 'utf8',
  });
  assert.equal(run.status, 0);
  assert.equal(run.stderr, '');
  const out = JSON.parse(run.stdout);
  assert.equal(out.claude.five_hour.used_percentage, 7);
  assert.equal(out.codex.seven_day.used_percentage, 9);
  assert.ok(!run.stdout.includes('SECRET'));
  assert.ok(!run.stdout.includes(root.split(/[\\/]/).at(-1)));
});

test('wrong arguments give code 2 and are not repeated', () => {
  for (const args of [['/private/path'], ['--max-age'], ['--max-age', '0'], ['--max-age', 'x']]) {
    const lines = [];
    assert.equal(
      main(args, {}, assert.fail, (line) => lines.push(line)),
      2,
    );
    assert.ok(!lines.join('').includes('private'));
  }
});

test('--max-age sets the limit', (t) => {
  const { env } = sandbox(t);
  const lines = [];
  assert.equal(
    main(['--max-age', '5'], env, (line) => lines.push(line)),
    0,
  );
  assert.equal(JSON.parse(lines[0]).max_age_minutes, 5);
});
