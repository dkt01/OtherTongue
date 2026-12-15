// The tools of the review portal, for the test in e2e/api/review-portal.spec.ts. The batch file is
// a copy of the fixture batch in a git repository of its own in the temporary folder. So
// `review:set` and `review:apply` run on a real, committed file, and the repository of the project
// stays as it is. Nothing here holds a real answer or a real person.
import { execFileSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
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

/** A tool of the project, run in `cwd` (a node child process). Returns its exit code and output. */
export function tool(cwd: string, script: string, ...args: string[]) {
  const env = { ...process.env };
  // The tool that writes batch files refuses to run for an agent. These files are test files.
  delete env.CLAUDECODE;
  try {
    const stdout = execFileSync('node', [join(TOOLS, script), ...args], {
      cwd,
      env,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    return { code: 0, stdout };
  } catch (error) {
    const failed = error as { status: number; stdout: string; stderr: string };
    return { code: failed.status, stdout: failed.stdout, stderr: failed.stderr };
  }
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
  const made = tool(root, 'review/set-cli.ts', path);
  if (made.code !== 0) throw new Error(`review:set failed: ${made.stderr}`);
  const setFile = join(root, 'review-email-out', `${BATCH}-set.json`);
  return {
    root,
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
