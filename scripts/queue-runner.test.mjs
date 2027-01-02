import assert from 'node:assert/strict';
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  utimesSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { ANSWERED_SAFETY_LINE, LAUNCH_FLAGS, SAFETY_LINE, launchArgs } from './claude-launch.mjs';
import {
  RefusedCommandError,
  USAGE_COMMAND,
  assertAllowed,
  guarded,
  withoutSessionEnv,
} from './queue-exec.mjs';
import { openQuestions } from './queue-questions.mjs';
import {
  runPass,
  runRunner,
  startDetached,
  statuslineWarning,
  stopRunner,
  takeRunnerLock,
} from './queue-runner.mjs';
import { newMemory } from './queue-sessions.mjs';
import { parseUsage, readUsage } from './queue-sources.mjs';
import { printedId, sessionName, usageReason } from './queue-start.mjs';
import {
  newEntry,
  processStartTime,
  queueDirFor,
  queuePaths,
  readQueue,
  retryEntry,
  updateQueue,
} from './queue-store.mjs';

// No test starts a real Claude session or touches the real queue folder: each
// command is a fake, and each folder is temporary.

const roots = [];
after(() =>
  roots.forEach((root) => rmSync(root, { recursive: true, force: true, maxRetries: 10 })),
);

function temporary() {
  const root = mkdtempSync(join(tmpdir(), 'ot-runner-'));
  roots.push(root);
  return root;
}

const alive = (pid) => (pid === process.pid ? 'me' : null);
const AT = new Date('2026-12-30T12:00:00Z');
const ID = (short) => `OtherTongue-${short}`;
const fine = (over = {}) => ({ used_percentage: 10, age_seconds: 5, ...over });

const bead = (short, over = {}) => ({
  id: ID(short),
  title: `Title of ${short}`,
  status: 'open',
  issue_type: 'task',
  labels: [],
  acceptance_criteria: '1. Works.',
  notes: '',
  dependencies: [],
  ...over,
});

/**
 * A queue with fake sources. `world` is what the fake commands answer, so a test
 * changes it between two passes. `claude --bg` adds a session to it.
 */
function fixture(entries, over = {}) {
  const root = temporary();
  const primary = join(root, 'OtherTongue');
  const dir = queueDirFor(primary);
  const world = {
    sessions: [],
    beads: entries.map((e) => bead(e.short)),
    prs: [],
    codex: '',
    usage: { five_hour: fine(), seven_day: fine() },
    worktrees: `worktree ${primary}\nHEAD 0\n`,
    // The primary checkout, the merged PRs and what the cleanup script reports.
    branch: 'main',
    status: '',
    merged: [],
    cleanup: [{ status: 'removed' }],
    fail: {},
    now: AT.getTime(),
    // state.json of each job, and each PR that left the open list.
    jobs: {},
    views: {},
    // What `claude stop` does: the real one leaves the session listed with no pid.
    stop: (session) => {
      delete session.pid;
      delete session.status;
      session.state = 'stopped';
    },
    launch: (name, session) => {
      world.sessions.push(session);
      return { status: 0, stdout: `backgrounded · ${session.id} · ${name}\n` };
    },
    ...over,
  };
  const calls = [];
  let started = 0;
  const ok = (stdout = '') => ({ status: 0, stdout, stderr: '' });
  const run = (program, args) => {
    calls.push([program, ...args]);
    let key = program === 'claude' && args[0] === '--bg' ? 'launch' : program;
    if (program === 'git' && (args.includes('fetch') || args.includes('pull'))) {
      key = args.includes('fetch') ? 'fetch' : 'pull';
    }
    if (world.fail[key]) return { status: null, stdout: '', error: { code: 'ETIMEDOUT' } };
    if (key === 'launch') {
      const n = ++started;
      const session = {
        id: `aaaaaaa${n}`,
        sessionId: `session-${n}`,
        name: args[2],
        cwd: primary,
        pid: 100 + n,
        state: 'working',
        status: 'busy',
      };
      return world.launch(args[2], session);
    }
    if (program === 'claude' && args[0] === 'stop') {
      const session = world.sessions.find((s) => s.id === args[1]);
      if (session) world.stop(session);
      return ok();
    }
    if (program === 'claude' && args[0] === '-p') {
      const output = { num_turns: 0, total_cost_usd: 0, result: '', ...world.onDemand };
      // onDemandRaw replaces the whole result of the command.
      return world.onDemandRaw ?? ok(JSON.stringify(output));
    }
    if (program === 'claude') return ok(JSON.stringify(world.sessions));
    if (program === 'gh' && args[1] === 'view') {
      const view = world.views[args[2]];
      if (view) return ok(JSON.stringify(view));
      const stderr = 'GraphQL: Could not resolve to a PullRequest with the number.';
      return { status: 1, stdout: '', stderr };
    }
    if (program === 'bd' && args.includes('list')) return ok(JSON.stringify(world.beads));
    if (program === 'bd' && args[1] === 'close') {
      world.beads.find((b) => b.id === args[2]).status = 'closed';
      return ok();
    }
    if (program === 'bd') return ok();
    if (program === 'gh' && args[3] === 'merged') {
      return ok(JSON.stringify(world.merged.map((pr) => ({ isCrossRepository: false, ...pr }))));
    }
    if (program === 'gh') {
      return ok(JSON.stringify(world.prs.map((pr) => ({ isCrossRepository: false, ...pr }))));
    }
    if (program === 'git' && args.includes('--show-current')) return ok(`${world.branch}\n`);
    if (program === 'git' && args.includes('status')) return ok(world.status);
    if (program === 'git') return ok(world.worktrees);
    if (program === 'node' && args[0] === 'scripts/cleanup-apply.mjs') {
      return ok(JSON.stringify({ results: world.cleanup }));
    }
    if (program === 'node') return ok(JSON.stringify({ claude: world.usage }));
    if (program === 'powershell.exe') return ok(world.codex);
    throw new Error(`unexpected command ${program} ${args[0]}`);
  };
  const logged = [];
  const ctx = {
    dir,
    primary,
    platform: 'win32',
    env: {},
    now: () => new Date(world.now),
    readText: (file) => {
      const job = world.jobs[file.split(/[\\/]/).at(-2)];
      if (!job) throw new Error('no such file');
      return JSON.stringify(job);
    },
    exec: guarded(run),
    queue: () => readQueue(dir),
    update: (apply) => updateQueue(dir, apply, { processStart: alive }),
    log: (record) => logged.push(record),
    out: () => {},
    err: () => {},
    shouldStop: () => false,
    processStart: alive,
  };
  const change = (apply) => updateQueue(dir, apply, { processStart: alive });
  mkdirSync(dir, { recursive: true });
  change((queue) => {
    queue.entries = entries.map((e) => ({
      ...newEntry({
        bead: ID(e.short),
        areas: e.areas ?? [`dir-${e.short}`],
        added: AT.toISOString(),
        state: e.state ?? 'queued',
        reason: null,
      }),
      ...e.fields,
    }));
  });
  const memory = newMemory();
  const pass = async (times = 1) => {
    for (let i = 0; i < times; i++) await runPass(ctx, memory);
  };
  const entry = (short) => readQueue(dir).entries.find((e) => e.bead === ID(short));
  const launches = () => calls.filter((c) => c[0] === 'claude' && c[1] === '--bg');
  // Passes of the real interval until this many minutes are gone.
  const wait = async (minutes) => {
    for (let waited = 0; waited < minutes; waited += 2) {
      world.now += 2 * 60_000;
      await pass();
    }
  };
  const stops = () => calls.filter((c) => c[0] === 'claude' && c[1] === 'stop').map((c) => c[2]);
  return {
    dir,
    primary,
    world,
    calls,
    logged,
    ctx,
    memory,
    pass,
    wait,
    entry,
    change,
    launches,
    stops,
  };
}

/** A live session that the queue did not start. */
const foreign = (primary, over = {}) => ({
  id: 'bbbbbbbb',
  sessionId: 'foreign',
  name: 'by hand',
  cwd: primary,
  pid: 7,
  state: 'blocked',
  status: 'idle',
  ...over,
});

const runningEntry = (short, over = {}) => ({
  short,
  state: 'running',
  fields: {
    resume: true,
    session: { id: 'cccccccc', sessionId: 'mine', name: `${short} q1`, noted: true },
  },
  ...over,
});

test('a pass starts an entry with the shared flags and writes the dispatched note', async () => {
  const q = fixture([{ short: 'a', fields: { answer: null } }]);
  await q.pass();
  const [launch] = q.launches();
  assert.equal(launch[2], '-n');
  assert.equal(launch[3], `a Title of q${AT.getTime() / 1000}`);
  assert.deepEqual(launch.slice(4, -1), LAUNCH_FLAGS);
  const prompt = launch.at(-1);
  assert.ok(prompt.startsWith(`/build-bead ${ID('a')}\n`), prompt);
  assert.match(prompt, /The factory queue started this session\. Do not open a question dialog\./);
  assert.ok(prompt.endsWith(SAFETY_LINE));
  assert.equal(q.entry('a').state, 'running');
  assert.equal(q.entry('a').resume, true);
  assert.deepEqual(q.entry('a').session, {
    id: 'aaaaaaa1',
    sessionId: 'session-1',
    name: launch[3],
    noted: true,
  });
  const note = q.calls.find((c) => c.includes('--append-notes'));
  assert.equal(note.at(-1), 'dispatched 2026-12-30T12:00:00Z claude session aaaaaaa1');
});

test('the prompt names the running areas and quotes the answer', async () => {
  const q = fixture(
    [
      runningEntry('a'),
      { short: 'b', fields: { answer: { text: 'Use B.', date: '2026-12-29', got: false } } },
    ],
    {},
  );
  q.world.beads[1].labels = ['human'];
  q.world.sessions = [foreign(q.primary, { id: 'cccccccc', sessionId: 'mine', status: 'idle' })];
  await q.pass();
  const prompt = q.launches()[0].at(-1);
  assert.match(prompt, /- a: dir-a/);
  assert.match(prompt, /2026-12-29/);
  assert.match(prompt, /\nUse B\.\n/);
  // The prompt does not both require and forbid the removal of the label.
  assert.ok(prompt.endsWith(ANSWERED_SAFETY_LINE));
  assert.ok(!prompt.includes(SAFETY_LINE));
  assert.equal(q.entry('b').answer.got, true);
});

