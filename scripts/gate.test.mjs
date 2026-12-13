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
import { join } from 'node:path';
import { after, test } from 'node:test';

import { shorten } from './gate.mjs';

const temp = mkdtempSync(join(tmpdir(), 'ot-gate-'));
after(() => rmSync(temp, { recursive: true, force: true }));

/** A copy of the gate in a folder of its own, so that its logs go there. */
function install() {
  const root = mkdtempSync(join(temp, 'repo-'));
  mkdirSync(join(root, 'scripts'));
  const path = join(root, 'scripts', 'gate.mjs');
  copyFileSync(new URL('gate.mjs', import.meta.url), path);
  return { path, folder: join(root, 'scratchpad', 'gate-logs') };
}

/** The environment of an agent shell: no CI, no outer gate, not started by npm. */
function env(extra) {
  const clean = { ...process.env, ...extra };
  for (const name of ['CI', 'OT_GATE', 'npm_execpath', 'npm_lifecycle_event']) {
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
  assert.match(run.stdout, /passed\. Full log: .*\.log\n$/);
});

test('a failure prints every line and keeps the exit code', () => {
  const code = `for (let i = 0; i < 20000; i++) console.log('  ✔ test ' + i + ' (1ms)');
    console.error('AssertionError: expected 1'); process.exitCode = 7;`;
  const run = gate(script(code));
  assert.equal(run.status, 7, run.stderr);
  assert.ok(run.stdout.includes(run.logs[0]), 'the whole log');
  assert.equal(run.stdout.match(/✔ test/g).length, 20000);
  assert.match(run.stdout, /FAILED \(exit code 7\)\. Full log: /);
});

test('two runs write two logs', () => {
  const copy = install();
  gate(script(''), { copy });
  assert.equal(gate(script(''), { copy }).logs.length, 2);
});

for (const name of ['CI', 'OT_GATE']) {
  test(`with ${name} set, the output is as without the gate`, () => {
    const code = `console.log('  ✔ one (1ms)'); console.error('two'); process.exitCode = 3`;
    const run = gate(script(code), { extra: { [name]: 'true' } });
    assert.equal(run.status, 3);
    assert.equal(run.stdout, '  ✔ one (1ms)\n');
    assert.equal(run.stderr, 'two\n');
    assert.deepEqual(run.logs, []);
  });
}

test('a gate inside a gate adds to the log of the outer gate', () => {
  const inner = script(`console.log('from inside')`);
  const copy = install();
  const run = gate([process.execPath, copy.path, ...inner], { copy });
  assert.equal(run.status, 0, run.stderr);
  assert.equal(run.logs.length, 1);
  assert.ok(run.logs[0].includes('from inside'));
});

test('a command that cannot start fails and says so', () => {
  const run = gate(['ot-no-such-command']);
  assert.equal(run.status, 1);
  assert.match(run.stdout, /cannot start the command/);
});

// npm sets npm_execpath, so this case uses the npm that runs the tests, as the real gates do.
test('arguments reach the command of an npm script unchanged', (context) => {
  const npm = process.env.npm_execpath;
  if (!npm) return context.skip('run it with npm test');
  const project = mkdtempSync(join(temp, 'project-'));
  writeFileSync(join(project, 'package.json'), '{"name":"ot-gate-test","private":true}');
  writeFileSync(join(project, 'echo.cjs'), 'console.log(JSON.stringify(process.argv.slice(2)))');
  const args = ['--project=tti', '-g', 'home screen (phone)', 'a|b', 'x&y'];
  const run = gate(['node', 'echo.cjs', ...args], {
    extra: { npm_execpath: npm },
    cwd: project,
  });
  assert.equal(run.status, 0, run.stdout);
  assert.ok(run.stdout.includes(JSON.stringify(args)), run.stdout);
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
