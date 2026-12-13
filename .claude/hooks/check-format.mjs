// Stop hook: before an agent finishes, check formatting of the parts of the
// repo that exist. Exit code 2 sends the output back to the agent to fix.
// Each check runs only when its project files exist, so this is safe in an
// empty or partial repo. A tool that is not installed is skipped (CI checks it).
//
// A check runs only when a file that it covers changed since it last passed.
// The hook writes the work tree (with untracked files) to a git tree object and
// compares it with the tree of the last pass, so a commit does not hide a change.
// If git cannot answer, the check runs.
//
// Prettier gets only the changed files (CI checks all files). It checks the whole
// repo if its config, its ignore file or a package file changed.
import {
  copyFileSync,
  existsSync,
  lstatSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  statSync,
  utimesSync,
  writeFileSync,
} from 'node:fs';
import { spawn, spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readEvent } from './lib.mjs';

// cargo fmt: the files that can change its result.
const CARGO_FILES = /(\.rs|(^|\/)(Cargo\.toml|\.?rustfmt\.toml|rust-toolchain(\.toml)?))$/;
// Prettier: the types that it never checks. It runs for every other file, so a type
// that is not in this list cannot get past it. *.md is here because
// .prettierignore excludes it.
const PRETTIER_NEVER =
  /(\.(md|rs|toml|sql|sh|py|txt|jsonl|opus|png|jpe?g|webp|ico|woff2?|svg)|(^|\/)(Cargo\.lock|Dockerfile|Caddyfile|LICENSE|\.dockerignore))$/i;
// Files that can change the Prettier result for other files.
const PRETTIER_WHOLE =
  /(^|\/)(\.prettierrc(\.\w+)?|prettier\.config\.[cm]?[jt]s|\.prettierignore|\.editorconfig|package\.(json|yaml)|package-lock\.json)$/i;
// Windows limits a command line to 32767 characters.
const MAX_FILE_ARGS = 30_000;

const STAMP = 'ot-format-check.json';
// The hook entry in settings.json has a timeout of 150 s. The hook must end before
// that, or the user gets no message. Only the tests pass the two arguments.
const arg = (name) =>
  Number(process.argv.find((a) => a.startsWith(`--${name}=`))?.split('=')[1]) || undefined;
const CHECK_MS = arg('check-ms') ?? 120_000;
// Counted from the start of this process, so the git calls are part of it.
const deadline = Date.now() - process.uptime() * 1000 + (arg('total-ms') ?? 140_000);
const timeLeft = () => Math.floor(deadline - Date.now());
const gitTimeout = () => Math.max(Math.min(20_000, timeLeft()), 1);

const event = await readEvent();
// Do not loop: if this hook already made the agent continue once, stop.
if (event.stop_hook_active) process.exit(0);

// Codex sets no project variable, and its session folder can be a subfolder.
const here = event.cwd || process.cwd();
const top = spawnSync('git', ['rev-parse', '--show-toplevel'], {
  cwd: here,
  encoding: 'utf8',
  timeout: gitTimeout(),
});
const root = process.env.CLAUDE_PROJECT_DIR || top.stdout?.trim() || here;
const win = process.platform === 'win32';
const checks = [];

const cargoDir = [root, join(root, 'apps/api')].find((d) => existsSync(join(d, 'Cargo.toml')));
if (cargoDir) {
  checks.push({
    name: 'cargo fmt',
    covers: (f) => CARGO_FILES.test(f),
    cmd: 'cargo',
    args: ['fmt', '--all', '--', '--check'],
    cwd: cargoDir,
  });
}

const pkgPath = join(root, 'package.json');
if (existsSync(pkgPath)) {
  try {
    const pkg = JSON.parse(readFileSync(pkgPath, 'utf8'));
    if (pkg.scripts?.['format:check']) {
      // npm is a .cmd file on Windows and needs a shell; the arguments are fixed strings.
      checks.push({
        name: 'npm run format:check',
        covers: (f) => !PRETTIER_NEVER.test(f),
        cmd: 'npm',
        args: ['run', '-s', 'format:check'],
        cwd: root,
        shell: win,
        narrow: prettierFiles,
      });
    }
  } catch {
    // Bad package.json is reported by other tools.
  }
}

