// bd-prime, the beads context cache. Run: npm run test:hooks
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync, execFileSync } from 'node:child_process';
import { delimiter, join } from 'node:path';
import {
  mkdtempSync,
  mkdirSync,
  rmSync,
  readFileSync,
  existsSync,
  writeFileSync,
  chmodSync,
  utimesSync,
  copyFileSync,
  statSync,
} from 'node:fs';
import fs from 'node:fs';
import { syncBuiltinESMExports } from 'node:module';
import { tmpdir } from 'node:os';
import {
  cachedPrime,
  isContext,
  TTL_MS,
  warnIfLong,
  CONTEXT_LIMIT,
  WARN_AT,
} from '../bd-prime-cache.mjs';
import { hooks } from './fixtures.mjs';

// ---------- bd-prime: the beads context cache ----------

const context = (text) => JSON.stringify({ hookSpecificOutput: { additionalContext: text } });

/** A cache file in a new folder, and a `run` that counts its calls. */
function primeCase(t, text = 'new') {
  const dir = mkdtempSync(join(tmpdir(), 'ot-prime-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const calls = [];
  const run = async () => {
    calls.push(1);
    await new Promise((done) => setTimeout(done, 200));
    return context(text);
  };
  return { file: join(dir, 'cache.json'), key: '', run, calls };
}
const seed = (file, at, text = 'old', key = '') =>
  writeFileSync(file, JSON.stringify({ at, key, output: context(text) }));

test('bd-prime: sessions that start together run bd one time', async (t) => {
  const c = primeCase(t);
  const out = await Promise.all(Array.from({ length: 8 }, () => cachedPrime(c)));
  assert.equal(c.calls.length, 1);
  assert.deepEqual(out, Array(8).fill(context('new')));
  assert.equal(existsSync(`${c.file}.lock`), false);
});

test('bd-prime: a fresh cache is used, an old cache is not', async (t) => {
  const c = primeCase(t);
  seed(c.file, Date.now());
  assert.equal(await cachedPrime(c), context('old'));
  assert.equal(c.calls.length, 0);
  seed(c.file, Date.now() - TTL_MS - 1_000);
  assert.equal(await cachedPrime(c), context('new'));
});

test('bd-prime: a cache of another database is not used', async (t) => {
  const c = primeCase(t);
  seed(c.file, Date.now(), 'old', 'other');
  assert.equal(await cachedPrime(c), context('new'));
});

test('bd-prime: a failed run gives the old text, or fails without one', async (t) => {
  const c = primeCase(t);
  const run = async () => {
    throw new Error('bd failed');
  };
  await assert.rejects(cachedPrime({ ...c, run }), /bd failed/);
  seed(c.file, 0);
  const warn = t.mock.method(process.stderr, 'write', () => true);
  const out = await cachedPrime({ ...c, run });
  warn.mock.restore();
  assert.equal(out, context('old'));
  assert.equal(warn.mock.callCount(), 1);
  assert.match(warn.mock.calls[0].arguments[0], /^bd-prime: .*older text: bd failed\n$/);
  assert.equal(existsSync(`${c.file}.lock`), false);
});

test('bd-prime: output that is not a context is not saved', async (t) => {
  const c = primeCase(t);
  assert.equal(await cachedPrime({ ...c, run: async () => '' }), '');
  assert.equal(existsSync(c.file), false);
  assert.equal(isContext('{}'), false);
});

test('bd-prime: a context near the limit starts with a warning line', () => {
  const short = context('a'.repeat(WARN_AT));
  assert.equal(warnIfLong(short), short);
  const text = 'a'.repeat(WARN_AT + 1);
  const out = JSON.parse(warnIfLong(context(text))).hookSpecificOutput.additionalContext;
  const [line, ...rest] = out.split('\n');
  assert.ok(line.startsWith('WARNING: '), line);
  for (const part of [`${text.length}`, `${CONTEXT_LIMIT}`, 'docs/dev-setup.md'])
    assert.ok(line.includes(part), part);
  assert.equal(rest.join('\n'), text);
});

test('bd-prime: output that cannot be parsed gets no warning', () => {
  for (const output of ['', 'x'.repeat(WARN_AT + 1), '{}', 'null'])
    assert.equal(warnIfLong(output), output);
});

test('bd-prime: a cache time in the future is not fresh', async (t) => {
  const c = primeCase(t);
  seed(c.file, Date.now() + 3_600_000);
  assert.equal(await cachedPrime(c), context('new'));
});

test('bd-prime: with no cache, a waiter waits longer for the other run', async (t) => {
  const c = primeCase(t);
  writeFileSync(`${c.file}.lock`, '');
  const holder = setTimeout(() => {
    seed(c.file, Date.now(), 'holder');
    rmSync(`${c.file}.lock`);
  }, 600);
  t.after(() => clearTimeout(holder));
  assert.equal(await cachedPrime({ ...c, waitMs: 100 }), context('holder'));
  assert.equal(c.calls.length, 0);
});

test('bd-prime: with an old cache, it does not wait long for another run', async (t) => {
  const c = primeCase(t);
  writeFileSync(`${c.file}.lock`, '');
  seed(c.file, 0);
  assert.equal(await cachedPrime({ ...c, waitMs: 200 }), context('old'));
});

test('bd-prime: the lock of a stopped run is removed', async (t) => {
  const c = primeCase(t);
  writeFileSync(`${c.file}.lock`, '');
  utimesSync(`${c.file}.lock`, new Date(0), new Date(0));
  assert.equal(await cachedPrime(c), context('new'));
  assert.equal(existsSync(`${c.file}.lock`), false);
});

test('bd-prime: a stale lock that cannot be removed does not stop the run', async (t) => {
  const c = primeCase(t);
  mkdirSync(`${c.file}.lock`); // rmSync does not remove a folder without `recursive`.
  utimesSync(`${c.file}.lock`, new Date(0), new Date(0));
  assert.equal(await cachedPrime(c), context('new'));
  assert.equal(c.calls.length, 1);
});

test('bd-prime: a lock that cannot be opened is tried two times', async (t) => {
  const c = primeCase(t);
  const open = fs.openSync;
  let refusals = 1;
  const mock = t.mock.method(fs, 'openSync', (path, flags, ...rest) => {
    if (flags === 'wx' && refusals-- > 0) throw Object.assign(new Error('no'), { code: 'EPERM' });
    return open(path, flags, ...rest);
  });
  syncBuiltinESMExports();
  t.after(() => {
    mock.mock.restore();
    syncBuiltinESMExports();
  });
  assert.equal(await cachedPrime(c), context('new'));
  assert.equal(existsSync(c.file), true); // The second try got the lock.
  rmSync(c.file);
  refusals = 2;
  assert.equal(await cachedPrime(c), context('new'));
  assert.equal(existsSync(c.file), false); // Both tries failed, so there is no cache.
});

test('bd-prime: only the owner can read the cache file', async (t) => {
  if (process.platform === 'win32') return t.skip('Windows has no file mode');
  const c = primeCase(t);
  await cachedPrime(c);
  assert.equal(statSync(c.file).mode & 0o777, 0o600);
});

test('bd-prime: the hook and its two commands work from a subfolder', (t) => {
  const root = mkdtempSync(join(tmpdir(), 'ot-prime-repo-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const repo = join(root, 'repo');
  const bin = join(root, 'bin');
  const sub = join(repo, 'sub');
  const copy = join(repo, '.claude', 'hooks');
  for (const dir of [bin, sub, copy]) mkdirSync(dir, { recursive: true });
  for (const name of ['bd-prime.mjs', 'bd-prime-cache.mjs'])
    copyFileSync(join(hooks, name), join(copy, name));

  // A fake bd, first on PATH: the test must not call the real one.
  const output = context('fake bd');
  writeFileSync(
    join(bin, 'bd'),
    `#!/bin/sh\n[ "$*" = "prime --hook-json" ] || exit 1\nprintf '%s' '${output}'\n`,
  );
  chmodSync(join(bin, 'bd'), 0o755);
  writeFileSync(
    join(bin, 'bd.cmd'),
    `@echo off\r\nif not "%*"=="prime --hook-json" exit /b 1\r\necho ${output}\r\n`,
  );

  // No BEADS_DIR, and no GIT_ variable of a git hook that runs this test.
  const env = Object.fromEntries(
    Object.entries(process.env).filter(([name]) => !/^(BEADS_|GIT_|PATH$)/i.test(name)),
  );
  const path = Object.entries(process.env).find(([name]) => /^PATH$/i.test(name))[1];
  env.PATH = `${bin}${delimiter}${path}`;
  env.CLAUDE_PROJECT_DIR = repo;
  execFileSync('git', ['init', '-q', repo], { env });

  const config = (file) => JSON.parse(readFileSync(join(hooks, '..', '..', file), 'utf8'));
  const [claude, codex] = ['.claude/settings.json', '.codex/hooks.json'].map(
    (file) => config(file).hooks.SessionStart[0].hooks[0].command,
  );
  const commands = [
    `node "${join(copy, 'bd-prime.mjs')}"`,
    // cmd.exe does not read `$NAME`.
    process.platform === 'win32'
      ? claude.replace('$CLAUDE_PROJECT_DIR', '%CLAUDE_PROJECT_DIR%')
      : claude,
    codex,
  ];
  const cache = join(repo, '.git', 'ot-bd-prime.json');
  for (const command of commands) {
    rmSync(cache, { force: true });
    const r = spawnSync(command, { shell: true, cwd: sub, env, encoding: 'utf8' });
    assert.equal(r.status, 0, `${command}\n${r.stderr}`);
    assert.equal(JSON.parse(r.stdout).hookSpecificOutput.additionalContext, 'fake bd', command);
    assert.equal(JSON.parse(readFileSync(cache, 'utf8')).key, '', command);
  }
});

test('bd-prime: each tool starts the session through the cache, one time', () => {
  for (const file of ['.claude/settings.json', '.codex/hooks.json']) {
    const config = JSON.parse(readFileSync(join(hooks, '..', '..', file), 'utf8'));
    const commands = config.hooks.SessionStart.flatMap((g) => g.hooks.map((h) => h.command));
    assert.equal(commands.length, 1, file);
    assert.match(commands[0], /\/bd-prime\.mjs/, file);
  }
});
