import assert from 'node:assert/strict';
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { after, describe, test } from 'node:test';
import { POSIX_PROCESSES } from './cleanup-plan.mjs';
import { assertAllowed, guarded } from './queue-exec.mjs';
import { openQuestions, readRecordNote } from './queue-questions.mjs';
import { runPass } from './queue-runner.mjs';
import { newMemory } from './queue-sessions.mjs';
import { readProcesses } from './queue-sources.mjs';
import {
  answerEntry,
  newEntry,
  queueDirFor,
  queuePaths,
  readQueue,
  updateQueue,
} from './queue-store.mjs';
import { main } from './queue.mjs';
import { BUILD_FOLDERS } from './remove-folder.mjs';

// No test starts a real Claude session or touches the real queue folder. git is
// real, in a temporary repository. Each other command is a fake.

const temp = realpathSync.native(mkdtempSync(join(tmpdir(), 'ot-park-')));
after(() => rmSync(temp, { recursive: true, force: true, maxRetries: 10 }));
let cases = 0;

const alive = (pid) => (pid === process.pid ? 'me' : null);
const AT = new Date('2026-12-30T12:00:00Z');
const ID = (short) => `OtherTongue-${short}`;
const git = (cwd, ...args) => execFileSync('git', args, { cwd, encoding: 'utf8', stdio: 'pipe' });
const put = (path, text = 'x') => {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, text);
};
/** A junction on Windows, a symbolic link on other systems. */
const link = (target, path) => {
  mkdirSync(dirname(path), { recursive: true });
  symlinkSync(target, path, 'junction');
};

const IGNORED = 'node_modules\ntarget\ndist/\ndist-e2e/\nscratchpad/\n.env\n';

/**
 * A repository with the worktree of bead `a`, which has a waiting entry, and the
 * queued bead `b`. `world` is what the fake commands answer.
 */
