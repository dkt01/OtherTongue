import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { createInterface } from 'node:readline';
import { after, test } from 'node:test';
import { pathToFileURL, fileURLToPath } from 'node:url';
import {
  QueueError,
  acquireLock,
  findPrimary,
  processStartTime,
  queueDirFor,
  readQueue,
  renameWithRetry,
  updateQueue,
} from './queue-store.mjs';
import { isStacked, main } from './queue.mjs';

// No test reads or writes the real queue folder: the fake git gives a primary
// checkout in a temporary folder, or the test gives its own folder.

const roots = [];
after(() => roots.forEach((root) => rmSync(root, { recursive: true, force: true })));

function temporary() {
  const root = mkdtempSync(join(tmpdir(), 'ot-queue-'));
  roots.push(root);
  return root;
}

const alive = (pid) => (pid === process.pid ? 'me' : null);
const AT = new Date(2026, 11, 30, 12, 0, 0);
const ID = (short) => `OtherTongue-${short}`;

const bead = (short, over = {}) => ({
  id: ID(short),
  status: 'open',
  issue_type: 'task',
  priority: 1,
  created_at: '2026-12-01T00:00:00Z',
  acceptance_criteria: '1. Works.',
  ...over,
});
const blocks = (short, status = 'open') => ({ id: ID(short), status, dependency_type: 'blocks' });

/** A queue in a temporary folder, with a fake git, bd and gh. */
function fixture(beads = [], { prs = [], replies = {}, processes = '' } = {}) {
  const root = temporary();
  const primary = join(root, 'OtherTongue');
  const dir = queueDirFor(primary);
  const calls = [];
  const run = (program, args) => {
    calls.push([program, ...args]);
    const command = `${program} ${args.find((a) => !a.startsWith('-'))}`;
    if (replies[command]) return replies[command](args);
    const ok = (stdout = '') => ({ status: 0, stdout, stderr: '' });
    if (command === 'git worktree') return ok(`worktree ${primary}\nHEAD 0\n`);
    if (command === 'gh pr') return ok(JSON.stringify(prs));
    if (command === 'bd list') return ok(JSON.stringify(beads));
    if (command === 'bd update') return ok();
    // The reads of list for the sessions from outside the queue.
    if (command === 'claude agents') return ok('[]');
    if (program === 'powershell.exe' || program === 'ps') return ok(processes);
    if (program === 'node') return ok(JSON.stringify({ claude: {} }));
    if (command === 'bd show') {
      const found = beads.filter((b) => args.includes(b.id));
      if (found.length) return ok(`a line of bd\n${JSON.stringify(found)}`);
      return { status: 1, stdout: '{"error": "no issues found matching"}', stderr: '' };
    }
    throw new Error(`unexpected command ${command}`);
  };
  const queue = (argv, { env = {}, read, platform = 'win32' } = {}) => {
    const output = [];
    const errors = [];
    const code = main(argv, {
      run,
      out: (line) => output.push(line),
      err: (line) => errors.push(line),
      env,
      now: () => AT,
      read,
      processStart: alive,
      platform,
    });
    return { code, out: output.join('\n'), err: errors.join('\n') };
  };
  const state = () => readQueue(dir);
  const ids = () => state().entries.map((e) => e.bead);
  const entry = (short) => state().entries.find((e) => e.bead === ID(short));
  const set = (short, fields) =>
    updateQueue(
      dir,
      (q) => {
        Object.assign(
          q.entries.find((e) => e.bead === ID(short)),
          fields,
        );
      },
      { processStart: alive },
    );
  const log = () => readFileSync(join(dir, 'queue.log'), 'utf8').trim().split('\n').map(JSON.parse);
  return { root, primary, dir, calls, queue, state, ids, entry, set, log };
}

function ok(result) {
  assert.equal(result.code, 0, result.err);
  return result;
}

test('add keeps the order of the ids and stores the areas', () => {
  const q = fixture([bead('a'), bead('b.2')]);
  ok(
    q.queue([
      'add',
      'b.2',
      ID('a'),
      '--areas',
      'b.2=scripts\\x.mjs,./docs/',
      '--areas',
      'a=new-adr',
    ]),
  );
  assert.deepEqual(q.ids(), [ID('b.2'), ID('a')]);
  assert.deepEqual(q.entry('b.2').areas, ['scripts/x.mjs', 'docs']);
  assert.equal(q.entry('b.2').state, 'queued');
  assert.equal(q.entry('b.2').added, AT.toISOString());
  assert.equal(q.entry('a').reason, null);
  assert.deepEqual(
    q.log().map((l) => [l.action, l.bead]),
    [
      ['add', ID('b.2')],
      ['add', ID('a')],
    ],
  );
});

