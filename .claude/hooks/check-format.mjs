// Stop hook: before an agent finishes, check formatting of the parts of the
// repo that exist. Exit code 2 sends the output back to the agent to fix.
// Each check runs only when its project files exist, so this is safe in an
// empty or partial repo. A tool that is not installed is skipped (CI checks it).
import { existsSync, readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { readEvent } from './lib.mjs';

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

const failures = [];
for (const c of checks) {
  const r = spawnSync(c.cmd, c.args, {
    cwd: c.cwd,
    encoding: 'utf8',
    shell: Boolean(c.shell),
    timeout: 120_000,
    // Stop cmd.exe from running a npm.cmd planted in the current directory.
    env: { ...process.env, NoDefaultCurrentDirectoryInExePath: '1' },
  });
  const out = `${r.stdout ?? ''}${r.stderr ?? ''}`;
  const missing =
    r.error?.code === 'ENOENT' ||
    r.status === 9009 ||
    /is not recognized as an internal or external command|command not found/i.test(out);
  if (missing || r.error) continue;
  if (r.status !== 0) failures.push(`${c.name} failed:\n${out.slice(0, 2000)}`);
}

if (failures.length) {
  process.stderr.write(
    `Formatting problems found. Fix them before you finish.\n\n${failures.join('\n\n')}\n`,
  );
  process.exit(2);
}
process.exit(0);
