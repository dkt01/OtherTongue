import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { after, test } from 'node:test';

import { takeSlot } from './gate-slots.mjs';
import { launch, shorten, withoutPassing } from './gate.mjs';

const temp = mkdtempSync(join(tmpdir(), 'ot-gate-'));
after(() => rmSync(temp, { recursive: true, force: true }));

/** Copies the gate and the module that it imports. */
function copyGate(folder) {
  for (const file of ['gate.mjs', 'gate-slots.mjs', 'gate-room.mjs']) {
    copyFileSync(new URL(file, import.meta.url), join(folder, file));
  }
}

/** A copy of the gate in a folder of its own, so that its logs go there. */
function install() {
  const root = mkdtempSync(join(temp, 'repo-'));
  mkdirSync(join(root, 'scripts'));
  const path = join(root, 'scripts', 'gate.mjs');
  copyGate(join(root, 'scripts'));
  return { path, folder: join(root, 'scratchpad', 'gate-logs') };
}

/** The environment of an agent shell: no CI, no outer gate, not started by npm. */
function env(extra) {
  // No room warning: it depends on the machine that runs the test.
  const clean = { ...process.env, OT_GATE_ROOM: 'off', ...extra };
  // OT_GATE_SLOT_HELD: the gate that runs the tests sets it.
  const outer = ['CI', 'OT_GATE', 'OT_GATE_SLOT_HELD', 'npm_execpath', 'npm_lifecycle_event'];
  for (const name of outer) {
    if (!(name in (extra ?? {}))) delete clean[name];
  }
  return clean;
}

const logsIn = (folder) =>
  existsSync(folder)
    ? readdirSync(folder).map((file) => readFileSync(join(folder, file), 'utf8'))
    : [];

function gate(argv, { extra, cwd, copy = install() } = {}) {
  const result = spawnSync(process.execPath, [copy.path, ...argv], {
    encoding: 'utf8',
    env: env(extra),
    cwd,
  });
  return { ...result, logs: logsIn(copy.folder), folder: copy.folder };
}

const script = (code) => [process.execPath, '-e', code];

const PASS_LOG = `
> @othertongue/web@0.1.0 test:e2e
> playwright test


Running 3 tests using 2 workers
  ok   1 [chromium] › e2e\\auth.spec.ts:10:5 › signs in (1.2s)
  ✓  2 [firefox] › e2e/theme.spec.ts:20:5 › dark colors (900ms)
  -   3 [firefox] › e2e/theme.spec.ts:30:5 › forced colors
npm notice run @othertongue/web@0.1.0 test
[WebServer] npm notice run vite preview
npm notice new version of npm available
ℹ tests 12
ℹ suites 3
ℹ fail 0
ℹ fail 10
ℹ skipped 0
Environment  happy-dom was created 59 times · 42.40s total, 66% of tracked time
             create it once per worker with pool: 'vmThreads' (keeps per-file isolation)
             learn more: https://vitest.dev/guide/improving-performance#test-environments
ℹ skipped 2
   Start at  01:13:57
   Duration  75.82s (tests 21%)
TTI run 1: 2100 ms (paint 800, app 900, last long task 2100)
 ✓ src/lib/a.test.ts (5 tests) 12ms
▶ a suite
  ✔ does a thing (1.5ms)
  ﹣ needs sh (0.1ms) # SKIP
  ✔ later (0.2ms) # TODO
(node:1) ExperimentalWarning: something
src/changed.ts
dist/assets/index-abc.js   12.34 kB │ gzip:  4.56 kB
(!) Some chunks are larger than 500 kB after minification.
12:00:00   ├─ /index.html (+3ms)
SKIPPED: no mail server
  te-lesson-a: strict left out, alpha draft; not native-verified: te-andi (agent-checked)
  te-lesson-c: strict left out, alpha draft; not native-verified: te-andi (agent-checked); not taught in a kept lesson (strict): te-x
  te-lesson-d: strict left out, alpha draft; not native-verified: te-andi (agent-checked); clips not approved: te-andi abc (pending)
  te-lesson-b: strict left out, alpha draft; not native-verified: te-andi (agent-checked); not taught in a kept lesson (alpha): te-x
\u001b[33m(!) a colored warning\u001b[39m
  2 passed (3.0s)
`;