test('add says that an entry with no areas never starts', () => {
  const q = fixture([bead('a')]);
  assert.match(ok(q.queue(['add', 'a'])).out, /never starts/);
  assert.match(q.entry('a').reason, /never starts/);
});

test('add refuses, with the reason', () => {
  const beads = [
    bead('closed', { status: 'closed' }),
    bead('epic', { issue_type: 'epic' }),
    bead('mile', { issue_type: 'milestone' }),
    bead('human', { labels: ['human'] }),
    bead('empty', { acceptance_criteria: ' ' }),
    bead('child', { notes: 'stacked on a' }),
    bead('bottom', { notes: 'stack bottom' }),
    bead('a'),
  ];
  const q = fixture(beads);
  ok(q.queue(['add', 'a']));
  const short = ['closed', 'epic', 'mile', 'human', 'empty', 'child', 'bottom', 'a', 'gone'];
  const result = q.queue(['add', ...short]);
  assert.equal(result.code, 1);
  const reasons = {
    closed: 'closed',
    epic: 'type epic',
    mile: 'type milestone',
    human: 'label human',
    empty: 'no acceptance criteria',
    child: 'stacked bead',
    bottom: 'stacked bead',
    a: 'already in the queue',
    gone: 'not found',
  };
  for (const [id, reason] of Object.entries(reasons)) {
    assert.match(result.err, new RegExp(`refused ${ID(id)}: ${reason}`));
  }
  assert.deepEqual(q.ids(), [ID('a')]);
});

test('add says "not found" when bd finds none of the ids', () => {
  const q = fixture([]);
  assert.match(q.queue(['add', 'gone']).err, /refused OtherTongue-gone: not found/);
});

test('a cleared stack marker does not count', () => {
  assert.equal(isStacked('stacked on a\nstacked on a is cleared: PR #1 merged.'), false);
  assert.equal(isStacked('stacked on a'), true);
  assert.equal(isStacked(undefined), false);
});

test('add stores a bead with an open blocker as blocked, and warns', () => {
  const beads = [
    bead('a', { dependencies: [blocks('x'), blocks('y'), blocks('b'), blocks('z', 'closed')] }),
    bead('b'),
  ];
  const pr = (short, fork) => ({
    headRefName: `bead/${short}-title`,
    title: `T (${short})`,
    isCrossRepository: fork,
  });
  // The PR of x comes from a fork, so it does not hide the warning for x.
  const q = fixture(beads, { prs: [pr('y', false), pr('x', true)] });
  const result = ok(q.queue(['add', 'a', 'b', '--areas', 'a=docs', '--areas', 'b=scripts']));
  assert.equal(q.entry('a').state, 'blocked');
  assert.equal(q.entry('a').reason, `blocked by ${ID('x')}, ${ID('y')}, ${ID('b')}`);
  assert.match(result.err, /blocker OtherTongue-x is not in the queue and has no open PR/);
  assert.doesNotMatch(result.err, /blocker OtherTongue-[ybz] /);
});

test('add still works if gh fails, and says that the PR is unknown', () => {
  const q = fixture([bead('a', { dependencies: [blocks('x')] })], {
    replies: { 'gh pr': () => ({ status: 1, stdout: '', stderr: '' }) },
  });
  assert.match(ok(q.queue(['add', 'a'])).err, /gh pr failed.*PR is unknown/);
});

test('add --dry-run shows the picks and changes nothing', () => {
  const q = fixture([bead('a')]);
  const result = ok(q.queue(['add', 'a', '--areas', 'a=docs', '--dry-run']));
  assert.match(result.out, /would add OtherTongue-a at 1: queued; areas: docs/);
  assert.equal(existsSync(q.dir), false);
});

