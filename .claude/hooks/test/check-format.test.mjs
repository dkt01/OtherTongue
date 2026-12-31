// check-format, the Stop hook. Run: npm run test:hooks
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync, execFileSync } from 'node:child_process';
import { once } from 'node:events';
import { join } from 'node:path';
import { mkdtempSync, mkdirSync, rmSync, readFileSync, existsSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { hooks, useTmp, tmp } from './fixtures.mjs';

useTmp();

// ---------- check-format ----------

test('check-format stops loops and passes when no project files exist', () => {
  const r = spawnSync(process.execPath, [join(hooks, 'check-format.mjs')], {
    input: JSON.stringify({ stop_hook_active: true }),
    encoding: 'utf8',
  });
  assert.equal(r.status, 0);
  const empty = spawnSync(process.execPath, [join(hooks, 'check-format.mjs')], {
    input: JSON.stringify({ cwd: tmp }),
    encoding: 'utf8',
    env: { ...process.env, CLAUDE_PROJECT_DIR: tmp },
  });
  assert.equal(empty.status, 0);
});

/**
 * Remove a folder that a process can still use. A check that the hook stops can live
 * a short time more. If the stop fails on a busy computer, it can live all of its 60 s.
 * Windows does not remove the folder of a live process (EPERM), and `maxRetries` of rmSync
 * does not wait for it.
 */
function removeWhenFree(dir, waitMs = 90_000) {
  const end = Date.now() + waitMs;
  for (;;) {
    try {
      rmSync(dir, { recursive: true, force: true });
      return;
    } catch (error) {
      if (!['EPERM', 'EBUSY', 'ENOTEMPTY'].includes(error.code) || Date.now() > end) throw error;
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 100);
    }
  }
}

/**
 * A repository whose format check fails on a file that contains BAD. The check
 * appends one line to a log, so a test can count the runs.
 */
function formatFixture({ check = 'node check.cjs' } = {}) {
  const root = mkdtempSync(join(tmpdir(), 'ot-fmt-'));
  const repo = join(root, 'repo');
  mkdirSync(join(repo, 'src'), { recursive: true });
  const sh = (...a) => execFileSync('git', a, { cwd: repo, stdio: 'ignore' });
  const put = (name, text) => writeFileSync(join(repo, name), text);
  const commit = () => {
    sh('add', '-A');
    sh('commit', '-qm', 'x');
  };
  put('package.json', JSON.stringify({ scripts: { 'format:check': check } }));
  put(
    'check.cjs',
    `const fs = require('node:fs');
fs.appendFileSync('../runs.log', 'run\\n');
for (const f of fs.readdirSync('.')) {
  if (f.endsWith('.js') && fs.readFileSync(f, 'utf8').includes('BAD')) process.exit(1);
}
`,
  );
  put('a.js', 'ok\n');
  put('notes.md', 'x\n');
  sh('init', '-q', '-b', 'main');
  sh('config', 'user.email', 't@example.invalid');
  sh('config', 'user.name', 't');
  commit();
  sh('update-ref', 'refs/remotes/origin/main', 'HEAD');
  sh('switch', '-qc', 'bead/x');
  const stop = (...args) =>
    spawnSync(process.execPath, [join(hooks, 'check-format.mjs'), ...args], {
      input: JSON.stringify({ cwd: repo }),
      encoding: 'utf8',
      env: { ...process.env, CLAUDE_PROJECT_DIR: repo },
    });
  const runs = () => {
    const log = join(root, 'runs.log');
    return existsSync(log) ? readFileSync(log, 'utf8').split('\n').filter(Boolean).length : 0;
  };
  const done = () => removeWhenFree(root);
  return { repo, sh, put, commit, stop, runs, done };
}

test('removeWhenFree waits for a process that uses the folder', async () => {
  const dir = mkdtempSync(join(tmp, 'held-'));
  const holder = spawn(
    process.execPath,
    ['-e', "process.stdout.write('up'); setTimeout(() => {}, 1500)"],
    { cwd: dir, stdio: ['ignore', 'pipe', 'ignore'] },
  );
  await once(holder.stdout, 'data');
  removeWhenFree(dir);
  assert.equal(existsSync(dir), false);
});

