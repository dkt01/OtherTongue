// The store of the factory queue: the state folder, the locks, the queue file and
// the changes of an entry. The contract is docs/factory-queue.md. The commands
// are in scripts/queue.mjs.

import { spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import {
  appendFileSync,
  closeSync,
  fsyncSync,
  linkSync,
  mkdirSync,
  openSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  BEAD_PREFIX,
  FACTORY_ROOT_NAME,
  parseNotes,
  parseWorktreeList,
} from './factory-status.mjs';

export const STATES = [
  'blocked',
  'queued',
  'starting',
  'running',
  'waiting',
  'parked',
  'review',
  'failed',
  'done',
];

export const DEFAULT_SETTINGS = { max: 6, limit5h: 80, limitWeek: 90, paused: false };

export const NO_AREAS = 'no areas, so it never starts: remove it and add it again';

/** A failure that the human must read. The message is the whole report. */
export class QueueError extends Error {}

/** The queue file is not valid. Nothing writes it, and the runner stops. */
export class DamagedQueueError extends QueueError {}

/** Text from a bead or an argument must not add lines or terminal codes. */
export const oneLine = (text) =>
  String(text)
    .replace(/[\s\p{Cc}]+/gu, ' ')
    .trim();

export const shortId = (id) => id.replace(BEAD_PREFIX, '');

/** The types of a dependency that block a start. */
export const BLOCKING = new Set(['blocks', 'conditional-blocks', 'waits-for']);

/** A stack marker that no later note cleared (docs/factory-queue.md section 4). */
export function isStacked(notes) {
  const { stackedOn, stackBottom } = parseNotes(notes, { has: () => true });
  return Boolean(stackedOn) || stackBottom;
}

export const LOCK_TIMEOUT_MS = 30_000;
export const RENAME_TIMEOUT_MS = 5_000;
// A lock is held for a few ms. Ask the system about its process only after this
// time, because the question starts a program.
const HOLDER_CHECK_AFTER_MS = 200;
const HOLDER_CHECK_EVERY_MS = 2_000;
const POLL_MS = 25;
// Windows refuses these while another program holds or deletes the file.
const BUSY = new Set(['EPERM', 'EACCES', 'EBUSY']);

const sleepSync = (ms) => {
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
};

const unique = (path) => `${path}.${process.pid}.${randomBytes(4).toString('hex')}.tmp`;

export function queuePaths(dir) {
  return {
    dir,
    queue: join(dir, 'queue.json'),
    lock: join(dir, 'queue.lock'),
    runnerLock: join(dir, 'runner.lock'),
    log: join(dir, 'queue.log'),
  };
}

/** The primary checkout, also when the script runs in a worktree. */
export function findPrimary(run, cwd = dirname(fileURLToPath(import.meta.url))) {
  const result = run('git', ['worktree', 'list', '--porcelain'], { cwd });
  const first =
    !result.error && result.status === 0 ? parseWorktreeList(result.stdout)[0] : undefined;
  if (!first) throw new QueueError('git worktree list failed, so the queue folder is unknown');
  return resolve(first.path);
}

export const queueDirFor = (primary) => join(dirname(primary), FACTORY_ROOT_NAME, '_queue');

/**
 * The start time of a process as an opaque string. null: no process has this id.
 * undefined: the process list is unknown.
 */
export function processStartTime(
  pid,
  {
    platform = process.platform,
    spawn = spawnSync,
    // A test with its own `spawn` does not read the real /proc.
    readProc = spawn === spawnSync ? (path) => readFileSync(path, 'utf8') : null,
  } = {},
) {
  if (!Number.isSafeInteger(pid) || pid <= 0) return undefined;
  if (platform === 'linux' && readProc) return linuxStartTime(pid, readProc);
  const options = { encoding: 'utf8', timeout: 20_000, windowsHide: true };
  if (platform === 'win32') {
    const script =
      "$ErrorActionPreference = 'Stop'; " +
      `$p = Get-CimInstance Win32_Process -Filter 'ProcessId=${pid}'; ` +
      "if ($p) { $p.CreationDate.ToUniversalTime().Ticks } else { 'none' }";
    const result = spawn(
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-Command', script],
      options,
    );
    const text = result.stdout?.trim() ?? '';
    if (result.error || result.status !== 0) return undefined;
    if (text === 'none') return null;
    return /^\d+$/.test(text) ? text : undefined;
  }
  const result = spawn('ps', ['-o', 'lstart=', '-p', String(pid)], {
    ...options,
    env: { ...process.env, LC_ALL: 'C', TZ: 'UTC' },
  });
  if (result.error) return undefined;
  const text = result.stdout.trim();
  if (result.status === 0 && text) return text;
  return result.status === 1 && !text && !result.stderr.trim() ? null : undefined;
}

/**
 * The boot id and the start ticks of the process. `ps lstart` can move by 1 s
 * when the clock changes, and then a live runner looks gone.
 */
function linuxStartTime(pid, readProc) {
  try {
    const boot = readProc('/proc/sys/kernel/random/boot_id').trim();
    let stat;
    try {
      stat = readProc(`/proc/${pid}/stat`);
    } catch (error) {
      return error.code === 'ENOENT' || error.code === 'ESRCH' ? null : undefined;
    }
    // Field 2 is the program name in brackets, and it can hold spaces. Field 22
    // is the start time in clock ticks.
    const ticks = stat.slice(stat.lastIndexOf(')') + 2).split(' ')[19];
    return /^\d+$/.test(ticks ?? '') ? `${boot}:${ticks}` : undefined;
  } catch {
    return undefined;
  }
}

// On Windows the question starts PowerShell, and the start time of this process
// cannot change. So ask one time, not for each lock.
let ownStart;
function ownStartTime(processStart) {
  if (processStart !== processStartTime) return processStart(process.pid);
  ownStart ??= processStartTime(process.pid);
  return ownStart;
}

/** Renames, and tries again while another program holds the file. */
export function renameWithRetry(
  from,
  to,
  { rename = renameSync, sleep = sleepSync, now = Date.now, timeoutMs = RENAME_TIMEOUT_MS } = {},
) {
  const end = now() + timeoutMs;
  for (;;) {
    try {
      rename(from, to);
      return;
    } catch (error) {
      if (!BUSY.has(error.code) || now() >= end) throw error;
      sleep(POLL_MS);
    }
  }
}

/** The text of a lock; null if there is none; undefined if it cannot be read now. */
export function readLock(path) {
  try {
    return readFileSync(path, 'utf8');
  } catch (error) {
    return error.code === 'ENOENT' ? null : undefined;
  }
}

export function parseLock(text) {
  try {
    const { pid, startTime } = JSON.parse(text);
    return Number.isSafeInteger(pid) && pid > 0 && typeof startTime === 'string' && startTime
      ? { pid, startTime }
      : null;
  } catch {
    return null;
  }
}

/** True: the process of the lock is gone. False: it lives, or this is unknown. */
function isOld(text, processStart) {
  const holder = parseLock(text);
  if (!holder) return false;
  const start = processStart(holder.pid);
  return start !== undefined && start !== holder.startTime;
}

/**
 * Puts `own` in the place of the old lock. Only one process can do this at a time.
 * False: this attempt did not replace it, and the caller waits and tries again.
 */
function replaceLock(path, own, oldText, times) {
  const takeover = `${path}.takeover`;
  try {
    writeFileSync(takeover, '', { flag: 'wx' });
  } catch (error) {
    if (error.code === 'EEXIST' || BUSY.has(error.code)) return false;
    throw error;
  }
  try {
    if (readLock(path) !== oldText) return false;
    renameWithRetry(own, path, times);
    return true;
  } catch (error) {
    // Another program can hold the old lock for longer than one rename tries.
    if (BUSY.has(error.code)) return false;
    throw error;
  } finally {
    rmSync(takeover, { force: true, maxRetries: 10, retryDelay: POLL_MS });
  }
}

/**
 * Takes the lock file, and returns a function that removes it. The lock is a
 * hard link to a file that holds the process id and start time, so that a lock is
 * never empty. It replaces a lock only if the process of that lock is gone.
 */
export function acquireLock(
  path,
  {
    processStart = processStartTime,
    timeoutMs = LOCK_TIMEOUT_MS,
    now = Date.now,
    sleep = sleepSync,
    rename = renameSync,
  } = {},
) {
  const startTime = ownStartTime(processStart);
  if (!startTime) throw new QueueError('cannot read the start time of this process');
  const own = unique(path);
  writeFileSync(own, JSON.stringify({ pid: process.pid, startTime }), { flag: 'wx' });
  const release = () => rmSync(path, { force: true, maxRetries: 10, retryDelay: POLL_MS });
  const end = now() + timeoutMs;
  let seen = { text: undefined, checkAt: 0 };
  try {
    for (;;) {
      try {
        linkSync(own, path);
        return release;
      } catch (error) {
        if (error.code !== 'EEXIST' && !BUSY.has(error.code)) throw error;
      }
      const text = readLock(path);
      if (text !== seen.text) seen = { text, checkAt: now() + HOLDER_CHECK_AFTER_MS };
      else if (typeof text === 'string' && now() >= seen.checkAt) {
        if (isOld(text, processStart) && replaceLock(path, own, text, { rename, sleep, now }))
          return release;
        seen.checkAt = now() + HOLDER_CHECK_EVERY_MS;
      }
      if (now() >= end) {
        const takeover = `${path}.takeover`;
        const blocker = readLock(takeover) === null ? path : takeover;
        const error = new QueueError(
          `${blocker} blocked this command for ${timeoutMs / 1000} seconds. ` +
            'If no queue.mjs process runs, delete that file.',
        );
        // A caller for another kind of lock builds its own message from `blocker`.
        throw Object.assign(error, { blocker });
      }
      sleep(POLL_MS);
    }
  } finally {
    rmSync(own, { force: true });
  }
}

/**
 * The process that a lock file names, as {pid, alive}. `alive` is true if that
 * process still runs, false if it is gone, and undefined if the process list is
 * unknown. Returns null if there is no lock file, or it holds no process.
 */
export function lockHolder(path, { processStart = processStartTime } = {}) {
  const holder = parseLock(readLock(path));
  if (!holder) return null;
  const start = processStart(holder.pid);
  return { pid: holder.pid, alive: start === undefined ? undefined : start === holder.startTime };
}

const isObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);

