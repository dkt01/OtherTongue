/**
 * The import tool (ADR-0017 section 3). Run it from a clean checkout of the tool commit.
 * It reads GitHub and writes local files. It never uploads, publishes or deletes a release.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, realpathSync } from 'node:fs';
import { writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { escapeControl } from '../errors.ts';
import { Report } from '../report.ts';
import { checkImport, readPlan, RELEASE_FILE } from './import-check.ts';
import {
  applyImport,
  applyRestore,
  audioState,
  checkFolder,
  checkPublished,
  commands,
  compareDraft,
  nextTag,
  prepareRestore,
  readReleasePlan,
  trustedFromRepo,
} from './import-flow.ts';
import type { ReleasePlan } from './import-flow.ts';
import { loadManifest } from './manifest.ts';
import { profiles } from './release-ci.ts';
import { allReleases } from './release-net.ts';
import type { GitHubApi } from './release-net.ts';
import { gitIn, githubRepo, localDate, toolCommit } from './render-repo.ts';

const repo = realpathSync(resolve(fileURLToPath(import.meta.url), '../../../../../'));
const usage = `Usage:
  npm run content:audio-import -- check     --out <output folder>
  npm run content:audio-import -- compare   --out <output folder>
  npm run content:audio-import -- published --out <output folder>
  npm run content:audio-import -- apply     --out <output folder> --into <checkout>
  npm run content:audio-import -- restore   --tag <old tag> --from <mirror folder>
                                            --out <new folder> [--language <id>]
                                            [--without <sha256>]...`;

/** `gh api` with the credentials of the person. */
const gh = (args: string[]) =>
  execFileSync('gh', ['api', ...args], {
    cwd: repo,
    maxBuffer: 1 << 26,
    stdio: ['ignore', 'pipe', 'pipe'],
  });
const api: GitHubApi = {
  async json(path) {
    try {
      return JSON.parse(gh([path]).toString('utf8')) as unknown;
    } catch (error) {
      const stderr = String((error as { stderr?: Buffer }).stderr ?? '');
      if (stderr.includes('HTTP 404')) return undefined;
      throw error;
    }
  },
  async asset(path) {
    return gh(['-H', 'Accept: application/octet-stream', path]);
  },
};

const repoName = () => githubRepo(gitIn(repo, 'remote', 'get-url', 'origin'));

/** The tags that are taken: tags, releases with drafts, and the stores files of main. */
async function takenTags(name: string, language: string): Promise<string[]> {
  const refs = gitIn(repo, 'ls-remote', '--tags', 'origin', `audio-${language}-*`);
  const tags = [...refs.matchAll(/refs\/tags\/(audio-[a-z0-9-]+)/g)].map((m) => m[1]!);
  const releases = (await allReleases(api, name)).map((r) => r.tag_name);
  const stores = audioState(repo, ['origin/main'], language).stores.map(
    (text) => (JSON.parse(text) as { tag: string }).tag,
  );
  return [...tags, ...releases, ...stores];
}

/** The checks of step 1, with the recipes of this checkout, which must be the tool commit. */
function checkOutput(out: string) {
  const plan = readPlan(readFileSync(join(out, 'plan.json'), 'utf8'));
  // A clean checkout of a commit of main on GitHub (section 3, step 2).
  if (toolCommit(repo) !== plan.tool_commit)
    throw new Error(`Run this from a clean checkout of the tool commit ${plan.tool_commit}`);
  const pr = JSON.parse(gh([`repos/${repoName()}/pulls/${plan.pr}`]).toString('utf8')) as unknown;
  const trusted = trustedFromRepo(repo, pr, plan);
  return { trusted, result: checkImport(out, trusted) };
}

async function check(out: string): Promise<void> {
  const { plan, assets, entries } = checkOutput(out).result;
  console.log(`The output folder passes: ${entries.size} entries, ${assets.length} files.`);
  if (assets.length === 0) {
    console.log(
      `No release is needed. Run: npm run content:audio-import -- apply --out "${out}" --into <checkout for the PR>`,
    );
    return;
  }
  const name = repoName();
  const path = join(out, RELEASE_FILE);
  let release: ReleasePlan;
  if (existsSync(path)) release = readReleasePlan(out);
  else {
    const tags = await takenTags(name, plan.language_id);
    release = {
      tag: nextTag(plan.language_id, localDate(new Date()), tags),
      tool_commit: plan.tool_commit,
      language_id: plan.language_id,
      replaces: null,
      assets,
    };
    writeFileSync(path, JSON.stringify(release, null, 2) + '\n', { flag: 'wx' });
  }
  checkFolder(out, release.assets);
  console.log(commands(release, name, out));
}

