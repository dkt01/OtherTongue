// SessionStart hook of Claude Code and Codex: print the beads context.
// See README.md, "The beads context hook".
import { exec, execFileSync } from 'node:child_process';
import { resolve } from 'node:path';
import { promisify } from 'node:util';
import { cachedPrime, RUN_LIMIT_MS, warnIfLong } from './bd-prime-cache.mjs';

const run = async () => {
  const { stdout } = await promisify(exec)('bd prime --hook-json', {
    encoding: 'utf8',
    maxBuffer: 16 * 1024 * 1024,
    timeout: RUN_LIMIT_MS,
    windowsHide: true,
  });
  return stdout;
};

/** The cache holds beads memories, so it goes in the git folder, which git never commits. */
function cacheFile() {
  try {
    const dir = execFileSync('git', ['rev-parse', '--git-common-dir'], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
      timeout: 5000,
    }).trim();
    return resolve(dir, 'ot-bd-prime.json');
  } catch {
    return null;
  }
}

const file = cacheFile();
const key = process.env.BEADS_DIR ?? '';
process.stdout.write(warnIfLong(file ? await cachedPrime({ file, key, run }) : await run()));
