// Fails if a variable that the code reads has no row in docs/configuration.md or
// is not in an example file, or if one of those names an OT_ variable that nothing reads.
// `npm test` runs it (check-config-docs.test.mjs). Run it alone: node scripts/check-config-docs.mjs
//
// It reads the source text. It finds a name that is written where it is read, and
// each "OT_..." string in Rust. It does not find a name that the code builds at run time.
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';

const DOC = 'docs/configuration.md';
const ENV = '.env.example';
const COMPOSE_ENV = 'infra/.env.example';
// The settings of the certificate job are in a file of their own.
const ACME_DIR = 'infra/acme/';
const ACME_ENV = 'infra/acme/acme.env.example';
const SCANNED = ['apps', 'packages', 'infra', 'scripts', '.claude/hooks'];
// The test of this script holds reads of names that do not exist.
const OWN_TEST = 'scripts/check-config-docs.test.mjs';

// Names that are not settings of this project: the system, a tool or a test sets them.
const NOT_SETTINGS = new Set([
  'CI', // set by the CI system
  'npm_execpath', // set by npm: the path of its own program
  'npm_lifecycle_event', // set by npm: the name of the script that runs
  'PATH',
  'ComSpec', // set by Windows: the path of cmd.exe
  'SystemRoot', // set by Windows: its folder (apps/web/screenreader/nvda/install.mjs)
  'CARGO_MANIFEST_DIR', // set by Cargo at compile time
  'CARGO_PKG_VERSION',
  'CARGO_INCREMENTAL', // a Cargo variable: scripts/gate.mjs sets it when the disk is low
  'VITEST', // set by Vitest
  'MODE', // set by Vite (--mode)
  'DEV',
  'PROD',
  'SSR',
  'BASE_URL',
  'BEADS_DIR', // a bd variable: another beads folder (.claude/hooks/bd-prime.mjs reads it)
  'CLAUDECODE', // set by Claude Code; the review tool refuses to write then
  'CLAUDE_PROJECT_DIR', // set by Claude Code for its hooks
  'CLAUDE_CONFIG_DIR', // a Claude Code variable: its settings folder (scripts/doctor.mjs reads it)
  'NODE_ENV', // the Node convention; the hook tests set it to `test`
  'GITHUB_OUTPUT', // set by GitHub Actions
  'GITHUB_EVENT_NAME', // set by GitHub Actions (scripts/ci-changes.mjs reads it)
  'OT_TEST_PANIC_CHILD', // apps/api/tests/panic_hook.rs sets it for its own child process
  'OT_E2E_SELECT', // apps/web/e2e/select/run.ts sets it for its own Playwright run
]);

