import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { createServer } from 'node:net';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { isHeavy, takeSlot } from './gate-slots.mjs';

const gate = fileURLToPath(new URL('gate.mjs', import.meta.url));

// Each test has slots of its own, so it never takes a slot of the gate that runs the tests.
let next = 28_000 + Math.floor(Math.random() * 1000) * 10;
const newSpace = () => (next += 10);

/** The environment of an agent shell: no CI and no outer gate. */
function env(space, extra) {
  const clean = { ...process.env, OT_GATE_SLOT_SPACE: String(space) };
  for (const name of ['CI', 'OT_GATE', 'OT_GATE_SLOTS', 'OT_GATE_SLOT_HELD']) delete clean[name];
  delete clean.npm_lifecycle_event;
  return { ...clean, ...extra };
}

/** Takes a slot in this process and keeps what it prints. */
function take(command, space, limit) {
  const lines = [];
  const slot = takeSlot(command, {
    setting: String(limit),
    space,
    log: (line) => lines.push(line),
    poll: 20,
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
  assert.match(third.lines.at(-1), /got heavy gate slot 2/);
  await first();
  await (
    await third.slot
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
  { skip: process.platform === 'win32' && 'a pipe name is always possible' },
  async () => {
    // Port 81 is closed to a normal user on Linux. Root can take it, and then there is no case.
    const probe = createServer();
    const refused = await new Promise((resolve) => {
      probe.once('error', () => resolve(true));
      probe.listen(81, '127.0.0.1', () => probe.close(() => resolve(false)));
    });
    if (!refused) return;
    const one = take('one', 80, 1);
    await one.slot;
    assert.match(one.lines[0], /This run has no limit/);
  },
);
