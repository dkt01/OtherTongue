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
/** How long to wait for the run of another session when there is an older text. */
const WAIT_MS = 10_000;

/** Above this count of characters, Claude Code gives the session only a preview. */
export const CONTEXT_LIMIT = 10_000;
/** Above this count, the hook warns. */
export const WARN_AT = 9_000;

/**
 * `output`, with a warning line at the start of a context that is near the limit.
 * The line is first, so the preview has it. Other output stays as it is.
 */
export function warnIfLong(output) {
  try {
    const json = JSON.parse(output);
    const text = json.hookSpecificOutput.additionalContext;
    if (!(text.length > WARN_AT)) return output;
    json.hookSpecificOutput.additionalContext =
      `WARNING: the beads context has ${text.length} characters, and the limit is ${CONTEXT_LIMIT}. ` +
      `Shorten or remove memories that a doc records (see docs/dev-setup.md, "Beads context").\n${text}`;
    return JSON.stringify(json);
  } catch {
    return output;
  }
}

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
  // A time in the future is not fresh: it would never get old.
  const fresh = (cache) => {
    const age = cache ? Date.now() - cache.at : NaN;
    return age >= 0 && age < ttlMs;
  };
  const started = Date.now();
  let retried = false;

  for (;;) {
    const cache = read();
    if (fresh(cache)) return cache.output;

    try {
      closeSync(openSync(lock, 'wx'));
    } catch (error) {
      if (error.code !== 'EEXIST') {
        // Windows can refuse to open a lock that it is still deleting: try one more time.
        if (!retried && (error.code === 'EPERM' || error.code === 'EACCES')) {
          retried = true;
          await pause();
          continue;
        }
        // No write access, for example in a sandbox: use bd directly.
        return run();
      }
      let age;
      try {
        age = Date.now() - statSync(lock).mtimeMs;
      } catch {
        continue; // The other run ended.
      }
      if (age > STALE_LOCK_MS) {
        try {
          rmSync(lock, { force: true });
        } catch {
          return run(); // The lock cannot be removed, so no session can take it.
        }
        continue;
      }
      // With no older text, wait for the other run: a second run only makes both slower.
      if (Date.now() - started >= (cache ? waitMs : STALE_LOCK_MS)) {
        return cache ? cache.output : run();
      }
      await pause();
      continue;
    }

    try {
      // Another session can finish between the read and the lock.
      const latest = read();
      if (fresh(latest)) return latest.output;
      const at = Date.now();
      let output;
      try {
        output = await run();
      } catch (error) {
        if (!latest) throw error;
        const reason = String(error.message).split(/\r?\n/)[0];
        process.stderr.write(`bd-prime: the run failed, so this is an older text: ${reason}\n`);
        return latest.output;
      }
      if (isContext(output)) save(file, { at, key, output });
      return output;
    } finally {
      rmSync(lock, { force: true });
    }
  }
}

const pause = () => new Promise((done) => setTimeout(done, 100));

/** Replace the cache file in one step. A failure only loses the cache. */
function save(file, cache) {
  const temp = `${file}.${process.pid}.tmp`;
  try {
    writeFileSync(temp, JSON.stringify(cache), { mode: 0o600 });
    renameSync(temp, file);
  } catch {
    rmSync(temp, { force: true });
  }
}
