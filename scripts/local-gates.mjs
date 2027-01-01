// Prints the local gates that the changes of this worktree need, and the gates that they do not
// need, each with its reason (docs/building.md, "Local gates for the changed files"). The rules
// use the CI rules of scripts/ci-changes.mjs by default. It runs no gate. Only Node.js built-in
// modules, so it needs no `npm ci`.
//
//   node scripts/local-gates.mjs [--base <git ref>] [--pr-base <git ref>]
//
// `--base` selects the changed files. The content and API rules compare with the base of the PR,
// as CI does: `--pr-base`, or else `--base` if it is another branch, or else origin/main. So a fix
// round with `--base <reviewed head>` does not treat the new records of the PR as published.
import { execFileSync } from 'node:child_process';
import { lstatSync, readFileSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

import { affects, changedFiles } from './ci-changes.mjs';
import { room } from './gate-room.mjs';

const WORKFLOW = '.github/workflows/ci.yml';

const CADDY_IMAGE =
  'caddy:2.11.9@sha256:4851e54a46b206517c574821bb5cc67f170d2156041e9fbc4c9193b45e84a75b';

// Git Bash rewrites a container path that is an argument of its own, also in `-v`. With a wrong
// `-v`, the check reads the Caddyfile of the image and passes. So the local gate uses `--mount`
// and `sh -c`, which Git Bash and PowerShell leave as they are. CI keeps the shorter form.
const caddy = (run) => [
  ['caddy'],
  `docker run --rm --mount "type=bind,source=$PWD/infra/caddy,target=/etc/caddy,readonly" ${CADDY_IMAGE} sh -c "${run}"`,
  `docker run --rm -v "$PWD/infra/caddy:/etc/caddy:ro" ${CADDY_IMAGE} ${run}`,
];

const E2E_SHARD_CI =
  'npm run test:e2e:shard -- ${{ matrix.projects }} --fully-parallel --workers=3 --shard=${{ matrix.shard }}/${{ matrix.total }}';
const E2E_TIMING_CI =
  'npm run test:e2e -- --project=fold-time --project=tti --project=keyboard-timing --no-deps --workers=1';

// `[CI jobs that run the command, command, ...CI steps]`. A gate is needed when a changed file can
// affect one of its jobs. An empty list is a gate of a job that CI never skips. `<base>` is the
// merge base of `--base`. `<pr-base>` is the merge base of the PR base. `<image>` is the Caddy
// image of this worktree. A CI step is a `run:` of ci.yml that the gate stands for and that differs
// from the command. A one-line step is its text. A longer script is `<step name> #<digest of the
// script>`: a change of the script changes the digest, so check the gate again. The test prints the
// new one.
export const GATES = [
  [['rust-check'], 'cargo fmt --all -- --check'],
  // Through gate.mjs, so that each takes a heavy gate slot. The CI step is the bare command.
  [
    ['rust-check'],
    'node scripts/gate.mjs cargo clippy --all-targets --locked -- -D warnings',
    'cargo clippy --all-targets --locked -- -D warnings',
  ],
  [['rust-test'], 'node scripts/gate.mjs cargo test --locked', 'cargo test --locked'],
  [
    ['rust-check'],
    'sqlx migrate run --source apps/api/migrations && sqlx migrate revert --source apps/api/migrations --target-version 0 && sqlx migrate run --source apps/api/migrations # deletes the data of the DATABASE_URL database',
    'Migrations apply, revert and apply again #34c99b81',
  ],
  [['rust-check'], 'cargo sqlx prepare --check --workspace -- --all-targets --locked'],
  [
    ['rust-check'],
    'curl --fail http://127.0.0.1:8080/api/openapi.json -o packages/api-client/openapi.json # start the API first',
    'Start the API on a reverted schema, check the migrations and fetch the OpenAPI document #edafa227',
  ],
  [['rust-check'], 'npm run test:api-contract'],
  [
    ['rust-check'],
    'mkdir -p scratchpad && git show <pr-base>:packages/api-client/openapi.json > scratchpad/base-openapi.json && node scripts/api-contract.mjs scratchpad/base-openapi.json packages/api-client/openapi.json',
    'No breaking API change inside a path prefix #75af2aa8',
  ],
  [
    ['rust-check'],
    'npm run generate -w packages/api-client && npm run check:generated -w packages/api-client',
    'Generate and type-check the TypeScript API client #17642c07',
  ],
  [
    ['rust-check'],
    'git add --intent-to-add packages/api-client && git diff --exit-code -- packages/api-client',
    'The committed API client matches the API #ab9c0d9c',
  ],
  [['rust-deps'], 'cargo deny check advisories licenses bans sources'],
  [['web-build'], 'npm audit --omit=dev --audit-level=moderate'],
  [['web-build'], 'npm run format:check'],
  [['web-build'], 'npm run lint'],
  [['web-build'], 'node scripts/check-token-names.mjs'],
  [['web-build'], 'npm run check'],
  [['web-test'], 'npm test'],
  [['web-build'], 'npm run build'],
  [['web-build'], 'node scripts/check-bundle-size.mjs'],
  [['web-build'], 'node scripts/check-precache.mjs'],
  [['web-build'], 'node scripts/check-font-glyphs.mjs'],
  [['web-build'], 'node scripts/check-font-files.mjs'],
  [['web-build'], 'node scripts/check-icons.mjs'],
  [
    ['e2e-shard', 'e2e-timing'],
    'npm run test:e2e:select -- --base <base>',
    E2E_SHARD_CI,
    E2E_TIMING_CI,
  ],
  [['e2e-api'], 'npm run test:e2e:api'],
  [
    ['api-image'],
    'docker build -f apps/api/Dockerfile -t othertongue-api .',
    'Build the API image #011581dd',
  ],
  [
    ['caddy-image'],
    'npm run build -w apps/web && docker build --platform linux/amd64 -f infra/caddy/Dockerfile -t <image> . && CADDY_TEST_IMAGE=<image> sh infra/compose-test.sh',
    'npm run build -w apps/web',
    'Test the Compose stack #72eefb20',
  ],
  // After the two web builds above: a change of the API only runs the second one.
  [['web-build', 'caddy-image'], 'node scripts/check-playground-absent.mjs'],
  // After the Compose gate, which has the same job and builds the image.
  [['caddy-image'], 'OT_STACK_IMAGE=<image> npm run test:e2e:stack', 'npm run test:e2e:stack'],
  [['infra-tests'], 'sh infra/acme/test.sh'],
  [['infra-tests'], 'sh infra/backup/test.sh'],
  [['infra-tests'], 'sh infra/audio-mirror/test.sh'],
  caddy('caddy validate --config /etc/caddy/Caddyfile'),
  caddy('caddy fmt --diff /etc/caddy/Caddyfile'),
  // Through pre-commit, which installs gitleaks. The CI step is a script that downloads it.
  [[], 'pre-commit run gitleaks-history --hook-stage manual --all-files', 'Run gitleaks #90a95d4b'],
  [[], 'npm run content:validate -- --base <pr-base>'],
  [[], 'node packages/content-tools/src/pack/check-base-cli.ts <pr-base>'],
  [[], 'node packages/content-tools/src/audio/release-cli.ts changed <pr-base>'],
  [[], 'python3 -m unittest discover -s tools/tts'],
];

// The environment variables that a gate needs, by the command text of GATES. The output prints
// them under the command. It prints names and example values only, never a value of this shell.
const OFFLINE = 'SQLX_OFFLINE=true';
const SMTP = 'OT_TEST_SMTP_HOST=127.0.0.1 (a running Mailpit)';
const CREATEDB = 'DATABASE_URL (a role with CREATEDB)';
export const NEEDS = new Map([
  ['node scripts/gate.mjs cargo clippy --all-targets --locked -- -D warnings', [OFFLINE]],
  ['node scripts/gate.mjs cargo test --locked', [OFFLINE, CREATEDB, SMTP]],
  ...GATES.filter(([, command]) => command.startsWith('sqlx migrate ')).map(([, command]) => [
    command,
    ['DATABASE_URL (a database that you can lose)'],
  ]),
  ...GATES.filter(([, command]) => command.startsWith('cargo sqlx prepare ')).map(([, command]) => [
    command,
    ['DATABASE_URL (a database with the migrations)'],
  ]),
  ...GATES.filter(([, command]) => command.startsWith('curl ')).map(([, command]) => [
    command,
    [
      `${OFFLINE} (for the build of the API)`,
      'OT_DATABASE_URL_FILE (for the API: a file that holds the database URL)',
      'OT_PUBLIC_ORIGIN=http://localhost:5173 (for the API)',
    ],
  ]),
  ['npm run test:e2e:api', [CREATEDB, SMTP]],
]);

// `[CI job, CI step, reason]`: the checks of pull request jobs that have no local gate, or that
// a gate runs only in part. The output prints those of the jobs that the changes can affect.
export const CI_ONLY = [
  [
    'e2e-shard',
    E2E_SHARD_CI,
    'the gate runs the selected specs in Chromium, and only the smoke set in Firefox and WebKit, and no webkit-keyboard test',
  ],
  ['e2e-timing', E2E_TIMING_CI, 'the gate runs a timing test only for a timing change'],
  [
    'rust-check',
    'Start the API on a reverted schema, check the migrations and fetch the OpenAPI document #edafa227',
    'it counts the migrations that the API applied at start; the gates have no script for that',
  ],
  [
    'api-image',
    'Check the hardened container and health route #4c9806d6',
    'the script uses the image, names and network of the CI run',
  ],
  [
    'caddy-image',
    'Build and test the image #d34a7e7d',
    'the checks of the hardened container are an inline script; the gates only build the image',
  ],
];

// The one exclusion: CI steps that install, set up or join results, and check nothing themselves.
export const SETUP = [
  /^npm ci( |$)/,
  /^rustup show /,
  /^sh scripts\/ci-playwright-install\.sh /,
  /^sudo sh scripts\/ensure-apt-source\.sh$/,
  /^cargo install sqlx-cli /,
  /^node scripts\/ci-changes\.mjs$/, // `npm run gates` does this here
  /^Create the application role and database #/,
  /^Install oasdiff #/,
  /^Start the API image build for the Compose test #/,
  /^Choose the base commit for the change rules #/,
  /^Every part passed, or was skipped on purpose #/,
];

// `pre-commit run --all-files` checks every file, so it needs SKIP for the hooks that are slow
// and that the changes cannot affect. `[CI job, hook ids]`.
const HOOKS = [
  ['rust-check', ['cargo-fmt', 'cargo-clippy']],
  ['web-test', ['hook-tests']],
];

/**
 * The Caddy image tag of a worktree. Docker tags are shared by all worktrees of a machine, so with
 * one tag a parallel session replaces the image between the build and the stack test. The tag comes
 * from the folder name, so it is unique only when the worktree folder names differ.
 */
export function imageOf(root) {
  const name = basename(root).replace(/[^\w.-]/g, '-');
  return `ot-compose-caddy-test:${name.replace(/^[.-]+/, '').slice(0, 128) || 'local'}`;
}

function localJobs(file, jobCommentsOnly) {
  // Lesson plans are documents outside the content validator and pack build.
  if (file.startsWith('content/plans/') && file.endsWith('.md')) return [];
  // Pack versions affect the same builds and tests as the records they describe.
  if (file === 'content/pack-version.json') return affects('content/te/');
  // The API embeds the shipped IDs in addition to their use in the content pack.
  if (file === 'content/shipped-ids.json') {
    return new Set([...affects('content/te/'), ...affects('apps/api/src/reports/mod.rs')]);
  }
  // Web tests inspect the workflow, and Web checks formats it.
  if (file === WORKFLOW && jobCommentsOnly) return ['web-test', 'web-build'];
  return affects(file);
}

/**
 * Splits the gates into `run` and `skip` for a list of changed files. Each entry has the command
 * and its reason, and lists in `ciOnly` the checks of CI that no gate does. A `run` entry can also
 * have `needs`: the environment variables of the gate (NEEDS). An empty list of files skips nothing,
 * as in CI.
 */
export function plan(
  files,
  base = '<base>',
  image = imageOf('local'),
  prBase = base,
  jobCommentsOnly = false,
) {
  const cause = new Map();
  for (const file of files) {
    for (const job of localJobs(file, jobCommentsOnly)) {
      cause.set(job, [...(cause.get(job) ?? []), file]);
    }
  }
  const needed = (job) => files.length === 0 || cause.has(job);
  const because = (jobs) => {
    if (jobs.length === 0) return 'CI never skips it';
    if (files.length === 0) return 'no changed file was found';
    const found = [...new Set(jobs.flatMap((job) => cause.get(job) ?? []))];
    const more = found.length > 1 ? ` and ${found.length - 1} more` : '';
    return `changed: ${found[0]}${more}`;
  };
  const run = [];
  const skip = [];
  const unaffected = (jobs) => `no changed file can affect CI job ${jobs.join(', ')}`;
  for (const [jobs, text] of GATES) {
    const command = text
      .replaceAll('<base>', base)
      .replaceAll('<pr-base>', prBase)
      .replaceAll('<image>', image);
    const needs = NEEDS.get(text);
    if (jobs.length === 0 || jobs.some(needed)) {
      run.push({ command, reason: because(jobs), ...(needs && { needs }) });
    } else skip.push({ command, reason: unaffected(jobs) });
  }
  const hooks = [];
  for (const [job, ids] of HOOKS) {
    if (needed(job)) continue;
    hooks.push(...ids);
    for (const id of ids)
      skip.push({ command: `pre-commit hook ${id}`, reason: unaffected([job]) });
  }
  const prefix = hooks.length > 0 ? `SKIP=${hooks.join(',')} ` : '';
  run.push({
    command: `${prefix}node scripts/gate.mjs pre-commit run --all-files`,
    reason: 'always needed; no CI job runs it',
    // The cargo-clippy hook compiles the query macros.
    ...(needed('rust-check') && { needs: [OFFLINE] }),
  });
  const ciOnly = CI_ONLY.filter(([job]) => needed(job)).map(([job, step, reason]) => ({
    command: `${job}: ${step.replace(/ #\w*$/, '')}`,
    reason,
  }));
  return { run, skip, ciOnly };
}

function git(cwd, ...args) {
  return execFileSync('git', args, { cwd, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
}

/** Remove only comments before a job key in the jobs mapping. Keep step scripts intact. */
function withoutJobComments(text) {
  const normalized = text.replaceAll('\r\n', '\n');
  // YAML parsers can treat other separators as line breaks inside a comment match.
  if (/[\r\u0085\u2028\u2029]/u.test(normalized)) return undefined;
  return normalized.replace(/^jobs:\n(?:[ \t].*\n|\n)*/m, (jobs) =>
    jobs.replace(/(?:^ {2}#[^\n]*\n)+(?=^ {2}[\w-]+:\n)/gm, ''),
  );
}

function workflowJobCommentsOnly(root, mergeBase) {
  // Check each state that localChanges counts, including a staged change that was undone locally.
  const revisions = [[mergeBase, 'HEAD'], ['--cached'], []];
  const workflow = join(root, WORKFLOW);
  if (!lstatSync(workflow, { throwIfNoEntry: false })?.isFile()) return false;
  if (
    revisions.some((refs) =>
      git(root, 'diff', '--no-renames', '--summary', ...refs, '--', WORKFLOW),
    )
  ) {
    return false;
  }

  try {
    const baseline = withoutJobComments(git(root, 'show', `${mergeBase}:${WORKFLOW}`));
    if (baseline === undefined) return false;
    const versions = [
      git(root, 'show', `HEAD:${WORKFLOW}`),
      git(root, 'show', `:${WORKFLOW}`),
      readFileSync(workflow, 'utf8'),
    ];
    return versions.every((text) => withoutJobComments(text) === baseline);
  } catch {
    // If any version is unavailable, keep the CI rule for an unknown change.
    return false;
  }
}

/**
 * The ref of the PR base: `prBase` if given, else `base` if it names a branch, else origin/main.
 * A commit, for example the reviewed head of a fix round, is not the base of a PR.
 */
function prBaseRef(cwd, base, prBase) {
  if (prBase !== undefined) return prBase;
  const name = git(cwd, 'rev-parse', '--symbolic-full-name', base).trim();
  const branch = /^refs\/(?:heads|remotes\/[^/]+)\/(.+)$/.exec(name)?.[1];
  // The checked-out branch, also as HEAD or as its remote copy, is the PR, not the base of it.
  const own = git(cwd, 'branch', '--show-current').trim();
  return branch !== undefined && branch !== own ? base : 'origin/main';
}

/**
 * The files that differ from the merge base of `base` and HEAD: committed, staged, not staged
 * and untracked (not ignored). A rename gives the old and the new path.
 */
export function localChanges(cwd, base) {
  const root = git(cwd, 'rev-parse', '--show-toplevel').trim();
  const mergeBase = git(root, 'merge-base', base, 'HEAD').trim();
  const untracked = git(root, 'ls-files', '--others', '--exclude-standard', '-z');
  const all = [
    ...changedFiles(root, [mergeBase, 'HEAD']),
    ...changedFiles(root, ['--cached']),
    ...changedFiles(root, []),
    ...untracked.split('\0').filter(Boolean),
  ];
  return { root, mergeBase, files: [...new Set(all)].sort() };
}

export function report(files, mergeBase, image, prBase, prRef, jobCommentsOnly = false) {
  const { run, skip, ciOnly } = plan(files, mergeBase, image, prBase, jobCommentsOnly);
  const entry = ({ command, reason, needs }) =>
    [`  ${command}`, reason, ...(needs ? [`needs: ${needs.join(', ')}`] : [])].join('\n      ');
  const list = (items) => (items.length > 0 ? items.map(entry) : ['  none']);
  return [
    `Changed files against merge base ${mergeBase}: ${files.length}`,
    ...files.map((file) => `  ${file}`),
    '',
    `Content and API rules compare with ${prBase} (merge base with ${prRef})`,
    '',
    `Run (${run.length}):`,
    ...list(run),
    '',
    `Skip (${skip.length}):`,
    ...list(skip),
    '',
    `CI only, not covered or only partly covered by a local gate (${ciOnly.length}):`,
    ...list(ciOnly),
  ].join('\n');
}

function main() {
  const { values } = parseArgs({
    options: { base: { type: 'string', default: 'origin/main' }, 'pr-base': { type: 'string' } },
  });
  // A value that starts with "-" would be a git option.
  for (const ref of Object.values(values)) {
    if (ref.startsWith('-')) throw new Error(`not a git ref: ${ref}`);
  }
  const { root, mergeBase, files } = localChanges(process.cwd(), values.base);
  const prRef = prBaseRef(root, values.base, values['pr-base']);
  const prBase = git(root, 'merge-base', prRef, 'HEAD').trim();
  const jobCommentsOnly = files.includes(WORKFLOW) && workflowJobCommentsOnly(root, mergeBase);
  console.log(report(files, mergeBase, imageOf(root), prBase, prRef, jobCommentsOnly));
  // Last, so that a reader of the end of the list sees it. Some gates do not run through gate.mjs.
  const { warnings } = room(root);
  if (warnings.length > 0) console.log(['', ...warnings].join('\n'));
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