function fixture({ entry: over = {}, session = {}, queued = {} } = {}) {
  const base = join(temp, `case-${++cases}`);
  const primary = join(base, 'OtherTongue');
  const root = join(base, 'OtherTongue-wt');
  const tree = join(root, 'a');
  const outside = join(base, 'outside');
  put(join(primary, '.gitignore'), IGNORED);
  put(join(primary, 'apps/web/main.js'));
  put(join(outside, 'precious.txt'), 'keep me');
  mkdirSync(root);
  git(primary, 'init', '-q', '-b', 'main');
  for (const [key, value] of [
    ['user.name', 'Test'],
    ['user.email', 'test@example.invalid'],
    ['commit.gpgsign', 'false'],
    ['core.autocrlf', 'false'],
  ]) {
    git(primary, 'config', key, value);
  }
  git(primary, 'add', '-A');
  git(primary, 'commit', '-q', '-m', 'start');
  git(primary, 'worktree', 'add', '-q', '-b', 'bead/a-x', tree);

  const bead = (short, extra) => ({
    id: ID(short),
    title: `Title of ${short}`,
    status: 'open',
    issue_type: 'task',
    labels: [],
    acceptance_criteria: '1. Works.',
    notes: '',
    dependencies: [],
    ...extra,
  });
  const world = {
    now: AT.getTime(),
    beads: [
      bead('a', { status: 'in_progress', notes: `Worktree (factory managed): ${tree}` }),
      bead('b'),
    ],
    sessions: [
      {
        id: 'cccccccc',
        sessionId: 'mine',
        name: 'a q1',
        cwd: primary,
        pid: 7,
        state: 'blocked',
        status: 'idle',
        ...session,
      },
    ],
    processes: [],
    logs: '\x1b[32mWhich one, A or B?\x1b[0m\n',
    stop: (s) => {
      delete s.pid;
      delete s.status;
      s.state = 'stopped';
    },
  };
  const calls = [];
  const ok = (stdout = '') => ({ status: 0, stdout, stderr: '' });
  const run = (program, args, options) => {
    calls.push([program, ...args]);
    // The case repository has no origin.
    if (program === 'git' && args.includes('fetch')) return ok('');
    if (program === 'git') {
      const r = spawnSync('git', args, { cwd: options.cwd, encoding: 'utf8' });
      return { status: r.status, stdout: r.stdout, stderr: r.stderr, error: r.error };
    }
    if (program === 'claude' && args[0] === 'stop') {
      world.stop(world.sessions.find((s) => s.id === args[1]));
      return ok();
    }
    if (program === 'claude' && args[0] === 'logs') {
      return world.logs === null ? { status: 1, stdout: '' } : ok(world.logs);
    }
    if (program === 'claude' && args[0] === '--bg') {
      world.sessions.push({
        id: 'aaaaaaa1',
        sessionId: 'next',
        name: args[2],
        cwd: primary,
        pid: 9,
        state: 'working',
        status: 'busy',
      });
      return ok('backgrounded · aaaaaaa1');
    }
    if (program === 'claude') return ok(JSON.stringify(world.sessions));
    if (program === 'bd') return ok(args.includes('list') ? JSON.stringify(world.beads) : '');
    if (program === 'gh') return ok('[]');
    if (program === 'node') {
      const window = { used_percentage: 10, age_seconds: 5 };
      return ok(JSON.stringify({ claude: { five_hour: window, seven_day: window } }));
    }
    // The queue reads the Codex processes with a filter, and park reads them all.
    if (program === 'powershell.exe') {
      if (args.at(-1).includes('codex')) return ok('');
      world.onProcessList?.();
      return ok(JSON.stringify(world.processes));
    }
    throw new Error(`unexpected command ${program}`);
  };

  const dir = queueDirFor(primary);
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
  const added = (short, fields) => ({
    ...newEntry({
      bead: ID(short),
      areas: [`dir-${short}`],
      added: AT.toISOString(),
      state: 'queued',
      reason: null,
    }),
    ...fields,
  });
  ctx.update((queue) => {
    queue.entries = [
      added('a', {
        state: 'waiting',
        resume: true,
        session: { id: 'cccccccc', sessionId: 'mine', name: 'a q1', noted: true },
        ...over,
      }),
      added('b', queued),
    ];
  });
  const memory = newMemory();
  const pass = async (times = 1) => {
    for (let i = 0; i < times; i++) await runPass(ctx, memory);
  };
  // Passes of the real interval until this many minutes are gone.
  const wait = async (minutes) => {
    for (let waited = 0; waited < minutes; waited += 2) {
      world.now += 2 * 60_000;
      await pass();
    }
  };
  const entry = (short = 'a') => readQueue(dir).entries.find((e) => e.bead === ID(short));
  const stops = () => calls.filter((c) => c[0] === 'claude' && c[1] === 'stop').map((c) => c[2]);
  const queueLog = () => {
    const file = queuePaths(dir).log;
    return existsSync(file) ? readFileSync(file, 'utf8') : '';
  };
  return {
    primary,
    tree,
    outside,
    dir,
    world,
    calls,
    logged,
    memory,
    pass,
    wait,
    entry,
    stops,
    queueLog,
    ctx,
  };
}

const ENDED = { pid: undefined, status: undefined, state: 'stopped' };
/** Entry `b` waits for an area of `a`, so only a park lets it start. */
const BEHIND = { queued: { areas: ['dir-a/sub'] } };

/** Build files, and files that park must keep. */
function files(f) {
  for (const folder of BUILD_FOLDERS) put(join(f.tree, folder, 'deep', 'a.js'));
  link(f.outside, join(f.tree, 'node_modules', 'pack'));
  const kept = [
    'scratchpad/node_modules/a',
    'scratchpad/dist/a',
    '.env',
    'apps/web/main.js',
    'not-committed.txt',
  ];
  for (const path of kept.filter((p) => p !== 'apps/web/main.js')) put(join(f.tree, path), path);
  writeFileSync(join(f.tree, 'apps/web/main.js'), 'changed');
  return kept;
}
const state = (f, kept) => ({
  status: git(f.tree, 'status', '--porcelain'),
  commit: git(f.tree, 'rev-parse', 'HEAD', '--abbrev-ref', 'HEAD'),
  files: kept.map((path) => [path, readFileSync(join(f.tree, path), 'utf8')]),
});

