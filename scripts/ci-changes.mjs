// Finds the CI jobs that the changes of a pull request cannot affect (docs/building.md,
// "Jobs that a pull request skips"). The `changes` job of .github/workflows/ci.yml runs it and
// writes the output `skip`. Only Node.js built-in modules, so it needs no `npm ci`.
//
// The filter fails closed. A file that no rule names affects every job. A job is skipped only
// when every changed file has a rule that leaves the job out. A push to main and a release
// skip nothing.
//
//   node scripts/ci-changes.mjs
import { execFileSync } from 'node:child_process';
import { appendFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

// The jobs that a pull request can skip. The secret scan and the content job are not in the
// list: they always run. ADR-0008 section 14, CI job rule 2 requires this for the content job.
// The secret scan job has no skip test.
export const JOBS = [
  'rust-test',
  'rust-check',
  'rust-deps',
  'web-test',
  'web-build',
  'e2e-shard',
  'e2e-timing',
  'e2e-api',
  'caddy-image',
  'caddy',
  'infra-tests',
  'api-image',
];

const RUST = ['rust-test', 'rust-check'];
// A document that only a Rust test reads cannot change a result of `rust-check`.
const RUST_TEST = ['rust-test'];
// The jobs that use the web app or its content packs.
const WEB = ['web-test', 'web-build', 'e2e-shard', 'e2e-timing', 'e2e-api', 'caddy-image'];
// The jobs that use the Rust code of the API. `web-test` checks its settings (test:config).
const API = [...RUST, 'api-image', 'e2e-api', 'caddy-image', 'web-test'];

// The files of the software factory. `Web tests` runs their tests, and `Web checks` formats and
// lints them. No other job runs them. scripts/ci-changes.test.mjs fails if code of another job
// names one of these scripts. A script that no rule names affects every job. Do not add a script
// that a CI job runs, for example gate.mjs, or this script, which decides which jobs run.
//
// Put a new factory script and its test in scripts/factory/. One rule covers the folder, and
// `test:scripts` runs each test in it, so neither this script nor package.json changes.
const FACTORY = ['web-test', 'web-build'];
const FACTORY_SCRIPTS = [
  'bead',
  'bead-result',
  'check-pr-labels',
  'claude-launch',
  'claude-workflow',
  'cleanup-apply',
  'cleanup-plan',
  'dispatch-candidates',
  'doctor',
  'factory-status',
  'local-gates',
  'mockup-view',
  'queue',
  'queue-exec',
  'queue-merge',
  'queue-park',
  'queue-questions',
  'queue-runner',
  'queue-sessions',
  'queue-signals',
  'queue-sources',
  'queue-start',
  'queue-store',
  'release-notes',
  'remove-folder',
  'tool-debt',
  'usage-limits',
].join('|');

// `[pattern, jobs that the file can affect]`. The first pattern that matches wins. A test or a
// build reads some documents, so those rules come before the rule for all other documents.
// scripts/ci-changes.test.mjs fails if code names a file that these rules hide from its job.
const RULES = [
  [/^docs\/configuration\.md$/, [...RUST, 'web-test']],
  // The specs and legal texts whose content a test or a build uses have their own rules. The
  // content validator reads romanization.md, kinship.md and keyboard.md, also in the web build.
  [/^docs\/specs\/(romanization|kinship|keyboard)\.md$/, WEB],
  [/^docs\/specs\/lessons\.md$/, ['web-test']],
  [/^docs\/specs\/progress\.md$/, RUST_TEST],
  [/^docs\/legal\/alpha-1-privacy-note\.md$/, WEB],
  [/^docs\/legal\/reviewer-notice\.md$/, [...RUST_TEST, 'web-test']],
  [/^docs\/(factory|review-rules)\.md$/, ['web-test']],
  [/^docs\/adr\/0008-content-schema\.md$/, ['web-test']],
  [/^(CLAUDE|AGENTS)\.md$/, ['web-test']],
  [/^\.(claude|agents|codex)\/.*\.(md|toml)$/, ['web-test']],
  // The skills, hooks and settings of the agents. Prettier skips .agents/ and .codex/
  // (.prettierignore), and ESLint reads no JSON or YAML, so `Web checks` does not read these.
  [/^\.(agents|codex)\/.*\.(json|yaml)$/, ['web-test']],
  [/^\.(claude|agents|codex)\/.*\.(mjs|json|yaml)$/, FACTORY],
  [new RegExp(`^scripts/(${FACTORY_SCRIPTS})(\\.test)?\\.mjs$`), FACTORY],
  [/^scripts\/factory\/.*\.mjs$/, FACTORY],
  // No CI job runs or lints these.
  [/^scripts\/(test_)?factory[-_]usage\.py$/, []],
  // The design standard. The tests of packages/design-tokens compare the generated tables of
  // `reference/` with a new run of the generator, and the value tables of the chapters with the
  // token data (ADR-0021, section 6).
  [/^docs\/design-standard\/.*\.md$/, ['web-test']],
  [/^(docs|design|spikes)\/.*\.md$/, []],
  // Design mockups. packages/lang-te reads the keyboard design, so no rule names it.
  [/^design\/(?!keyboard\/).*\.html$/, []],
  [/^(README|CONTRIBUTING|CODE_OF_CONDUCT|SECURITY)\.md$/, []],
  [/^content\/(review|te)\//, WEB],
  [/^apps\/api\/Cargo\.toml$/, [...API, 'rust-deps']],
  [/^(apps\/api\/.*\.(rs|sql)|\.sqlx\/.*)$/, API],
  [/^apps\/(web|site)\//, WEB],
];

/** The jobs that a change of one file can affect. */
export function affects(file) {
  return RULES.find(([pattern]) => pattern.test(file))?.[1] ?? JOBS;
}

/** The jobs that no file of the change can affect. An empty list of files skips nothing. */
export function skipped(files) {
  if (files.length === 0) return [];
  const run = new Set(files.flatMap(affects));
  return JOBS.filter((job) => !run.has(job));
}

/**
 * The files that the pull request changes. The checkout of a pull request is the test merge
 * commit, so its first parent is the base branch. A rename gives the old and the new path.
 * scripts/local-gates.mjs gives other revisions.
 */
export function changedFiles(cwd, revisions = ['HEAD^1', 'HEAD']) {
  const args = ['diff', '--no-renames', '--name-only', '-z', ...revisions];
  return execFileSync('git', args, { cwd, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 })
    .split('\0')
    .filter(Boolean);
}

function main() {
  const skip =
    process.env.GITHUB_EVENT_NAME === 'pull_request' ? skipped(changedFiles(process.cwd())) : [];
  console.log(`Skipped jobs: ${skip.join(', ') || 'none'}`);
  // Commas on both ends, so that `contains(skip, ',<job>,')` matches a whole job id only.
  const line = `skip=,${skip.join(',')},\n`;
  if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, line);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