function isQueue(queue) {
  if (!isObject(queue) || !isObject(queue.settings) || !Array.isArray(queue.entries)) return false;
  const { settings, entries } = queue;
  return (
    Object.entries(DEFAULT_SETTINGS).every(
      ([key, start]) => typeof settings[key] === typeof start,
    ) &&
    entries.every(
      (e) =>
        isObject(e) &&
        typeof e.bead === 'string' &&
        STATES.includes(e.state) &&
        Array.isArray(e.areas),
    )
  );
}

/** The queue, or an empty one if there is no file. A damaged file is an error. */
export function readQueue(dir) {
  const path = queuePaths(dir).queue;
  let text;
  const end = Date.now() + RENAME_TIMEOUT_MS;
  for (;;) {
    try {
      text = readFileSync(path, 'utf8');
      break;
    } catch (error) {
      if (error.code === 'ENOENT') return { settings: { ...DEFAULT_SETTINGS }, entries: [] };
      if (!BUSY.has(error.code) || Date.now() >= end) {
        throw new QueueError(`cannot read ${path} (${error.code})`);
      }
      sleepSync(POLL_MS);
    }
  }
  let queue;
  try {
    queue = JSON.parse(text);
  } catch {
    queue = null;
  }
  if (!isQueue(queue)) {
    throw new DamagedQueueError(
      `${path} is damaged. It is not changed. Repair it or move it away.`,
    );
  }
  return queue;
}