test('a pass hides only the lines that report a passing item', () => {
  assert.equal(
    shorten(PASS_LOG),
    [
      'Running 3 tests using 2 workers',
      '  -   3 [firefox] › e2e/theme.spec.ts:30:5 › forced colors',
      'npm notice new version of npm available',
      'ℹ tests 12',
      'ℹ fail 10',
      'ℹ skipped 2',
      'TTI run 1: 2100 ms (paint 800, app 900, last long task 2100)',
      '  ﹣ needs sh (0.1ms) # SKIP',
      '  ✔ later (0.2ms) # TODO',
      '(node:1) ExperimentalWarning: something',
      'src/changed.ts',
      '(!) Some chunks are larger than 500 kB after minification.',
      'SKIPPED: no mail server',
      '  te-lesson-d: strict left out, alpha draft; not native-verified: te-andi (agent-checked); clips not approved: te-andi abc (pending)',
      '  te-lesson-b: strict left out, alpha draft; not native-verified: te-andi (agent-checked); not taught in a kept lesson (alpha): te-x',
      '(!) a colored warning',
      '  2 passed (3.0s)',
    ].join('\n'),
  );
});

test('a failed or flaky test line is never hidden', () => {
  for (const line of [
    '  x   4 [chromium] › e2e/a.spec.ts:1:1 › breaks (1.0s)',
    '  ✘  4 [chromium] › e2e/a.spec.ts:1:1 › breaks (1.0s)',
    '  ✖ does a thing (1.5ms)',
    ' ❯ src/a.test.ts (5 tests | 1 failed) 12ms',
    ' ✗ src/a.test.ts (5 tests) 12ms',
  ]) {
    assert.equal(shorten(line), line);
  }
});

test('a pass prints the short output and the log path, and the log has all of it', () => {
  const run = gate(script(`console.log(${JSON.stringify(PASS_LOG)}); console.error('to stderr')`));
  assert.equal(run.status, 0, run.stderr);
  assert.equal(run.logs.length, 1);
  assert.ok(run.logs[0].includes('signs in'));
  assert.ok(!run.stdout.includes('signs in'));
  assert.ok(run.stdout.includes('TTI run 1'));
  assert.ok(run.stdout.includes('to stderr'));
  assert.match(run.stdout, /passed\.\n$/);
  assert.doesNotMatch(run.stdout, /gate: waited/);
  assert.equal(run.stdout.match(/Full log: .*\.log\n/g).length, 1);
});

// A failure report with what an agent needs: a suite, a failed test, a diff with blank lines and
// trailing spaces, a code frame, a stack and a color.
const FAILURE = [
  '▶ a suite',
  '  ✖ does a thing (1.5ms)',
  '    AssertionError [ERR_ASSERTION]: Expected values to be strictly deep-equal:',
  '    + actual - expected',
  '',
  '',
  "    +   'one  '",
  "    -   'two'",
  '  ',
  '> @othertongue/web@0.1.0 test',
  '> vitest run',
  '  10|   const a = 1;',
  '> 11|   expect(a).toBe(2);',
  '    |             ^',
  '      at TestContext.<anonymous> (file:///repo/a.test.mjs:11:13)',
  '\u001b[31m FAIL \u001b[39m src/a.test.ts > breaks',
  '  x   4 [chromium] › e2e/a.spec.ts:1:1 › breaks (1.0s)',
  'npm notice run @othertongue/web@0.1.0 test',
].join('\n');

/** A failing command that prints `passing` lines of passing tests, then FAILURE. */
const failing = (passing) =>
  script(`for (let i = 0; i < ${passing}; i++) console.log('  ✔ test ' + i + ' (1ms)');
    process.stdout.write(${JSON.stringify(FAILURE)}); process.exitCode = 7;`);

test('a long failure leaves out only the passing lines', () => {
  const log = `  ✔ one (1ms)\r\n${FAILURE}\r\n ✓ src/b.test.ts (2 tests) 3ms\r\nend`;
  assert.equal(withoutPassing(log), `${FAILURE}\r\nend`);
});

