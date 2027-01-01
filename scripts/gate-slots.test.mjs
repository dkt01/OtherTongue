import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { createServer } from 'node:net';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { address, isHeavy, takeSlot } from './gate-slots.mjs';

const gate = fileURLToPath(new URL('gate.mjs', import.meta.url));

// Each test has slots of its own, so it never takes a slot of the gate that runs the tests. The
// numbers stay above the real slots (31301 to 31303) and below the ports that the system gives out.
let next = 31_400 + Math.floor(Math.random() * 300) * 4;
const newSpace = () => (next += 4); // no test uses more than 3 slots

/** The environment of an agent shell: no CI and no outer gate. */
function env(space, extra) {
  const clean = { ...process.env, OT_GATE_SLOT_SPACE: String(space), OT_GATE_ROOM: 'off' };
  for (const name of ['CI', 'OT_GATE', 'OT_GATE_SLOTS', 'OT_GATE_SLOT_HELD']) delete clean[name];
  delete clean.npm_lifecycle_event;
  return { ...clean, ...extra };
}

/** Takes a slot in this process and keeps what it prints. */
function take(command, space, limit, crowded, settle) {
  const lines = [];
  const slot = takeSlot(command, {
    setting: String(limit),
    space,
    log: (line) => lines.push(line),
    poll: 20,
    crowded,
    settle,
  });
  return { slot, lines };
}

const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
async function until(condition) {
  for (let tries = 0; tries < 500 && !condition(); tries++) await pause(20);
  assert.ok(condition());
}

test('tests, clippy and pre-commit are heavy, other commands are not', () => {
  for (const command of [
    'npm run test:ungated',
    'npm run test:e2e:ungated --',
    'npm test -w apps/web',
    'npm exec --offline -w packages/content-tools -- node --test --test-shard=1/8',
    'cargo test --locked',
    'cargo clippy --all-targets',
    'pre-commit run --all-files',
  ]) {
    assert.ok(isHeavy(command.split(' ')), command);
  }
  for (const command of [
    'npm run lint:ungated --',
    'npm run check --workspaces --if-present',
    'npm run build --workspaces --if-present',
    'cargo fmt --all -- --check',
  ]) {
    assert.ok(!isHeavy(command.split(' ')), command);
  }
});

test('a run of a test npm script is heavy, except with --print', () => {
  const select = ['node', 'e2e/select/run.ts'];
  for (const script of ['test', 'test:e2e:select']) assert.ok(isHeavy(select, script), script);
  for (const script of [undefined, 'npx', 'lint', 'testing', 'pretest']) {
    assert.ok(!isHeavy(select, script), String(script));
  }
  assert.ok(!isHeavy([...select, '--print'], 'test:e2e:select'));
});

test('with low memory, a run starts when no other gate runs', async () => {
  const space = newSpace();
  const only = take('only gate', space, 3, () => true);
  await (
    await only.slot
  )();
  assert.deepEqual(only.lines, []);
});

// Slot 1 and a higher slot are found in different ways, so each is a case.
for (const slot of [1, 2]) {
  test(`with low memory, a run waits while slot ${slot} is held`, async () => {
    const space = newSpace();
    const releaseFirst = await take('first gate', space, 3).slot;
    let release = releaseFirst;
    if (slot === 2) {
      release = await take('second gate', space, 3).slot;
      await releaseFirst();
    }
    const waiter = take('waiter', space, 3, () => true);
    let got = false;
    waiter.slot.then(() => (got = true));
    await until(() => waiter.lines.length > 0);
    assert.match(waiter.lines[0], /memory is low/);
    assert.match(waiter.lines[0], new RegExp(`slot ${slot}: `));
    await pause(100);
    assert.ok(!got);
    await release();
    await (
      await waiter.slot
    )();
  });
}

// The waiter gets slot 1, the slot that wins a tie, while the gate in slot 2 runs.
for (const [name, moved] of [
  ['takes its slot in the same millisecond as a running gate', 0],
  ['has an earlier time than a running gate', -1000],
]) {
  test(`with low memory, a run that ${name} waits`, async (t) => {
    const now = Date.now();
    t.mock.timers.enable({ apis: ['Date'], now });
    const space = newSpace();
    const releaseFirst = await take('first gate', space, 3).slot;
    const release = await take('second gate', space, 3).slot;
    await releaseFirst();
    t.mock.timers.setTime(now + moved);
    const waiter = take('waiter', space, 3, () => true);
    let got = false;
    waiter.slot.then(() => (got = true));
    await until(() => got || waiter.lines.length > 0);
    assert.ok(!got);
    assert.match(waiter.lines[0], /slot 2: .*"second gate"/);
    await release();
    await (
      await waiter.slot
    )();
  });
}

