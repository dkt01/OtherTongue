// Check the local development tools. Run: npm run doctor (or node scripts/doctor.mjs)
// Works on Windows, macOS and Linux. Changes nothing.
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const win = process.platform === 'win32';

// The Node.js range lives in one place: package.json "engines.node".
const nodeRange = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'))
  .engines.node;

/** True if version "x.y.z" satisfies a range made of "^x.y.z" and ">=x.y.z" parts joined by "||". */
function satisfies(version, range) {
  const v = version.replace(/^v/, '').split('.').map(Number);
  const cmp = (a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2];
  return range.split('||').some((part) => {
    const m = part.trim().match(/^(\^|>=)(\d+)\.(\d+)\.(\d+)$/);
    if (!m) return false;
    const min = [Number(m[2]), Number(m[3]), Number(m[4])];
    return m[1] === '>=' ? cmp(v, min) >= 0 : v[0] === min[0] && cmp(v, min) >= 0;
  });
}

const checks = [
  { name: 'Git', cmd: 'git', args: ['--version'], required: true },
  { name: 'Node.js', cmd: 'node', args: ['--version'], required: true, range: nodeRange },
  { name: 'npm', cmd: 'npm', args: ['--version'], required: true },
  { name: 'rustup', cmd: 'rustup', args: ['--version'], required: true },
  { name: 'cargo', cmd: 'cargo', args: ['--version'], required: true },
  // The DNS updater tests in `npm test` start `sh`, which calls `curl`.
  // Not every `sh` knows --version, so run a command. No shell wrapper: it would split it.
  {
    name: 'sh',
    cmd: 'sh',
    args: ['-c', 'echo found'],
    shell: false,
    required: true,
    note: 'on Windows, use Git Bash',
  },
  { name: 'curl', cmd: 'curl', args: ['--version'], required: true },
  // The certificate job tests in `npm test` make throwaway certificates.
  { name: 'openssl', cmd: 'openssl', args: ['version'], required: true },
  {
    name: 'pre-commit',
    cmd: 'pre-commit',
    args: ['--version'],
    required: true,
    note: 'pip install pre-commit && pre-commit install',
  },
  {
    name: 'Docker',
    cmd: 'docker',
    args: ['--version'],
    required: false,
    note: 'needed for PostgreSQL (API and cargo test) and the full stack',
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

if (import.meta.url === `file://${process.argv[1]?.replace(/\\/g, '/').replace(/^\/?/, '/')}`) {
  let failed = false;
  for (const c of checks) {
    const r = spawnSync(c.cmd, c.args, { encoding: 'utf8', shell: c.shell ?? win });
    const out = `${r.stdout ?? ''}`.trim().split('\n')[0];
    const ok = r.status === 0 && out;
    const wrongVersion = ok && c.range && !satisfies(out, c.range);
    const mark = ok && !wrongVersion ? 'OK  ' : c.required ? 'FAIL' : 'WARN';
    if (mark === 'FAIL') failed = true;
    const detail = !ok
      ? `not found${c.note ? ` (${c.note})` : ''}`
      : wrongVersion
        ? `${out} — need ${c.range}`
        : out;
    console.log(`${mark} ${c.name.padEnd(11)} ${detail}`);
  }
  process.exit(failed ? 1 : 0);
}