test('a short failure prints the whole log and keeps the exit code', () => {
  const run = gate(failing(10));
  assert.equal(run.status, 7, run.stderr);
  assert.ok(run.stdout.includes(run.logs[0]), 'the whole log');
  assert.ok(!run.stdout.includes('left out'));
  assert.match(run.stdout, /FAILED \(exit code 7\)\. Full log: .*\.log\n$/);
});

test('a long failure prints all but the passing lines, and the log has all of it', () => {
  const run = gate(failing(20000));
  assert.equal(run.status, 7, run.stderr);
  assert.equal(run.logs[0].match(/✔ test/g).length, 20000);
  assert.ok(!run.stdout.includes('✔ test'));
  assert.ok(run.stdout.includes(`\n${FAILURE}\ngate: `), run.stdout);
  assert.equal(run.stdout.match(/passing lines are left out/g).length, 1);
  assert.match(run.stdout, /FAILED \(exit code 7\)\. Full log: /);
});

test('a long failure with no passing line is not cut', () => {
  const code = `for (let i = 0; i < 3000; i++) console.log('src/a.ts: error ' + i);
    process.exitCode = 1`;
  const run = gate(script(code));
  assert.ok(run.stdout.includes(run.logs[0]), 'the whole log');
});

test('only the newest 20 logs of a gate stay', () => {
  const copy = install();
  mkdirSync(copy.folder, { recursive: true });
  const name = process.execPath.replace(/[^\w.-]+/g, '-');
  const old = (i) => `${name}-20200101T0000${String(i).padStart(2, '0')}Z-1.log`;
  for (let i = 0; i < 25; i++) writeFileSync(join(copy.folder, old(i)), '');
  const other = `${name}-other-20200101T000000Z-1.log`;
  writeFileSync(join(copy.folder, other), '');
  gate(script(''), { copy });
  const files = readdirSync(copy.folder);
  assert.equal(files.length, 21);
  assert.ok(files.includes(other), 'the log of another gate');
  assert.ok(!files.includes(old(5)));
  assert.ok(files.includes(old(6)));
});

test('two runs write two logs', () => {
  const copy = install();
  gate(script(''), { copy });
  assert.equal(gate(script(''), { copy }).logs.length, 2);
});

for (const [name, value] of [
  ['CI', 'true'],
  ['OT_GATE', 'off'],
]) {
  test(`with ${name}=${value}, the output is as without the gate`, () => {
    const code = `console.log('  ✔ one (1ms)'); console.error('two'); process.exitCode = 3`;
    const run = gate(script(code), { extra: { [name]: value } });
    assert.equal(run.status, 3);
    assert.equal(run.stdout, '  ✔ one (1ms)\n');
    assert.equal(run.stderr, 'two\n');
    assert.deepEqual(run.logs, []);
  });

  test(`with ${name}=${value}, a command that cannot start says so`, () => {
    const run = gate(['ot-no-such-command'], { extra: { [name]: value } });
    assert.equal(run.status, 1);
    assert.match(run.stderr, /cannot start the command/);
  });
}

test('another value of OT_GATE leaves the gate on', () => {
  const run = gate(script(''), { extra: { OT_GATE: '1' } });
  assert.equal(run.logs.length, 1);
});

test('a gate inside a gate adds to the log of the outer gate', () => {
  const inner = script(`console.log('from inside')`);
  const copy = install();
  const run = gate([process.execPath, copy.path, ...inner], { copy });
  assert.equal(run.status, 0, run.stderr);
  assert.equal(run.logs.length, 1);
  assert.ok(run.logs[0].includes('from inside'));
});

const WARNING = 'gate: WARNING: stub';

/** A copy of the gate whose room check always gives one warning. */
function installLow() {
  const copy = install();
  writeFileSync(
    join(copy.path, '..', 'gate-room.mjs'),
    `export const room = () => ({ warnings: ['${WARNING}'] });\n`,
  );
  return copy;
}

