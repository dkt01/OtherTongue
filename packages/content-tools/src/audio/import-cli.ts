/**
 * The import tool (ADR-0017 section 3). Run it from a clean checkout of the tool commit.
 * It reads GitHub and writes local files. It never uploads, publishes or deletes a release.
 */
import { execFileSync } from 'node:child_process';
import { realpathSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { escapeControl } from '../errors.ts';
import {
  applyStep,
  checkPublished,
  checkStep,
  compareDraft,
  readReleasePlan,
  restoreStep,
} from './import-flow.ts';
import type { Github } from './import-flow.ts';
import type { GitHubApi } from './release-net.ts';
import { gitIn, githubRepo } from './render-repo.ts';

const repo = realpathSync(resolve(fileURLToPath(import.meta.url), '../../../../../'));
const usage = `Usage:
  npm run content:audio-import -- check     --out <output folder>
  npm run content:audio-import -- compare   --out <output folder>
  npm run content:audio-import -- published --out <output folder>
  npm run content:audio-import -- apply     --out <output folder> --into <checkout>
  npm run content:audio-import -- restore   --tag <old tag> --from <mirror folder>
                                            --out <new folder> [--language <id>]
                                            [--without <sha256>]...`;

/** `gh api` with the credentials of the `gh` login. It only reads. */
const gh = (args: string[], maxBuffer = 1 << 26) =>
  execFileSync('gh', ['api', ...args], { cwd: repo, maxBuffer, stdio: ['ignore', 'pipe', 'pipe'] });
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
  async asset(path, limit) {
    return gh(['-H', 'Accept: application/octet-stream', path], limit);
  },
};
const github = (): Github => ({
  api,
  name: githubRepo(gitIn(repo, 'remote', 'get-url', 'origin')),
});

function report(problems: string[], passed: string): void {
  if (problems.length) throw new Error(problems.join('\n'));
  console.log(passed);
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
  const out = resolve(need('out'));
  if (command === 'check') console.log(await checkStep(repo, out, github(), new Date()));
  else if (command === 'compare') {
    const { name } = github();
    const problems = await compareDraft(out, readReleasePlan(out), name, api);
    report(
      problems,
      'The draft matches. Only the human publishes it: an agent stops here and asks.',
    );
  } else if (command === 'published') {
    const { name } = github();
    const problems = await checkPublished(repo, readReleasePlan(out), name, api);
    report(problems, 'The release is published and immutable.');
  } else if (command === 'apply') {
    const written = await applyStep(repo, out, resolve(need('into')), github());
    console.log(`Wrote:\n${written.map((path) => `content/${path}`).join('\n')}`);
    console.log('Run npm run content:validate -- --base origin/main, then open the PR.');
  } else {
    const request = {
      language: values.language,
      oldTag: need('tag'),
      from: need('from'),
      out,
      without: values.without,
    };
    console.log(await restoreStep(repo, request, github(), new Date()));
  }
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : String(error);
  console.error(message.split('\n').map(escapeControl).join('\n'));
  process.exitCode = 1;
});
