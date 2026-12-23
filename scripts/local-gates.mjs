// Prints the local gates that the changes of this worktree need, and the gates that they do not
// need, each with its reason (docs/building.md, "Local gates for the changed files"). The rules
// that decide are the CI rules of scripts/ci-changes.mjs. It runs no gate. Only Node.js built-in
// modules, so it needs no `npm ci`.
//
//   node scripts/local-gates.mjs [--base <git ref>]
import { execFileSync } from 'node:child_process';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

import { affects } from './ci-changes.mjs';

const CADDY =
  'docker run --rm -v "$PWD/infra/caddy:/etc/caddy:ro" caddy:2.11.9@sha256:4851e54a46b206517c574821bb5cc67f170d2156041e9fbc4c9193b45e84a75b';

// `[CI jobs that run the command, command]`. A gate is needed when a changed file can affect one
// of its jobs. An empty list is a gate of a job that CI never skips. `<base>` is the merge base.
export const GATES = [
  [['rust-check'], 'cargo fmt --all -- --check'],
  [['rust-check'], 'cargo clippy --all-targets --locked -- -D warnings'],
  [['rust-test'], 'cargo test --locked'],
  [['rust-check'], 'cargo sqlx prepare --check --workspace -- --all-targets'],
  [['rust-check'], 'npm run check:generated -w packages/api-client'],
  [['rust-check'], 'npm run test:api-contract'],
  [['web-build'], 'npm audit --omit=dev --audit-level=moderate'],
  [['web-build'], 'npm run format:check'],
  [['web-build'], 'npm run lint'],
  [['web-build'], 'npm run check'],
  [['web-test'], 'npm test'],
  [['web-build'], 'npm run build'],
  [['web-build'], 'node scripts/check-bundle-size.mjs'],
  [['web-build'], 'node scripts/check-precache.mjs'],
  [['web-build'], 'node scripts/check-font-glyphs.mjs'],
  [['web-build'], 'node scripts/check-font-files.mjs'],
  [['web-build'], 'node scripts/check-icons.mjs'],
  [['web-build'], 'node scripts/check-playground-absent.mjs'],
  [['e2e-shard', 'e2e-timing'], 'npm run test:e2e'],
  [['e2e-api'], 'npm run test:e2e:api'],
  [['api-image'], 'docker build -f apps/api/Dockerfile -t othertongue-api .'],
  [
    ['caddy-image'],
    'npm run build -w apps/web && docker build --platform linux/amd64 -f infra/caddy/Dockerfile -t ot-compose-caddy-test:local . && sh infra/compose-test.sh',
  ],
  [['caddy-image'], 'npm run test:e2e:stack'],
  [['infra-tests'], 'sh infra/acme/test.sh'],
  [['infra-tests'], 'sh infra/backup/test.sh'],
  [['infra-tests'], 'sh infra/audio-mirror/test.sh'],
  [['caddy'], `${CADDY} caddy validate --config /etc/caddy/Caddyfile`],
  [['caddy'], `${CADDY} caddy fmt --diff /etc/caddy/Caddyfile`],
  [[], 'npm run content:validate -- --base <base>'],
  [[], 'node packages/content-tools/src/pack/check-base-cli.ts <base>'],
  [[], 'python3 -m unittest discover -s tools/tts'],
];

// `pre-commit run --all-files` checks every file, so it needs SKIP for the hooks that are slow
// and that the changes cannot affect. `[CI job, hook ids]`.
const HOOKS = [
  ['rust-check', ['cargo-fmt', 'cargo-clippy']],
  ['web-test', ['hook-tests']],
];

/**
 * Splits the gates into `run` and `skip` for a list of changed files. Each entry has the command
 * and its reason. An empty list of files skips nothing, as in CI.
 */
export function plan(files, base = '<base>') {
  const cause = new Map();
  for (const file of files) {
    for (const job of affects(file)) cause.set(job, [...(cause.get(job) ?? []), file]);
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
    const command = text.replaceAll('<base>', base);
    if (jobs.length === 0 || jobs.some(needed)) run.push({ command, reason: because(jobs) });
    else skip.push({ command, reason: unaffected(jobs) });
  }
  const hooks = [];
  for (const [job, ids] of HOOKS) {
    if (needed(job)) continue;
    hooks.push(...ids);
    for (const id of ids)
      skip.push({ command: `pre-commit hook ${id}`, reason: unaffected([job]) });
  }
  const prefix = hooks.length > 0 ? `SKIP=${hooks.join(',')} ` : '';
  run.push({ command: `${prefix}pre-commit run --all-files`, reason: 'CI never runs it all' });
  return { run, skip };
}

function git(cwd, ...args) {
  return execFileSync('git', args, { cwd, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
}

/**
 * The files that differ from the merge base of `base` and HEAD: committed, staged, not staged
 * and untracked (not ignored). A rename gives the old and the new path.
 */
export function localChanges(cwd, base) {
  const root = git(cwd, 'rev-parse', '--show-toplevel').trim();
  const mergeBase = git(root, 'merge-base', base, 'HEAD').trim();
  const diff = ['diff', '--no-renames', '--name-only', '-z'];
  const lists = [
    git(root, ...diff, mergeBase, 'HEAD'),
    git(root, ...diff, '--cached'),
    git(root, ...diff),
    git(root, 'ls-files', '--others', '--exclude-standard', '-z'),
  ];
  const files = [...new Set(lists.join('').split('\0').filter(Boolean))].sort();
  return { mergeBase, files };
}

export function report(files, mergeBase) {
  const { run, skip } = plan(files, mergeBase);
  const list = (items) => items.map((item) => `  ${item.command}\n      ${item.reason}`);
  return [
    `Changed files against merge base ${mergeBase}: ${files.length}`,
    ...files.map((file) => `  ${file}`),
    '',
    `Run (${run.length}):`,
    ...list(run),
    '',
    `Skip (${skip.length}):`,
    ...(skip.length > 0 ? list(skip) : ['  none']),
  ].join('\n');
}

function main() {
  const { values } = parseArgs({ options: { base: { type: 'string', default: 'origin/main' } } });
  // A value that starts with "-" would be a git option.
  if (values.base.startsWith('-')) throw new Error(`not a git ref: ${values.base}`);
  const { mergeBase, files } = localChanges(process.cwd(), values.base);
  console.log(report(files, mergeBase));
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