/** Writes a temporary file, flushes it and renames it over the queue file. */
function writeQueue(path, queue, rename) {
  const temporary = unique(path);
  try {
    const file = openSync(temporary, 'wx');
    try {
      writeFileSync(file, `${JSON.stringify(queue, null, 2)}\n`);
      fsyncSync(file);
    } finally {
      closeSync(file);
    }
    renameWithRetry(temporary, path, { rename });
  } catch (error) {
    throw new QueueError(`cannot write ${path} (${error.code}). The old file is kept.`);
  } finally {
    rmSync(temporary, { force: true });
  }
}

/** One JSON line for each action. */
export function appendLog(dir, record, now = () => new Date()) {
  mkdirSync(dir, { recursive: true });
  appendFileSync(
    queuePaths(dir).log,
    `${JSON.stringify({ time: now().toISOString(), ...record })}\n`,
  );
}

/**
 * The only way to write the queue: under the lock, read the file again, apply
 * `change` to it and write it. Returns the value of `change`. If `change` throws,
 * nothing is written.
 */
export function updateQueue(dir, change, { processStart, timeoutMs, rename } = {}) {
  const paths = queuePaths(dir);
  mkdirSync(dir, { recursive: true });
  const release = acquireLock(paths.lock, { processStart, timeoutMs });
  try {
    const queue = readQueue(dir);
    const before = JSON.stringify(queue);
    const value = change(queue);
    if (JSON.stringify(queue) !== before) writeQueue(paths.queue, queue, rename);
    return value;
  } finally {
    release();
  }
}