describe('park', { concurrency: 4 }, () => {
  test('a session with no process is parked, and only the listed build files go', async () => {
    const f = fixture({ session: ENDED });
    const kept = files(f);
    // A commit that no remote has.
    put(join(f.tree, 'new.js'));
    git(f.tree, 'add', 'new.js');
    git(f.tree, 'commit', '-q', '-m', 'unpushed');
    const before = state(f, kept);
    await f.pass();
    assert.equal(f.entry().state, 'parked', f.entry().reason);
    assert.equal(f.entry().reason, 'it has a question: run queue.mjs questions');
    assert.equal(f.entry().buildFilesRemoved, true);
    for (const folder of BUILD_FOLDERS) assert.ok(!existsSync(join(f.tree, folder)), folder);
    assert.deepEqual(state(f, kept), before);
    assert.ok(existsSync(join(f.outside, 'precious.txt')));
    assert.match(f.queueLog(), /"result":"deleting"/);
    assert.ok(!f.calls.some((c) => c[0] === 'docker' || c.includes('remove')));
  });

  test('a quiet session is parked only if another entry can start in its place', async () => {
    const f = fixture(BEHIND);
    put(join(f.tree, 'target', 'a'));
    await f.pass();
    await f.wait(8);
    assert.deepEqual(f.stops(), []);
    await f.wait(2);
    assert.deepEqual(f.stops(), ['cccccccc']);
    assert.equal(f.entry().state, 'parked', f.entry().reason);
    assert.ok(!existsSync(join(f.tree, 'target')));
    // In the same pass the entry that waited for the area starts.
    assert.equal(f.entry('b').state, 'running');
  });

  test('a waiting session that is not in the way of other work stays open', async () => {
    // Entry `b` is behind `a` in each case, but it cannot start also without `a`.
    for (const change of [
      (q) => q.entries.splice(1, 1),
      (q) => {
        q.entries[1].areas = [];
      },
      (q) => {
        q.settings.paused = true;
      },
    ]) {
      const f = fixture(BEHIND);
      put(join(f.tree, 'target', 'a'));
      f.ctx.update(change);
      await f.pass();
      await f.wait(30);
      assert.equal(f.entry().state, 'waiting');
      assert.deepEqual(f.stops(), []);
      assert.ok(existsSync(join(f.tree, 'target')));
    }
  });

  test('a quiet session stays open if queued work can start with it present', async () => {
    const f = fixture();
    f.ctx.update((q) => q.entries.splice(1, 1));
    put(join(f.tree, 'target', 'a'));
    await f.pass();
    await f.wait(12);
    // A free place and an unrelated area: nothing is in the way of this entry.
    f.ctx.update((q) =>
      q.entries.push(
        newEntry({
          bead: ID('b'),
          areas: ['dir-b'],
          added: AT.toISOString(),
          state: 'queued',
          reason: null,
        }),
      ),
    );
    await f.wait(2);
    assert.deepEqual(f.stops(), []);
    assert.equal(f.entry().state, 'waiting');
    assert.equal(f.entry('b').state, 'running');
    assert.ok(existsSync(join(f.tree, 'target')));
  });

  test('an entry that two waiting entries block parks neither', async () => {
    const f = fixture({ queued: { areas: ['dir-a/sub', 'dir-c/sub'] } });
    f.world.beads.push({ ...f.world.beads[1], id: ID('c'), status: 'in_progress' });
    f.world.sessions.push({ ...f.world.sessions[0], id: 'dddddddd', sessionId: 'other', pid: 8 });
    f.ctx.update((q) =>
      q.entries.push({
        ...q.entries[0],
        bead: ID('c'),
        areas: ['dir-c'],
        session: { id: 'dddddddd', sessionId: 'other', name: 'c q1', noted: true },
      }),
    );
    await f.pass();
    await f.wait(30);
    assert.deepEqual(f.stops(), []);
    assert.equal(f.entry().state, 'waiting');
    assert.equal(f.entry('c').state, 'waiting');
    assert.equal(f.entry('b').state, 'queued');
  });

  test('a stop of the runner or a removed entry keeps each file that is left', async () => {
    // The process list is read before the worktree, and then before each folder.
    for (const [at, change, reason] of [
      [1, (f) => (f.ctx.shouldStop = () => true), /the runner stops/],
      [3, (f) => (f.ctx.shouldStop = () => true), /the runner stops/],
      [1, (f) => f.ctx.update((q) => q.entries.splice(0, 1)), /the queue changed/],
      [3, (f) => f.ctx.update((q) => q.entries.splice(0, 1)), /the queue changed/],
    ]) {
      const f = fixture({ session: ENDED });
      for (const folder of BUILD_FOLDERS) put(join(f.tree, folder, 'a'));
      let reads = 0;
      f.world.onProcessList = () => {
        if (++reads === at) change(f);
      };
      await f.pass();
      const left = BUILD_FOLDERS.filter((folder) => existsSync(join(f.tree, folder)));
      assert.equal(left.length, BUILD_FOLDERS.length - (at === 1 ? 0 : 1));
      assert.ok(f.logged.some((r) => r.action === 'keep-build-files' && reason.test(r.result)));
    }
  });

  test('a session that worked again gets a new count before it is lost', async () => {
    const f = fixture();
    const [session] = f.world.sessions;
    f.ctx.update((q) => q.entries.splice(1, 1));
    f.world.sessions = [];
    await f.pass();
    f.world.sessions = [{ ...session, status: 'busy', state: 'working' }];
    await f.pass();
    assert.equal(f.entry().state, 'running');
    await f.pass();
    f.world.sessions = [];
    f.ctx.update((q) => (q.entries[0].state = 'waiting'));
    await f.pass();
    assert.equal(f.entry().state, 'waiting');
  });

  test('two lost sessions with no session id each need their own 2 passes', async () => {
    const f = fixture();
    f.world.beads.push({ ...f.world.beads[0], id: ID('c'), notes: '' });
    f.ctx.update((q) => {
      const [a] = q.entries;
      a.session = { ...a.session, sessionId: null };
      const session = { ...a.session, id: 'dddddddd', name: 'c q1' };
      q.entries = [a, { ...a, bead: ID('c'), areas: ['dir-c'], session }];
    });
    put(join(f.tree, 'target', 'a'));
    f.world.sessions = [];
    await f.pass();
    assert.equal(f.entry().state, 'waiting');
    assert.equal(f.entry('c').state, 'waiting');
    assert.ok(existsSync(join(f.tree, 'target')));
    await f.pass();
    assert.equal(f.entry().state, 'parked', f.entry().reason);
    assert.equal(f.entry('c').state, 'parked', f.entry('c').reason);
  });

  test('the reason of a refused stop ends when no stop is due', async () => {
    const f = fixture(BEHIND);
    f.world.stop = () => {};
    await f.pass();
    await f.wait(12);
    assert.match(f.entry().reason, /does not end/);
    f.ctx.update((q) => q.entries.splice(1, 1));
    await f.wait(2);
    assert.equal(f.entry().reason, 'it waits');
  });

  test('the place of the waiting session counts toward the maximum', async () => {
    const f = fixture();
    f.ctx.update((queue) => {
      queue.settings.max = 1;
    });
    await f.pass();
    assert.equal(f.entry('b').state, 'queued');
    await f.wait(12);
    assert.equal(f.entry().state, 'parked');
    assert.equal(f.entry('b').state, 'running');
  });

  test('saves the question of the record before the stop', async () => {
    const f = fixture(BEHIND);
    const at = '2026-12-30T11:00:00.000Z';
    Object.assign(f.world.beads[0], {
      metadata: { result: 'question', result_at: at, result_session: 'mine', result_pr: 5 },
      notes: `${f.world.beads[0].notes}\nresult ${at}\nQuestion: A or B?\nOption 1: A\nOption 2: B\nRecommendation: A\nend result`,
    });
    let atStop;
    const stop = f.world.stop;
    f.world.stop = (s) => {
      atStop = f.entry().question;
      stop(s);
    };
    await f.pass();
    await f.wait(12);
    assert.equal(f.entry().state, 'parked');
    assert.equal(atStop.structured, true);
    assert.deepEqual(
      [atStop.text, atStop.options, atStop.recommendation],
      ['A or B?', ['A', 'B'], 'A'],
    );
    assert.ok(!f.calls.some((c) => c[1] === 'logs'));
  });

  test('with no record it saves the end of the log, marked as not structured', async () => {
    const f = fixture(BEHIND);
    let atStop;
    const stop = f.world.stop;
    f.world.stop = (s) => {
      atStop = readFileSync(join(f.dir, 'questions', 'a.txt'), 'utf8');
      stop(s);
    };
    await f.pass();
    await f.wait(12);
    assert.equal(atStop, 'Which one, A or B?\n');
    assert.equal(f.entry().question.structured, false);
    assert.equal(f.entry().question.log, join(f.dir, 'questions', 'a.txt'));
    const calls = f.calls.map((c) => c[1]);
    assert.ok(calls.indexOf('logs') < calls.indexOf('stop'));
  });

  test('with no log it saves only the mark', async () => {
    const f = fixture({ session: ENDED });
    f.world.logs = null;
    await f.pass();
    assert.equal(f.entry().state, 'parked');
    assert.equal(f.entry().question.structured, false);
    assert.equal(f.entry().question.log, null);
  });

  test('a session whose process does not end keeps all files, and is reported', async () => {
    const f = fixture(BEHIND);
    put(join(f.tree, 'target', 'a'));
    f.world.stop = () => {};
    await f.pass();
    await f.wait(20);
    assert.equal(f.entry().state, 'waiting');
    assert.equal(f.entry().reason, 'the session does not end: run claude stop cccccccc');
    assert.ok(existsSync(join(f.tree, 'target', 'a')));
    assert.equal(f.logged.filter((r) => r.action === 'park').length, 1);
    assert.equal(f.queueLog(), '');
  });

  test('deletes nothing if a session or a process uses the worktree', async () => {
    for (const [use, reason] of [
      [
        (f) => f.world.sessions.push({ id: 'eeeeeeee', cwd: f.tree, pid: 3, state: 'done' }),
        /a live session works on the bead: eeeeeeee/,
      ],
      [
        (f) => f.world.processes.push({ ProcessId: 42, CommandLine: `node ${f.tree}\\apps\\x.js` }),
        /process 42 names the worktree/,
      ],
    ]) {
      const f = fixture({ session: ENDED });
      put(join(f.tree, 'target', 'a'));
      use(f);
      await f.pass();
      assert.equal(f.entry().state, 'parked');
      assert.match(f.entry().reason, reason);
      assert.equal(f.entry().buildFilesRemoved, undefined);
      assert.ok(existsSync(join(f.tree, 'target', 'a')));
      assert.ok(f.logged.some((r) => r.action === 'keep-build-files' && reason.test(r.result)));
    }
  });

  test('keeps a path that fails the proof, and removes the others', async () => {
    const f = fixture({ session: ENDED });
    put(join(f.tree, 'target', 'a'));
    put(join(f.tree, 'apps/web/dist/a.js'));
    git(f.tree, 'add', '-f', 'apps/web/dist/a.js');
    await f.pass();
    assert.equal(f.entry().state, 'parked');
    assert.match(f.entry().reason, /apps\/web\/dist is kept: git/);
    assert.ok(existsSync(join(f.tree, 'apps/web/dist/a.js')));
    assert.ok(!existsSync(join(f.tree, 'target')));
  });

  test(
    'reports a partial removal, and still parks the entry',
    { skip: process.platform !== 'win32' && 'only Windows refuses to remove such a folder' },
    async () => {
      const f = fixture({ session: ENDED });
      const held = join(f.tree, 'target', 'held');
      mkdirSync(held, { recursive: true });
      // The working directory of a process holds the folder, and no command line names it.
      const holder = spawn(process.execPath, ['-e', 'setInterval(() => {}, 1000)'], {
        cwd: held,
        stdio: 'ignore',
      });
      try {
        await new Promise((done) => holder.once('spawn', done));
        await f.pass();
        assert.equal(f.entry().state, 'parked');
        assert.match(f.entry().reason, /partial removal of .*target/);
        assert.ok(f.logged.some((r) => r.action === 'partial-removal'));
        assert.equal(holder.exitCode, null);
      } finally {
        const ended = new Promise((done) => holder.once('exit', done));
        holder.kill();
        await ended;
      }
    },
  );

  test('an answer that the session did not get queues the entry at the front', async () => {
    const answer = { text: 'B', date: '2026-12-30', at: AT.toISOString(), got: false };
    const f = fixture({ entry: { answer } });
    put(join(f.tree, 'target', 'a'));
    f.world.beads[0].labels = ['human'];
    await f.pass();
    assert.equal(f.entry().state, 'waiting');
    await f.wait(12);
    assert.deepEqual(f.stops(), ['cccccccc']);
    assert.equal(f.entry().state, 'running');
    assert.equal(f.entry().answer.got, true);
    assert.ok(existsSync(join(f.tree, 'target', 'a')));
  });

  test('an answer is not used for a question that is newer than it', async () => {
    const answer = { text: 'B', date: 'd', at: '2026-12-30T10:00:00.000Z', got: false };
    const f = fixture({ entry: { answer }, session: ENDED });
    f.world.beads[0].metadata = {
      result: 'question',
      result_at: '2026-12-30T11:00:00.000Z',
      result_session: 'mine',
    };
    f.world.beads[0].labels = ['human'];
    await f.pass();
    assert.equal(f.entry().state, 'parked');
    assert.equal(f.entry().answer, null);
    assert.ok(
      !f.calls.some((c) => c[1] === '--bg' && c.at(-1).includes('/build-bead OtherTongue-a\n')),
    );
  });

  test('a closed bead is not parked', async () => {
    const f = fixture({ session: ENDED });
    put(join(f.tree, 'target', 'a'));
    f.world.beads[0].status = 'closed';
    await f.pass();
    assert.equal(f.entry().state, 'done');
    assert.ok(existsSync(join(f.tree, 'target', 'a')));
  });
});