for (const [name, args, extra, status, count] of [
  ['a heavy gate that passes prints the room warning once', ['test'], {}, 0, 1],
  ['a heavy gate that fails prints the room warning twice', ['test'], {}, 7, 2],
  ['another command prints no room warning', [], {}, 7, 0],
  ['CI prints no room warning', ['test'], { CI: 'true' }, 7, 0],
]) {
  test(name, () => {
    const run = gate([...script(`process.exitCode = ${status}`), ...args], {
      // 0: no slot, so the test never waits for the gates of the machine.
      extra: { OT_GATE_SLOTS: '0', ...extra },
      copy: installLow(),
    });
    assert.equal(run.status, status, run.stderr);
    assert.equal(run.stdout.split(WARNING).length - 1, count, run.stdout);
  });
}

// Slot names of one test only: below the real slots, and below the ports that the system gives
// to other programs.
const newSpace = () => 30_100 + Math.floor(Math.random() * 290) * 4;

for (const [result, status] of [
  ['passed', 0],
  ['FAILED \\(exit code 7\\)', 7],
]) {
  test(`a gate that waited for a slot says how long, exit code ${status}`, async () => {
    const copy = install();
    const space = newSpace();
    const release = await takeSlot('holder', { setting: '1', space });
    const child = spawn(
      process.execPath,
      [copy.path, ...script(`process.exitCode = ${status}`), 'test'],
      { env: env({ OT_GATE_SLOTS: '1', OT_GATE_SLOT_SPACE: String(space) }) },
    );
    let output = '';
    child.stdout.on('data', (data) => (output += data));
    const closed = new Promise((done) => child.on('close', done));
    try {
      for (let tries = 0; tries < 500 && !output.includes('waits for'); tries++) {
        await new Promise((done) => setTimeout(done, 20));
      }
      // The gate says nothing about a wait of less than 1 s.
      await new Promise((done) => setTimeout(done, 1100));
    } finally {
      await release();
    }
    assert.equal(await closed, status, output);
    const end = `\ngate: waited \\d+ s for a heavy gate slot before the command started\\.\ngate: .* ${result}`;
    assert.match(output, new RegExp(end));
    assert.match(output.trimEnd().split('\n').at(-1), new RegExp(`^gate: .* ${result}`));
  });
}

test('with low memory, a heavy gate waits although a slot is free', async () => {
  const copy = install();
  writeFileSync(
    join(copy.path, '..', 'gate-room.mjs'),
    'export const room = () => ({ crowded: true, warnings: [] });\n',
  );
  const space = newSpace();
  const release = await takeSlot('holder', { setting: '3', space });
  const child = spawn(process.execPath, [copy.path, ...script(''), 'test'], {
    env: env({ OT_GATE: 'off', OT_GATE_SLOTS: '3', OT_GATE_SLOT_SPACE: String(space) }),
  });
  let output = '';
  child.stdout.on('data', (data) => (output += data));
  const closed = new Promise((done) => child.on('close', done));
  try {
    for (let tries = 0; tries < 500 && !output.includes('memory is low'); tries++) {
      await new Promise((done) => setTimeout(done, 20));
    }
    assert.match(output, /memory is low[\s\S]*"holder"/);
    assert.equal(child.exitCode, null);
  } finally {
    await release();
  }
  assert.equal(await closed, 0, output);
});

test('a command that cannot start fails and says so', () => {
  const run = gate(['ot-no-such-command']);
  assert.equal(run.status, 1);
  assert.match(run.stdout, /cannot start the command/);
});

test('on Windows, Node starts the script of npm or npx, with no shell', () => {
  const node = join('node-home', 'node.exe');
  const bundled = join(dirname(node), 'node_modules', 'npm', 'bin');
  const running = join('other', 'npm', 'bin', 'npm-cli.js');
  const args = ['a b', 'x&y', '%PATH%'];
  const win32 = { node, platform: 'win32', exists: () => true, npm: '' };
  for (const command of ['npm', 'npx']) {
    const cli = join(bundled, `${command}-cli.js`);
    assert.deepEqual(launch([command, ...args], win32), [node, [cli, ...args]]);
    const own = join(dirname(running), `${command}-cli.js`);
    assert.deepEqual(launch([command, ...args], { ...win32, npm: running }), [
      node,
      [own, ...args],
    ]);
  }
  // No npm next to node.exe, as with a tool manager that has its own npm.exe.
  assert.deepEqual(launch(['npx', ...args], { ...win32, exists: () => false }), ['npx', args]);
  assert.deepEqual(launch(['npx', ...args], { ...win32, platform: 'linux' }), ['npx', args]);
  assert.deepEqual(launch(['cargo', ...args], win32), ['cargo', args]);
});