/** Holds a slot and answers with `holder`, which the test can change. */
async function fakeHolder(space, slot, holder) {
  const fake = { holder, asked: 0 };
  fake.server = createServer((socket) => {
    fake.asked++;
    socket.on('error', () => {});
    socket.end(JSON.stringify(fake.holder));
  });
  await new Promise((resolve) => fake.server.listen(address(space, slot), resolve));
  return fake;
}

const later = () => new Date(Date.now() + 60_000).toISOString();

for (const [name, crowded, settle] of [
  ['with low memory', () => true, 0],
  ['with a settle time', () => false, 120_000],
]) {
  test(`${name}, a run does not start before a later holder runs or leaves`, async () => {
    const space = newSpace();
    // It can have asked before the waiter took its slot, so it can still start.
    const other = await fakeHolder(space, 2, { since: later(), running: false });
    const waiter = take('waiter', space, 2, crowded, settle);
    let got = false;
    waiter.slot.then(() => (got = true));
    try {
      await until(() => got || other.asked >= 3);
      assert.ok(!got);
      other.holder = { ...other.holder, running: true };
      await until(() => got || waiter.lines.length > 0);
      assert.ok(!got);
    } finally {
      await new Promise((resolve) => other.server.close(resolve));
      await (
        await waiter.slot
      )();
    }
  });
}

test('a holder that does not say if it runs counts as a running gate', async () => {
  const space = newSpace();
  // The answer of a gate from an older branch.
  const other = await fakeHolder(space, 2, { since: later() });
  const waiter = take('waiter', space, 2, () => true);
  let got = false;
  waiter.slot.then(() => (got = true));
  try {
    await until(() => got || waiter.lines.length > 0);
    assert.ok(!got);
  } finally {
    await new Promise((resolve) => other.server.close(resolve));
    await (
      await waiter.slot
    )();
  }
});

test('with low memory, only one of two waiting runs starts', async () => {
  const space = newSpace();
  const release = await take('holder', space, 3).slot;
  const waiters = [1, 2].map((i) => take(`waiter ${i}`, space, 3, () => true));
  const started = [];
  for (const waiter of waiters) waiter.slot.then((free) => started.push(free));
  await until(() => waiters.every((waiter) => waiter.lines.length > 0));
  await release();
  await until(() => started.length === 1);
  await pause(100);
  assert.equal(started.length, 1);
  await started[0]();
  await until(() => started.length === 2);
  await started[1]();
});

test('after a release frees memory, only one of two waiting runs starts at once', async () => {
  const space = newSpace();
  const release = await take('holder', space, 3).slot;
  let low = true;
  const waiters = [1, 2].map((i) => take(`waiter ${i}`, space, 3, () => low, 60_000));
  const started = [];
  for (const waiter of waiters) waiter.slot.then((free) => started.push(free));
  await until(() => waiters.every((waiter) => waiter.lines.length > 0));
  low = false;
  await release();
  await until(() => started.length === 1);
  await pause(200);
  assert.equal(started.length, 1);
  await started[0]();
  await until(() => started.length === 2);
  await started[1]();
});

test('a run waits for the settle time after another gate starts, then starts', async () => {
  const space = newSpace();
  const release = await take('holder', space, 2).slot;
  const from = Date.now();
  const waiter = take('waiter', space, 2, () => false, 400);
  const free = await waiter.slot;
  // Less than 400: the holder took its slot before `from`.
  assert.ok(Date.now() - from >= 200);
  assert.match(waiter.lines[0], /another heavy gate started less than 1 s ago[\s\S]*"holder"/);
  await free();
  await release();
});

test('a holder that does not answer counts as a running gate that is not new', async () => {
  const space = newSpace();
  const silent = createServer((socket) => socket.destroy());
  await new Promise((resolve) => silent.listen(address(space, 1), resolve));
  try {
    await (
      await take('not crowded', space, 2, () => false, 60_000).slot
    )();
    const waiter = take('waiter', space, 2, () => true);
    let got = false;
    waiter.slot.then(() => (got = true));
    await until(() => waiter.lines.length > 0);
    assert.match(waiter.lines[0], /slot 1: unknown \(no answer\)/);
    assert.ok(!got);
    await new Promise((resolve) => silent.close(resolve));
    await (
      await waiter.slot
    )();
  } finally {
    silent.close();
  }
});

