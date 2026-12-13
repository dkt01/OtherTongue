// A short cache for the output of `bd prime --hook-json`. Every bd command of
// every session waits for one lock on the beads database. So when some sessions
// start at the same time, only one of them reads the database. The others wait
// for its result. Node 20+, no dependencies.
import {
  closeSync,
  openSync,
  readFileSync,
  renameSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';

/** A cached text that is younger than this is used as it is. */
export const TTL_MS = 60_000;
/** The limit of one `bd prime` run. */
export const RUN_LIMIT_MS = 150_000;
/** A lock that is older than this belongs to a run that was stopped. */
const STALE_LOCK_MS = RUN_LIMIT_MS + 30_000;
/** How long to wait for the run of another session. */
const WAIT_MS = 10_000;

/** True if `output` is the JSON that a SessionStart hook can use. */
export function isContext(output) {
  try {
    return Boolean(JSON.parse(output).hookSpecificOutput?.additionalContext);
  } catch {
    return false;
  }
}

/**
 * The hook output, from the cache file `file` or from `run()`.
 * `key` names the database. A cached text for a different key is not used.
 */
export async function cachedPrime({ file, key, run, ttlMs = TTL_MS, waitMs = WAIT_MS }) {
  const lock = `${file}.lock`;
  const read = () => {
    try {
      const cache = JSON.parse(readFileSync(file, 'utf8'));
      return cache.key === key && isContext(cache.output) ? cache : null;
    } catch {
      return null;
    }
  };
  const deadline = Date.now() + waitMs;

  for (;;) {
    const cache = read();
    if (cache && Date.now() - cache.at < ttlMs) return cache.output;

    try {
      closeSync(openSync(lock, 'wx'));
    } catch (error) {
      // No write access, for example in a sandbox: use bd directly.
      if (error.code !== 'EEXIST') return run();
      try {
        if (Date.now() - statSync(lock).mtimeMs > STALE_LOCK_MS) {
          rmSync(lock, { force: true });
          continue;
        }
      } catch {
        continue; // The other run ended.
      }
      if (Date.now() >= deadline) return cache ? cache.output : run();
      await new Promise((done) => setTimeout(done, 100));
      continue;
    }

    try {
      // Another session can finish between the read and the lock.
      const latest = read();
      if (latest && Date.now() - latest.at < ttlMs) return latest.output;
      const at = Date.now();
      let output;
      try {
        output = await run();
      } catch (error) {
        if (latest) return latest.output;
        throw error;
      }
      if (isContext(output)) save(file, { at, key, output });
      return output;
    } finally {
      rmSync(lock, { force: true });
    }
  }
}

/** Replace the cache file in one step. A failure only loses the cache. */
function save(file, cache) {
  const temp = `${file}.${process.pid}.tmp`;
  try {
    writeFileSync(temp, JSON.stringify(cache));
    renameSync(temp, file);
  } catch {
    rmSync(temp, { force: true });
  }
}