test('park, answer and resume: a new session gets the answer and the npm ci note', async () => {
  const f = fixture({ session: ENDED });
  put(join(f.tree, 'target', 'a'));
  f.world.beads[0].labels = ['human'];
  f.ctx.update((q) => q.entries.splice(1, 1));
  await f.pass();
  assert.equal(f.entry().state, 'parked');
  f.ctx.update((queue) =>
    answerEntry(queue, ID('a'), {
      text: 'Use B.',
      date: '2026-12-30',
      at: f.ctx.now().toISOString(),
    }),
  );
  assert.equal(f.entry().question, null);
  await f.pass();
  const prompt = f.calls.find((c) => c[1] === '--bg').at(-1);
  assert.match(prompt, /The exact words:\nUse B\./);
  assert.match(
    prompt,
    /The queue removed the build files of its worktree, so run npm ci there first/,
  );
  assert.equal(f.entry().state, 'running');
  assert.equal(f.entry().buildFilesRemoved, false);
});

const AT_1 = '2026-12-30T10:00:00.000Z';
const note = (at, question) =>
  `result ${at}\nQuestion: ${question}\nOption 1: A\nOption 2: B\nRecommendation: A\nNot saved: x\nend result\nQuestion: a later note`;

test('an answer that is older than the question does not start the bead or go in the prompt', async () => {
  const answer = { text: 'Old words.', date: 'd', at: '2026-12-30T10:00:00.000Z', got: false };
  const f = fixture({ queued: { answer, resume: true } });
  f.ctx.update((q) => q.entries.splice(0, 1));
  Object.assign(f.world.beads[1], {
    labels: ['human'],
    metadata: { result: 'question', result_at: '2026-12-30T11:00:00.000Z', result_session: 's' },
  });
  await f.pass();
  assert.equal(f.entry('b').state, 'queued');
  assert.match(f.entry('b').reason, /label human/);
  f.world.beads[1].labels = [];
  await f.pass();
  const prompt = f.calls.find((c) => c[1] === '--bg').at(-1);
  assert.ok(!prompt.includes('Old words.'));
});

