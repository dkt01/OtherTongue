import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { assertAllowed, guarded, RefusedCommandError } from './queue-exec.mjs';
import { hasStackMarker } from './queue-merge.mjs';
import { runPass } from './queue-runner.mjs';
import { newMemory, sameSession } from './queue-sessions.mjs';
import { newEntry, queueDirFor, readQueue, retryEntry, updateQueue } from './queue-store.mjs';
import { localDate } from './tool-debt.mjs';

// No test runs a real gh, bd, git, claude or cleanup script: each command is a
// fake, and the queue folder is temporary.

const roots = [];
after(() =>
  roots.forEach((root) => rmSync(root, { recursive: true, force: true, maxRetries: 10 })),
);

const AT = new Date('2026-12-30T12:00:00Z');
const MERGED_AT = '2026-12-30T13:00:00Z';
const SHA = 'abcdef0123456789';
const ID = (short) => `OtherTongue-${short}`;
const alive = (pid) => (pid === process.pid ? 'me' : null);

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
const readyRecord = (over = {}) => ({
  result: 'ready',
  result_at: '2026-12-30T12:30:00.000Z',
  result_session: 'mine',
  result_pr: 5,
  result_after_merge: 'none',
  ...over,
});
const mergedView = (over = {}) => ({
  number: 5,
  state: 'MERGED',
  baseRefName: 'main',
  headRefName: 'bead/a-x',
  isCrossRepository: false,
  mergedAt: MERGED_AT,
  mergeCommit: { oid: SHA },
  ...over,
});
const blocks = (short) => ({ dependencies: [{ type: 'blocks', depends_on_id: ID(short) }] });
const session = { id: 'cccccccc', sessionId: 'mine', name: 'a q1', noted: true };

