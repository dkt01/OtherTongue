/**
 * The local render (ADR-0017 section 1). Run it from a clean checkout of a commit of `main`.
 * Only the `download` container has a network, and only it gets the model token.
 */
import { execFileSync } from 'node:child_process';
import {
  chmodSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { createInterface } from 'node:readline/promises';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { escapeControl } from '../errors.ts';
import { confirmPlan, parseConfirm } from './confirm.ts';
import type { Ask } from './confirm.ts';
import { formatPlan } from './plan.ts';
import type { PlanItem } from './plan.ts';
import { checkModels, checkMounts, downloadArgs, offlineArgs, realPath } from './render-docker.ts';
import {
  existingFromRepo,
  gitIn,
  githubRepo,
  localDate,
  planFromRepo,
  requireAsrRecord,
  toolCommit,
} from './render-repo.ts';
import { gatherFiles, neededFiles } from './rework.ts';
import type { Mode } from './rework.ts';

const repo = realpathSync(resolve(fileURLToPath(import.meta.url), '../../../../../'));
const usage = `Usage:
  npm run tts -- download      --models <folder> --token-file <file>
  npm run tts -- convert       --models <folder>
  npm run tts -- plan          --pr <number> --sha <head SHA>
  npm run tts -- render        --pr <number> --sha <head SHA> --models <folder> --out <new folder>
  npm run tts -- screen-only   --pr <number> --sha <head SHA> --models <folder> --out <new folder>
  npm run tts -- add-rendition --pr <number> --sha <head SHA> --out <new folder>
render, screen-only and add-rendition ask in the terminal, or take --confirm <number of keys>.
Options: --language <id> (default te); --from <folder> with the files of the entries, for
screen-only and add-rendition (else they come from the releases)`;
const COMMANDS = ['download', 'convert', 'plan', 'render', 'screen-only', 'add-rendition'];

const docker = (args: string[]) => execFileSync('docker', args, { cwd: repo, stdio: 'inherit' });
const user = () =>
  process.getuid?.() ? `${process.getuid()}:${process.getgid?.()}` : '10001:10001';

function checkIds(pr: string, sha: string, language: string): void {
  if (!/^[1-9][0-9]*$/.test(pr)) throw new Error('--pr must be a number');
  // A commit ID is 40 characters with SHA-1 and 64 with SHA-256, which this repository uses.
  if (!/^[a-f0-9]{40}([a-f0-9]{24})?$/.test(sha)) throw new Error('--sha must be a full commit ID');
  if (!/^[a-z]{2,3}$/.test(language)) throw new Error('Invalid language ID');
}

/** The repository of `origin`, named to gh: it can else pick another remote. */
const repoName = () => githubRepo(gitIn(repo, 'remote', 'get-url', 'origin'));

const pullRequest = (name: string, pr: string): unknown =>
  JSON.parse(execFileSync('gh', ['api', `repos/${name}/pulls/${pr}`], { cwd: repo }).toString());

/** Build the image of this checkout and return its digest. */
function build(): string {
  const folder = mkdtempSync(join(tmpdir(), 'ot-tts-image-'));
  const file = join(folder, 'iid');
  try {
    docker(['build', '--platform', 'linux/amd64', '--iidfile', file, join(repo, 'tools/tts')]);
    return readFileSync(file, 'utf8').trim();
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
}

const askTerminal: Ask = async (question) => {
  const terminal = createInterface({ input: process.stdin, output: process.stdout });
  const answer = await terminal.question(question);
  terminal.close();
  return answer;
};

async function main(): Promise<void> {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      pr: { type: 'string' },
      sha: { type: 'string' },
      language: { type: 'string', default: 'te' },
      models: { type: 'string' },
      out: { type: 'string' },
      from: { type: 'string' },
      'token-file': { type: 'string' },
      confirm: { type: 'string' },
    },
  });
  const need = (name: 'pr' | 'sha' | 'models' | 'out' | 'token-file') => {
    const value = values[name];
    if (!value) throw new Error(usage);
    return value;
  };
  const [command = '', ...rest] = positionals;
  if (rest.length || !COMMANDS.includes(command)) throw new Error(usage);
  const { language } = values;
  const stated = parseConfirm(values.confirm);
  if (!/^[a-z]{2,3}$/.test(language)) throw new Error('Invalid language ID');

  const home = realpathSync(homedir());
  if (command === 'download') {
    const [models, token] = [need('models'), need('token-file')];
    if (!lstatSync(token).isFile()) throw new Error('The token file is not a regular file');
    const paths = { models: realPath(models), token: realpathSync(token) };
    checkMounts(paths, repo, home);
    mkdirSync(paths.models, { recursive: true });
    checkModels(paths.models);
    toolCommit(repo);
    const image = build();
    try {
      docker(downloadArgs(image, user(), paths.models, paths.token, language));
    } finally {
      console.log('\nDelete the token file now.');
    }
    return;
  }
  if (command === 'convert') {
    const paths = { models: realpathSync(need('models')) };
    checkMounts(paths, repo, home);
    checkModels(paths.models);
    toolCommit(repo);
    const spike = join(repo, 'spikes/tts/samples');
    docker(offlineArgs(build(), user(), ['convert', language], { ...paths, spike }));
    return;
  }

  const [pr, sha] = [need('pr'), need('sha')];
  checkIds(pr, sha, language);
  const commit = toolCommit(repo);
  if (command === 'plan') {
    console.log(formatPlan(planFromRepo(repo, pullRequest(repoName(), pr), sha, language)));
    return;
  }
  if (command !== 'add-rendition') requireAsrRecord(repo, language);
  const mode = command === 'render' ? undefined : (command as Mode);
  const models = mode === 'add-rendition' ? undefined : realpathSync(need('models'));
  const out = realPath(need('out'));
  checkMounts({ ...(models && { models }), out }, repo, home);
  if (models) checkModels(models);
  mkdirSync(out, { recursive: true });
  if (readdirSync(out).length) throw new Error('The output folder is not empty');

  const name = repoName();
  const data = pullRequest(name, pr);
  const existing = mode && existingFromRepo(repo, data, sha, language, mode);
  const listed: PlanItem[] = existing
    ? existing.items.map(({ id, entry }) => ({ id, recipe: entry.recipe }))
    : planFromRepo(repo, data, sha, language);
  const items = existing?.items ?? listed;
  if (existing?.skipped.length)
    console.log(`Skipped, no holder or request names them:\n${existing.skipped.join('\n')}\n`);
  console.log(formatPlan(listed, mode ?? 'render'));
  await confirmPlan(command, items.length, stated, process.stdin.isTTY ? askTerminal : undefined);
  const image = build();
  if (toolCommit(repo) !== commit)
    throw new Error('The checkout changed after the plan. Nothing was rendered.');

  const input = mode ? mkdtempSync(join(tmpdir(), 'ot-tts-input-')) : undefined;
  try {
    if (mode && existing && input) {
      chmodSync(input, 0o755); // The container user reads it.
      const from = values.from && realpathSync(values.from);
      const names = neededFiles(existing.items, existing.profile, mode);
      await gatherFiles(names, { from, repo: name, assets: existing.assets }, input);
    }
    const plan = { tool_commit: commit, pr: Number(pr), head_sha: sha, language_id: language };
    writeFileSync(
      join(out, 'plan.json'),
      JSON.stringify({ ...plan, mode: command, items }, null, 2) + '\n',
    );
    // The local date: it is in the name of the store file, which a person reads.
    const env = { TOOL_COMMIT: commit, IMAGE_DIGEST: image, RENDER_DATE: localDate(new Date()) };
    docker(offlineArgs(image, user(), [command], { models, input, out }, env));
  } finally {
    if (input) rmSync(input, { recursive: true, force: true });
  }
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : String(error);
  // A message can quote PR data. A control character must not reach the terminal.
  console.error(message.split('\n').map(escapeControl).join('\n'));
  process.exitCode = 1;
});