test('a question with no record has the time when the entry began to wait', async () => {
  const f = fixture({ entry: { state: 'running' }, session: { state: 'blocked' } });
  f.world.now += 60_000;
  await f.pass(2);
  assert.equal(f.entry().state, 'waiting');
  const since = f.entry().waitingAt;
  assert.ok(since > AT.toISOString());
  const beads = new Map(f.world.beads.map((b) => [b.id, b]));
  assert.equal(openQuestions(readQueue(f.dir), beads)[0].at, since);
});

test('a record note ends at its end line', () => {
  assert.deepEqual(readRecordNote(`text\n${note(AT_1, 'Q?')}`, AT_1), {
    text: 'Q?',
    options: ['A', 'B'],
    recommendation: 'A',
  });
  assert.equal(readRecordNote(note(AT_1, 'Q?'), 'other'), null);
});

test('open questions: waiting, parked and failed, oldest first, with what they unblock', () => {
  const entry = (short, state, over) => ({
    bead: ID(short),
    state,
    added: '2026-12-30T12:00:00.000Z',
    pr: null,
    answer: null,
    record: null,
    session: { id: 'cccccccc', sessionId: short },
    ...over,
  });
  const beads = new Map(
    [
      {
        id: ID('new'),
        metadata: { result: 'question', result_at: AT_1, result_session: 'new', result_pr: 3 },
        notes: note(AT_1, 'New?'),
      },
      { id: ID('old'), notes: '' },
      { id: ID('next'), dependencies: [{ type: 'blocks', depends_on_id: ID('old') }] },
      {
        id: ID('done'),
        status: 'closed',
        dependencies: [{ type: 'blocks', depends_on_id: ID('old') }],
      },
    ].map((b) => [b.id, b]),
  );
  const saved = {
    structured: false,
    at: '2026-12-29T00:00:00.000Z',
    log: 'x.txt',
    sessionId: 'old',
  };
  const queue = {
    entries: [
      entry('new', 'waiting'),
      entry('old', 'parked', { question: saved, pr: 7 }),
      // No question: a failed try is not one.
      entry('broken', 'failed'),
      entry('busy', 'running'),
    ],
  };
  const found = openQuestions(queue, beads);
  assert.deepEqual(
    found.map((q) => [q.bead, q.pr, q.unblocks, q.structured, q.text]),
    [
      [ID('old'), 7, [ID('next')], false, null],
      [ID('new'), 3, [], true, 'New?'],
    ],
  );
  queue.entries[0].record = { at: AT_1, phase: 'old' };
  assert.equal(openQuestions(queue, beads)[1].structured, false);
});

