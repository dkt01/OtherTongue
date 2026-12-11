/**
 * Count the files that a full content-tools test run writes. Windows Defender scans each of them.
 * Run from any folder: `node packages/content-tools/test/count-writes.mjs`
 *
 * The run gets its own temp folder. This file is preloaded (NODE_OPTIONS) into each test process
 * and each Node child process, where it counts the calls of the `fs` functions that write a file.
 * Git is not a Node process, so the files in each `.git` folder are listed when a process exits.
 * A commit after the first one in a repository writes 5 files again (the index, the commit
 * message, the branch and two reflogs), so those are added. Not counted: folders and deletions.
 * Hard links are counted apart, because they write no file data.
 */
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import { syncBuiltinESMExports } from 'node:module';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const self = fileURLToPath(import.meta.url);

/** Each file under `path` (or `path` itself) with its size. Links are not followed. */
function filesUnder(path) {
  let stat;
  try {
    stat = fs.lstatSync(path);
    if (stat.isFile()) return [[path, stat.size]];
    if (!stat.isDirectory()) return [];
    return fs.readdirSync(path).flatMap((name) => filesUnder(join(path, name)));
  } catch {
    return []; // Another test process removed it.
  }
}

/** The files in each `.git` folder below `folder`. */
function gitFiles(folder, depth = 0) {
  let entries;
  try {
    entries = fs.readdirSync(folder, { withFileTypes: true });
  } catch {
    return [];
  }
  return entries.flatMap((e) => {
    if (!e.isDirectory()) return [];
    const path = join(folder, e.name);
    if (e.name === '.git') return filesUnder(path);
    return depth < 2 ? gitFiles(path, depth + 1) : [];
  });
}

function preload(logDir) {
  const records = [];
  const original = { appendFileSync: fs.appendFileSync };
  const wrap = (name, record) => {
    const real = fs[name];
    fs[name] = (...args) => {
      const result = real(...args);
      record(...args);
      return result;
    };
  };
  const write = (path, size) => records.push(['write', String(path), size]);
  const written = (path, data) => write(path, Buffer.byteLength(data));
  wrap('writeFileSync', written);
  wrap('appendFileSync', written);
  wrap('copyFileSync', (_from, to) => write(to, fs.statSync(to).size));
  wrap('cpSync', (from, to) => {
    const source = from instanceof URL ? fileURLToPath(from) : String(from);
    for (const [path, size] of filesUnder(source))
      write(String(to) + path.slice(source.length), size);
  });
  wrap('linkSync', (_from, to) => records.push(['link', String(to), 0]));
  syncBuiltinESMExports();
  // Registered before the cleanup of helpers.ts, so the repositories are still there.
  process.on('exit', () => {
    for (const [path, size] of gitFiles(tmpdir())) {
      records.push(['git', path, size]);
      if (/[\\/]\.git[\\/]logs[\\/]HEAD$/.test(path)) {
        // The reflog has one line for each commit.
        try {
          const commits = fs.readFileSync(path, 'utf8').split('\n').length - 1;
          records.push(['commits', path, commits]);
        } catch {
          // Another test process removed its repository. It logged the count first.
        }
      }
    }
    const lines = records.map((r) => JSON.stringify(r) + '\n').join('');
    original.appendFileSync(join(logDir, `${process.pid}.log`), lines);
  });
}

function main() {
  const work = fs.mkdtempSync(join(tmpdir(), 'count-writes-'));
  const logDir = join(work, 'log');
  const temp = join(work, 'temp');
  fs.mkdirSync(logDir);
  fs.mkdirSync(temp);
  const hook = pathToFileURL(self);
  hook.searchParams.set('log', logDir);
  const run = spawnSync(process.execPath, ['--test', 'test/*.test.ts'], {
    cwd: resolve(self, '../..'),
    stdio: ['ignore', 'pipe', 'inherit'],
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
    env: {
      ...process.env,
      TMP: temp,
      TEMP: temp,
      TMPDIR: temp,
      NODE_OPTIONS: `--import ${hook.href}`,
    },
  });
  console.log(run.stdout.split('\n').slice(-10).join('\n').trim());

  const totals = new Map();
  const add = (key, size) => {
    const t = totals.get(key) ?? { files: 0, bytes: 0 };
    totals.set(key, { files: t.files + 1, bytes: t.bytes + size });
  };
  const gitSeen = new Set();
  const commits = new Map();
  for (const name of fs.readdirSync(logDir)) {
    for (const line of fs.readFileSync(join(logDir, name), 'utf8').split('\n')) {
      if (line === '') continue;
      const [kind, path, size] = JSON.parse(line);
      if (kind === 'link') add('hard links (no data written)', 0);
      else if (kind === 'commits') commits.set(path, Math.max(size, commits.get(path) ?? 0));
      else if (kind === 'git') {
        if (gitSeen.has(path)) continue;
        gitSeen.add(path);
        add('written by git (.git)', size);
        add('TOTAL', size);
      } else {
        add(/\.md$/.test(path) ? 'written by tests: .md' : 'written by tests: other', size);
        add('TOTAL', size);
      }
    }
  }
  for (const count of commits.values()) {
    for (let i = 0; i < (count - 1) * 5; i++) {
      add('written again by git commits', 0);
      add('TOTAL', 0);
    }
  }
  for (const [key, t] of [...totals].sort()) {
    console.log(
      `${key.padEnd(30)} ${String(t.files).padStart(7)} files ${String(t.bytes).padStart(10)} bytes`,
    );
  }
  fs.rmSync(work, { recursive: true, force: true });
  process.exitCode = run.status ?? 1;
}

// The preload gets the log folder in the query of its URL.
const logDir = new URL(import.meta.url).searchParams.get('log');
if (logDir) preload(logDir);
else if (process.argv[1] && resolve(process.argv[1]) === self) main();
