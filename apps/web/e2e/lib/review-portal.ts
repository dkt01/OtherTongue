// The tools of the review portal, for the test in e2e/api/review-portal.spec.ts. The batch file is
// a copy of the fixture batch in a git repository of its own in the temporary folder. So
// `review:set` and `review:apply` run on a real, committed file, and the repository of the project
// stays as it is. Nothing here holds a real answer or a real person.
import { execFileSync, spawnSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative, isAbsolute, resolve } from 'node:path';
import { repository } from './real-api-binaries';

export const BATCH = '2026-12-12-e2e-portal-batch';
/** The role ID of the batch file (`**Reviewer:**`). */
export const ROLE_ID = 'ns-1';

const FIXTURE = join(repository, 'content/fixtures/review-portal/example-batch.md');
const TOOLS = join(repository, 'packages/content-tools/src');

function git(cwd: string, ...args: string[]) {
  return execFileSync(
    'git',
    ['-c', 'user.name=Test', '-c', 'user.email=test@example.test', ...args],
    {
      cwd,
      encoding: 'utf8',
    },
  );
}

/**
 * A tool of the project, run in `cwd` (a node child process). Returns its exit code, its output and
 * its error output.
 *
 * The apply tool refuses to run when `CLAUDECODE` is set (ADR-0008 rule P7), because only a human
 * writes answers into a batch file. This test writes into a synthetic copy in a temporary
 * repository, as packages/content-tools/test/review-apply.test.ts does. So the variable is cleared
 * for the child process, and only when `cwd` is inside the temporary folder of the system.
 */
export function tool(cwd: string, script: string, ...args: string[]) {
  const inside = relative(resolve(tmpdir()), resolve(cwd));
  if (inside === '' || inside.startsWith('..') || isAbsolute(inside))
    throw new Error(`The tool runs only in the temporary folder, not in ${cwd}`);
  const env = { ...process.env };
  delete env.CLAUDECODE;
  const run = spawnSync(process.execPath, [join(TOOLS, script), ...args], {
    cwd,
    env,
    encoding: 'utf8',
  });
  return { code: run.status ?? 1, stdout: run.stdout, stderr: run.stderr };
}

/** A new git repository with the committed copy of the fixture batch, and its review set. */
export function makeBatchRepository() {
  const root = mkdtempSync(join(tmpdir(), 'ot-portal-e2e-'));
  const path = `content/review/${BATCH}.md`;
  mkdirSync(join(root, 'content/review'), { recursive: true });
  copyFileSync(FIXTURE, join(root, path));
  git(root, 'init', '-q');
  git(root, 'add', '-A');
  git(root, 'commit', '-q', '-m', 'Add the batch');
  const base = git(root, 'rev-parse', 'HEAD').trim();
  const made = tool(root, 'review/set-cli.ts', path);
  if (made.code !== 0) throw new Error(`review:set failed: ${made.stderr}`);
  const setFile = join(root, 'review-email-out', `${BATCH}-set.json`);
  return {
    root,
    /** The first commit: the base of the batch file rules. */
    base,
    path,
    batchFile: join(root, path),
    set: readFileSync(setFile, 'utf8'),
    commit: (message: string) => {
      git(root, 'add', '-A');
      git(root, 'commit', '-q', '-m', message);
    },
  };
}

/** A folder outside every git work tree, for an export file (it holds answer text). */
export function exportFolder() {
  return mkdtempSync(join(tmpdir(), 'ot-portal-export-'));
}

export function writeExport(folder: string, name: string, text: string) {
  const file = join(folder, name);
  writeFileSync(file, text, { encoding: 'utf8', mode: 0o600 });
  return file;
}
