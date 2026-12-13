/**
 * The local render (ADR-0017 section 1). Run it from a clean checkout of a commit of `main`.
 * Only `download` gives its container a network, and only it gets the model token.
 */
import { execFileSync } from 'node:child_process';
import {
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
import { dirname, join, resolve } from 'node:path';
import { createInterface } from 'node:readline/promises';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { buildPlan, checkPr, formatPlan, readTree } from './plan.ts';
import type { PlanItem, RenderProfile } from './plan.ts';
import { checkMounts, downloadArgs, renderArgs } from './render-docker.ts';

const repo = realpathSync(resolve(fileURLToPath(import.meta.url), '../../../../../'));
const usage = `Usage:
  npm run tts -- plan     --pr <number> --sha <head SHA>
  npm run tts -- render   --pr <number> --sha <head SHA> --models <folder> --out <new folder>
  npm run tts -- download --models <folder> --token-file <file>
Option: --language <id> (default te)`;

const run = (command: string, args: string[], input?: string) =>
  execFileSync(command, args, { cwd: repo, input, maxBuffer: 1 << 28 });
const git = (...args: string[]) => run('git', args).toString('utf8');
const docker = (args: string[]) => execFileSync('docker', args, { cwd: repo, stdio: 'inherit' });
const user = () =>
  process.getuid?.() ? `${process.getuid()}:${process.getgid?.()}` : '10001:10001';

/** The tool commit: HEAD of a clean checkout, and on origin/main (ADR-0017 section 1, rule 1). */
function toolCommit(): string {
  if (git('status', '--porcelain', '--untracked-files=all').trim())
    throw new Error('The checkout is not clean. Render from a clean checkout of a commit of main.');
  git('fetch', '--quiet', 'origin', 'main');
  try {
    git('merge-base', '--is-ancestor', 'HEAD', 'origin/main');
  } catch {
    throw new Error('HEAD is not on origin/main. Render from a commit of main.');
  }
  return git('rev-parse', 'HEAD').trim();
}

/** Write the named blobs with no checkout, so no hook, filter or symbolic link applies. */
function writeBlobs(files: { oid: string; path: string }[], to: string): void {
  const output = run('git', ['cat-file', '--batch'], files.map((f) => `${f.oid}\n`).join(''));
  let at = 0;
  for (const { path } of files) {
    const end = output.indexOf('\n', at);
    const size = Number(output.subarray(at, end).toString().split(' ')[2]);
    const file = join(to, path);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, output.subarray(end + 1, end + 1 + size));
    at = end + 1 + size + 1;
  }
}

function plan(pr: string, sha: string, language: string): PlanItem[] {
  if (!/^[1-9][0-9]*$/.test(pr)) throw new Error('--pr must be a number');
  // A commit ID is 40 characters with SHA-1 and 64 with SHA-256, which this repository uses.
  if (!/^[a-f0-9]{40}([a-f0-9]{24})?$/.test(sha)) throw new Error('--sha must be a full commit ID');
  if (!/^[a-z]{2,3}$/.test(language)) throw new Error('Invalid language ID');
  checkPr(JSON.parse(run('gh', ['api', `repos/{owner}/{repo}/pulls/${pr}`]).toString()), sha);
  git('fetch', '--quiet', 'origin', sha);
  const profile = JSON.parse(
    readFileSync(join(repo, `tools/tts/profiles/${language}.json`), 'utf8'),
  ) as RenderProfile;
  const head = readTree(git('ls-tree', '-r', '-z', '--full-tree', sha, '--', 'content'), language);
  const main = readTree(
    git('ls-tree', '-r', '-z', '--full-tree', 'origin/main', '--', 'content'),
    language,
  );
  const data = mkdtempSync(join(tmpdir(), 'ot-tts-plan-'));
  try {
    writeBlobs(head.files, data);
    return buildPlan(
      join(data, 'content'),
      language,
      profile,
      (id) => head.entries.has(id) || main.entries.has(id),
    );
  } finally {
    rmSync(data, { recursive: true, force: true });
  }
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

/** Create a folder and give its real path. */
function folder(path: string): string {
  mkdirSync(path, { recursive: true });
  return realpathSync(path);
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

  if (command === 'download') {
    const [models, token] = [need('models'), need('token-file')];
    if (!lstatSync(token).isFile()) throw new Error('The token file is not a regular file');
    const paths = { models: folder(models), token: realpathSync(token) };
    checkMounts(paths, repo, homedir());
    toolCommit();
    docker(downloadArgs(build(), user(), paths.models, paths.token));
    console.log('\nDownload done. Delete the token file now.');
    return;
  }

  const [pr, sha] = [need('pr'), need('sha')];
  const commit = toolCommit();
  if (command === 'plan') {
    console.log(formatPlan(plan(pr, sha, values.language)));
    return;
  }
  const paths = { models: realpathSync(need('models')), out: folder(need('out')) };
  checkMounts(paths, repo, homedir());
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
  const date = new Date().toLocaleDateString('sv-SE');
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
  console.error(message.replace(/(?![\n\t])\p{Cc}/gu, '?'));
  process.exitCode = 1;
});