/** A queue with fake sources. A test changes `world` between two passes. */
function fixture(entries, over = {}) {
  const root = mkdtempSync(join(tmpdir(), 'ot-merge-'));
  roots.push(root);
  const primary = join(root, 'OtherTongue');
  const dir = queueDirFor(primary);
  const tree = join(root, 'OtherTongue-wt', 'a');
  const world = {
    now: AT.getTime(),
    sessions: [],
    beads: entries.map((e) => bead(e.short)),
    prs: [],
    merged: [],
    views: {},
    branch: 'main',
    status: '',
    trees: [['a', tree]],
    cleanup: { results: [{ status: 'removed' }] },
    fail: new Set(),
    events: {},
    ...over,
  };
  const record = (id, type) => {
    world.events[id] = [...(world.events[id] ?? []), { event_type: type }];
  };
  const calls = [];
  const ok = (stdout = '') => ({ status: 0, stdout, stderr: '' });
  const no = { status: 1, stdout: '', stderr: 'no' };
  const run = (program, args) => {
    calls.push([program, ...args]);
    if (program === 'git') {
      const word = ['fetch', 'pull', 'status'].find((w) => args.includes(w));
      if (world.fail.has(word)) return no;
      if (args.includes('--show-current')) return ok(`${world.branch}\n`);
      if (word === 'status') return ok(world.status);
      if (word) return ok();
      const list = world.trees.map(
        ([short, path]) => `worktree ${path}\nHEAD 1\nbranch refs/heads/bead/${short}-x\n`,
      );
      return ok([`worktree ${primary}\nHEAD 0\n`, ...list].join('\n'));
    }
    if (program === 'claude' && args[0] === 'stop') {
      const found = world.sessions.find((s) => s.id === args[1]);
      delete found.pid;
      delete found.status;
      found.state = 'stopped';
      return ok();
    }
    if (program === 'claude' && args[0] === '--bg') {
      world.sessions.push({
        id: 'aaaaaaa1',
        sessionId: 'new',
        name: args[2],
        cwd: primary,
        pid: 9,
        state: 'working',
        status: 'busy',
      });
      return ok('backgrounded · aaaaaaa1');
    }
    if (program === 'claude') return ok(JSON.stringify(world.sessions));
    if (program === 'bd' && args[1] === 'close') {
      if (world.fail.has('close')) return no;
      world.beads.find((b) => b.id === args[2]).status = 'closed';
      record(args[2], 'closed');
      return ok();
    }
    if (program === 'bd' && args[2] === 'history') {
      if (world.fail.has('history')) return no;
      return ok(JSON.stringify([{ event_type: 'created' }, ...(world.events[args[3]] ?? [])]));
    }
    if (program === 'bd') return ok(args.includes('list') ? JSON.stringify(world.beads) : '');
    if (program === 'gh' && args[1] === 'view')
      return ok(JSON.stringify(world.views[args[2]] ?? { state: 'OPEN' }));
    if (program === 'gh') {
      const list = args[3] === 'merged' ? world.merged : world.prs;
      return ok(JSON.stringify(list.map((pr) => ({ isCrossRepository: false, ...pr }))));
    }
    if (program === 'node' && args[0] === 'scripts/cleanup-apply.mjs') {
      return world.fail.has('cleanup') ? no : ok(JSON.stringify(world.cleanup));
    }
    if (program === 'node') {
      const window = { used_percentage: 10, age_seconds: 5 };
      return ok(JSON.stringify({ claude: { five_hour: window, seven_day: window } }));
    }
    return ok('');
  };
  const logged = [];
  const ctx = {
    dir,
    primary,
    platform: 'win32',
    env: {},
    now: () => new Date(world.now),
    readText: () => {
      throw new Error('no such file');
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
  mkdirSync(dir, { recursive: true });
  ctx.update((queue) => {
    queue.entries = entries.map((e) => ({
      ...newEntry({
        bead: ID(e.short),
        areas: [`dir-${e.short}`],
        added: AT.toISOString(),
        state: e.state ?? 'queued',
        reason: null,
      }),
      ...e.fields,
    }));
  });
  let memory = newMemory();
  /** A new runner has no memory of the old one. */
  const restart = () => {
    memory = newMemory();
  };
  /** A close or a reopen by the human or `/cleanup`. */
  const setStatus = (id, status) => {
    world.beads.find((b) => b.id === ID(id)).status = status;
    record(ID(id), status === 'closed' ? 'closed' : 'reopened');
  };
  const pass = async (times = 1) => {
    for (let i = 0; i < times; i++) {
      await runPass(ctx, memory);
      world.now += 2 * 60_000;
    }
  };
  const entry = (short) => readQueue(dir).entries.find((e) => e.bead === ID(short));
  const found = (program, word) => calls.filter((c) => c[0] === program && c.includes(word));
  return {
    ctx,
    world,
    calls,
    logged,
    pass,
    restart,
    setStatus,
    entry,
    closes: () => found('bd', 'close'),
    cleanups: () => found('node', 'scripts/cleanup-apply.mjs'),
    launches: () => found('claude', '--bg'),
    pulls: () => found('git', 'pull'),
  };
}

/** Entry `a` in review with its merged PR, and entry `b` that it blocks. */
function mergedPair(record = readyRecord(), over = {}) {
  const q = fixture(
    [
      { short: 'a', state: 'review', fields: { pr: 5, session, resume: true, ...over.fields } },
      { short: 'b', state: 'blocked' },
    ],
    over.world,
  );
  q.world.beads = [bead('a', { metadata: record, ...over.bead }), bead('b', blocks('a'))];
  q.world.views[5] = mergedView(over.view);
  return q;
}

test('a merge closes the bead, cleans up and starts the blocked entry in one pass', async () => {
  const q = mergedPair();
  await q.pass();
  const reason = `PR #5 merged ${localDate(new Date(MERGED_AT))} (abcdef01)`;
  assert.deepEqual(q.closes(), [['bd', '--sandbox', 'close', ID('a'), '--reason', reason]]);
  assert.deepEqual(q.cleanups(), [
    ['node', 'scripts/cleanup-apply.mjs', '--bead', ID('a'), '--json'],
  ]);
  assert.equal(q.entry('a').state, 'done');
  assert.equal(q.entry('a').reason, null);
  assert.equal(q.entry('b').state, 'running');
  // The checkout has the merge before the close, the cleanup and the new session.
  const order = q.calls.map((c) => c.join(' '));
  const at = (word) => order.findIndex((c) => c.includes(word));
  assert.ok(at('fetch --prune origin') < at('pull --ff-only origin main'));
  assert.ok(at('pull --ff-only') < at(' close '));
  assert.ok(at(' close ') < at('cleanup-apply'));
  assert.ok(at('cleanup-apply') < at('--bg'));
  await q.pass(2);
  assert.equal(q.closes().length, 1);
  assert.equal(q.cleanups().length, 1);
});

test('each condition that does not hold keeps the bead open, with the reason', async () => {
  const cases = [
    [{ record: {} }, /no ready result record/],
    [{ record: readyRecord({ result: 'stopped' }) }, /no ready result record/],
    [{ record: readyRecord({ result_pr: 4 }) }, /no ready result record/],
    [{ record: readyRecord({ result_after_merge: 'steps' }) }, /lists steps after the merge/],
    [{ bead: { labels: ['human'] } }, /label human/],
    [{ bead: { status: 'blocked' } }, /status is blocked/],
    [{ bead: { notes: 'cleanup: PR #5 merged. Still open: a check.' } }, /Still open/],
    [
      { world: { prs: [{ number: 8, headRefName: 'bead/a-more', files: [], labels: [] }] } },
      /PR #8 is open/,
    ],
  ];
  for (const [over, why] of cases) {
    const q = mergedPair(over.record ?? readyRecord(), over);
    await q.pass(2);
    assert.equal(q.closes().length, 0, String(why));
    assert.equal(q.cleanups().length, 0, String(why));
    assert.equal(q.entry('a').state, 'review', String(why));
    assert.match(q.entry('a').reason, why);
    assert.match(q.entry('a').reason, /Use \/cleanup$/);
    assert.equal(q.entry('b').state, 'blocked', String(why));
  }
});

test('a PR that did not merge into main closes nothing', async () => {
  for (const view of [{ baseRefName: 'bead/z' }, { state: 'OPEN' }]) {
    const q = mergedPair(readyRecord(), { view });
    await q.pass();
    assert.equal(q.closes().length, 0);
    assert.equal(q.entry('a').state, 'review');
  }
});

test('an entry in review is done when the bead closes, and its blocker then starts', async () => {
  const q = mergedPair(readyRecord({ result_after_merge: 'steps' }));
  await q.pass(2);
  assert.equal(q.entry('a').state, 'review');
  // One log line for the result, not one for each pass.
  assert.equal(q.logged.filter((r) => r.action === 'after-merge').length, 1);
  assert.equal(q.logged.filter((r) => r.action === 'classify').length, 0);
  q.world.beads[0].status = 'closed';
  await q.pass();
  assert.equal(q.entry('a').state, 'done');
  assert.equal(q.entry('b').state, 'running');
  assert.equal(q.cleanups().length, 1);
});

test('a failed bd close and a failed or kept cleanup are reported, and the queue goes on', async () => {
  const unclosed = mergedPair(readyRecord(), { world: { fail: new Set(['close']) } });
  await unclosed.pass();
  assert.match(unclosed.entry('a').reason, /bd close failed/);
  assert.equal(unclosed.entry('a').state, 'review');

  const results = { results: [{ status: 'kept', reason: '2 changed files' }] };
  for (const [world, why] of [
    [{ cleanup: results }, /the worktree is kept: 2 changed files/],
    [{ fail: new Set(['cleanup']) }, /the cleanup failed \(exit 1\)/],
  ]) {
    const q = mergedPair(readyRecord(), { world });
    await q.pass(2);
    assert.equal(q.entry('a').state, 'done');
    assert.match(q.entry('a').reason, why);
    assert.equal(q.cleanups().length, 1);
    assert.equal(q.entry('b').state, 'running');
  }
});

test('the runner waits for the session of the entry to have no process', async () => {
  const q = mergedPair();
  q.world.beads[0].status = 'closed';
  const busy = { ...session, state: 'working', status: 'busy', pid: 7 };
  q.ctx.update((queue) => {
    queue.entries[0].state = 'running';
  });
  q.world.sessions = [busy];
  await q.pass(3);
  assert.equal(q.cleanups().length, 0);
  assert.equal(q.entry('a').state, 'running');
  Object.assign(q.world.sessions[0], { state: 'done', status: 'idle' });
  await q.pass(7);
  const order = q.calls.map((c) => c.join(' '));
  assert.ok(
    order.findIndex((c) => c.startsWith('claude stop')) <
      order.findIndex((c) => c.includes('cleanup-apply')),
  );
  assert.equal(q.entry('a').state, 'done');
});

test('a primary checkout that is not a clean main is not pulled, and the reason shows', async () => {
  for (const [world, why] of [
    [{ branch: 'other' }, /not on main/],
    [{ status: ' M a\n' }, /changed or untracked files/],
    [{ fail: new Set(['pull']) }, /pull --ff-only failed/],
  ]) {
    const q = mergedPair(readyRecord(), { world });
    await q.pass();
    assert.equal(q.entry('a').state, 'done');
    assert.match(q.entry('a').reason, why);
    if (!world.fail) assert.equal(q.pulls().length, 0);
    // origin is fetched, so a new session still has the merge in its base.
    assert.equal(q.entry('b').state, 'running');
  }
});

test('a failed pull is tried again after the entry is done', async () => {
  const q = fixture([{ short: 'a', state: 'review' }, { short: 'b' }], {
    fail: new Set(['pull']),
  });
  q.world.beads[0].status = 'closed';
  await q.pass();
  assert.equal(q.entry('a').state, 'done');
  q.world.fail.clear();
  await q.pass(2);
  assert.equal(q.pulls().length, 2);
  assert.equal(q.logged.filter((r) => r.action === 'update-primary').at(-1).result, 'updated');
});

test('a new runner fetches one time before the first start, also with no merge', async () => {
  const q = fixture([{ short: 'b' }], { fail: new Set(['fetch']) });
  await q.pass(2);
  assert.equal(q.launches().length, 0);
  assert.equal(q.entry('b').reason, 'origin is not fetched');
  q.world.fail.clear();
  await q.pass(3);
  assert.equal(q.launches().length, 1);
  assert.equal(q.calls.filter((c) => c.includes('fetch')).length, 3);
});

test('nothing starts until a failed fetch succeeds', async () => {
  const q = mergedPair(readyRecord(), { world: { fail: new Set(['fetch']) } });
  await q.pass(2);
  assert.equal(q.launches().length, 0);
  assert.equal(q.entry('b').reason, 'origin is not fetched');
  q.world.fail.clear();
  await q.pass();
  assert.equal(q.entry('b').state, 'running');
});

test('a stack marker, also a cleared one, stops the close and the cleanup', async () => {
  for (const notes of [
    'stacked on OtherTongue-z',
    'stacked on OtherTongue-z is cleared: PR #1 merged.',
    'stack bottom',
    'stack a',
  ]) {
    const q = mergedPair(readyRecord(), { bead: { notes } });
    await q.pass(2);
    assert.equal(q.closes().length, 0, notes);
    assert.equal(q.cleanups().length, 0, notes);
    assert.equal(q.entry('a').state, 'review', notes);
    assert.match(q.entry('a').reason, /stack marker. Use \/cleanup/);
  }
  assert.equal(hasStackMarker('a full stack trace', new Map()), false);
});

/** Entry `b` that waits for bead `z`, which has no entry. */
function blocker(over = {}) {
  const q = fixture([{ short: 'b', state: 'blocked' }], { trees: [['z', 'z-tree']] });
  q.world.beads = [
    bead('b', blocks('z')),
    bead('z', { metadata: readyRecord({ result_session: 'by hand' }), ...over }),
  ];
  q.world.merged = [mergedView({ headRefName: 'bead/z-x' })];
  return q;
}

test('the merged PR of a blocker with no entry closes it, cleans up and starts the entry', async () => {
  const q = blocker();
  await q.pass();
  assert.equal(q.closes()[0][3], ID('z'));
  assert.equal(q.cleanups()[0][3], ID('z'));
  assert.equal(q.entry('b').state, 'running');
});

test('a blocker that stays open is listed on the entry that waits for it', async () => {
  const q = blocker({ labels: ['human'] });
  await q.pass(3);
  assert.equal(q.closes().length, 0);
  assert.equal(q.entry('b').state, 'blocked');
  assert.match(q.entry('b').reason, /PR #5 of OtherTongue-z is merged.*label human.*\/cleanup/);
  assert.equal(q.logged.filter((r) => r.action === 'keep-open').length, 1);

  const old = blocker();
  old.world.merged[0].mergedAt = '2026-12-01T00:00:00Z';
  await old.pass();
  assert.equal(old.closes().length, 0);
  assert.match(old.entry('b').reason, /merged before the entry was added/);

  const stacked = blocker({ notes: 'stack bottom' });
  await stacked.pass();
  assert.equal(stacked.closes().length, 0);
  assert.match(stacked.entry('b').reason, /stack marker/);
});

test('a bead that was closed and opened again is not closed, also by a new runner', async () => {
  // The runner closed it, and the human opened it again before a restart.
  const own = blocker();
  await own.pass();
  own.setStatus('z', 'open');
  own.ctx.update((queue) => {
    queue.entries[0].state = 'blocked';
  });
  own.restart();
  await own.pass(2);
  assert.equal(own.closes().length, 1);
  assert.match(own.entry('b').reason, /closed before and opened again/);

  // /cleanup closed it and the human opened it again, and no pass saw the close.
  for (const q of [blocker(), mergedPair()]) {
    const id = q.world.beads.some((b) => b.id === ID('z')) ? 'z' : 'a';
    q.setStatus(id, 'closed');
    q.setStatus(id, 'open');
    await q.pass(2);
    assert.equal(q.closes().length + q.cleanups().length, 0, id);
    assert.equal(q.entry('b').state, 'blocked', id);
  }

  const unknown = mergedPair(readyRecord(), { world: { fail: new Set(['history']) } });
  await unknown.pass();
  assert.equal(unknown.closes().length, 0);
  assert.match(unknown.entry('a').reason, /bd history cannot be read/);
});

test('a closed blocker with no merged PR gets no cleanup', async () => {
  const q = blocker({ status: 'closed' });
  q.world.merged = [];
  await q.pass(2);
  assert.equal(q.cleanups().length, 0);
  assert.equal(q.entry('b').state, 'running');
});

test('the cleanup of a blocker with no entry waits for its live session', async () => {
  const q = blocker({ status: 'closed' });
  q.world.sessions = [{ id: 'dddddddd', name: 'z work', cwd: q.ctx.primary, pid: 3 }];
  await q.pass(2);
  assert.equal(q.cleanups().length, 0);
  q.world.sessions = [];
  await q.pass();
  assert.equal(q.cleanups().length, 1);
});

test('a kept worktree of a blocker with no entry is in the log, and the entry starts', async () => {
  const q = blocker();
  q.world.cleanup = { results: [{ status: 'kept', reason: '2 changed files' }] };
  await q.pass(2);
  const lines = q.logged.filter((r) => r.action === 'cleanup');
  assert.deepEqual(
    lines.map((r) => r.result),
    ['the worktree is kept: 2 changed files'],
  );
  assert.equal(q.entry('b').state, 'running');
});

test('each queued entry that a kept blocker holds says why, also after a second read', async () => {
  const q = fixture([{ short: 'a' }, { short: 'b' }]);
  q.world.beads = [
    bead('a'),
    bead('b', blocks('z')),
    bead('z', { labels: ['human'], metadata: readyRecord() }),
  ];
  q.world.merged = [mergedView({ headRefName: 'bead/z-x' })];
  await q.pass();
  assert.equal(q.entry('a').state, 'running');
  assert.match(q.entry('b').reason, /^blocked by OtherTongue-z\. PR #5 .*label human/);
});

test('a PR closed without a merge marks the entry one time, and nothing is closed or started', async () => {
  for (const state of ['review', 'queued', 'parked']) {
    const q = mergedPair(readyRecord(), { view: { state: 'CLOSED' }, fields: {} });
    q.ctx.update((queue) => {
      queue.entries[0].state = state;
    });
    await q.pass(2);
    assert.equal(q.entry('a').state, 'failed', state);
    assert.equal(q.entry('a').reason, 'PR #5 is closed without a merge');
    assert.equal(q.closes().length + q.cleanups().length + q.launches().length, 0, state);
    // The human decides: retry is not undone by the next pass.
    q.ctx.update((queue) => retryEntry(queue, ID('a')));
    await q.pass();
    assert.equal(q.entry('a').state, 'running', state);
  }
});

test('requested changes of a reviewer with access mark an entry in review', async () => {
  const review = (authorAssociation, state = 'CHANGES_REQUESTED') => ({
    number: 5,
    headRefName: 'bead/a-x',
    files: [],
    labels: [],
    latestReviews: [{ state, authorAssociation, submittedAt: MERGED_AT }],
  });
  for (const pr of [review('NONE'), review('OWNER', 'APPROVED')]) {
    const q = mergedPair(readyRecord(), { world: { prs: [pr] } });
    await q.pass();
    assert.equal(q.entry('a').state, 'review');
  }
  const q = mergedPair(readyRecord(), { world: { prs: [review('OWNER')] } });
  await q.pass(2);
  assert.equal(q.entry('a').state, 'failed');
  assert.match(q.entry('a').reason, /changes are requested on PR #5: run \/build-bead/);
  assert.equal(q.closes().length + q.launches().length, 0);
});

test('the runner permits no merge, no force and no other update of the checkout', () => {
  const git = ['--no-optional-locks', '-c', 'core.fsmonitor=false'];
  for (const [program, args] of [
    ['gh', ['pr', 'merge', '5']],
    ['bd', ['--sandbox', 'close', ID('a'), '--force']],
    ['bd', ['--sandbox', 'close', ID('a'), '--reason', 'done']],
    ['git', [...git, 'pull', 'origin', 'main']],
    ['git', [...git, 'push', 'origin', 'main']],
    ['git', [...git, 'reset', '--hard', 'origin/main']],
    ['node', ['scripts/cleanup-apply.mjs', '--json']],
  ]) {
    assert.throws(() => assertAllowed(program, args), RefusedCommandError, args.join(' '));
  }
});

test('two sessions with no session id are not the same session', () => {
  const first = { id: 'aaaaaaaa', sessionId: null, name: 'a q1' };
  assert.equal(sameSession(first, { ...first }), true);
  assert.equal(sameSession(first, { id: null, sessionId: null, name: 'a q2' }), false);
  assert.equal(sameSession(first, null), false);
});