const RUST = [
  // `get` is the lookup closure in config.rs. A `.get(...)` method call is something else.
  /(?:\b(?:lookup|var|var_os|env!|option_env!)|(?<!\.)\bget)\(\s*"([A-Z][A-Z0-9_]*)"/g,
  /"(OT_[A-Z0-9_]+)"/g,
];
const SCRIPT = [/\b(?:process|import\.meta)\.env(?:\.|\[\s*['"])([A-Za-z_]\w*)/g];
const SHELL = [/\$\{?(OT_[A-Z0-9_]+)/g]; // other shell variables are local to the script
const COMPOSE = [/(?<!\$)(?:\$\$)*\$\{?([A-Za-z_]\w*)/g];
const CADDY = [/\{\$([A-Za-z_]\w*)/g, /\{env\.([A-Za-z_]\w*)\}/g];

const isCompose = (file) => /(^|\/)compose[^/]*\.ya?ml$/.test(file);

function patternsFor(file) {
  if (isCompose(file)) return COMPOSE;
  if (/(^|\/)Caddyfile$/.test(file)) return CADDY;
  if (file.endsWith('.rs')) return RUST;
  if (file.endsWith('.sh')) return SHELL;
  if (/\.(ts|js|mjs|cjs|svelte|astro)$/.test(file)) return SCRIPT;
  return [];
}

/** The names in an example file: `NAME=value`, also when the line is commented out. */
function exampleNames(text) {
  return new Set([...text.matchAll(/^(?:#\s*)?([A-Z][A-Z0-9_]*)=/gm)].map((m) => m[1]));
}

/** Table rows of the document, by name: `| `NAME` | meaning | default | example | secret |`. */
function docRows(text) {
  const rows = new Map();
  for (const line of text.split('\n')) {
    const name = /^\|\s*`([A-Z][A-Z0-9_]*)`\s*\|/.exec(line)?.[1];
    if (!name) continue;
    const cells = line
      .trim()
      .split(/(?<!\\)\|/)
      .slice(1, -1)
      .map((cell) => cell.trim());
    rows.set(name, cells);
  }
  return rows;
}

/** Returns one line for each problem. */
export function check({ sources, doc, env, composeEnv, acmeEnv = '' }) {
  const rows = docRows(doc);
  const examples = {
    [ENV]: exampleNames(env),
    [COMPOSE_ENV]: exampleNames(composeEnv),
    [ACME_ENV]: exampleNames(acmeEnv),
  };
  const problems = [];
  const read = new Set();
  const reported = new Set();
  for (const { file, text } of sources) {
    const patterns = patternsFor(file);
    for (const name of patterns.flatMap((p) => [...text.matchAll(p)].map((m) => m[1]))) {
      read.add(name);
      if (NOT_SETTINGS.has(name)) continue;
      // The certificate job reads acme.env. Compose takes its variables from infra/.env, so
      // they must be in that example. Other code can use .env or infra/.env:
      // infra/compose-test.sh reads the Compose variables.
      const required = file.startsWith(ACME_DIR) ? ACME_ENV : isCompose(file) ? COMPOSE_ENV : null;
      const listed = required
        ? examples[required].has(name)
        : examples[ENV].has(name) || examples[COMPOSE_ENV].has(name);
      const report = (problem) => {
        // One report for each name, also when many files read it.
        if (!reported.has(`${name} ${problem}`)) problems.push(`${name} (${file}): ${problem}`);
        reported.add(`${name} ${problem}`);
      };
      if (!rows.has(name)) report(`no row in ${DOC}`);
      if (!listed) report(`not in ${required ?? ENV}`);
    }
  }
  for (const [name, cells] of rows) {
    if (cells.length !== 5 || cells.some((c) => !c) || !/^(Yes|No)\b/.test(cells[4])) {
      problems.push(
        `${name}: the row in ${DOC} needs meaning, default, example and secret (Yes or No)`,
      );
    }
  }
  for (const [where, names] of [[DOC, rows.keys()], ...Object.entries(examples)]) {
    for (const name of names) {
      if (name.startsWith('OT_') && !read.has(name)) {
        problems.push(`${name}: in ${where}, but no code reads it`);
      }
    }
  }
  return problems;
}

/** The files of this repository that `check` needs. */
export function readRepository() {
  const root = new URL('../', import.meta.url);
  const text = (file) => readFileSync(new URL(file, root), 'utf8').replaceAll('\r\n', '\n');
  const files = execFileSync(
    'git',
    ['ls-files', '--cached', '--others', '--exclude-standard', '--', ...SCANNED],
    { cwd: fileURLToPath(root), encoding: 'utf8' },
  )
    .split('\n')
    .filter(
      (file) => file !== OWN_TEST && patternsFor(file).length && existsSync(new URL(file, root)),
    );
  return {
    sources: files.map((file) => ({ file, text: text(file) })),
    doc: text(DOC),
    env: text(ENV),
    composeEnv: text(COMPOSE_ENV),
    acmeEnv: text(ACME_ENV),
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const problems = check(readRepository());
  for (const problem of problems) console.error(problem);
  if (problems.length) process.exit(1);
  console.log(`Every variable is in ${DOC} and in an example file.`);
}