test('sessions from outside the queue count toward the maximum, in any state', async () => {
  const q = fixture([{ short: 'a' }, { short: 'b' }]);
  q.world.beads.push(bead('x'), bead('y'), bead('z'));
  q.world.sessions = [
    foreign(q.primary, { name: 'x work', state: 'done' }),
    // No bead, so it does not count.
    foreign(q.primary, { id: 'd', name: 'some chat' }),
    // No process, so it is not live.
    foreign(q.primary, { id: 'e', name: 'z old', pid: undefined }),
  ];
  q.world.codex = JSON.stringify([
    { Name: 'codex.exe', ProcessId: 1, CommandLine: 'codex exec $build-bead OtherTongue-y' },
    { Name: 'codex-app-server.exe', ProcessId: 2, CommandLine: 'x OtherTongue-z' },
    { Name: 'codex.exe', ProcessId: 3, CommandLine: 'codex app-server OtherTongue-x' },
  ]);
  q.change((queue) => {
    queue.settings.max = 3;
  });
  await q.pass();
  assert.equal(q.launches().length, 1);
  assert.equal(q.entry('a').state, 'running');
  assert.match(q.entry('b').reason, /3 bead sessions are live, and the maximum is 3/);
});

test('a live session of the bead blocks the start, by name, folder or note', async () => {
  const root = temporary();
  const cases = [
    (q) => foreign(q.primary, { name: 'fix a again' }),
    (q) => foreign(q.primary, { cwd: join(q.primary, '..', 'OtherTongue-wt', 'a', 'apps') }),
    (q) => {
      q.world.beads[0].notes = 'dispatched 2026-12-29T00:00:00Z claude session bbbbbbbb';
      return foreign(root);
    },
  ];
  for (const live of cases) {
    const q = fixture([{ short: 'a', fields: { resume: true } }]);
    q.world.sessions = [live(q)];
    await q.pass();
    assert.equal(q.launches().length, 0);
    assert.match(q.entry('a').reason, /a live session works on the bead: bbbbbbbb/);
  }
});

test('each start check keeps the entry with its reason, and the next one starts', async () => {
  const cases = [
    [{ status: 'in_progress' }, /claimed.*run retry/],
    [{ notes: 'dispatched 2026-12-29T00:00:00Z codex session x' }, /dispatched note/],
    [{ notes: 'stacked on OtherTongue-z' }, /stacked bead/],
    [{ labels: ['human'] }, /label human/],
    [{ acceptance_criteria: '' }, /no acceptance criteria/],
    [{ dependencies: [{ type: 'blocks', depends_on_id: ID('z') }] }, /blocked by OtherTongue-z/],
  ];
  for (const [over, reason] of cases) {
    const q = fixture([{ short: 'a' }, { short: 'b' }]);
    q.world.beads = [bead('a', over), bead('b'), bead('z')];
    await q.pass();
    assert.match(q.entry('a').reason, reason);
    assert.equal(q.entry('a').state, 'queued');
    assert.equal(q.entry('b').state, 'running');
  }
});

test('with resume, the own claim, PR and note do not block', async () => {
  const q = fixture([{ short: 'a', areas: ['docs'], fields: { resume: true } }]);
  q.world.beads = [
    bead('a', {
      status: 'in_progress',
      notes: 'dispatched 2026-12-29T00:00:00Z claude session old',
    }),
  ];
  q.world.prs = [{ number: 5, headRefName: 'bead/a-x', files: [{ path: 'docs/x.md' }] }];
  await q.pass();
  assert.equal(q.entry('a').state, 'running');
  assert.equal(q.entry('a').pr, 5);
});