export function newEntry({ bead, areas, added, state, reason }) {
  return {
    bead,
    areas,
    added,
    state,
    reason,
    session: null,
    tries: 0,
    resume: false,
    pr: null,
    answer: null,
    record: null,
    question: null,
    waitingAt: null,
  };
}

export function findEntry(queue, bead) {
  const entry = queue.entries.find((e) => e.bead === bead);
  if (!entry) throw new QueueError(`${bead} is not in the queue`);
  return entry;
}

/** `position` starts at 1. */
export function moveEntry(queue, bead, position) {
  const entry = findEntry(queue, bead);
  if (position > queue.entries.length) {
    throw new QueueError(`the queue has ${queue.entries.length} entries`);
  }
  queue.entries.splice(queue.entries.indexOf(entry), 1);
  queue.entries.splice(position - 1, 0, entry);
}

export function removeEntry(queue, bead) {
  const entry = findEntry(queue, bead);
  queue.entries.splice(queue.entries.indexOf(entry), 1);
  return entry;
}

/** `queued` at the front, with no tries. */
function requeue(queue, entry) {
  Object.assign(entry, { state: 'queued', reason: entry.areas.length ? null : NO_AREAS, tries: 0 });
  moveEntry(queue, entry.bead, 1);
}

export function retryEntry(queue, bead) {
  const entry = findEntry(queue, bead);
  if (entry.state !== 'failed' && entry.state !== 'queued') {
    throw new QueueError(`${bead} is ${entry.state}. retry accepts a failed or queued entry.`);
  }
  // Its own claim, pull request and dispatched note must not block the start.
  if (entry.state === 'queued') entry.resume = true;
  requeue(queue, entry);
}

const ANSWERABLE = ['blocked', 'queued', 'parked', 'failed'];

/** Throws if the entry cannot take an answer now. */
export function checkAnswerable(entry) {
  if (ANSWERABLE.includes(entry.state)) return;
  const attach =
    entry.state === 'waiting' && entry.session?.id
      ? ` Answer in the session: claude attach ${entry.session.id}`
      : '';
  throw new QueueError(
    `${entry.bead} is ${entry.state}. answer accepts ${ANSWERABLE.join(', ')}.${attach}`,
  );
}

/** A new answer replaces the saved one. `at` is its UTC time. */
export function answerEntry(queue, bead, { text, date, at }) {
  const entry = findEntry(queue, bead);
  checkAnswerable(entry);
  entry.answer = { text, date, at, got: false };
  entry.question = null;
  requeue(queue, entry);
}