test('check-format runs no check when no file changed', () => {
  const f = formatFixture();
  try {
    assert.equal(f.stop().status, 0);
    assert.equal(f.runs(), 0);
    f.put('notes.md', 'changed\n');
    f.commit();
    assert.equal(f.stop().status, 0);
    assert.equal(f.runs(), 0, 'Markdown is not checked');
    f.put('a.js', 'changed\n');
    assert.equal(f.stop().status, 0);
    assert.equal(f.runs(), 1);
    assert.equal(f.stop().status, 0);
    f.commit();
    assert.equal(f.stop().status, 0);
    assert.equal(f.runs(), 1, 'a commit of checked content is not a change');
  } finally {
    f.done();
  }
});

test('check-format fails on an unformatted file, committed or not', () => {
  const f = formatFixture();
  try {
    f.put('new.js', 'BAD\n');
    assert.equal(f.stop().status, 2, 'untracked');
    f.commit();
    assert.equal(f.stop().status, 2, 'committed before any pass');
    assert.equal(f.stop().status, 2, 'a failure runs again');
    f.put('new.js', 'ok\n');
    f.commit();
    assert.equal(f.stop().status, 0);
    f.put('a.js', 'BAD\n');
    f.commit();
    assert.equal(f.stop().status, 2, 'committed after a pass');
  } finally {
    f.done();
  }
});

test('check-format does not change the index', () => {
  const f = formatFixture();
  try {
    f.put('new.js', 'ok\n');
    assert.equal(f.stop().status, 0);
    const status = execFileSync('git', ['status', '--porcelain'], {
      cwd: f.repo,
      encoding: 'utf8',
    });
    assert.equal(status, '?? new.js\n');
  } finally {
    f.done();
  }
});

test('check-format runs the check when there is no origin to compare with', () => {
  const f = formatFixture();
  try {
    f.sh('update-ref', '-d', 'refs/remotes/origin/main');
    assert.equal(f.stop().status, 0);
    assert.equal(f.runs(), 1);
  } finally {
    f.done();
  }
});

test('check-format reports a check that times out', () => {
  const f = formatFixture({ check: 'node slow.cjs' });
  try {
    f.put('slow.cjs', 'setTimeout(() => {}, 60000);\n');
    const started = Date.now();
    const r = f.stop('--check-ms=2000');
    assert.ok(Date.now() - started < 30_000, 'the slow process is stopped');
    assert.equal(r.status, 0);
    assert.match(JSON.parse(r.stdout).systemMessage, /npm run format:check did not finish/);
    const again = f.stop('--check-ms=2000');
    assert.match(again.stdout, /did not finish/, 'a timeout saves no pass');
  } finally {
    f.done();
  }
});

test('check-format reports a check that there is no time to start', () => {
  const f = formatFixture();
  try {
    const r = f.stop('--total-ms=1');
    assert.equal(r.status, 0);
    assert.match(JSON.parse(r.stdout).systemMessage, /npm run format:check did not start/);
    assert.equal(f.runs(), 0);
  } finally {
    f.done();
  }
});

test('check-format runs Prettier for a type that is not known', () => {
  const f = formatFixture();
  try {
    f.put('lib.rs', 'x\n');
    f.put('notes.md', 'changed\n');
    assert.equal(f.stop().status, 0);
    assert.equal(f.runs(), 0, 'Prettier never checks these types');
    f.put('manifest.webmanifest', '{}\n');
    assert.equal(f.stop().status, 0);
    assert.equal(f.runs(), 1);
    f.put('new.unknown', 'x\n');
    assert.equal(f.stop().status, 0);
    assert.equal(f.runs(), 2);
  } finally {
    f.done();
  }
});

test('check-format ignores a damaged saved file', () => {
  const f = formatFixture();
  const saved = join(f.repo, '.git', 'ot-format-check.json');
  try {
    const damaged = ['{', 'null', '"text"', '[1]', '{"npm run format:check":"--output=planted"}'];
    for (const text of damaged) {
      writeFileSync(saved, text);
      const r = f.stop();
      assert.equal(r.status, 0, text);
      assert.equal(r.stderr, '', text);
      assert.match(JSON.parse(readFileSync(saved, 'utf8'))['npm run format:check'], /^[0-9a-f]+$/);
    }
    assert.ok(!existsSync(join(f.repo, 'planted')), 'the text is not a git option');
    assert.equal(f.runs(), 0, 'the branch point is used instead');
  } finally {
    f.done();
  }
});