/**
 * A command that checks only the changed files with Prettier, null if no changed file is left
 * to check, or undefined if the whole repo must be checked.
 */
function prettierFiles(files) {
  const bin = join(root, 'node_modules/prettier/bin/prettier.cjs');
  if (files.some((f) => PRETTIER_WHOLE.test(f)) || !existsSync(bin)) return undefined;
  // Git names files from the top of the repository.
  if (git(['rev-parse', '--show-prefix'])?.trim() !== '') return undefined;
  const paths = files
    .filter((f) => !PRETTIER_NEVER.test(f))
    // A deleted file has nothing to check, and Prettier rejects a link that is named.
    .filter((f) => lstatSync(join(root, f), { throwIfNoEntry: false })?.isFile())
    // "./" keeps a name that starts with "-" or "!" a file name.
    .map((f) => `./${f}`);
  if (!paths.length) return null;
  if (paths.join('   ').length > MAX_FILE_ARGS) return undefined;
  // No shell: a file name is never read as a command.
  return { cmd: process.execPath, args: [bin, '--check', '--ignore-unknown', ...paths] };
}

/** The output of a git command, or null if it fails or there is no time left. */
function git(args, env) {
  if (timeLeft() <= 0) return null;
  const r = spawnSync('git', ['-c', 'core.quotePath=false', ...args], {
    cwd: root,
    encoding: 'utf8',
    timeout: gitTimeout(),
    maxBuffer: 64 * 1024 * 1024,
    env: { ...process.env, NoDefaultCurrentDirectoryInExePath: '1', ...env },
  });
  return r.status === 0 ? r.stdout : null;
}

/** A path in the git folder of this worktree. */
function gitPath(name) {
  const p = git(['rev-parse', '--git-path', name])?.trim();
  return p && resolve(root, p);
}

