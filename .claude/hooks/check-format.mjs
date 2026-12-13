// Stop hook: before an agent finishes, check formatting of the parts of the
// repo that exist. Exit code 2 sends the output back to the agent to fix.
// Each check runs only when its project files exist, so this is safe in an
// empty or partial repo. A tool that is not installed is skipped (CI checks it).
//
// A check runs only when a file that it covers changed since it last passed.
// The hook writes the work tree (with untracked files) to a git tree object and
// compares it with the tree of the last pass, so a commit does not hide a change.
// If git cannot answer, the check runs.
import {
  copyFileSync,
  existsSync,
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

// The files that can change the result of each check.
const CARGO_FILES = /(\.rs|(^|\/)(Cargo\.toml|\.?rustfmt\.toml|rust-toolchain(\.toml)?))$/;
// Not *.md: .prettierignore excludes it.
const PRETTIER_FILES =
  /(\.([cm]?[jt]s|[jt]sx|json[5c]?|ya?ml|s?css|less|html?|svelte|astro|vue|graphql|gql|hbs|handlebars)|(^|\/)(\.prettierrc|\.prettierignore|\.editorconfig|\.gitignore|\.babelrc|\.swcrc))$/i;

const STAMP = 'ot-format-check.json';
// The hook entry in settings.json has a timeout of 150 s. Both checks share this.
// Only the tests pass --timeout-ms.
const timeoutArg = process.argv.find((a) => a.startsWith('--timeout-ms='));
const TIMEOUT_MS = Number(timeoutArg?.split('=')[1]) || 120_000;

const event = await readEvent();
// Do not loop: if this hook already made the agent continue once, stop.
if (event.stop_hook_active) process.exit(0);

// Codex sets no project variable, and its session folder can be a subfolder.
const here = event.cwd || process.cwd();
const top = spawnSync('git', ['rev-parse', '--show-toplevel'], { cwd: here, encoding: 'utf8' });
const root = process.env.CLAUDE_PROJECT_DIR || top.stdout?.trim() || here;
const win = process.platform === 'win32';
const checks = [];

const cargoDir = [root, join(root, 'apps/api')].find((d) => existsSync(join(d, 'Cargo.toml')));
if (cargoDir) {
  checks.push({
    name: 'cargo fmt',
    files: CARGO_FILES,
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
        files: PRETTIER_FILES,
        cmd: 'npm',
        args: ['run', '-s', 'format:check'],
        cwd: root,
        shell: win,
      });
    }
  } catch {
    // Bad package.json is reported by other tools.
  }
}

function git(args, env) {
  const r = spawnSync('git', ['-c', 'core.quotePath=false', ...args], {
    cwd: root,
    encoding: 'utf8',
    timeout: 20_000,
    maxBuffer: 64 * 1024 * 1024,
    env: { ...process.env, NoDefaultCurrentDirectoryInExePath: '1', ...env },
  });
  return r.status === 0 ? r.stdout.trim() : null;
}

/** A path in the git folder of this worktree. */
function gitPath(name) {
  const p = git(['rev-parse', '--git-path', name]);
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
    return git(['add', '-A'], env) === null ? null : git(['write-tree'], env);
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
    const base = git(['merge-base', 'HEAD', ref]);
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
    let timedOut = false;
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
      timedOut = true;
      killTree(child);
    }, timeout);
    child.on('error', (error) => {
      clearTimeout(timer);
      done({ error, out, timedOut });
    });
    child.on('close', (status) => {
      clearTimeout(timer);
      done({ status, out, timedOut });
    });
  });
}

const stampPath = checks.length ? gitPath(STAMP) : null;
let stamp = {};
try {
  stamp = JSON.parse(readFileSync(stampPath, 'utf8')) ?? {};
} catch {
  // No earlier pass, or a damaged file.
}
const tree = checks.length ? snapshot() : null;
let base;

function needsRun(c) {
  if (!tree) return true;
  let files = stamp[c.name] ? changedFiles(stamp[c.name], tree) : null;
  if (!files) {
    base ??= branchPoint();
    files = base && changedFiles(base, tree);
  }
  return !files || files.some((f) => c.files.test(f));
}

const failures = [];
const timeouts = [];
const deadline = Date.now() + TIMEOUT_MS;
for (const c of checks) {
  if (needsRun(c)) {
    const limit = Math.max(deadline - Date.now(), 1);
    const r = await run(c, limit);
    if (r.timedOut) {
      timeouts.push(
        `${c.name} did not finish in ${Math.round(limit / 1000)} s, so this turn has no ${c.name} result. Run it yourself.`,
      );
      continue;
    }
    const missing =
      r.error?.code === 'ENOENT' ||
      r.status === 9009 ||
      /is not recognized as an internal or external command|command not found/i.test(r.out);
    if (missing || r.error) continue;
    if (r.status !== 0) {
      failures.push(`${c.name} failed:\n${r.out.slice(0, 2000)}`);
      continue;
    }
  }
  if (tree) stamp[c.name] = tree;
}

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
