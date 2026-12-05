// Stop hook: before an agent finishes, check formatting of the parts of the
// repo that exist. Exit code 2 sends the output back to the agent to fix.
// Each check runs only when its project files exist, so this is safe in an
// empty or partial repo.
import { existsSync, readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { readEvent } from './lib.mjs';

const event = await readEvent();
// Do not loop: if this hook already made the agent continue once, stop.
if (event.stop_hook_active) process.exit(0);

const root = process.env.CLAUDE_PROJECT_DIR || event.cwd || process.cwd();
const checks = [];

if (existsSync(join(root, 'Cargo.toml')) || existsSync(join(root, 'apps/api/Cargo.toml'))) {
  const cwd = existsSync(join(root, 'Cargo.toml')) ? root : join(root, 'apps/api');
  checks.push({ name: 'cargo fmt', cmd: 'cargo', args: ['fmt', '--all', '--', '--check'], cwd });
}

const pkgPath = join(root, 'package.json');
if (existsSync(pkgPath)) {
  try {
    const pkg = JSON.parse(readFileSync(pkgPath, 'utf8'));
    if (pkg.scripts?.['format:check']) {
      checks.push({ name: 'npm run format:check', cmd: 'npm', args: ['run', '-s', 'format:check'], cwd: root });
    }
  } catch {
    // Bad package.json is reported by other tools.
  }
}

const failures = [];
for (const c of checks) {
  const r = spawnSync(c.cmd, c.args, { cwd: c.cwd, encoding: 'utf8', shell: process.platform === 'win32' });
  if (r.error) continue; // Tool not installed: CI will catch it.
  if (r.status !== 0) failures.push(`${c.name} failed:\n${(r.stdout + r.stderr).slice(0, 2000)}`);
}

if (failures.length) {
  process.stderr.write(`Formatting problems found. Fix them before you finish.\n\n${failures.join('\n\n')}\n`);
  process.exit(2);
}
process.exit(0);
