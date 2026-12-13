/**
 * The local render (ADR-0017 section 1). Run it from a clean checkout of a commit of `main`.
 * Only `download` gives its container a network, and only it gets the model token.
 */
import { execFileSync } from 'node:child_process';
import {
  existsSync,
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
import { basename, dirname, join, resolve } from 'node:path';
import { createInterface } from 'node:readline/promises';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { escapeControl } from '../errors.ts';
import { formatPlan } from './plan.ts';
import type { PlanItem } from './plan.ts';
import { checkModels, checkMounts, downloadArgs, renderArgs } from './render-docker.ts';
import { gitIn, githubRepo, localDate, planFromRepo, toolCommit } from './render-repo.ts';

const repo = realpathSync(resolve(fileURLToPath(import.meta.url), '../../../../../'));
const usage = `Usage:
  npm run tts -- plan     --pr <number> --sha <head SHA>
  npm run tts -- render   --pr <number> --sha <head SHA> --models <folder> --out <new folder>
  npm run tts -- download --models <folder> --token-file <file>
Option: --language <id> (default te)`;

const docker = (args: string[]) => execFileSync('docker', args, { cwd: repo, stdio: 'inherit' });
const user = () =>
  process.getuid?.() ? `${process.getuid()}:${process.getgid?.()}` : '10001:10001';

function plan(pr: string, sha: string, language: string): PlanItem[] {
  if (!/^[1-9][0-9]*$/.test(pr)) throw new Error('--pr must be a number');
  // A commit ID is 40 characters with SHA-1 and 64 with SHA-256, which this repository uses.
  if (!/^[a-f0-9]{40}([a-f0-9]{24})?$/.test(sha)) throw new Error('--sha must be a full commit ID');
  if (!/^[a-z]{2,3}$/.test(language)) throw new Error('Invalid language ID');
  // Name the repository of `origin`: gh can else pick another remote.
  const name = githubRepo(gitIn(repo, 'remote', 'get-url', 'origin'));
  const answer = execFileSync('gh', ['api', `repos/${name}/pulls/${pr}`], { cwd: repo });
  return planFromRepo(repo, JSON.parse(answer.toString()), sha, language);
}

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

/** The real path, also of a folder that does not exist yet: check it before you create it. */
function realPath(path: string): string {
  const full = resolve(path);
  if (existsSync(full)) return realpathSync(full);
  return join(realPath(dirname(full)), basename(full));
}

async function confirm(count: number): Promise<void> {
  if (!process.stdin.isTTY) throw new Error('A person must confirm the plan in a terminal');
  const terminal = createInterface({ input: process.stdin, output: process.stdout });
  const answer = await terminal.question(
    `\nRead each text. Then type "render ${count}" to render: `,
  );
  terminal.close();
  if (answer.trim() !== `render ${count}`) throw new Error('Not confirmed');
}

async function main(): Promise<void> {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      pr: { type: 'string' },
      sha: { type: 'string' },
      language: { type: 'string', default: 'te' },
      models: { type: 'string' },
      out: { type: 'string' },
      'token-file': { type: 'string' },
    },
  });
  const need = (name: 'pr' | 'sha' | 'models' | 'out' | 'token-file') => {
    const value = values[name];
    if (!value) throw new Error(usage);
    return value;
  };
  const [command, ...rest] = positionals;
  if (rest.length || !['plan', 'render', 'download'].includes(command ?? ''))
    throw new Error(usage);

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
      docker(downloadArgs(image, user(), paths.models, paths.token, values.language));
    } finally {
      console.log('\nDelete the token file now.');
    }
    return;
  }

  const [pr, sha] = [need('pr'), need('sha')];
  const commit = toolCommit(repo);
  if (command === 'plan') {
    console.log(formatPlan(plan(pr, sha, values.language)));
    return;
  }
  const paths = { models: realpathSync(need('models')), out: realPath(need('out')) };
  checkMounts(paths, repo, home);
  checkModels(paths.models);
  mkdirSync(paths.out, { recursive: true });
  if (readdirSync(paths.out).length) throw new Error('The output folder is not empty');
  const items = plan(pr, sha, values.language);
  const image = build();
  console.log(formatPlan(items));
  await confirm(items.length);
  writeFileSync(
    join(paths.out, 'plan.json'),
    JSON.stringify(
      { tool_commit: commit, pr: Number(pr), head_sha: sha, language_id: values.language, items },
      null,
      2,
    ) + '\n',
  );
  // The local date: it is in the name of the store file, which a person reads.
  const date = localDate(new Date());
  docker(
    renderArgs(image, user(), paths.models, paths.out, {
      TOOL_COMMIT: commit,
      IMAGE_DIGEST: image,
      RENDER_DATE: date,
    }),
  );
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : String(error);
  // A message can quote PR data. A control character must not reach the terminal.
  console.error(message.split('\n').map(escapeControl).join('\n'));
  process.exitCode = 1;
});