test('a waiting run takes a free slot when memory is free again', async () => {
  const space = newSpace();
  const release = await take('holder', space, 2).slot;
  let low = true;
  const waiter = take('waiter', space, 2, () => low);
  await until(() => waiter.lines.length > 0);
  low = false;
  await (
    await waiter.slot
  )();
  await release();
});

test('a run waits for a slot, names the holders and starts after a release', async () => {
  const space = newSpace();
  const first = await take('first gate', space, 2).slot;
  const second = await take('second gate', space, 2).slot;
  const third = take('third gate', space, 2);
  let got = false;
  third.slot.then(() => (got = true));

  await until(() => third.lines.length > 0);
  await pause(100);
  assert.equal(got, false);
  assert.equal(third.lines.length, 1, 'the holders are not printed at each try');
  assert.match(third.lines[0], /waits for 1 of 2 heavy gate slots/);
  assert.match(third.lines[0], new RegExp(`slot 1: pid ${process.pid}, .*"first gate" in `));
  assert.match(third.lines[0], /slot 2: .*"second gate"/);

  await second();
  await until(() => got);
  assert.match(third.lines.at(-1), /got heavy gate slot 2 after \d+ s\. The command starts now\./);
  await first();
  await (
    await third.slot
  )();
});

test('each report of a waiting run says how long it has waited', async (t) => {
  const space = newSpace();
  const release = await take('holder', space, 1).slot;
  const now = Date.now;
  let later = 0;
  t.mock.method(Date, 'now', () => now() + later);
  const waiter = take('waiter', space, 1);
  await until(() => waiter.lines.length > 0);
  assert.match(waiter.lines[0], /This run has waited \d s so far\. Held by:/);
  later = 90_000; // past the time for the next report
  await until(() => waiter.lines.length > 1);
  assert.match(waiter.lines[1], /This run has waited 9\d s so far\./);
  await release();
  await (
    await waiter.slot
  )();
});

test('the slot of a killed holder is free again', async () => {
  const space = newSpace();
  const code = `
    const { takeSlot } = await import(${JSON.stringify(new URL('gate-slots.mjs', import.meta.url).href)});
    await takeSlot('held by a child');
    console.log('held');
    setInterval(() => {}, 1000);`;
  const child = spawn(process.execPath, ['--input-type=module', '-e', code], {
    env: env(space, { OT_GATE_SLOTS: '1' }),
    stdio: ['ignore', 'pipe', 'inherit'],
  });
  try {
    await once(child.stdout, 'data');
    const waiter = take('waiter', space, 1);
    await until(() => waiter.lines.length > 0);
    assert.match(waiter.lines[0], new RegExp(`pid ${child.pid}, .*"held by a child"`));

    child.kill('SIGKILL');
    await (
      await waiter.slot
    )();
    assert.match(waiter.lines.at(-1), /got heavy gate slot 1/);
  } finally {
    child.kill('SIGKILL');
  }
});

for (const [name, setting] of [
  ['with no setting', ''],
  ['with a wrong OT_GATE_SLOTS', 'many'],
]) {
  test(`${name}, the limit is 3`, async () => {
    const space = newSpace();
    const holders = [1, 2, 3].map((number) => take(`gate ${number}`, space, setting));
    const releases = await Promise.all(holders.map(({ slot }) => slot));
    const fourth = take('gate 4', space, setting);
    await until(() => fourth.lines.some((line) => line.includes('waits for 1 of 3 ')));
    const messages = fourth.lines.filter((line) => line.includes('OT_GATE_SLOTS must be'));
    assert.equal(messages.length, setting ? 1 : 0);
    await Promise.all(releases.map((release) => release()));
    await (
      await fourth.slot
    )();
  });
}

test('a slot space out of range gives the default and a message', async () => {
  // With a limit of 0, so that the test takes no real slot.
  for (const space of ['0', '65500', 'x']) {
    const one = take('one', space, 0);
    await one.slot;
    assert.match(one.lines[0], /OT_GATE_SLOT_SPACE must be .* It is 31300\./, space);
  }
});

test('a limit of 0 takes no slot', async () => {
  const space = newSpace();
  const one = take('one', space, 0);
  const two = take('two', space, 0);
  await one.slot;
  await two.slot;
  assert.deepEqual([...one.lines, ...two.lines], []);
});