test('filters sort by priority and then by age, and the count limits', () => {
  const q = fixture([
    bead('low', { priority: 2 }),
    bead('new', { created_at: '2026-12-09T00:00:00Z' }),
    bead('old'),
  ]);
  ok(
    q.queue([
      'add',
      '--label',
      'factory',
      '--parent',
      'cce6',
      '--type',
      'task',
      '--priority',
      'P1',
      '--count',
      '2',
    ]),
  );
  assert.deepEqual(q.ids(), [ID('old'), ID('new')]);
  const list = q.calls.find((c) => c[0] === 'bd' && c.includes('list'));
  for (const arg of [
    '--label=factory',
    '--parent=OtherTongue-cce6',
    '--type=task',
    '--priority=1',
  ]) {
    assert.ok(list.includes(arg), arg);
  }
  assert.ok(list.includes('open,blocked'));
});

test('a new add goes to the end and removes done entries', () => {
  const q = fixture([bead('a'), bead('b'), bead('c')]);
  ok(q.queue(['add', 'a', 'b']));
  q.set('a', { state: 'done' });
  ok(q.queue(['add', 'c']));
  assert.deepEqual(q.ids(), [ID('b'), ID('c')]);
});

test('add refuses wrong arguments', () => {
  const q = fixture([bead('a')]);
  for (const argv of [
    ['add'],
    ['add', 'a', '--label', 'x'],
    ['add', 'a; rm -rf /'],
    ['add', 'a', '--count', '0'],
    ['add', 'a', '--areas', 'b=docs'],
    ['add', 'a', '--areas', 'a=../x'],
    ['add', 'a', '--areas', 'a=C:/x'],
    ['add', 'a', '--areas', 'a=.'],
    ['add', 'a', '--areas', 'a=scripts/*.mjs'],
    ['add', 'a', '--areas', 'a=docs/?'],
    ['add', 'a', '--areas', 'a=docs/[x]'],
    ['add', 'a', '--areas', 'docs'],
    ['add', '--priority', 'high'],
    ['add', 'a', '--nope'],
    ['start', 'a'],
    [],
  ]) {
    assert.equal(q.queue(argv).code, 2, argv.join(' '));
  }
  assert.equal(existsSync(q.dir), false);
});