test('queue.mjs questions prints the open questions and changes nothing', async () => {
  const f = fixture({ session: ENDED });
  await f.pass();
  const output = [];
  const before = readFileSync(queuePaths(f.dir).queue, 'utf8');
  const code = main(['questions'], {
    // The fake git of the pass runs in the repository of the case.
    run: (program) => {
      if (program === 'git') return { status: 0, stdout: `worktree ${f.primary}\nHEAD 0\n` };
      return { status: 0, stdout: JSON.stringify(f.world.beads) };
    },
    out: (line) => output.push(line),
    err: (line) => output.push(line),
  });
  assert.equal(code, 0, output.join('\n'));
  const text = output.join('\n');
  assert.match(text, /^a \(parked\) Title of a\n {2}Question: not structured\./);
  assert.match(text, /Options: none\n {2}Recommendation: none/);
  assert.match(text, /PR: none\n {2}The answer unblocks: no other bead/);
  assert.match(text, /queue\.mjs answer a --file <path>/);
  assert.equal(readFileSync(queuePaths(f.dir).queue, 'utf8'), before);
});

test('on Linux and macOS the whole process list comes from ps', () => {
  assertAllowed('ps', POSIX_PROCESSES);
  const out = '  42     1 Wed Dec 30 12:00:00 2026 00:00:01 node /r/OtherTongue-wt/a/x.js\n';
  const list = readProcesses({
    platform: 'linux',
    primary: temp,
    exec: () => ({ status: 0, stdout: out }),
  });
  assert.deepEqual(
    list.map((p) => [p.pid, p.commandLine]),
    [[42, 'node /r/OtherTongue-wt/a/x.js']],
  );
});