test('areas are compared both ways with other entries and open PRs', async () => {
  const q = fixture([
    runningEntry('a', { areas: ['scripts/q'] }),
    { short: 'b', areas: ['scripts'] },
    { short: 'c', areas: ['apps/web/src'] },
    { short: 'd', areas: ['new-adr'] },
    { short: 'e', areas: ['content'] },
  ]);
  q.world.sessions = [foreign(q.primary, { id: 'cccccccc', sessionId: 'mine' })];
  q.world.prs = [
    {
      number: 9,
      headRefName: 'bead/zzz-x',
      changedFiles: 2,
      files: [
        { path: 'apps/web', changeType: 'MODIFIED' },
        { path: 'docs/adr/0099-x.md', changeType: 'ADDED' },
      ],
    },
  ];
  await q.pass();
  assert.match(q.entry('b').reason, /area scripts is taken by OtherTongue-a/);
  assert.match(q.entry('c').reason, /area apps\/web\/src is changed by open PR #9/);
  assert.match(q.entry('d').reason, /area new-adr is changed by open PR #9/);
  assert.equal(q.entry('e').state, 'running');
});

test('a PR with more files than gh pr list gives is read with gh pr diff', async () => {
  const q = fixture([{ short: 'a', areas: ['late/file'] }]);
  q.world.prs = [{ number: 9, headRefName: 'x', changedFiles: 101, files: [] }];
  const exec = q.ctx.exec;
  q.ctx.exec = (program, args, options) =>
    args[1] === 'diff' ? { status: 0, stdout: 'late/file\nother\n' } : exec(program, args, options);
  await q.pass();
  assert.match(q.entry('a').reason, /open PR #9/);
});

test('nothing starts at a usage limit, and an old reading at the limit still counts', async () => {
  const q = fixture([{ short: 'a' }]);
  q.world.usage = {
    five_hour: fine({
      used_percentage: 85,
      age_seconds: 90_000,
      resets_at: '2026-12-30T15:00:00Z',
    }),
    seven_day: fine(),
  };
  await q.pass();
  assert.equal(q.launches().length, 0);
  assert.match(q.entry('a').reason, /5-hour window is at 85% \(limit 80%\) until /);
});

test('an unknown usage starts one probe, and none while a Claude session is busy', async () => {
  const unknown = { used_percentage: 'unknown', reason: 'missing' };
  const q = fixture([{ short: 'a' }, { short: 'b' }]);
  q.world.usage = { five_hour: unknown, seven_day: unknown };
  q.world.sessions = [foreign(q.primary, { status: 'busy' })];
  await q.pass();
  assert.equal(q.launches().length, 0);
  assert.match(q.entry('a').reason, /a Claude session is busy/);
  q.world.sessions = [foreign(q.primary)];
  await q.pass();
  assert.equal(q.launches().length, 1);
  await q.pass();
  assert.equal(q.launches().length, 1);
  // A real reading of both windows permits more.
  q.world.usage = { five_hour: fine(), seven_day: fine() };
  await q.pass();
  assert.equal(q.launches().length, 2);
});

const usageText = (session, week) =>
  [
    'You are currently using your subscription to power your Claude Code usage',
    '',
    `Current session: ${session}`,
    `Current week (all models): ${week}`,
    'Current week (Fable): 55% used · resets Jan 2, 7am (America/New_York)',
  ].join('\n');

test('parseUsage reads the percentage and the reset time of both windows', () => {
  const now = Date.parse('2026-12-31T20:00:00Z') / 1000;
  const text = usageText(
    '12% used · 2h 30m of 5h · resets 5:30pm (America/New_York)',
    '34% used · day 5 of 7 · resets Jan 2, 7am (America/New_York)',
  );
  assert.deepEqual(parseUsage(text, now), {
    five_hour: { used_percentage: 12, resets_at: '2026-12-31T22:30:00.000Z' },
    seven_day: { used_percentage: 34, resets_at: '2027-01-02T12:00:00.000Z' },
  });
  // The forms with a year and with " at ".
  for (const reset of ['Jan 2, 2027, 7am', 'Jan 2, 2027 at 7am', 'Jan 2 at 7am']) {
    assert.equal(
      parseUsage(`Current week (all models): 34% used · resets ${reset} (UTC)`, now).seven_day
        ?.resets_at,
      '2027-01-02T07:00:00.000Z',
      reset,
    );
  }
  // A time with no date that is past today is a time of tomorrow.
  assert.equal(
    parseUsage('Current session: 1% used · resets 1am (UTC)', now).five_hour.resets_at,
    '2027-01-01T01:00:00.000Z',
  );
  // A window with no use has no reset time.
  assert.deepEqual(parseUsage('Current session: 0% used', now), {
    five_hour: { used_percentage: 0, resets_at: 'unknown' },
  });
});

test('parseUsage leaves out a window whose line changed', () => {
  const now = Date.parse('2026-12-30T12:00:00Z') / 1000;
  for (const text of [
    '',
    'Session usage: 10%',
    'Current session: 10% used',
    'Current session: 10% used · resets in 2 hours',
    'Current session: 10% used · resets soon (UTC)',
    'Current session: 10% used · resets 3pm (Not/AZone)',
    // Further away than the window is long.
    'Current session: 10% used · resets Jan 9, 3pm (UTC)',
  ]) {
    assert.deepEqual(parseUsage(text, now), {}, text);
  }
});

const unknownUsage = { used_percentage: 'unknown', reason: 'missing' };
const asks = (q) => q.calls.filter((c) => c[0] === 'claude' && c[1] === '-p');

test('with no current reading the usage is asked, and sessions start from the answer', async () => {
  const q = fixture([{ short: 'a' }, { short: 'b' }]);
  q.world.usage = { five_hour: unknownUsage, seven_day: unknownUsage };
  q.world.sessions = [foreign(q.primary, { status: 'busy' })];
  q.world.onDemand = {
    result: usageText('10% used · resets 3pm (UTC)', '20% used · resets Jan 2, 7am (UTC)'),
  };
  await q.pass();
  await q.pass();
  assert.equal(q.launches().length, 2);
  // One answer serves 5 minutes.
  assert.equal(asks(q).length, 1);
  q.world.now += 5 * 60_000;
  await q.pass();
  assert.equal(asks(q).length, 2);
});

test('an answer at the limit holds the queue', async () => {
  const q = fixture([{ short: 'a' }]);
  q.world.usage = { five_hour: fine({ age_seconds: 1801 }), seven_day: fine() };
  q.world.onDemand = {
    result: usageText('85% used · resets 3pm (UTC)', '20% used · resets Jan 2, 7am (UTC)'),
  };
  await q.pass();
  assert.equal(q.launches().length, 0);
  assert.match(q.entry('a').reason, /5-hour window is at 85%/);
});

test('a current reading is not asked again', async () => {
  const q = fixture([{ short: 'a' }]);
  await q.pass();
  assert.equal(asks(q).length, 0);
});

// Below both limits, so a case that loses its guard starts a session.
const belowLimits = usageText('10% used · resets 3pm (UTC)', '20% used · resets Jan 2, 7am (UTC)');
const output = (over) =>
  JSON.stringify({ num_turns: 0, total_cost_usd: 0, result: belowLimits, ...over });
const timedOut = { code: 'ETIMEDOUT' };

test('a failed or changed usage output leaves the probe rule', async () => {
  for (const over of [
    { onDemandRaw: { status: null, stdout: output(), error: timedOut } },
    { onDemandRaw: { status: 0, stdout: output(), error: timedOut } },
    { onDemandRaw: { status: 1, stdout: output() } },
    { onDemandRaw: { status: 0, stdout: 'not JSON' } },
    { onDemand: { result: 'a new format' } },
    { onDemand: { result: belowLimits, is_error: true } },
    { onDemand: { result: belowLimits, num_turns: 1 } },
  ]) {
    const q = fixture([{ short: 'a' }], over);
    q.world.usage = { five_hour: unknownUsage, seven_day: unknownUsage };
    q.world.sessions = [foreign(q.primary, { status: 'busy' })];
    await q.pass();
    assert.match(q.entry('a').reason, /the usage is unknown and a Claude session is busy/);
    assert.ok(q.logged.some((r) => r.action === 'usage'));
    q.world.sessions = [foreign(q.primary)];
    await q.pass();
    assert.equal(q.launches().length, 1);
  }
});

test('usage output that shows a model call is not asked for again', async () => {
  for (const over of [
    { onDemand: { total_cost_usd: 0.1 } },
    // Also when the command then fails.
    { onDemandRaw: { status: 1, stdout: output({ num_turns: 1 }) } },
  ]) {
    const q = fixture([{ short: 'a', state: 'failed' }, { short: 'b' }], over);
    q.world.usage = { five_hour: unknownUsage, seven_day: unknownUsage };
    q.world.sessions = [foreign(q.primary, { status: 'busy' })];
    await q.pass();
    q.world.now += 60 * 60_000;
    await q.pass();
    assert.equal(asks(q).length, 1);
  }
});

test('a refused usage command is an error, and another error is an unknown usage', () => {
  const q = fixture([]);
  q.world.usage = { five_hour: unknownUsage, seven_day: unknownUsage };
  const exec = q.ctx.exec;
  let thrown = new RefusedCommandError('refused');
  q.ctx.exec = (program, args, options) => {
    if (program === 'claude') throw thrown;
    return exec(program, args, options);
  };
  assert.throws(() => readUsage(q.ctx), RefusedCommandError);
  thrown = new Error('no such program');
  assert.deepEqual(readUsage(q.ctx), q.world.usage);
  assert.match(q.logged.at(-1).result, /the command failed/);
});

test('a cached answer is dropped after its reset time', () => {
  const q = fixture([]);
  q.world.usage = { five_hour: unknownUsage, seven_day: unknownUsage };
  q.world.onDemand = {
    result: usageText('10% used · resets 12:02pm (UTC)', '20% used · resets Jan 2, 7am (UTC)'),
  };
  assert.equal(readUsage(q.ctx).five_hour.used_percentage, 10);
  q.world.now += 3 * 60_000;
  const later = readUsage(q.ctx);
  assert.deepEqual(later.five_hour, unknownUsage);
  assert.equal(later.seven_day.used_percentage, 20);
  assert.equal(asks(q).length, 1);
});

test('a cached answer does not replace a newer saved reading', () => {
  const q = fixture([]);
  q.world.usage = { five_hour: unknownUsage, seven_day: unknownUsage };
  q.world.onDemand = { result: belowLimits };
  readUsage(q.ctx);
  q.world.now += 4 * 60_000;
  q.world.usage = { five_hour: fine({ used_percentage: 90 }), seven_day: unknownUsage };
  const usage = readUsage(q.ctx);
  assert.equal(usage.five_hour.used_percentage, 90);
  assert.equal(usage.seven_day.used_percentage, 20);
  // A saved reading that is older than the answer does not stay.
  q.world.usage.five_hour = fine({ used_percentage: 90, age_seconds: 1801 });
  assert.equal(readUsage(q.ctx).five_hour.used_percentage, 10);
  assert.equal(asks(q).length, 1);
});

test('usageReason treats an old reading below the limit as unknown', async () => {
  const usage = { five_hour: fine({ age_seconds: 1801 }), seven_day: fine() };
  const settings = { limit5h: 80, limitWeek: 90 };
  assert.match(usageReason(usage, settings, { busy: true }), /unknown/);
  assert.equal(usageReason(usage, settings, { busy: false }), null);
  assert.match(usageReason(usage, settings, { busy: false, starting: true }), /one probe/);
});

test('a paused queue starts nothing', async () => {
  const q = fixture([{ short: 'a' }]);
  q.change((queue) => {
    queue.settings.paused = true;
  });
  await q.pass();
  assert.equal(q.launches().length, 0);
  assert.equal(q.entry('a').reason, 'the queue is paused');
});

test('a launch that times out but made a session is found by its name, one time', async () => {
  const q = fixture([{ short: 'a' }]);
  q.world.launch = (name, session) => {
    q.world.sessions.push(session);
    return { status: null, stdout: '', error: { code: 'ETIMEDOUT' } };
  };
  await q.pass(3);
  assert.equal(q.launches().length, 1);
  assert.equal(q.entry('a').state, 'running');
  assert.equal(q.entry('a').session.id, 'aaaaaaa1');
  assert.equal(q.entry('a').tries, 0);
});

test('a runner that stops before it saves the id does not start a second session', async () => {
  const q = fixture([
    {
      short: 'a',
      state: 'starting',
      fields: { session: { id: null, sessionId: null, name: 'a Title of q1' } },
    },
  ]);
  q.world.sessions = [
    foreign(q.primary, { name: 'a Title of q1', state: 'working', status: 'busy' }),
  ];
  await q.pass(2);
  assert.equal(q.launches().length, 0);
  assert.equal(q.entry('a').state, 'running');
  assert.equal(q.entry('a').session.id, 'bbbbbbbb');
  assert.equal(q.calls.filter((c) => c.includes('--append-notes')).length, 1);
});

test('a session that 2 passes do not find is a new try, then the entry fails', async () => {
  const q = fixture([{ short: 'a' }]);
  q.world.launch = () => ({ status: 1, stdout: '' });
  await q.pass(1);
  assert.equal(q.entry('a').state, 'starting');
  await q.pass(1);
  assert.equal(q.entry('a').state, 'starting');
  assert.equal(q.entry('a').tries, 0);
  // The second pass that does not find it: a new try, which starts at once.
  await q.pass(1);
  assert.equal(q.entry('a').tries, 1);
  assert.equal(q.launches().length, 2);
  await q.pass(2);
  assert.equal(q.entry('a').state, 'failed');
  assert.equal(q.entry('a').tries, 2);
  await q.pass(2);
  assert.equal(q.launches().length, 2);
});

test('3 lost beads in a row pause the queue, and resume starts the count again', async () => {
  const lost = (short) => runningEntry(short);
  const q = fixture([lost('a'), lost('b'), lost('c')]);
  q.change((queue) => {
    queue.settings.max = 1;
  });
  await q.pass(2);
  const { settings } = readQueue(q.dir);
  assert.equal(settings.paused, true);
  assert.match(settings.pausedReason, /3 beads in a row/);
  assert.equal(q.launches().length, 0);
  // 2 more sessions are lost while the queue is paused.
  const more = (short) => {
    q.world.beads.push(bead(short));
    q.change((queue) => {
      queue.entries.push({
        ...newEntry({ bead: ID(short), areas: [short], added: AT.toISOString() }),
        ...lost(short).fields,
        state: 'running',
      });
    });
  };
  more('d');
  more('e');
  await q.pass(2);
  // As `resume` does. Without a new count, the next lost bead would pause again.
  q.change((queue) => {
    queue.entries = [];
    queue.settings.paused = false;
  });
  more('f');
  await q.pass(2);
  assert.equal(q.entry('f').tries, 1);
  assert.equal(readQueue(q.dir).settings.paused, false);
});

test('the first result record also sets the broken-tool count to 0', async () => {
  const q = fixture([runningEntry('a'), runningEntry('b')]);
  q.change((queue) => {
    queue.settings.paused = true;
  });
  await q.pass(2);
  assert.equal(q.memory.brokenBeads.length, 2);
  q.world.beads[0].metadata = { result_at: '2026-12-30T12:00:00.000Z' };
  await q.pass();
  assert.deepEqual(q.memory.brokenBeads, []);
});

test('a PR from a fork is dropped: no diff, no area, no PR of the bead', async () => {
  const q = fixture([{ short: 'a', areas: ['docs'] }]);
  q.world.prs = [
    {
      number: 9,
      isCrossRepository: true,
      title: `feat: x (${ID('a')})`,
      headRefName: 'bead/a-x',
      changedFiles: 500,
      files: [{ path: 'docs/x.md' }],
    },
  ];
  await q.pass(2);
  assert.equal(q.entry('a').state, 'running');
  assert.equal(q.entry('a').pr, null);
  assert.ok(!q.calls.some((c) => c.includes('diff')));
});

test('a title does not give an entry its PR', async () => {
  const q = fixture([runningEntry('a')]);
  q.world.sessions = [foreign(q.primary, { id: 'cccccccc', sessionId: 'mine' })];
  q.world.prs = [{ number: 9, title: `fix (${ID('a')})`, headRefName: 'other', files: [] }];
  await q.pass();
  assert.equal(q.entry('a').pr, null);
});

test('a PR whose files cannot be read blocks the starts, and the pass goes on', async () => {
  const q = fixture([runningEntry('a'), { short: 'b' }]);
  q.world.prs = [{ number: 9, headRefName: 'x', changedFiles: 101, files: [] }];
  const exec = q.ctx.exec;
  q.ctx.exec = (program, args, options) =>
    args[1] === 'diff' ? { status: 1, stdout: '' } : exec(program, args, options);
  await q.pass();
  assert.equal(q.launches().length, 0);
  assert.equal(q.entry('b').reason, 'the files of open PR #9 cannot be read');
  // The pass also did its other work.
  assert.equal(q.entry('a').reason, 'the session list does not show the session');
});

test('a Codex process with no bead id counts as one session', async () => {
  const q = fixture([{ short: 'a' }]);
  q.world.codex = JSON.stringify([
    // The words app-server in a prompt do not make a daemon.
    { Name: 'codex.exe', ProcessId: 1, CommandLine: 'codex exec "fix the app-server start"' },
    { Name: 'codex.exe', ProcessId: 2, CommandLine: '"C:\\a b\\codex.exe" -c k=v app-server' },
    { Name: 'codex.exe', ProcessId: 3, CommandLine: 'C:\\a b\\codex.exe app-server --x' },
    { Name: 'codex.exe', ProcessId: 4, CommandLine: 'codex' },
    { Name: 'codex.exe', ProcessId: 5, CommandLine: 'codex.exe -c "a=\\"x\\"" app-server' },
  ]);
  q.change((queue) => {
    queue.settings.max = 2;
  });
  await q.pass();
  assert.equal(q.launches().length, 0);
  assert.match(q.entry('a').reason, /2 bead sessions are live, and the maximum is 2/);
});

test('on Linux, a daemon does not count, also after many flags', async () => {
  const q = fixture([{ short: 'a' }]);
  const flags = ' --a'.repeat(40) + ' -c'.repeat(40);
  const processes = [
    '1 /opt/codex-app-server',
    '2 /opt/codex-app-server-x86_64-unknown-linux-musl --listen x',
    `3 codex${flags} app-server`,
    `4 codex${flags} exec`,
  ].join('\n');
  q.ctx.platform = 'linux';
  const exec = q.ctx.exec;
  q.ctx.exec = (program, args, options) =>
    program === 'ps' ? { status: 0, stdout: processes } : exec(program, args, options);
  q.change((queue) => {
    queue.settings.max = 1;
  });
  await q.pass();
  assert.equal(q.entry('a').reason, '1 bead sessions are live, and the maximum is 1');
});

test('a PR that only names the bead in its title holds its areas', async () => {
  const q = fixture([{ short: 'a', areas: ['docs'], fields: { resume: true } }]);
  q.world.prs = [
    { number: 9, title: `fix (${ID('a')})`, headRefName: 'other', files: [{ path: 'docs/x' }] },
  ];
  await q.pass();
  assert.match(q.entry('a').reason, /area docs is changed by open PR #9/);
});

test('a stop during the reads before a start starts nothing', async () => {
  const q = fixture([{ short: 'a' }]);
  let reads = 0;
  const exec = q.ctx.exec;
  q.ctx.exec = (program, args, options) => {
    if (args[0] === 'agents') reads++;
    return exec(program, args, options);
  };
  q.ctx.shouldStop = () => reads >= 2;
  await q.pass();
  assert.equal(q.launches().length, 0);
  assert.equal(q.entry('a').state, 'queued');
});

test('a source that prints no list is a source error', async () => {
  for (const program of ['claude', 'bd', 'gh']) {
    const q = fixture([{ short: 'a' }]);
    const exec = q.ctx.exec;
    q.ctx.exec = (name, args, options) =>
      name === program ? { status: 0, stdout: '{"error":"x"}' } : exec(name, args, options);
    await assert.rejects(() => q.pass(), /did not print a list/);
  }
});

test('a record waits until the session is quiet, and a lost waiting entry is parked', async () => {
  const q = fixture([runningEntry('a'), runningEntry('b', { state: 'waiting' })]);
  q.world.beads[0].metadata = { result: 'ready', result_session: 'mine', result_at: 'x' };
  await q.pass(3);
  assert.equal(q.entry('a').state, 'running');
  assert.equal(q.entry('b').state, 'parked');
  assert.equal(q.entry('a').tries, 0);
});

test('a session that ended keeps its state, and list gets the reason', async () => {
  const q = fixture([runningEntry('a')]);
  q.world.sessions = [
    foreign(q.primary, { id: 'cccccccc', sessionId: 'mine', pid: undefined, state: 'failed' }),
  ];
  await q.pass(3);
  assert.equal(q.entry('a').state, 'running');
  assert.equal(q.entry('a').reason, 'the session has no process (failed)');
  assert.equal(q.launches().length, 0);
});

test('a changed session id causes no stop, no deletion and no second session', async () => {
  const q = fixture([runningEntry('a')]);
  q.world.sessions = [foreign(q.primary, { id: 'cccccccc', sessionId: 'another' })];
  await q.pass(3);
  assert.equal(q.entry('a').state, 'failed');
  assert.match(q.entry('a').reason, /claude stop cccccccc/);
  // Also after retry, while the session lives.
  q.change((queue) => {
    Object.assign(queue.entries[0], { state: 'queued', reason: null });
  });
  await q.pass(2);
  assert.equal(q.entry('a').state, 'queued');
  assert.equal(q.launches().length, 0);
  assert.ok(!q.calls.some((c) => c.includes('stop') || c.includes('rm')));
});

test('a parked, failed or queued entry whose session has a process again is running', async () => {
  for (const state of ['queued', 'parked', 'review', 'failed']) {
    const q = fixture([runningEntry('a', { state })]);
    q.world.sessions = [foreign(q.primary, { id: 'cccccccc', sessionId: 'mine' })];
    await q.pass();
    assert.equal(q.entry('a').state, 'running', state);
    assert.equal(q.launches().length, 0);
  }
});

test('a pass in which a source fails changes nothing', async () => {
  for (const program of ['claude', 'bd', 'gh', 'git', 'node', 'powershell.exe']) {
    const q = fixture([runningEntry('a'), { short: 'b' }]);
    q.world.fail[program] = true;
    const before = readFileSync(queuePaths(q.dir).queue, 'utf8');
    for (let i = 0; i < 3; i++) {
      await assert.rejects(() => runPass(q.ctx, q.memory), new RegExp(`${program}.*ETIMEDOUT`));
    }
    assert.equal(readFileSync(queuePaths(q.dir).queue, 'utf8'), before);
    assert.equal(q.launches().length, 0);
  }
});

test('a note that bd did not take is written by a later pass', async () => {
  const q = fixture([{ short: 'a' }]);
  const exec = q.ctx.exec;
  q.ctx.exec = (program, args, options) =>
    args.includes('--append-notes') ? { status: 1 } : exec(program, args, options);
  await q.pass();
  assert.equal(q.entry('a').session.noted, false);
  q.ctx.exec = exec;
  await q.pass();
  assert.equal(q.entry('a').session.noted, true);
});

test('a queue with only done entries runs no command', async () => {
  const q = fixture([{ short: 'a', state: 'done' }]);
  await q.pass();
  assert.deepEqual(q.calls, []);
});

test('the runner refuses each command that is not on its list', async () => {
  const refused = [
    ['bd', ['export']],
    ['bd', ['--sandbox', 'export']],
    ['bd', ['dolt', 'push']],
    ['bd', ['--sandbox', 'dolt', 'push']],
    ['bd', ['--sandbox', 'update', ID('a'), '--append-notes', 'approved']],
    ['bd', ['--sandbox', 'update', ID('a'), '--remove-label', 'human']],
    ['bd', ['--sandbox', 'close', ID('a'), '--force']],
    ['bd', ['--sandbox', 'gate', 'approve', 'x']],
    ['gh', ['pr', 'merge', '1']],
    ['gh', ['pr', 'review', '1', '--approve']],
    ['gh', ['api', '-X', 'PUT', 'repos/x/y/pulls/1/merge']],
    ['git', ['push']],
    ['git', ['push', 'origin', 'main']],
    ['git', ['worktree', 'remove', 'x']],
    ['claude', ['stop', 'abc']],
    ['claude', ['stop', '--all']],
    ['claude', ['stop', 'cccccccc', 'dddddddd']],
    ['claude', ['respawn', 'cccccccc']],
    ['claude', ['logs', 'cccccccc', '--follow']],
    ['claude', ['logs', 'a name']],
    ['git', ['--no-optional-locks', '-c', 'core.fsmonitor=false', 'ls-files', '-z', '--', '.']],
    ['git', ['--no-optional-locks', '-c', 'core.fsmonitor=false', 'worktree', 'remove', 'x']],
    ['git', ['check-ignore', '-q', '--', 'target']],
    ['bd', ['--readonly', '--sandbox', 'list']],
    ['powershell.exe', ['-Command', 'Remove-Item x']],
    ['gh', ['pr', 'view', '1', '--web']],
    ['gh', ['pr', 'view', '1', '--json', 'body']],
    ['gh', ['pr', 'close', '1']],
    ['claude', ['rm', 'abc']],
    ['claude', launchArgs('a q1', '/dispatch')],
    ['claude', ['--bg', '-n', 'a', '--dangerously-skip-permissions', '/build-bead OtherTongue-a']],
    ['node', ['scripts/queue.mjs', 'run']],
    ['docker', ['rm', 'x']],
    ['cmd.exe', ['/c', 'git', 'push']],
    ['constructor', []],
    ['claude', ['-p', '/usage', '--output-format', 'json', '--no-session-persistence']],
    ['claude', USAGE_COMMAND.map((arg) => (arg === '/usage' ? 'another prompt' : arg))],
  ];
  assert.ok(USAGE_COMMAND.includes('--safe-mode'));
  assert.equal(USAGE_COMMAND[USAGE_COMMAND.indexOf('--tools') + 1], '');
  let ran = 0;
  const run = guarded(() => ran++);
  for (const [program, args] of refused) {
    assert.throws(() => run(program, args), RefusedCommandError, `${program} ${args.join(' ')}`);
  }
  assert.equal(ran, 0);
  assertAllowed('claude', launchArgs('a q1', `/build-bead ${ID('a')}\n\ntext`));
});

test('a child process does not get the variables of the calling session', async () => {
  const env = {
    PATH: 'p',
    CLAUDECODE: '1',
    CLAUDE_CODE_SESSION_ID: 's',
    CLAUDE_CODE_MESSAGING_TOKEN: 't',
    CLAUDE_CODE_CHILD_SESSION: '1',
    CLAUDE_EFFORT: 'high',
    CLAUDE_CONFIG_DIR: 'd',
    CLAUDE_CODE_GIT_BASH_PATH: 'b',
    CLAUDE_CODE_EFFORT_LEVEL: 'low',
  };
  assert.deepEqual(Object.keys(withoutSessionEnv(env)), [
    'PATH',
    'CLAUDE_CONFIG_DIR',
    'CLAUDE_CODE_GIT_BASH_PATH',
    'CLAUDE_CODE_EFFORT_LEVEL',
  ]);
});

test('the printed id and the session name', async () => {
  assert.equal(printedId('\x1b[32mbackgrounded\x1b[0m · 0a1b2c3d · x'), '0a1b2c3d');
  assert.equal(printedId('started'), null);
  const b = bead('a', { title: 'Factory queue: `run` $(x) 6l7.15' });
  const first = sessionName(b, [], AT);
  assert.equal(first, `a Factory queue run q${AT.getTime() / 1000}`);
  assert.notEqual(sessionName(b, [{ name: first }], AT), first);
});

test('the statusline warning', async () => {
  const ctx = (text) => ({ env: { CLAUDE_CONFIG_DIR: 'd' }, readText: () => text });
  const set = '{"statusLine":{"command":"node x/usage-limits.mjs record | y"}}';
  assert.equal(statuslineWarning(ctx(set), undefined), null);
  assert.match(statuslineWarning(ctx('{}'), undefined), /usage step/);
  assert.equal(statuslineWarning(ctx('{}'), { five_hour: fine(), seven_day: fine() }), null);
});

test('only one runner takes the lock, and a lock of a gone process is replaced', async () => {
  const dir = temporary();
  const release = takeRunnerLock(dir, { processStart: alive });
  assert.throws(() => takeRunnerLock(dir, { processStart: alive }), /a runner holds the lock/);
  release();
  // The system cannot say if the holder lives.
  writeFileSync(queuePaths(dir).runnerLock, '{"pid":1,"startTime":"x"}');
  const unknownHolder = (pid) => (pid === process.pid ? 'me' : undefined);
  assert.throws(
    () => takeRunnerLock(dir, { processStart: unknownHolder }),
    /a runner holds the lock: process 1/,
  );
  writeFileSync(queuePaths(dir).runnerLock, '{"pid":1,"startTime":"gone"}');
  takeRunnerLock(dir, { processStart: alive })();
  assert.equal(existsSync(queuePaths(dir).runnerLock), false);
});

test('on Linux the start time is the boot id and the start ticks', async () => {
  const stat = `5 (a b) name) S ${Array.from({ length: 18 }, (_, i) => i).join(' ')} 4242 0`;
  const readProc = (path) => (path.includes('boot_id') ? 'boot\n' : stat);
  assert.equal(processStartTime(5, { platform: 'linux', readProc }), 'boot:4242');
  const gone = (path) => {
    if (path.includes('boot_id')) return 'boot';
    throw Object.assign(new Error('gone'), { code: 'ENOENT' });
  };
  assert.equal(processStartTime(5, { platform: 'linux', readProc: gone }), null);
});

test('the runner runs passes until stop asks, and frees the lock', async () => {
  const q = fixture([{ short: 'a' }]);
  let stopped;
  let ticks = 0;
  const sleep = async () => {
    if (++ticks === 3) stopped = stopRunner(q.dir, { processStart: alive });
    assert.ok(ticks < 20, 'the runner did not stop');
  };
  assert.equal(await runRunner(q.ctx, { intervalMs: 1000, sleep }), 0);
  assert.deepEqual(await stopped, { pid: process.pid, ended: true });
  assert.equal(q.launches().length, 1);
  assert.deepEqual(
    readdirSync(q.dir).filter((name) => name.startsWith('runner')),
    [],
  );
});

test('a lock that cannot be read does not end the runner, and a removed lock does', async () => {
  const q = fixture([]);
  const lock = queuePaths(q.dir).runnerLock;
  let ticks = 0;
  const sleep = async () => {
    ticks++;
    // A folder in the place of the file gives a read error.
    if (ticks === 2) {
      renameSync(lock, `${lock}.aside`);
      mkdirSync(lock);
    }
    if (ticks === 5) {
      rmSync(lock, { recursive: true });
      renameSync(`${lock}.aside`, lock);
    }
    if (ticks === 7) rmSync(lock);
    assert.ok(ticks < 20, 'the runner did not stop');
  };
  assert.equal(await runRunner(q.ctx, { intervalMs: 500, sleep }), 0);
  assert.equal(ticks, 7);
  assert.match(q.logged.at(-1).signal, /the runner lock is gone or names another process/);
});

test('a damaged lock ends the runner', async () => {
  const q = fixture([]);
  let ticks = 0;
  const sleep = async () => {
    if (++ticks === 2) writeFileSync(queuePaths(q.dir).runnerLock, 'not a lock');
    assert.ok(ticks < 20, 'the runner did not stop');
  };
  assert.equal(await runRunner(q.ctx, { intervalMs: 500, sleep }), 0);
  assert.equal(ticks, 2);
  assert.match(q.logged.at(-1).signal, /the runner lock is gone or names another process/);
});

test('a failed pass is logged one time and tried again', async () => {
  const q = fixture([{ short: 'a' }]);
  q.world.fail.gh = true;
  let ticks = 0;
  const sleep = async () => {
    if (++ticks === 5) q.world.fail.gh = false;
    if (ticks === 8) void stopRunner(q.dir, { processStart: alive });
  };
  await runRunner(q.ctx, { intervalMs: 500, sleep });
  assert.equal(q.logged.filter((r) => r.action === 'pass').length, 1);
  assert.equal(q.launches().length, 1);
});

test('the runner does not start when the effort pin is overridden', async () => {
  const q = fixture([{ short: 'a' }]);
  const exec = q.ctx.exec;
  q.ctx.exec = (program, args, options) =>
    args[0] === 'scripts/doctor.mjs'
      ? { status: 0, stdout: 'WARN x overrides the pinned effort' }
      : exec(program, args, options);
  assert.equal(await runRunner(q.ctx), 1);
  assert.equal(q.launches().length, 0);
});

/**
 * A copy of the scripts in a repository in a temporary folder, so that the real
 * `start`, `run` and `stop` use a temporary queue. The queue is empty, so the
 * runner runs only git and the doctor script.
 */
function repositoryCopy() {
  const root = temporary();
  const primary = join(root, 'OtherTongue');
  mkdirSync(join(primary, 'scripts'), { recursive: true });
  const source = fileURLToPath(new URL('.', import.meta.url));
  for (const name of readdirSync(source)) {
    if (name.endsWith('.mjs') && !name.endsWith('.test.mjs')) {
      copyFileSync(join(source, name), join(primary, 'scripts', name));
    }
  }
  copyFileSync(join(source, '..', 'package.json'), join(primary, 'package.json'));
  const git = (...args) => execFileSync('git', args, { cwd: primary, stdio: 'ignore' });
  git('init', '-q');
  git('-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '-q', '--allow-empty', '-m', 'x');
  return { primary, dir: queueDirFor(primary) };
}

const isAlive = (pid) => {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
};

test('a started runner lives after the shell that started it is killed with its tree', async (t) => {
  const { primary, dir } = repositoryCopy();
  // As in a session: a shell runs a short process that starts the runner as
  // `queue.mjs start` does and then ends. Later the shell and its tree are killed.
  const start = join(primary, 'start.mjs');
  writeFileSync(
    start,
    `import { startDetached } from './scripts/queue-runner.mjs';
console.log(await startDetached({ dir: ${JSON.stringify(dir)}, primary: ${JSON.stringify(primary)}, env: process.env }));
`,
  );
  const shell = join(primary, 'shell.mjs');
  writeFileSync(
    shell,
    `import { spawn } from 'node:child_process';
spawn(process.execPath, [${JSON.stringify(start)}], { stdio: 'inherit' }).on('exit', () => console.log('started'));
setInterval(() => {}, 1000);
`,
  );
  const windows = process.platform === 'win32';
  const starter = spawn(process.execPath, [shell], {
    stdio: ['ignore', 'pipe', 'inherit'],
    detached: !windows,
  });
  let runner;
  t.after(() => {
    // Only the processes that this test started.
    if (runner && isAlive(runner)) process.kill(runner);
    if (starter.exitCode === null) starter.kill();
  });
  const lines = createInterface({ input: starter.stdout })[Symbol.asyncIterator]();
  runner = Number((await lines.next()).value);
  assert.ok(runner > 0);
  assert.equal((await lines.next()).value, 'started');

  const ended = new Promise((done) => starter.once('exit', done));
  if (windows) spawnSync('taskkill', ['/T', '/F', '/PID', String(starter.pid)]);
  else process.kill(-starter.pid, 'SIGKILL');
  await ended;
  await new Promise((done) => setTimeout(done, 1000));
  assert.ok(isAlive(runner), 'the runner ended with the shell');

  // The real stop command ends it.
  const stop = spawnSync(process.execPath, [join(primary, 'scripts', 'queue.mjs'), 'stop'], {
    encoding: 'utf8',
    timeout: 60_000,
  });
  assert.equal(stop.status, 0, stop.stderr);
  assert.match(stop.stdout, /ended/);
  assert.equal(existsSync(queuePaths(dir).runnerLock), false);
  assert.match(readFileSync(queuePaths(dir).log, 'utf8'), /"result":"stopped"/);
});

test('start reports a runner that does not take the lock', async () => {
  const dir = temporary();
  const script = join(dir, 'ends.mjs');
  writeFileSync(script, 'process.exit(1);\n');
  await assert.rejects(
    startDetached({ dir, primary: dir, env: process.env }, { script }),
    /did not take .* and ended/,
  );
});

test('queue.mjs start, a second start and stop, on a copy with a temporary queue', async () => {
  const { primary, dir } = repositoryCopy();
  const home = temporary();
  const env = { ...process.env, CLAUDE_CONFIG_DIR: home, CODEX_HOME: home };
  delete env.CLAUDE_CODE_EFFORT_LEVEL;
  const queue = (command) =>
    spawnSync(process.execPath, [join(primary, 'scripts', 'queue.mjs'), command], {
      encoding: 'utf8',
      env,
      timeout: 90_000,
    });
  let pid;
  try {
    const first = queue('start');
    assert.equal(first.status, 0, first.stderr);
    pid = Number(/runner: process (\d+)/.exec(first.stdout)?.[1]);
    assert.ok(isAlive(pid));
    assert.match(first.stdout, /log: .*queue\.log/);
    assert.match(first.stderr, /statusline has no usage step/);
    assert.match(queue('start').stdout, new RegExp(`already: process ${pid}`));
    const stopped = queue('stop');
    assert.match(stopped.stdout, /ended/, `${stopped.status} ${stopped.error} ${stopped.stderr}`);
    assert.match(queue('stop').stdout, /no runner works/);
    assert.equal(existsSync(queuePaths(dir).runnerLock), false);
  } finally {
    // Only the process that this test started.
    if (pid && isAlive(pid)) process.kill(pid);
  }
});

test('a damaged queue file ends the runner and is not written', async () => {
  const q = fixture([]);
  writeFileSync(queuePaths(q.dir).queue, '{');
  await assert.rejects(runRunner(q.ctx, { sleep: async () => {} }), /damaged/);
  assert.equal(readFileSync(queuePaths(q.dir).queue, 'utf8'), '{');
});

/** The session of `runningEntry`, in the shape of `claude agents --json`. */
const own = (q, over = {}) =>
  foreign(q.primary, {
    id: 'cccccccc',
    sessionId: 'mine',
    name: 'a q1',
    kind: 'background',
    state: 'working',
    status: 'busy',
    ...over,
  });
const done = { state: 'done', status: 'idle' };
const ended = (state) => ({ state, status: undefined, pid: undefined });
const record = (result, over = {}) => ({
  result,
  result_at: '2026-12-30T12:00:00.000Z',
  result_session: 'mine',
  result_pr: 'none',
  ...over,
});
const readyPr = (over = {}) => ({
  number: 5,
  headRefName: 'bead/a-x',
  labels: [{ name: 'ready for human' }],
  files: [],
  ...over,
});
/** One running entry `a` with its session. */
function running(session = {}, over = {}) {
  const entry = runningEntry('a');
  const fields = { ...entry.fields, ...over.fields };
  const q = fixture([{ ...entry, ...over, fields }]);
  q.world.sessions = [own(q, session)];
  return q;
}
const full = () => ({
  five_hour: fine({ used_percentage: 100, resets_at: '2026-12-30T17:00:00Z' }),
  seven_day: fine(),
});

test('a ready record with the label stops the quiet session and sets review', async () => {
  const q = running(done, { fields: { answer: { text: 'B', date: 'd', got: true } } });
  q.world.beads[0].metadata = record('ready', { result_pr: 5 });
  q.world.prs = [readyPr()];
  await q.pass();
  await q.wait(8);
  assert.deepEqual(q.stops(), []);
  assert.equal(q.entry('a').state, 'running');
  await q.wait(2);
  assert.deepEqual(q.stops(), ['cccccccc']);
  assert.equal(q.entry('a').state, 'review');
  assert.equal(q.entry('a').reason, 'PR #5 is ready for the human');
  assert.equal(q.entry('a').answer, null);
  assert.ok(q.logged.some((r) => r.signal?.startsWith('finished:') && r.result === 'review'));
  await q.wait(20);
  assert.equal(q.stops().length, 1);
  assert.equal(q.launches().length, 0);
});

test('a ready record needs the label and the own branch, and a busy session is not stopped', async () => {
  for (const pr of [readyPr({ labels: [] }), readyPr({ headRefName: 'bead/zzz' })]) {
    const q = running(done);
    q.world.beads[0].metadata = record('ready', { result_pr: 5 });
    q.world.prs = [pr];
    await q.wait(12);
    // Not a usable record, and no background task is known, so nothing happens.
    assert.equal(q.entry('a').state, 'running');
    assert.deepEqual(q.stops(), []);
  }
  const q = running();
  q.world.beads[0].metadata = record('ready', { result_pr: 5 });
  q.world.prs = [readyPr()];
  await q.wait(60);
  assert.deepEqual(q.stops(), []);
});

test('a blocked session with a usable ready record is no question before it is quiet', async () => {
  const blocked = { state: 'blocked', status: 'idle' };
  for (const state of ['running', 'waiting']) {
    const entry = runningEntry('a', { state });
    const q = fixture([entry]);
    q.world.sessions = [own(q, blocked)];
    q.world.beads[0].metadata = record('ready', { result_pr: 5 });
    q.world.prs = [readyPr()];
    await q.pass();
    await q.wait(8);
    assert.equal(q.entry('a').state, 'running', state);
    assert.deepEqual(openQuestions(q.ctx.queue(), new Map()), []);
    assert.equal(q.memory.brokenBeads.length, 0);
    assert.deepEqual(q.stops(), []);
    await q.wait(2);
    assert.equal(q.entry('a').state, 'review', state);
    assert.deepEqual(q.stops(), ['cccccccc']);
  }
});

test('a stopped record fails the entry with no new try', async () => {
  const q = running(done);
  q.world.beads[0].metadata = record('stopped');
  await q.wait(12);
  assert.equal(q.entry('a').state, 'failed');
  assert.equal(q.entry('a').tries, 0);
  assert.match(q.entry('a').reason, /stopped with a reason/);
  assert.deepEqual(q.stops(), ['cccccccc']);
  assert.equal(q.memory.brokenBeads.length, 0);
});

test('a question record or a blocked state gives waiting, and a permission prompt is named', async () => {
  const asked = running(done);
  asked.world.beads[0].metadata = record('question');
  await asked.wait(12);
  assert.equal(asked.entry('a').state, 'waiting');
  assert.equal(asked.entry('a').reason, 'it has a question');

  const prompt = running({ state: 'blocked', status: 'waiting', waitingFor: 'permission prompt' });
  await prompt.pass();
  assert.equal(prompt.entry('a').state, 'running');
  await prompt.pass();
  assert.equal(prompt.entry('a').state, 'waiting');
  assert.equal(prompt.entry('a').reason, 'it waits: permission prompt');
  assert.equal(prompt.memory.brokenBeads.length, 1);
  await prompt.wait(400);
  assert.equal(prompt.entry('a').state, 'waiting');
  assert.deepEqual(prompt.stops(), []);
  // The human answers in the session.
  prompt.world.sessions = [own(prompt)];
  await prompt.pass();
  assert.equal(prompt.entry('a').state, 'running');
});

test('a waiting entry whose session ended or is gone is parked, with no try', async () => {
  for (const [sessions, stopped] of [
    // An ended session is stopped too, so that Claude Code cannot start it again.
    [(q) => [own(q, ended('blocked'))], ['cccccccc']],
    // A lost session cannot be stopped.
    [() => [], []],
  ]) {
    const q = fixture([runningEntry('a', { state: 'waiting' })]);
    q.world.sessions = sessions(q);
    await q.wait(400);
    assert.equal(q.entry('a').state, 'parked');
    assert.equal(q.entry('a').tries, 0);
    assert.deepEqual(q.stops(), stopped);
    assert.equal(q.launches().length, 0);
  }
});

test('a restart between idle and busy keeps an old record old', async () => {
  const q = running(done);
  q.world.beads[0].metadata = record('question');
  await q.pass();
  assert.deepEqual(q.entry('a').record, { at: record('question').result_at, phase: 'idle' });
  // A new runner has no memory. The human answered, and the session works.
  Object.assign(q.memory, newMemory());
  q.world.sessions = [own(q)];
  await q.pass();
  assert.equal(q.entry('a').record.phase, 'old');
  Object.assign(q.memory, newMemory());
  q.world.sessions = [own(q, { state: 'working', status: 'idle' })];
  await q.wait(30);
  assert.equal(q.entry('a').record.phase, 'old');
  assert.equal(q.entry('a').state, 'running');
  // A newer record counts again.
  q.world.beads[0].metadata = record('question', { result_at: '2026-12-30T13:00:00.000Z' });
  q.world.sessions = [own(q, done)];
  await q.wait(12);
  assert.equal(q.entry('a').state, 'waiting');
});

// Shapes of real sessions, from `claude agents --json` and state.json.
const LONG_GATE = { session: {}, inFlight: { tasks: 1, kinds: ['local_bash'] } };
const CI_WAIT = { session: done, inFlight: { tasks: 1, kinds: ['local_bash'] } };
const SUBAGENT_WAIT = {
  session: { state: 'working', status: 'idle' },
  inFlight: { tasks: 1, kinds: ['local_agent'] },
};

test('a long gate, a CI wait and a subagent wait under the limit are not stalled', async () => {
  const cases = [
    [LONG_GATE, 360],
    [CI_WAIT, 360],
    [SUBAGENT_WAIT, 180],
  ];
  for (const [{ session, inFlight }, limit] of cases) {
    const q = running(session);
    q.world.jobs.cccccccc = { inFlight };
    await q.wait(limit - 10);
    assert.equal(q.entry('a').state, 'running');
    assert.deepEqual(q.stops(), []);
    await q.wait(12);
    assert.deepEqual(q.stops(), ['cccccccc']);
    assert.equal(q.entry('a').tries, 1);
    assert.ok(q.logged.some((r) => r.signal === `no change for ${limit} minutes`));
  }
});

test('each change starts the stall time again, and sleep time does not count', async () => {
  const changes = [
    (q) => (q.world.sessions[0].status = 'idle'),
    (q) => (q.world.beads[0].updated_at = 'later'),
    (q) => (q.world.worktrees += `\nworktree ${q.primary}-a\nHEAD 2\nbranch refs/heads/bead/a-x\n`),
    (q) => (q.world.prs = [readyPr()]),
    (q) =>
      (q.world.prs = [{ ...readyPr(), statusCheckRollup: [{ name: 'CI', status: 'QUEUED' }] }]),
  ];
  for (const change of changes) {
    const q = running();
    await q.wait(120);
    change(q);
    await q.wait(120);
    assert.deepEqual(q.stops(), [], change.toString());
  }
  const asleep = running();
  await asleep.pass();
  asleep.world.now += 10 * 3_600_000;
  await asleep.pass();
  assert.deepEqual(asleep.stops(), []);
});

/** A session with real transcript files. `touch` sets the write time of one. */
function transcripts() {
  const folder = temporary();
  const q = running(SUBAGENT_WAIT.session);
  const linkScanPath = join(folder, 's.jsonl');
  q.world.jobs.cccccccc = { inFlight: SUBAGENT_WAIT.inFlight, linkScanPath };
  const touch = (name, seconds) => {
    const file = join(folder, name);
    mkdirSync(join(file, '..'), { recursive: true });
    writeFileSync(file, '');
    utimesSync(file, seconds, seconds);
  };
  touch('s.jsonl', 1);
  return { q, touch };
}

test('a write to a transcript of the session or of a subagent starts the stall time again', async () => {
  const files = ['s.jsonl', 's/subagents/agent-1.jsonl', 's/subagents/workflows/w/agent-2.jsonl'];
  for (const file of files) {
    const { q, touch } = transcripts();
    touch(file, 1);
    for (let n = 2; n < 5; n++) {
      await q.wait(120);
      touch(file, n);
    }
    await q.wait(170);
    assert.deepEqual(q.stops(), [], file);
    // With no more writes, the session is stalled.
    await q.wait(20);
    assert.deepEqual(q.stops(), ['cccccccc'], file);
  }
});

test('a write to another file in the subagents folder does not start the stall time again', async () => {
  const { q, touch } = transcripts();
  touch('s/subagents/agent-1.meta.json', 1);
  await q.wait(120);
  touch('s/subagents/agent-1.meta.json', 2);
  await q.wait(70);
  assert.deepEqual(q.stops(), ['cccccccc']);
});

test('a failed session is stopped, keeps its worktree and resumes, then the entry fails', async () => {
  const cases = [
    [ended('failed')],
    [ended('stopped')],
    [ended('done')],
    [{ state: 'failed', status: 'idle' }],
    [done, { tasks: 0 }],
  ];
  for (const [session, inFlight] of cases) {
    const q = running({ state: 'working' });
    await q.pass();
    q.world.sessions = [own(q, session)];
    if (inFlight) q.world.jobs.cccccccc = { inFlight };
    await q.wait(12);
    // The old session is stopped also with no process, and a new one starts.
    assert.deepEqual(q.stops(), ['cccccccc'], JSON.stringify(session));
    assert.equal(q.entry('a').tries, 1);
    assert.equal(q.entry('a').resume, true);
    await q.wait(2);
    assert.equal(q.launches().length, 1);
    assert.match(q.launches()[0].at(-1), /An earlier session worked on this bead/);
    const { id, sessionId } = q.entry('a').session;
    Object.assign(
      q.world.sessions.find((s) => s.id === id),
      { state: 'failed', status: 'idle', sessionId },
    );
    await q.wait(12);
    assert.equal(q.entry('a').state, 'failed');
    assert.equal(q.entry('a').tries, 2);
    await q.wait(30);
    assert.equal(q.launches().length, 1);
    // No command deletes anything.
    assert.ok(!q.calls.some((c) => c.includes('rm') || c.includes('remove')));
  }
});

test('a done session with a background task, or an unknown count, is not failed', async () => {
  for (const job of [{ inFlight: { tasks: 2 } }, {}, undefined]) {
    const q = running(done);
    if (job) q.world.jobs.cccccccc = job;
    await q.wait(30);
    assert.equal(q.entry('a').state, 'running');
    assert.deepEqual(q.stops(), []);
  }
});

test('a session with no process in the first pass of a runner uses no try', async () => {
  const q = running(ended('failed'));
  await q.wait(12);
  assert.equal(q.entry('a').tries, 0);
  assert.equal(q.entry('a').resume, true);
  assert.equal(q.memory.brokenBeads.length, 0);
  await q.wait(2);
  assert.equal(q.launches().length, 1);
});

test('at a usage limit an ended session uses no try, and the entry waits for the reset', async () => {
  for (const sessions of [
    (q) => [own(q, { state: 'done', status: 'idle' })],
    (q) => [own(q, ended('failed'))],
    () => [],
  ]) {
    const q = running({}, { fields: { answer: { text: 'B', date: 'd', got: true } } });
    await q.pass();
    q.world.sessions = sessions(q);
    q.world.usage = full();
    await q.wait(12);
    assert.equal(q.entry('a').state, 'queued');
    assert.equal(q.entry('a').tries, 0);
    assert.equal(q.entry('a').resume, true);
    assert.equal(q.entry('a').answer.text, 'B');
    await q.wait(10);
    assert.equal(q.launches().length, 0);
    assert.match(q.entry('a').reason, /window is at 100%/);
    assert.equal(q.memory.brokenBeads.length, 0);
    // No command reads the log of a session.
    assert.ok(!q.calls.some((c) => c.includes('logs')));
  }
  for (const state of ['working', 'blocked']) {
    const q = running({ state, status: 'idle' });
    q.world.usage = full();
    await q.wait(30);
    assert.deepEqual(q.stops(), [], state);
  }
});

test('an answer stays through a new try and retry', async () => {
  const q = running({}, { fields: { answer: { text: 'Use B.', date: 'd', got: true } } });
  await q.pass();
  q.world.sessions = [];
  await q.pass(2);
  assert.equal(q.entry('a').tries, 1);
  assert.equal(q.entry('a').answer.text, 'Use B.');
  assert.match(q.launches()[0].at(-1), /Use B\./);
  q.change((queue) => {
    queue.entries[0].state = 'failed';
    retryEntry(queue, ID('a'));
  });
  assert.equal(q.entry('a').answer.text, 'Use B.');
});

test('ends and waits with no record of 3 beads in a row pause the queue', async () => {
  const q = fixture(
    ['a', 'b', 'c'].map((short, i) =>
      runningEntry(short, {
        fields: { session: { id: `cccccc0${i}`, sessionId: short, name: short, noted: true } },
      }),
    ),
  );
  const session = (i, over) =>
    own(q, { id: `cccccc0${i}`, sessionId: 'abc'[i], name: 'abc'[i], ...over });
  q.world.sessions = [0, 1, 2].map((i) => session(i, {}));
  await q.pass();
  q.world.sessions = [
    session(0, { state: 'blocked', status: 'idle' }),
    session(1, { state: 'failed', status: 'idle' }),
    session(2, { state: 'stopped', status: 'idle' }),
  ];
  await q.wait(14);
  const { settings } = readQueue(q.dir);
  assert.equal(settings.paused, true);
  assert.match(settings.pausedReason, /3 beads in a row/);
  assert.equal(q.launches().length, 0);
});

test('a changed session id is not stopped, also for a closed bead', async () => {
  const q = running({ ...done, sessionId: 'other' });
  q.world.beads[0].status = 'closed';
  await q.wait(400);
  assert.equal(q.entry('a').state, 'failed');
  assert.deepEqual(q.stops(), []);
  assert.equal(q.launches().length, 0);
});

test('the proof is read again immediately before a stop', async () => {
  const changes = [
    [(s) => (s.sessionId = 'another'), /cannot prove/],
    [(s) => (s.status = 'busy'), /changed, so it is not stopped/],
    // The queue changed: the entry is not touched.
    [(s, q) => q.change((queue) => (queue.entries[0].state = 'parked')), null],
    [(s, q) => q.change((queue) => (queue.entries = [])), null],
  ];
  for (const [change, reason] of changes) {
    const q = running(done);
    q.world.beads[0].metadata = record('stopped');
    await q.wait(10);
    assert.deepEqual(q.stops(), []);
    // The change comes after the sources of the next pass are read.
    const exec = q.ctx.exec;
    let reads = 0;
    q.ctx.exec = (program, args, options) => {
      if (args[0] === 'agents' && ++reads === 2) change(q.world.sessions[0], q);
      return exec(program, args, options);
    };
    await q.wait(2);
    assert.equal(reads, 2, change.toString());
    assert.deepEqual(q.stops(), [], change.toString());
    if (reason) assert.match(q.entry('a').reason, reason);
    else assert.equal(q.entry('a')?.reason ?? null, null);
  }
});

test('a session that does not end keeps its entry, and the next pass tries again', async () => {
  for (const state of ['running', 'waiting']) {
    const q = running(done, { state });
    q.world.beads[0].metadata = record('stopped');
    q.world.stop = () => {};
    await q.wait(14);
    assert.equal(q.entry('a').state, state);
    assert.equal(q.entry('a').reason, 'the session does not end: run claude stop cccccccc');
    assert.equal(q.stops().length, 2);
    assert.equal(q.launches().length, 0);
    // The human stops it.
    delete q.world.sessions[0].pid;
    await q.wait(12);
    assert.equal(q.entry('a').state, 'failed');
  }
});

test('a session with no saved sessionId is not stopped', async () => {
  const session = { id: 'cccccccc', sessionId: null, name: 'a q1', noted: true };
  const q = running(done, { fields: { session } });
  q.world.beads[0].status = 'closed';
  await q.wait(12);
  assert.deepEqual(q.stops(), []);
  assert.match(q.entry('a').reason, /cannot prove.*claude stop cccccccc/);
});

test('rule 1: a closed bead stops its quiet session, then each state is done', async () => {
  for (const state of ['blocked', 'queued', 'running', 'waiting', 'parked', 'review', 'failed']) {
    const q = running(done, { state });
    q.world.beads[0].status = 'closed';
    await q.wait(8);
    assert.deepEqual(q.stops(), [], state);
    await q.wait(4);
    assert.deepEqual(q.stops(), ['cccccccc'], state);
    // A live session moves each other state but blocked to running (rule 2).
    assert.equal(q.entry('a').state, 'done', state);
    assert.equal(q.entry('a').reason, null, state);
    await q.wait(10);
    assert.equal(q.stops().length, 1, state);
    assert.equal(q.launches().length, 0, state);
  }
  const finished = running(done, { state: 'done' });
  finished.world.beads[0].status = 'closed';
  await finished.wait(400);
  assert.equal(finished.entry('a').state, 'done');
  assert.deepEqual(finished.calls, []);
});

test('rule 1: a merged PR stops the session, and no new session starts', async () => {
  const view = { state: 'MERGED', baseRefName: 'main', headRefName: 'bead/a-x' };
  const q = running(done, { fields: { pr: 5 } });
  q.world.views[5] = { ...view, isCrossRepository: false };
  await q.wait(12);
  assert.deepEqual(q.stops(), ['cccccccc']);
  assert.equal(q.entry('a').state, 'review');
  assert.match(q.entry('a').reason, /its PR is merged, and the bead stays open/);

  // The PR of the record counts also if no pass saw it open.
  const unseen = running(ended('done'));
  unseen.world.beads[0].metadata = record('ready', { result_pr: 5 });
  unseen.world.views[5] = { ...view, isCrossRepository: false };
  await unseen.pass();
  assert.equal(unseen.entry('a').state, 'review');
  assert.equal(unseen.entry('a').tries, 0);

  const queued = fixture([{ short: 'a', fields: { pr: 5, resume: true } }]);
  queued.world.views[5] = { ...view, isCrossRepository: false };
  await queued.pass();
  assert.equal(queued.launches().length, 0);
  assert.equal(queued.entry('a').state, 'review');
  assert.match(queued.entry('a').reason, /Use \/cleanup$/);

  for (const other of [
    { baseRefName: 'bead/b' },
    { isCrossRepository: true },
    { headRefName: 'bead/zzz' },
  ]) {
    const open = fixture([{ short: 'a', fields: { pr: 5, resume: true } }]);
    open.world.views[5] = { ...view, isCrossRepository: false, ...other };
    await open.pass();
    assert.equal(open.launches().length, 1, JSON.stringify(other));
  }
});

test('rule 1: a lost session of a closed bead counts as a session with no process', async () => {
  const q = running();
  q.world.sessions = [];
  q.world.beads[0].status = 'closed';
  await q.pass();
  assert.equal(q.entry('a').state, 'running');
  await q.pass();
  assert.equal(q.entry('a').state, 'done');
  assert.equal(q.entry('a').tries, 0);
});

test('rule 2: the exact name finds the session if no id is saved', async () => {
  const session = { id: null, sessionId: null, name: 'a q1' };
  for (const state of ['queued', 'parked', 'review', 'failed']) {
    const q = running({}, { state, fields: { session: { ...session } } });
    await q.pass();
    assert.equal(q.entry('a').state, 'running', state);
  }
});

test('rule 4: the label human blocks only a start', async () => {
  const q = running(done);
  q.world.beads[0].labels = ['human'];
  q.world.beads[0].metadata = record('ready', { result_pr: 5 });
  q.world.prs = [readyPr()];
  await q.wait(12);
  assert.equal(q.entry('a').state, 'review');
  const queued = fixture([{ short: 'a' }]);
  queued.world.beads[0].labels = ['human'];
  await queued.pass();
  assert.match(queued.entry('a').reason, /run answer, or the human removes the label/);
});

test('after a reboot, blocked sessions with no process do not show a broken tool', async () => {
  const shorts = ['a', 'b', 'c'];
  const q = fixture(
    shorts.map((short, i) =>
      runningEntry(short, {
        fields: { session: { id: `cccccc0${i}`, sessionId: short, name: short, noted: true } },
      }),
    ),
  );
  q.world.sessions = shorts.map((short, i) =>
    own(q, { id: `cccccc0${i}`, sessionId: short, name: short, ...ended('blocked') }),
  );
  await q.pass(3);
  assert.deepEqual(
    shorts.map((short) => q.entry(short).state),
    ['parked', 'parked', 'parked'],
  );
  assert.equal(readQueue(q.dir).settings.paused, false);
  assert.deepEqual(q.memory.brokenBeads, []);
});

/** The next stop reads the session list, and `change` edits what it gets. */
function atStop(q, change, at = 2) {
  const exec = q.ctx.exec;
  let reads = 0;
  q.ctx.exec = (program, args, options) => {
    const result = exec(program, args, options);
    if (args[0] !== 'agents' || ++reads !== at) return result;
    return { ...result, stdout: JSON.stringify(change(JSON.parse(result.stdout))) };
  };
}

test('one session list that misses the session is no proof for a new session', async () => {
  const q = running(done);
  await q.wait(2);
  q.world.jobs.cccccccc = { inFlight: { tasks: 0 } };
  await q.wait(8);
  atStop(q, () => []);
  await q.wait(2);
  assert.deepEqual(q.stops(), []);
  assert.equal(q.entry('a').tries, 0);
  assert.equal(q.entry('a').state, 'running');
  assert.equal(q.entry('a').reason, 'the session list does not show the session');
  assert.equal(q.launches().length, 0);
});

test('a list after the stop that misses the session is no proof', async () => {
  const q = running(done);
  q.world.beads[0].metadata = record('stopped');
  await q.wait(10);
  atStop(q, () => [], 3);
  await q.wait(2);
  assert.deepEqual(q.stops(), ['cccccccc']);
  assert.equal(q.entry('a').state, 'running');
  assert.equal(q.entry('a').reason, 'the session list does not show the session');
  await q.wait(12);
  assert.equal(q.entry('a').state, 'failed');
  assert.equal(q.stops().length, 1);
});

test('another sessionId at the stop is no proof, also with no process', async () => {
  const q = running(ended('failed'));
  q.world.sessions = [own(q, done)];
  await q.pass();
  q.world.sessions = [own(q, ended('failed'))];
  await q.wait(10);
  atStop(q, ([s]) => [{ ...s, sessionId: 'another' }]);
  await q.wait(2);
  assert.deepEqual(q.stops(), []);
  assert.equal(q.entry('a').tries, 0);
  assert.match(q.entry('a').reason, /cannot prove.*claude stop cccccccc/);
  assert.equal(q.launches().length, 0);
});

test('a refused stop leaves no reason on a session that works again', async () => {
  const q = running(done);
  q.world.beads[0].metadata = record('stopped');
  q.world.stop = () => {};
  await q.wait(12);
  assert.match(q.entry('a').reason, /does not end/);
  q.world.sessions = [own(q)];
  await q.wait(2);
  assert.equal(q.entry('a').reason, null);
});

test('a PR number that gh cannot resolve is named one time and stops no pass', async () => {
  const q = running(done);
  q.world.beads[0].metadata = record('ready', { result_pr: 99 });
  await q.pass(3);
  const named = q.logged.filter((r) => r.action === 'pr-view');
  assert.equal(named.length, 1);
  assert.match(named[0].result, /#99/);
  assert.equal(q.entry('a').state, 'running');
});

test('a PR comment does not start the stall time again', async () => {
  const q = running();
  q.world.prs = [{ ...readyPr(), updatedAt: '1' }];
  await q.wait(120);
  q.world.prs = [{ ...readyPr(), updatedAt: '2' }];
  await q.wait(62);
  assert.deepEqual(q.stops(), ['cccccccc']);
});

test('a busy session with a usable ready or stopped record is not a new try', async () => {
  for (const [result, state] of [
    ['ready', 'review'],
    ['stopped', 'failed'],
  ]) {
    const q = running();
    q.world.beads[0].metadata = record(result, { result_pr: 5 });
    q.world.prs = [readyPr()];
    await q.wait(182);
    assert.deepEqual(q.stops(), ['cccccccc'], result);
    assert.equal(q.entry('a').state, state);
    assert.equal(q.entry('a').tries, 0);
    assert.equal(q.launches().length, 0);
  }
});

test('a PR closed without a merge fails the entry, also before the session is quiet', async () => {
  const view = { state: 'CLOSED', baseRefName: 'main', headRefName: 'bead/a-x' };
  for (const session of [done, ended('done')]) {
    const q = running(session);
    q.world.beads[0].metadata = record('ready', { result_pr: 5 });
    q.world.views[5] = { ...view, isCrossRepository: false };
    await q.wait(30);
    assert.equal(q.entry('a').state, 'failed');
    assert.equal(q.entry('a').reason, 'PR #5 is closed without a merge');
    assert.deepEqual(q.stops(), ['cccccccc'], session.state);
    assert.equal(q.entry('a').tries, 0);
    assert.equal(q.launches().length, 0);
  }
});