// env() removes npm_execpath, as in a shell that npm did not start.
test('npm and npx start when npm did not start the gate', () => {
  for (const command of ['npm', 'npx']) {
    const run = gate([command, '--version']);
    assert.equal(run.status, 0, run.stdout);
    assert.match(run.stdout, /^\d+\.\d+\.\d+/m);
  }
});

test('arguments reach npm unchanged when npm did not start the gate', () => {
  const project = mkdtempSync(join(temp, 'exec-'));
  writeFileSync(join(project, 'echo.cjs'), 'console.log(JSON.stringify(process.argv.slice(2)))');
  const args = ['-g', 'home screen (phone)', 'a|b', 'x&y', '%PATH%', 'say "hi"'];
  const run = gate(['npm', 'exec', '--offline', '--', 'node', 'echo.cjs', ...args], {
    cwd: project,
  });
  assert.equal(run.status, 0, run.stdout);
  assert.ok(run.stdout.includes(JSON.stringify(args)), run.stdout);
});

/**
 * A project whose script "gated" runs the script "tool" through the gate, as package.json does.
 * npm sets npm_execpath, so this uses the npm that runs the tests, as the real gates do.
 */
function npmRun(tool, args, options) {
  const project = mkdtempSync(join(temp, 'project-'));
  mkdirSync(join(project, 'scripts'));
  copyGate(join(project, 'scripts'));
  writeFileSync(join(project, 'echo.cjs'), 'console.log(JSON.stringify(process.argv.slice(2)))');
  const scripts = { gated: 'node scripts/gate.mjs npm run tool --', tool };
  writeFileSync(
    join(project, 'package.json'),
    JSON.stringify({ name: 'ot-gate-test', private: true, scripts }),
  );
  return spawnSync(
    process.execPath,
    [process.env.npm_execpath, 'run', ...options, 'gated', '--', ...args],
    { cwd: project, encoding: 'utf8', env: env() },
  );
}

const noNpm = !process.env.npm_execpath && 'run it with npm test';

test('arguments reach the command of an npm script unchanged', { skip: noNpm }, () => {
  const args = ['--project=tti', '-g', 'home screen (phone)', 'a|b', 'x&y'];
  const run = npmRun('node echo.cjs', args, []);
  assert.equal(run.status, 0, run.stdout);
  assert.ok(run.stdout.includes(JSON.stringify(args)), run.stdout);
});

// .claude/hooks/check-format.mjs runs "npm run -s" and reads this message.
test('a tool that is not installed still looks missing', { skip: noNpm }, () => {
  const run = npmRun('ot-no-such-tool', [], ['-s']);
  assert.notEqual(run.status, 0);
  assert.match(run.stdout + run.stderr, /ot-no-such-tool.*(is not recognized|not found)/);
});

test('a signal stops the command and then the gate', { skip: process.platform === 'win32' }, () => {
  const copy = install();
  const code = `console.log('ready'); setInterval(() => {}, 1000)`;
  const child = spawn(process.execPath, [copy.path, ...script(code)], { env: env() });
  let output = '';
  child.stdout.on('data', (data) => (output += data));
  return new Promise((done) => {
    const wait = setInterval(() => {
      if (!logsIn(copy.folder).some((log) => log.includes('ready'))) return;
      clearInterval(wait);
      child.kill('SIGTERM');
    }, 50);
    child.on('close', (status, signal) => {
      clearInterval(wait);
      assert.equal(signal, 'SIGTERM');
      assert.match(output, /ready[\s\S]*FAILED \(signal SIGTERM\)/);
      done();
    });
  });
});
