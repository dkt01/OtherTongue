// Shared helpers of the hook tests. This is not a test file.
import { before, after } from 'node:test';
import { spawnSync, execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';

export const hooks = join(dirname(fileURLToPath(import.meta.url)), '..');

/** Run a hook. `branch` uses the test-only override; pass null to use real git. */
export function run(hook, event, branch = 'bead/x', args = [], extraEnv = {}) {
  const env = { ...process.env, NODE_ENV: 'test', ...extraEnv };
  if (branch === null) delete env.OT_HOOK_BRANCH;
  else env.OT_HOOK_BRANCH = branch;
  const r = spawnSync(process.execPath, [join(hooks, hook), ...args], {
    input: JSON.stringify(event),
    encoding: 'utf8',
    env,
  });
  return r.status;
}
export const bash = (command, cwd) => ({ tool_name: 'Bash', tool_input: { command }, cwd });
export const pwsh = (command, cwd) => ({ tool_name: 'PowerShell', tool_input: { command }, cwd });
export const write = (file_path, content) => ({
  tool_name: 'Write',
  tool_input: { file_path, content },
});
export const git = (b, ...a) => run('guard-git.mjs', bash(...a), b);

/**
 * A temporary folder for one test file, with a repository on main and one on a bead branch.
 * They are set only inside a test, after `useTmp()` or `useRepos()`.
 */
export let tmp, onMain, onBead;

function initRepo(dir, branch) {
  const g = (...a) => execFileSync('git', a, { cwd: dir, stdio: 'ignore' });
  execFileSync('git', ['init', '-q', '-b', 'main', dir], { stdio: 'ignore' });
  g(
    '-c',
    'user.name=t',
    '-c',
    'user.email=t@example.invalid',
    'commit',
    '-q',
    '--allow-empty',
    '-m',
    'init',
  );
  if (branch !== 'main') g('checkout', '-q', '-b', branch);
}

/** Make `tmp` before the tests of the file, and remove it after. */
export function useTmp() {
  before(() => {
    tmp = mkdtempSync(join(tmpdir(), 'ot-hooks-'));
  });
  after(() => rmSync(tmp, { recursive: true, force: true }));
}

/** As `useTmp`, and also make the repositories `onMain` and `onBead`. */
export function useRepos() {
  useTmp();
  before(() => {
    onMain = join(tmp, 'main-repo');
    onBead = join(tmp, 'bead-repo');
    initRepo(onMain, 'main');
    initRepo(onBead, 'bead/x');
  });
}