/** The tree object of the work tree as it is now, or null. The real index is not changed. */
function snapshot() {
  const index = gitPath('index');
  if (!index) return null;
  const dir = mkdtempSync(join(tmpdir(), 'ot-format-'));
  try {
    const copy = join(dir, 'index');
    if (existsSync(index)) {
      copyFileSync(index, copy);
      // Git reads a file again if it is not older than the index. An older time
      // on the copy keeps that safety.
      const { atimeMs, mtimeMs } = statSync(index);
      utimesSync(copy, atimeMs / 1000, Math.floor(mtimeMs / 1000) - 1);
    }
    const env = { GIT_INDEX_FILE: copy };
    return git(['add', '-A'], env) === null ? null : (git(['write-tree'], env)?.trim() ?? null);
  } catch {
    return null;
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

/** The files that differ between two trees, or null if git cannot compare them. */
function changedFiles(from, to) {
  const out = git(['diff-tree', '-r', '-z', '--name-only', '--no-renames', from, to]);
  return out === null ? null : out.split('\0').filter(Boolean);
}

/** With no earlier pass, compare with the point where the branch left the main branch. */
function branchPoint() {
  for (const ref of ['origin/HEAD', 'origin/main', 'origin/master']) {
    const base = git(['merge-base', 'HEAD', ref])?.trim();
    if (base) return base;
  }
  return null;
}

/** Stop a check and every process that it started. */
function killTree(child) {
  if (win) {
    // Windows looks for a program in the current folder first. Use the folder of
    // this hook, not the folder of the session.
    spawnSync('taskkill.exe', ['/pid', String(child.pid), '/t', '/f'], {
      cwd: dirname(fileURLToPath(import.meta.url)),
      timeout: 5_000,
    });
    return;
  }
  try {
    process.kill(-child.pid, 'SIGKILL');
  } catch {
    child.kill('SIGKILL');
  }
}

function run(c, timeout) {
  return new Promise((done) => {
    let out = '';
    // With a shell, one string avoids the Node warning about unescaped arguments.
    const [cmd, args] = c.shell ? [[c.cmd, ...c.args].join(' '), []] : [c.cmd, c.args];
    const child = spawn(cmd, args, {
      cwd: c.cwd,
      shell: Boolean(c.shell),
      // A process group, so that killTree can stop the children too.
      detached: !win,
      // Stop cmd.exe from running a npm.cmd planted in the current directory.
      env: { ...process.env, NoDefaultCurrentDirectoryInExePath: '1' },
    });
    const collect = (d) => {
      if (out.length < 100_000) out += d;
    };
    child.stdout.on('data', collect);
    child.stderr.on('data', collect);
    const timer = setTimeout(() => {
      killTree(child);
      // Do not wait for the output to close. A process can survive and hold it open.
      done({ out, timedOut: true });
    }, timeout);
    child.on('error', (error) => {
      clearTimeout(timer);
      done({ error, out });
    });
    child.on('close', (status) => {
      clearTimeout(timer);
      done({ status, out });
    });
  });
}

const stampPath = checks.length ? gitPath(STAMP) : null;

/** The saved trees. The file can be damaged, so only object ids get to git. */
function readStamp() {
  try {
    const saved = JSON.parse(readFileSync(stampPath, 'utf8'));
    if (Object.getPrototypeOf(saved) !== Object.prototype) return {};
    const isId = (v) => /^([0-9a-f]{40}|[0-9a-f]{64})$/.test(v);
    return Object.fromEntries(Object.entries(saved).filter(([, v]) => isId(v)));
  } catch {
    // No earlier pass, or not JSON.
    return {};
  }
}

const stamp = readStamp();
const tree = checks.length ? snapshot() : null;
let base;

/** The check to run, or null if no file that it covers changed. */
function plan(c) {
  if (!tree) return c;
  let files = stamp[c.name] ? changedFiles(stamp[c.name], tree) : null;
  if (!files) {
    base ??= branchPoint();
    files = base && changedFiles(base, tree);
  }
  if (!files) return c;
  if (!files.some(c.covers)) return null;
  const narrowed = c.narrow?.(files);
  return narrowed === undefined ? c : narrowed && { ...c, shell: false, ...narrowed };
}

/** Run one check, if it is needed and there is time for it. */
async function check(c) {
  if (!c) return { passed: true };
  const limit = Math.min(CHECK_MS, timeLeft());
  // The name is the command to suggest: the arguments of a narrowed check can be very long.
  const command = c.narrow ? c.name : [c.cmd, ...c.args].join(' ');
  const noResult = (why) => ({
    timeout: `${c.name} ${why}, so this turn has no ${c.name} result. To check the format, run \`${command}\`.`,
  });
  if (limit <= 0) return noResult('did not start, because the hook had no time left');
  const r = await run(c, limit);
  if (r.timedOut) return noResult(`did not finish in ${Math.ceil(limit / 1000)} s`);
  const missing =
    r.error?.code === 'ENOENT' ||
    r.status === 9009 ||
    /is not recognized as an internal or external command|command not found/i.test(r.out);
  if (missing || r.error) return {};
  if (r.status !== 0) return { failure: `${c.name} failed:\n${r.out.slice(0, 2000)}` };
  return { passed: true };
}

// Ask git about every check first: the git calls block, and the checks run side by side.
const planned = checks.map(plan);
const results = await Promise.all(planned.map(check));
if (tree) {
  for (const [i, c] of checks.entries()) if (results[i].passed) stamp[c.name] = tree;
}
const failures = results.flatMap((r) => r.failure ?? []);
const timeouts = results.flatMap((r) => r.timeout ?? []);

if (stampPath && tree) {
  try {
    writeFileSync(stampPath, JSON.stringify(stamp));
  } catch {
    // A read-only git folder. The next stop runs the checks again.
  }
}

if (failures.length) {
  process.stderr.write(
    `Formatting problems found. Fix them before you finish.\n\n${[...failures, ...timeouts].join('\n\n')}\n`,
  );
  process.exit(2);
}
// Exit code 0 hides stderr. Claude Code and Codex show `systemMessage` to the user.
if (timeouts.length) {
  process.stdout.write(JSON.stringify({ systemMessage: timeouts.join(' ') }), () =>
    process.exit(0),
  );
} else {
  process.exit(0);
}