function report(problems: string[], passed: string): void {
  if (problems.length) throw new Error(problems.join('\n'));
  console.log(passed);
}

async function apply(out: string, into: string): Promise<void> {
  const release = existsSync(join(out, RELEASE_FILE)) ? readReleasePlan(out) : undefined;
  if (release)
    report(await checkPublished(repo, release, repoName(), api), 'The release is published.');
  let written: string[];
  if (release?.replaces) written = applyRestore(into, release);
  else {
    const { trusted, result } = checkOutput(out);
    written = applyImport(into, result, trusted, release);
  }
  console.log(`Wrote:\n${written.map((path) => `content/${path}`).join('\n')}`);
  console.log('Run npm run content:validate -- --base origin/main, then open the PR.');
}

async function restore(
  language: string,
  oldTag: string,
  from: string,
  out: string,
  without: string[],
): Promise<void> {
  if (!/^[a-z]{2,3}$/.test(language)) throw new Error('Invalid language ID');
  if (!without.every((v) => /^[a-f0-9]{64}$/.test(v))) throw new Error('--without takes a SHA-256');
  const commit = toolCommit(repo);
  if (gitIn(repo, 'rev-parse', 'origin/main').trim() !== commit)
    throw new Error('Run a restore from a checkout of the newest origin/main');
  if (existsSync(out) && readdirSync(out).length) throw new Error('The output folder is not empty');
  const problems = new Report();
  const manifest = loadManifest(join(repo, 'content'), problems);
  if (problems.errors.length) throw new Error('content/audio is not valid');
  const found = manifest.stores.get(`audio/${language}/stores/${oldTag}.json`);
  if (!found || found.store.replaced_by !== null)
    throw new Error(`No live stores file ${oldTag} on main`);
  const taken = audioState(repo, ['origin/main'], language).takedowns;
  const name = repoName();
  const tags = await takenTags(name, language);
  mkdirSync(out, { recursive: true });
  const release = prepareRestore({
    store: found.store,
    from: realpathSync(from),
    out,
    without: new Set([...taken, ...without]),
    profiles: profiles(manifest),
    tag: nextTag(language, localDate(new Date()), tags),
    toolCommit: commit,
  });
  console.log(commands(release, name, out));
}

async function main(): Promise<void> {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      out: { type: 'string' },
      into: { type: 'string' },
      language: { type: 'string', default: 'te' },
      tag: { type: 'string' },
      from: { type: 'string' },
      without: { type: 'string', multiple: true, default: [] },
    },
  });
  const need = (name: 'out' | 'into' | 'tag' | 'from') => {
    const value = values[name];
    if (!value) throw new Error(usage);
    return value;
  };
  const [command = '', ...rest] = positionals;
  if (rest.length || !['check', 'compare', 'published', 'apply', 'restore'].includes(command))
    throw new Error(usage);
  // Steps 3 to 5 are the human's, outside an agent session (section 3, rule 3).
  if ((command === 'compare' || command === 'published') && process.env.CLAUDECODE)
    throw new Error('Only the human runs this step, in a terminal outside an agent session');
  const out = resolve(need('out'));
  if (command === 'check') await check(out);
  else if (command === 'compare') {
    const problems = await compareDraft(out, readReleasePlan(out), repoName(), api);
    report(problems, 'The draft matches. Publish it now.');
  } else if (command === 'published') {
    const problems = await checkPublished(repo, readReleasePlan(out), repoName(), api);
    report(problems, 'The release is published and immutable.');
  } else if (command === 'apply') await apply(out, resolve(need('into')));
  else await restore(values.language, need('tag'), need('from'), out, values.without);
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : String(error);
  console.error(message.split('\n').map(escapeControl).join('\n'));
  process.exitCode = 1;
});
