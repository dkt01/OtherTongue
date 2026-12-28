// Check the local development tools. Run: npm run doctor (or node scripts/doctor.mjs)
// With --dispatch, print only the model line that /dispatch shows before a launch.
// Works on Windows, macOS and Linux. Changes nothing.
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, realpathSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { brokenBrowsers, playwright, registryDir } from './playwright-browsers.mjs';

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

// The model and effort of the bead sessions that /dispatch starts (human decision 2026-12-13,
// docs/factory.md section 6). The launch command in .claude/skills/dispatch/SKILL.md uses the same values.
export const DISPATCH_PIN = { model: 'sonnet', effort: 'medium' };

// The model that the `sonnet` alias starts now. Change it when a new Sonnet model releases.
const PIN_MODEL_ID = 'claude-sonnet-5-6';

/**
 * The report line that compares the pin with the user default of Claude Code.
 * `project` holds the project settings, the highest precedence first.
 * Effort rules: https://code.claude.com/docs/en/model-config, "Adjust effort level".
 */
export function dispatchLine(settings, env, project = []) {
  const pin = `pin --model ${DISPATCH_PIN.model} --effort ${DISPATCH_PIN.effort}`;
  const line = (mark, text) => `${mark.padEnd(4)} ${'Dispatch'.padEnd(11)} ${pin}; ${text}`;

  // This variable is stronger than the --effort flag. An "env" entry of a settings file
  // replaces the shell value.
  const forced = [...project, settings, { env }]
    .map((source) => source?.env?.CLAUDE_CODE_EFFORT_LEVEL)
    .find((value) => value !== undefined);
  if (forced && forced !== DISPATCH_PIN.effort) {
    return line('WARN', `CLAUDE_CODE_EFFORT_LEVEL=${forced} overrides the pinned effort`);
  }
  if ([settings, ...project].includes(null)) return line('WARN', 'cannot read a settings file');

  const model = env.ANTHROPIC_MODEL ?? settings.model;
  const base = model?.replace(/(-\d{8})?(\[.*\])?$/, ''); // Without a date and "[1m]".
  if (base !== DISPATCH_PIN.model && base !== PIN_MODEL_ID) {
    return line('WARN', `user default differs (model ${model ?? 'not set'})`);
  }
  // Claude Code saves the effort for each model in "modelSettings". In the user file, it ignores
  // the top-level "effortLevel" key for this model (same page). The model default is medium.
  const saved = settings.modelSettings?.[model] ?? settings.modelSettings?.[PIN_MODEL_ID];
  const effort = forced || saved?.effortLevel || 'medium';
  if (effort !== DISPATCH_PIN.effort) {
    return line('WARN', `user default differs (effort ${effort})`);
  }
  return line('OK', 'user default is the same');
}

/** The settings in a file: {} if there is no file, null if it cannot be read. */
function readSettings(file) {
  try {
    return JSON.parse(readFileSync(file, 'utf8'));
  } catch (error) {
    return error.code === 'ENOENT' ? {} : null;
  }
}

// Each tool that a local gate needs must be here (scripts/doctor.test.mjs).
export const checks = [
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
  // Ask `sh` for these tools: Windows has a different timeout.exe, and its own tar.
  {
    name: 'timeout',
    cmd: 'sh',
    args: ['-c', 'command -v timeout'],
    shell: false,
    required: true,
    note: 'needed by npm test; on macOS it comes from GNU coreutils',
  },
  {
    name: 'tar',
    cmd: 'sh',
    args: ['-c', 'command -v tar'],
    shell: false,
    required: true,
    note: 'needed by the upgrade tests in npm test',
  },
  {
    name: 'pre-commit',
    cmd: 'pre-commit',
    args: ['--version'],
    required: true,
    note: 'pip install pre-commit && pre-commit install',
  },
  // Optional tools that local gates need (scripts/local-gates.mjs). Some of these gates run for
  // every change. gitleaks is not in the list: pre-commit installs it.
  {
    name: 'sqlx-cli',
    cmd: 'sqlx',
    args: ['--version'],
    required: false,
    note: 'needed by the migration and query data gates: docs/building.md, "Migrations and query data"',
  },
  {
    name: 'cargo-deny',
    cmd: 'cargo',
    args: ['deny', '--version'],
    required: false,
    note: 'needed by the Rust dependency gate: cargo install cargo-deny --locked',
  },
  {
    name: 'oasdiff',
    cmd: 'oasdiff',
    args: ['--version'],
    required: false,
    note: 'needed by the API contract gates: docs/building.md, "API contract check"',
  },
  {
    name: 'python3',
    cmd: 'python3',
    args: ['--version'],
    required: false,
    note: 'every change needs the TTS tool test gate: command name python3, version 3.11 or later',
  },
  {
    name: 'sha256sum',
    cmd: 'sh',
    args: ['-c', 'command -v sha256sum'],
    shell: false,
    required: false,
    note: 'needed by the audio mirror test gate',
  },
  {
    name: 'Docker',
    cmd: 'docker',
    args: ['--version'],
    required: false,
    note: 'needed for PostgreSQL (API and cargo test), the full stack and the image, Caddy and infra test gates',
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

// import.meta.url has no symbolic links, so remove them from argv[1] too.
if (process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) {
  const claudeDir = process.env.CLAUDE_CONFIG_DIR ?? join(homedir(), '.claude');
  const line = dispatchLine(
    readSettings(join(claudeDir, 'settings.json')),
    process.env,
    ['settings.local.json', 'settings.json'].map((name) =>
      readSettings(new URL(`../.claude/${name}`, import.meta.url)),
    ),
  );
  if (process.argv.includes('--dispatch')) {
    console.log(line);
    process.exit(0);
  }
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
  // A line shows only for a half-finished install. Without `npm ci`, there is no check.
  const core = playwright();
  const root = registryDir();
  for (const { name } of core && root ? brokenBrowsers(root, core.browsers) : []) {
    console.log(
      `WARN ${'Playwright'.padEnd(11)} half-finished install of ${name}: node scripts/playwright-browsers.mjs --repair`,
    );
  }
  // Only contributors who use Claude Code need the line.
  if (existsSync(claudeDir)) console.log(line);
  process.exit(failed ? 1 : 0);
}
