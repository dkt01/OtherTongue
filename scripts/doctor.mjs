// Check the local development tools. Run: npm run doctor (or node scripts/doctor.mjs)
// Works on Windows, macOS and Linux. Changes nothing.
import { spawnSync } from 'node:child_process';

const win = process.platform === 'win32';
const checks = [
  { name: 'Git', cmd: 'git', args: ['--version'], required: true },
  { name: 'Node.js', cmd: 'node', args: ['--version'], required: true, min: [20, 19] },
  { name: 'npm', cmd: 'npm', args: ['--version'], required: true },
  { name: 'rustup', cmd: 'rustup', args: ['--version'], required: true },
  { name: 'cargo', cmd: 'cargo', args: ['--version'], required: true },
  {
    name: 'Docker',
    cmd: 'docker',
    args: ['--version'],
    required: false,
    note: 'needed for PostgreSQL and the full stack (Phase 2)',
  },
  {
    name: 'pre-commit',
    cmd: 'pre-commit',
    args: ['--version'],
    required: false,
    note: 'pip install pre-commit && pre-commit install',
  },
  {
    name: 'GitHub CLI',
    cmd: 'gh',
    args: ['--version'],
    required: false,
    note: 'agents use it to open PRs',
  },
  {
    name: 'beads',
    cmd: 'bd',
    args: ['--version'],
    required: false,
    note: 'issue tracker used by agents',
  },
];

let failed = false;
for (const c of checks) {
  const r = spawnSync(c.cmd, c.args, { encoding: 'utf8', shell: win });
  const out = `${r.stdout ?? ''}`.trim().split('\n')[0];
  const ok = r.status === 0 && out;
  let tooOld = false;
  if (ok && c.min) {
    const [maj, min] = out.replace(/^v/, '').split('.').map(Number);
    tooOld = maj < c.min[0] || (maj === c.min[0] && min < c.min[1]);
  }
  const mark = ok && !tooOld ? 'OK  ' : c.required ? 'FAIL' : 'WARN';
  if (mark === 'FAIL') failed = true;
  const detail = !ok
    ? `not found${c.note ? ` (${c.note})` : ''}`
    : tooOld
      ? `${out} — need ${c.min.join('.')} or later`
      : out;
  console.log(`${mark} ${c.name.padEnd(11)} ${detail}`);
}
process.exit(failed ? 1 : 0);