/**
 * A stand-in for node_modules/prettier. It logs the files that it gets and fails on a file that
 * contains BAD.
 */
function addPrettier(f) {
  const bin = join(f.repo, 'node_modules', 'prettier', 'bin');
  mkdirSync(bin, { recursive: true });
  f.put('.gitignore', 'node_modules/\n');
  writeFileSync(
    join(bin, 'prettier.cjs'),
    `const fs = require('node:fs');
const args = process.argv.slice(2);
fs.appendFileSync('../files.log', JSON.stringify(args) + '\\n');
for (const f of args.filter((a) => !a.startsWith('--'))) {
  if (fs.readFileSync(f, 'utf8').includes('BAD')) {
    console.log('bad format in ' + f);
    process.exit(1);
  }
}
`,
  );
  f.commit();
  f.sh('update-ref', 'refs/remotes/origin/main', 'HEAD');
  const log = join(f.repo, '..', 'files.log');
  return () => {
    if (!existsSync(log)) return [];
    const lines = readFileSync(log, 'utf8').split('\n').filter(Boolean);
    rmSync(log);
    return lines.map((l) => JSON.parse(l));
  };
}

test('check-format gives Prettier only the changed files', () => {
  const f = formatFixture();
  try {
    const calls = addPrettier(f);
    f.put('gone.js', 'ok\n');
    f.commit();
    assert.equal(f.stop().status, 0);
    assert.deepEqual(calls(), [['--check', '--ignore-unknown', './gone.js']]);
    rmSync(join(f.repo, 'gone.js'));
    f.put('-dash name.js', 'ok\n');
    f.put('notes.md', 'changed\n');
    assert.equal(f.stop().status, 0);
    assert.deepEqual(calls(), [['--check', '--ignore-unknown', './-dash name.js']]);
    rmSync(join(f.repo, '-dash name.js'));
    assert.equal(f.stop().status, 0);
    assert.deepEqual(calls(), [], 'only a deleted file: nothing to check');
    assert.equal(f.runs(), 0, 'the whole repo is not checked');
  } finally {
    f.done();
  }
});

test('check-format fails on a changed file that Prettier rejects, also when committed', () => {
  const f = formatFixture();
  try {
    addPrettier(f);
    f.put('new.js', 'BAD\n');
    const r = f.stop();
    assert.equal(r.status, 2);
    assert.match(r.stderr, /npm run format:check failed:\nbad format in \.\/new\.js/);
    f.commit();
    assert.equal(f.stop().status, 2, 'committed');
  } finally {
    f.done();
  }
});

test('check-format checks the whole repo when the config or a package file changed', () => {
  const f = formatFixture();
  try {
    const calls = addPrettier(f);
    const whole = ['.prettierrc.json', '.prettierignore', '.editorconfig', 'package-lock.json'];
    for (const [i, name] of [...whole, 'src/package.json'].entries()) {
      f.put(name, '{}\n');
      f.commit();
      assert.equal(f.stop().status, 0, name);
      assert.equal(f.runs(), i + 1, name);
    }
    assert.deepEqual(calls(), []);
  } finally {
    f.done();
  }
});

const noCargo = spawnSync('cargo', ['fmt', '--version']).status !== 0;

test('check-format runs cargo fmt only when a Rust file changed', { skip: noCargo }, () => {
  const f = formatFixture();
  try {
    f.put('Cargo.toml', '[package]\nname = "x"\nversion = "0.0.0"\nedition = "2021"\n');
    f.put('src/lib.rs', 'pub fn  x( ) {}\n');
    f.commit();
    // Unformatted Rust that is already on origin/main is not a change.
    f.sh('update-ref', 'refs/remotes/origin/main', 'HEAD');
    f.put('a.js', 'changed\n');
    assert.equal(f.stop().status, 0);
    f.put('src/lib.rs', 'pub fn  y( ) {}\n');
    f.commit();
    const r = f.stop();
    assert.equal(r.status, 2);
    assert.match(r.stderr, /cargo fmt failed/);
    assert.equal(f.runs(), 1, 'Prettier does not run for a Rust file');
  } finally {
    f.done();
  }
});