test('list shows each entry, its position, session, PR and why it waits', () => {
  const q = fixture([bead('a'), bead('b', { dependencies: [blocks('a')] })]);
  assert.match(ok(q.queue(['list'])).out, /The queue is empty/);
  ok(q.queue(['add', 'a', 'b', '--areas', 'a=docs', '--areas', 'b=scripts']));
  q.set('a', { state: 'review', pr: 12, session: { id: 'abc123' } });
  const lines = ok(q.queue(['list'])).out.split('\n');
  assert.match(lines[0], /^BEAD +STATE +POS +SESSION +PR +WAITS FOR$/);
  assert.match(lines[1], /^a +review +1 +abc123 +#12 +-$/);
  assert.match(lines[2], /^b +blocked +2 +- +- +blocked by OtherTongue-a$/);
  assert.match(lines[3], /max 6, limit5h 80, limitWeek 90, paused false/);
  assert.match(lines[4], /runner: none\. Start it with: node scripts\/queue\.mjs start/);
});

test('list shows the process of the runner', () => {
  const q = fixture([]);
  mkdirSync(q.dir, { recursive: true });
  writeFileSync(join(q.dir, 'runner.lock'), `{"pid":${process.pid},"startTime":"me"}`);
  assert.match(ok(q.queue(['list'])).out, new RegExp(`runner: process ${process.pid}`));
});

test('remove, move, pause, resume and set', () => {
  const q = fixture([bead('a'), bead('b'), bead('c')]);
  ok(q.queue(['add', 'a', 'b', 'c']));
  ok(q.queue(['move', 'c', '1']));
  assert.deepEqual(q.ids(), [ID('c'), ID('a'), ID('b')]);
  q.set('a', { session: { id: 'abc123' } });
  assert.match(ok(q.queue(['remove', 'a'])).out, /claude stop abc123/);
  assert.deepEqual(q.ids(), [ID('c'), ID('b')]);
  ok(q.queue(['pause']));
  assert.equal(q.state().settings.paused, true);
  ok(q.queue(['resume']));
  assert.equal(q.state().settings.paused, false);
  ok(q.queue(['set', 'max', '2']));
  ok(q.queue(['set', 'limit5h', '50']));
  ok(q.queue(['set', 'limitWeek', '100']));
  assert.deepEqual(q.state().settings, { max: 2, limit5h: 50, limitWeek: 100, paused: false });
  for (const argv of [
    ['set', 'max', '0'],
    ['set', 'limit5h', '101'],
    ['set', 'paused', 'true'],
    ['set', 'onUnknownUsage', '1'],
    ['move', 'c', 'first'],
  ]) {
    assert.equal(q.queue(argv).code, 2, argv.join(' '));
  }
  assert.equal(q.queue(['move', 'c', '9']).code, 1);
  assert.match(q.queue(['remove', 'a']).err, /not in the queue/);
});

test('retry moves a failed or queued entry to the front, and sets resume if queued', () => {
  const q = fixture([bead('a'), bead('b'), bead('c')]);
  ok(q.queue(['add', 'a', 'b', 'c', '--areas', 'b=docs']));
  q.set('b', { state: 'failed', tries: 2, reason: 'no record' });
  ok(q.queue(['retry', 'b']));
  assert.equal(q.ids()[0], ID('b'));
  const { state, tries, resume, reason } = q.entry('b');
  assert.deepEqual([state, tries, resume, reason], ['queued', 0, false, null]);

  assert.equal(q.entry('c').resume, false);
  ok(q.queue(['retry', 'c']));
  assert.equal(q.entry('c').resume, true);
  assert.match(q.entry('c').reason, /never starts/);

  q.set('a', { state: 'running' });
  assert.match(q.queue(['retry', 'a']).err, /is running/);
});

const answerFile = (text) => ({ read: () => Buffer.from(text) });
const answer = ['answer', 'a', '--file', 'answer.txt'];

test('answer writes the exact words to the bead and the entry', () => {
  const q = fixture([bead('a'), bead('b')]);
  ok(q.queue(['add', 'b', 'a', '--areas', 'a=docs']));
  q.set('a', { state: 'parked', tries: 1 });
  const words = 'Use "B".\n$(rm -rf /) `x`';
  ok(q.queue(answer, answerFile(`\uFEFF${words}\n`)));
  assert.equal(q.ids()[0], ID('a'));
  const { state, tries } = q.entry('a');
  assert.deepEqual([state, tries], ['queued', 0]);
  const at = AT.toISOString();
  assert.deepEqual(q.entry('a').answer, { text: words, date: '2026-12-30', at, got: false });
  const update = q.calls.find((c) => c.includes('update'));
  assert.deepEqual(update.slice(0, 5), ['bd', '--sandbox', 'update', ID('a'), '--append-notes']);
  assert.equal(update[5], `answer of the human, 2026-12-30 (queue.mjs answer):\n${words}`);
  assert.equal(q.log().at(-1).session, 'unknown');

  ok(q.queue(answer, answerFile('No, use C.')));
  assert.equal(q.entry('a').answer.text, 'No, use C.');
});

test('answer refuses the session of an entry, and logs the caller', () => {
  const q = fixture([bead('a'), bead('b')]);
  ok(q.queue(['add', 'a', 'b']));
  q.set('b', { session: { id: 'abc123', sessionId: 'full-session' } });
  const result = q.queue(answer, {
    ...answerFile('Yes.'),
    env: { CLAUDE_CODE_SESSION_ID: 'full-session' },
  });
  assert.equal(result.code, 1);
  assert.match(result.err, /must not answer/);
  assert.equal(q.entry('a').answer, null);
  assert.ok(!q.calls.some((c) => c.includes('update')));
  const line = q.log().at(-1);
  assert.equal(line.session, 'full-session');
  assert.match(line.result, /refused/);

  ok(q.queue(answer, { ...answerFile('Yes.'), env: { CLAUDE_CODE_SESSION_ID: 'other' } }));
  assert.equal(q.log().at(-1).session, 'other');
});

test('answer accepts only an entry that waits for a start or for the human', () => {
  const q = fixture([bead('a')]);
  ok(q.queue(['add', 'a']));
  for (const state of ['blocked', 'queued', 'parked', 'failed']) {
    q.set('a', { state });
    ok(q.queue(answer, answerFile('Yes.')));
  }
  for (const state of ['starting', 'running', 'review', 'done']) {
    q.set('a', { state });
    assert.match(q.queue(answer, answerFile('Yes.')).err, new RegExp(`is ${state}`));
  }
  q.set('a', { state: 'waiting', session: { id: 'abc123' } });
  assert.match(q.queue(answer, answerFile('Yes.')).err, /claude attach abc123/);
  assert.equal(q.queue(answer, answerFile(' \n')).code, 2);
  assert.equal(q.queue(['answer', 'a']).code, 2);
  assert.match(
    q.queue(['answer', 'gone', '--file', 'x'], answerFile('Yes.')).err,
    /not in the queue/,
  );
});

test('answer changes no entry if bd cannot write the bead', () => {
  const q = fixture([bead('a')], {
    replies: { 'bd update': () => ({ status: 1, stdout: '', stderr: 'no' }) },
  });
  ok(q.queue(['add', 'a']));
  q.set('a', { state: 'parked' });
  assert.match(q.queue(answer, answerFile('Yes.')).err, /bd update failed/);
  assert.equal(q.entry('a').state, 'parked');
  assert.equal(q.entry('a').answer, null);
});

test('answer refuses a file that is not UTF-8', () => {
  const q = fixture([bead('a')]);
  ok(q.queue(['add', 'a']));
  for (const bytes of [
    Buffer.from('\uFEFFYes.', 'utf16le'),
    Buffer.from([0x63, 0x61, 0x66, 0xe9]),
  ]) {
    const result = q.queue(answer, { read: () => bytes });
    assert.equal(result.code, 2);
    assert.match(result.err, /[Ss]ave the file as UTF-8/);
  }
  assert.ok(!q.calls.some((c) => c.includes('update')));
  assert.equal(q.entry('a').answer, null);
});

test('a log that cannot be written does not undo or hide a saved change', () => {
  const q = fixture([bead('a')]);
  mkdirSync(join(q.dir, 'queue.log'), { recursive: true });
  for (const argv of [['add', 'a'], ['pause']]) {
    assert.match(ok(q.queue(argv)).err, /queue\.log.*change is saved, but it is not logged/);
  }
  assert.match(ok(q.queue(answer, answerFile('Yes.'))).err, /saved, but it is not logged/);
  assert.equal(q.state().settings.paused, true);
  assert.equal(q.entry('a').answer.text, 'Yes.');
});

test('a filtered add with a count does not request every bead', () => {
  const many = Array.from({ length: 200 }, (_, i) =>
    bead(`n${i}`, {
      created_at: new Date(Date.UTC(2026, 0, 1, 0, i)).toISOString(),
      ...(i < 50 ? { labels: ['human'] } : {}),
    }),
  );
  const q = fixture(many);
  const shows = () => q.calls.filter((c) => c[0] === 'bd' && c.includes('show'));
  const shown = () => shows().flatMap((c) => c.filter((a) => a.startsWith('OtherTongue-')));

  const result = ok(q.queue(['add', '--count', '2']));
  assert.deepEqual(q.ids(), [ID('n50'), ID('n51')]);
  assert.deepEqual(shown(), [ID('n50'), ID('n51')]);
  assert.match(result.err, /refused OtherTongue-n0: label human/);

  q.calls.length = 0;
  ok(q.queue(['add', '--count', '45', '--dry-run']));
  assert.equal(shown().length, 45);
  assert.equal(shows().length, 3);
});

test('add warns about a bead in progress', () => {
  const q = fixture([bead('a', { status: 'in_progress' })]);
  assert.match(ok(q.queue(['add', 'a'])).err, /warning: OtherTongue-a is in progress/);
});

test('an unknown command is named', () => {
  const q = fixture([]);
  const result = q.queue(['launch']);
  assert.equal(result.code, 2);
  assert.match(result.err, /unknown command: launch/);
  assert.match(q.queue([]).err, /give a command/);
});

test('a damaged file gives an error and is not overwritten', () => {
  for (const damaged of ['{"settings":', '{}', '{"settings":{},"entries":[]}', '']) {
    const q = fixture([bead('a')]);
    mkdirSync(q.dir, { recursive: true });
    const path = join(q.dir, 'queue.json');
    writeFileSync(path, damaged);
    for (const argv of [['list'], ['add', 'a'], ['add', 'a', '--dry-run'], ['pause']]) {
      const result = q.queue(argv);
      assert.equal(result.code, 1, argv.join(' '));
      assert.match(result.err, /damaged/);
    }
    assert.equal(readFileSync(path, 'utf8'), damaged);
    assert.deepEqual(readdirSync(q.dir), ['queue.json']);
  }
});

const pause = (queue) => {
  queue.settings.paused = true;
};

const maxOne = (queue) => {
  queue.settings.max = 1;
};

test('a failed write keeps the old file and leaves no lock', () => {
  const dir = temporary();
  updateQueue(dir, pause, { processStart: alive });
  const before = readFileSync(join(dir, 'queue.json'), 'utf8');
  const rename = () => {
    throw Object.assign(new Error('disk'), { code: 'ENOSPC' });
  };
  assert.throws(
    () => updateQueue(dir, maxOne, { processStart: alive, rename }),
    /The old file is kept/,
  );
  assert.equal(readFileSync(join(dir, 'queue.json'), 'utf8'), before);
  assert.deepEqual(readdirSync(dir), ['queue.json']);
});

test('the rename tries again while another program holds the file', () => {
  let clock = 0;
  const times = { now: () => clock, sleep: (ms) => (clock += ms) };
  const busy = (failures) => () => {
    if (failures-- > 0) throw Object.assign(new Error('held'), { code: 'EPERM' });
  };
  renameWithRetry('a', 'b', { ...times, rename: busy(3) });
  clock = 0;
  assert.throws(() => renameWithRetry('a', 'b', { ...times, rename: busy(Infinity) }), /held/);
  assert.equal(clock, 5000);
});

const oldLock = JSON.stringify({ pid: 999_999, startTime: 'gone' });
const lockOptions = { processStart: alive, timeoutMs: 600 };

test('a lock of a gone process is replaced', () => {
  const dir = temporary();
  const lock = join(dir, 'queue.lock');
  writeFileSync(lock, oldLock);
  const release = acquireLock(lock, lockOptions);
  assert.equal(JSON.parse(readFileSync(lock, 'utf8')).pid, process.pid);
  release();
  assert.deepEqual(readdirSync(dir), []);
});

test('a lock stays if its process lives, is unknown or cannot be read from it', () => {
  const cases = [
    ['{"pid":1,"startTime":"same"}', () => 'same'],
    [oldLock, (pid) => (pid === process.pid ? 'me' : undefined)],
    ['not a lock', alive],
  ];
  for (const [text, processStart] of cases) {
    const dir = temporary();
    const lock = join(dir, 'queue.lock');
    writeFileSync(lock, text);
    const start = (pid) => (pid === process.pid ? 'me' : processStart(pid));
    assert.throws(
      () => acquireLock(lock, { ...lockOptions, processStart: start }),
      (error) => error instanceof QueueError && error.message.startsWith(`${lock} blocked`),
    );
    assert.equal(readFileSync(lock, 'utf8'), text);
    assert.deepEqual(readdirSync(dir), ['queue.lock']);
  }
});

test('a replacement whose rename stays busy waits as long as for a lock', () => {
  const dir = temporary();
  const lock = join(dir, 'queue.lock');
  writeFileSync(lock, oldLock);
  let clock = 0;
  const times = { now: () => clock, sleep: (ms) => (clock += ms) };
  // Longer than one rename tries, and shorter than the wait for the lock.
  const rename = (from, to) => {
    if (clock < 8_000) throw Object.assign(new Error('held'), { code: 'EPERM' });
    renameSync(from, to);
  };
  const release = acquireLock(lock, { ...times, processStart: alive, rename });
  assert.equal(JSON.parse(readFileSync(lock, 'utf8')).pid, process.pid);
  release();
  assert.deepEqual(readdirSync(dir), []);

  writeFileSync(lock, oldLock);
  const held = () => {
    throw Object.assign(new Error('held'), { code: 'EPERM' });
  };
  assert.throws(
    () => acquireLock(lock, { ...times, processStart: alive, rename: held }),
    (error) => error instanceof QueueError && error.message.startsWith(`${lock} blocked`),
  );
  assert.equal(readFileSync(lock, 'utf8'), oldLock);
  assert.deepEqual(readdirSync(dir), ['queue.lock']);
});

test('a takeover file stops the replacement, and the error names it', () => {
  const dir = temporary();
  const lock = join(dir, 'queue.lock');
  writeFileSync(lock, oldLock);
  writeFileSync(`${lock}.takeover`, '');
  assert.throws(
    () => acquireLock(lock, lockOptions),
    (error) => error.message.startsWith(`${lock}.takeover blocked`),
  );
  assert.equal(readFileSync(lock, 'utf8'), oldLock);
});

test('a lock that changed before the takeover is not replaced', () => {
  const dir = temporary();
  const lock = join(dir, 'queue.lock');
  writeFileSync(lock, oldLock);
  const newer = '{"pid":1,"startTime":"newer"}';
  const processStart = (pid) => {
    if (pid === process.pid) return 'me';
    if (pid === 1) return 'newer';
    writeFileSync(lock, newer);
    return null;
  };
  assert.throws(() => acquireLock(lock, { ...lockOptions, processStart }), /blocked/);
  assert.equal(readFileSync(lock, 'utf8'), newer);
  assert.deepEqual(readdirSync(dir), ['queue.lock']);
});

test('the process list gives a start time, nothing or unknown', () => {
  const own = processStartTime(process.pid);
  assert.equal(typeof own, 'string');
  assert.equal(processStartTime(process.pid), own);
  const ended = spawnSync(process.execPath, ['-e', '']);
  assert.equal(processStartTime(ended.pid), null);

  const reply = (result) => ({ platform: 'win32', spawn: () => result });
  assert.equal(processStartTime(5, reply({ status: 0, stdout: '638\r\n' })), '638');
  assert.equal(processStartTime(5, reply({ status: 0, stdout: 'none\r\n' })), null);
  assert.equal(processStartTime(5, reply({ status: 1, stdout: '' })), undefined);
  const posix = (result) => ({ platform: 'linux', spawn: () => ({ stderr: '', ...result }) });
  assert.equal(processStartTime(5, posix({ status: 0, stdout: 'Wed Dec 30\n' })), 'Wed Dec 30');
  assert.equal(processStartTime(5, posix({ status: 1, stdout: '' })), null);
  assert.equal(processStartTime(5, posix({ status: 1, stdout: '', stderr: 'bad' })), undefined);
  assert.equal(processStartTime(5, posix({ error: new Error('ENOENT'), stdout: null })), undefined);
});

test('the queue folder comes from the primary checkout, also in a worktree', () => {
  const root = temporary();
  const primary = join(root, 'OtherTongue');
  const worktree = join(root, 'OtherTongue-wt', 'x');
  const git = (...args) => {
    const result = spawnSync('git', ['-C', primary, ...args], { encoding: 'utf8' });
    assert.equal(result.status, 0, result.stderr);
  };
  mkdirSync(primary);
  git('init', '--quiet');
  const config = ['user.name=t', 'user.email=t@t', 'commit.gpgsign=false'].flatMap((c) => [
    '-c',
    c,
  ]);
  git(...config, 'commit', '--quiet', '--allow-empty', '-m', 'x');
  git('worktree', 'add', '--quiet', '-b', 'x', worktree);
  const run = (program, args, options) =>
    spawnSync(program, args, { ...options, encoding: 'utf8' });
  const found = queueDirFor(findPrimary(run, worktree));
  assert.equal(basename(found), '_queue');
  // git can print another form of the same path.
  assert.equal(basename(join(found, '..', '..')), basename(root));
  assert.equal(basename(join(found, '..')), 'OtherTongue-wt');
});

/** Starts a second Node process that runs `body` when it gets a line on stdin. */
function child(dir, body) {
  const script = join(temporary(), 'child.mjs');
  const url = (name) => JSON.stringify(pathToFileURL(join(scripts, name)).href);
  writeFileSync(
    script,
    `import * as store from ${url('queue-store.mjs')};
import { main } from ${url('queue.mjs')};
const dir = ${JSON.stringify(dir)};
process.stdout.write('ready\\n');
process.stdin.once('data', () => {
${body}
});
`,
  );
  const process_ = spawn(process.execPath, [script], { stdio: ['pipe', 'pipe', 'inherit'] });
  const lines = createInterface({ input: process_.stdout })[Symbol.asyncIterator]();
  return {
    line: async () => (await lines.next()).value,
    go: () => process_.stdin.write('go\n'),
    end: () => process_.stdin.end(),
    exit: new Promise((done) => process_.on('exit', done)),
  };
}
const scripts = fileURLToPath(new URL('.', import.meta.url));

async function startTogether(children) {
  for (const c of children) assert.equal(await c.line(), 'ready');
  for (const c of children) c.go();
}

test('two commands at the same time do not lose an entry', { timeout: 120_000 }, async () => {
  const root = temporary();
  const primary = join(root, 'OtherTongue');
  const dir = queueDirFor(primary);
  const add = (prefix) => `
  const run = (program, args) => {
    const ids = args.filter((a) => a.startsWith('OtherTongue-'));
    const stdout = program === 'git'
      ? ${JSON.stringify(`worktree ${primary}\n`)}
      : JSON.stringify(ids.map((id) => ({ id, status: 'open', acceptance_criteria: 'x' })));
    return { status: 0, stdout, stderr: '' };
  };
  let failed = 0;
  for (let i = 0; i < 15; i++) {
    failed += main(['add', '${prefix}' + i], { run, out() {}, err: console.error });
  }
  process.stdout.write('failed ' + failed + '\\n', () => process.exit(0));`;
  const children = [child(dir, add('a')), child(dir, add('b'))];
  await startTogether(children);
  for (const c of children) {
    assert.equal(await c.line(), 'failed 0');
    await c.exit;
  }
  const beads = readQueue(dir).entries.map((e) => e.bead);
  assert.equal(new Set(beads).size, 30);
  assert.equal(beads.length, 30);
});

test('two processes replace one old lock, and only one gets it', { timeout: 120_000 }, async () => {
  const dir = temporary();
  const lock = join(dir, 'queue.lock');
  // This process lives, but it did not start at this time, so the lock is old.
  writeFileSync(lock, JSON.stringify({ pid: process.pid, startTime: 'long ago' }));
  const body = `
  try {
    store.acquireLock(${JSON.stringify(lock)}, { timeoutMs: 10_000 });
    process.stdout.write('got\\n');
  } catch (error) {
    process.stdout.write('blocked\\n');
  }`;
  const children = [child(dir, body), child(dir, body)];
  await startTogether(children);
  // The winner stays alive until both results are known.
  const results = await Promise.all(children.map((c) => c.line()));
  assert.deepEqual(results.sort(), ['blocked', 'got']);
  for (const c of children) c.end();
  await Promise.all(children.map((c) => c.exit));
});

test(
  'a process that stops in a write leaves the last good file',
  { timeout: 120_000 },
  async () => {
    const dir = temporary();
    updateQueue(dir, pause);
    const before = readFileSync(join(dir, 'queue.json'), 'utf8');
    const stopped = child(
      dir,
      `store.updateQueue(dir, (q) => { q.settings.max = 1; }, { rename: () => process.exit(7) });`,
    );
    await startTogether([stopped]);
    assert.equal(await stopped.exit, 7);
    assert.equal(readFileSync(join(dir, 'queue.json'), 'utf8'), before);
    assert.ok(existsSync(join(dir, 'queue.lock')));

    // The next command replaces the lock of the stopped process.
    updateQueue(dir, (q) => {
      q.settings.max = 2;
    });
    assert.equal(readQueue(dir).settings.max, 2);
    assert.ok(!existsSync(join(dir, 'queue.lock')));
  },
);

test('list shows a session with no id and no name, and a Codex process with no bead id', () => {
  let cwd;
  const q = fixture([bead('a'), bead('x')], {
    replies: {
      'claude agents': () => ({
        status: 0,
        stdout: JSON.stringify([{ pid: 7, sessionId: 'by-hand', cwd }]),
      }),
    },
    processes: JSON.stringify([{ Name: 'codex.exe', ProcessId: 5, CommandLine: 'codex' }]),
  });
  cwd = join(q.root, 'OtherTongue-wt', 'x');
  // One queued entry, which has no session.
  ok(q.queue(['add', 'a', '--areas', 'a=docs']));
  const listed = ok(q.queue(['list']));
  assert.match(listed.out, /claude by-hand: x \(no name\)/);
  assert.match(listed.out, /codex process 5: bead unknown/);
});

test('the session that got a changed id must not answer', () => {
  const q = fixture([bead('a')]);
  ok(q.queue(['add', 'a', '--areas', 'a=docs']));
  q.set('a', { session: { id: 'c', sessionId: 'old', changed: 'new', name: 'a q1' } });
  const result = q.queue(['answer', 'a', '--file', 'x'], {
    env: { CLAUDE_CODE_SESSION_ID: 'new' },
    read: () => Buffer.from('yes'),
  });
  assert.equal(result.code, 1);
  assert.match(result.err, /must not answer/);
});
