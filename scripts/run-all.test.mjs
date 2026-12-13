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
    },
  }),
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
  assert.match(run.stdout, /ran one[\s\S]*ran two/);
  assert.match(run.stderr, /run-all: FAILED: bad, no-such-script\n/);
});

test('a run with no failed script passes', { skip }, () => {
  const run = runAll('one', 'two');
  assert.equal(run.status, 0, run.stderr);
  assert.ok(!run.stderr.includes('run-all'), run.stderr);
});