/** Holds the only slot of a space, then runs a heavy command through the gate. */
async function gateWithFullSlots(extra) {
  const space = newSpace();
  const release = await take('holder', space, 1).slot;
  const run = spawn(
    process.execPath,
    [gate, process.execPath, '-e', 'console.log(process.env.OT_GATE_SLOT_HELD)', 'test'],
    { env: env(space, { OT_GATE_SLOTS: '1', OT_GATE: 'off', ...extra }) },
  );
  let stdout = '';
  run.stdout.on('data', (data) => (stdout += data));
  return { run, release, closed: once(run, 'close'), stdout: () => stdout };
}

for (const [script, held] of [
  ['test:e2e', /"npm run test:e2e" in /],
  ['npx', /"[^"]*process\.stdin[^"]* test" in /],
]) {
  test(`the gate names itself to a waiting run, npm script ${script}`, async () => {
    const space = newSpace();
    // The command runs until its input ends.
    const code = "console.log('ready'); process.stdin.resume()";
    const run = spawn(process.execPath, [gate, process.execPath, '-e', code, 'test'], {
      env: env(space, { OT_GATE_SLOTS: '1', OT_GATE: 'off', npm_lifecycle_event: script }),
    });
    const closed = once(run, 'close');
    try {
      await once(run.stdout, 'data');
      const waiter = take('waiter', space, 1);
      await until(() => waiter.lines.length > 0);
      assert.match(waiter.lines[0], held);
      run.stdin.end();
      await (
        await waiter.slot
      )();
    } finally {
      run.stdin.end();
      await closed;
    }
  });
}

test('the gate takes a slot for a test npm script, but not with --print', async () => {
  const space = newSpace();
  const release = await take('holder', space, 1).slot;
  const extra = { OT_GATE_SLOTS: '1', OT_GATE: 'off', npm_lifecycle_event: 'test:e2e:select' };
  const args = [gate, process.execPath, '-e', "console.log('ran')", '--'];
  const printed = spawnSync(process.execPath, [...args, '--print'], {
    encoding: 'utf8',
    env: env(space, extra),
    timeout: 30_000,
  });
  const run = spawn(process.execPath, args, { env: env(space, extra) });
  const closed = once(run, 'close');
  let stdout = '';
  run.stdout.on('data', (data) => (stdout += data));
  try {
    await until(() => stdout.includes('"holder"'));
    assert.doesNotMatch(stdout, /^ran$/m);
  } finally {
    await release();
    await closed;
  }
  assert.match(stdout, /^ran$/m);
  assert.equal(printed.stdout, 'ran\n');
});

test('the gate starts a heavy command only when a slot is free', async () => {
  const { release, closed, stdout } = await gateWithFullSlots({});
  await until(() => stdout().includes('"holder"'));
  assert.doesNotMatch(stdout(), /^1$/m, 'the command did not start');
  await release();
  const [status] = await closed;
  assert.equal(status, 0, stdout());
  assert.match(stdout(), /got heavy gate slot 1/);
  assert.match(stdout(), /^1$/m, 'the command knows that its gate holds a slot');
});

for (const [name, extra] of [
  ['in CI', { CI: 'true' }],
  ['inside a gate that holds a slot', { OT_GATE_SLOT_HELD: '1' }],
]) {
  test(`the gate does not wait ${name}`, async () => {
    const { release, closed, stdout } = await gateWithFullSlots(extra);
    const [status] = await closed;
    await release();
    assert.equal(status, 0, stdout());
    assert.doesNotMatch(stdout(), /heavy gate slot/);
  });
}

test('a command that is not heavy does not wait', async () => {
  const space = newSpace();
  const release = await take('holder', space, 1).slot;
  const run = spawnSync(process.execPath, [gate, process.execPath, '-e', '0'], {
    encoding: 'utf8',
    env: env(space, { OT_GATE_SLOTS: '1', OT_GATE: 'off' }),
    timeout: 30_000,
  });
  await release();
  assert.equal(run.status, 0);
  assert.equal(run.stdout, '');
});

test(
  'a slot that cannot be made does not stop the run',
  { skip: process.platform === 'win32' && 'a pipe name is always possible', timeout: 10_000 },
  async (t) => {
    // Port 81 is closed to a normal user on Linux. Root can take it, and then there is no case.
    const probe = createServer();
    const code = await new Promise((resolve) => {
      probe.once('error', (error) => resolve(error.code));
      probe.listen(81, '127.0.0.1', () => probe.close(() => resolve('it can be bound')));
    });
    if (code !== 'EACCES') return t.skip(`port 81 is not refused: ${code}`);
    const one = take('one', 80, 1);
    await one.slot;
    assert.match(one.lines[0], /This run has no limit/);
  },
);
