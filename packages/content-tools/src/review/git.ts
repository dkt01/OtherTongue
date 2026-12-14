import { spawnSync } from 'node:child_process';

/** Run git in `cwd`. Returns the output bytes, or null when git fails. */
export function git(cwd: string, ...args: string[]): Buffer | null {
  const r = spawnSync('git', args, { cwd, maxBuffer: 16 * 1024 * 1024 });
  return r.status === 0 ? r.stdout : null;
}
