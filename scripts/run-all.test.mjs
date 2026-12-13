import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';

const temp = mkdtempSync(join(tmpdir(), 'ot-run-all-'));
after(() => rmSync(temp, { recursive: true, force: true }));

writeFileSync(
  join(temp, 'package.json'),
  JSON.stringify({
    name: 'ot-run-all-test',
    private: true,
    scripts: {
      one: 'node -e "console.log(\'ran one\')"',
      bad: 'node -e "process.exit(3)"',
      two: 'node -e "console.log(\'ran two\')"',
      // Each of these ends only when the other one runs too.
      left: 'node meet.cjs left right',
      right: 'node meet.cjs right left',
      'peek:own': 'node peek.cjs',
      stop: 'node stop.cjs',
    },
  }),
);

writeFileSync(
  join(temp, 'meet.cjs'),
  `const { existsSync, writeFileSync } = require('node:fs');
const [own, other] = process.argv.slice(2);
writeFileSync(own, '');
const end = Date.now() + 30_000;
const wait = () => {
  if (existsSync(other)) console.log('met ' + other);
  else if (Date.now() < end) setTimeout(wait, 20);
  else process.exit(1);
};
wait();
`,
);

// Reads its own log file before it ends.
writeFileSync(
  join(temp, 'peek.cjs'),
  `const { readFileSync } = require('node:fs');
console.log('early line');
console.error('early error');
const log = readFileSync('scratchpad/gate-logs/part-peek-own.log', 'utf8');
process.exit(log.includes('early line') && log.includes('early error') ? 0 : 1);
`,
);

// Ends its npm, and then itself, with a signal.
writeFileSync(
  join(temp, 'stop.cjs'),
  `process.kill(process.ppid, 'SIGTERM');
process.kill(process.pid, 'SIGTERM');
`,
);

const runAll = (...scripts) =>
  spawnSync(
    process.execPath,
    [fileURLToPath(new URL('run-all.mjs', import.meta.url)), ...scripts],
    { cwd: temp, encoding: 'utf8' },
  );

// npm sets npm_execpath, which run-all needs.
const skip = !process.env.npm_execpath && 'run it with npm test';

test('every script runs after a failed one, and the run fails', { skip }, () => {
  const run = runAll('bad', 'one', 'no-such-script', 'two');
  assert.equal(run.status, 1, run.stderr);
  // No check of the order: it depends on which script ends first.
  assert.match(run.stdout, /ran one/);
  assert.match(run.stdout, /ran two/);
  assert.match(run.stderr, /run-all: FAILED: bad, no-such-script\n/);
});

test('a run with no failed script passes', { skip }, () => {
  const run = runAll('one', 'two');
  assert.equal(run.status, 0, run.stderr);
  assert.ok(!run.stderr.includes('run-all'), run.stderr);
});

test('a group starts when the group before it ends, also after a failure', { skip }, () => {
  const run = runAll('bad', 'one', '--then', 'two');
  assert.equal(run.status, 1, run.stderr);
  assert.match(run.stdout, /ran one[^]*run-all: started two\n[^]*ran two/);
});

test('the scripts of one group run at the same time', { skip }, () => {
  const run = runAll('left', 'right');
  assert.equal(run.status, 0, run.stdout);
  // The output of one script is one block, after its "ended" line.
  assert.match(run.stdout, /run-all: left ended after \d+ s\n[^]*?met right/);
  assert.match(run.stdout, /run-all: right ended after \d+ s\n[^]*?met left/);
});

test('the output of a script that has not ended is in its file', { skip }, () => {
  const run = runAll('peek:own');
  assert.equal(run.status, 0, run.stdout);
  assert.match(run.stdout, /run-all: peek:own writes to .*part-peek-own\.log\n/);
  assert.match(run.stdout, /run-all: peek:own ended after \d+ s\n[^]*early line/);
});

test('an empty group is skipped', { skip }, () => {
  const run = runAll('--then', 'one', '--then');
  assert.equal(run.status, 0, run.stderr);
  assert.equal(run.stdout.match(/run-all: started /g).length, 1, run.stdout);
});

// Windows has no signals.
const noSignals = skip || (process.platform === 'win32' && 'Windows has no signals');

test('a signal that ends a script ends the run, with no next group', { skip: noSignals }, () => {
  const run = runAll('stop', '--then', 'two');
  assert.equal(run.signal, 'SIGTERM', run.stdout);
  assert.doesNotMatch(run.stdout, /run-all: started two/);
});
