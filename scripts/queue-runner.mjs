// The queue runner: one pass, the loop, the runner lock, and the detached start
// and stop (docs/factory-queue.md sections 6 and 9).

import { spawn } from 'node:child_process';
import { closeSync, mkdirSync, openSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { RefusedCommandError, withoutSessionEnv } from './queue-exec.mjs';
import { SourceError, readSources } from './queue-sources.mjs';
import { newMemory, trackSessions } from './queue-sessions.mjs';
import { actOnSignals } from './queue-signals.mjs';
import { parkEntries } from './queue-park.mjs';
import { READING_MAX_AGE_SECONDS, startEntries } from './queue-start.mjs';
import {
  DamagedQueueError,
  QueueError,
  acquireLock,
  lockHolder,
  parseLock,
  queuePaths,
  readLock,
  updateQueue,
} from './queue-store.mjs';

export const INTERVAL_MS = 2 * 60_000;
const START_WAIT_MS = 30_000;
const STOP_WAIT_MS = 30_000;
const TICK_MS = 500;

/**
 * The steps of a pass, in order. Each one gets (ctx, memory, sources). A later
 * bead adds its own module before startEntries: after a merge
 * (OtherTongue-cce6.9).
 */
export const STEPS = [trackSessions, actOnSignals, parkEntries, startEntries];

/**
 * One pass. A source that fails ends it with no change. It returns a promise if
 * a step must wait, and then the next steps run after it.
 */
export function runPass(ctx, memory, steps = STEPS) {
  // With no entry to watch or to start, no command runs.
  if (ctx.queue().entries.every((e) => e.state === 'done')) return undefined;
  const sources = readSources(ctx);
  let pending;
  for (const step of steps) {
    if (pending) pending = pending.then(() => step(ctx, memory, sources));
    else pending = step(ctx, memory, sources);
  }
  return pending;
}

/** Why the doctor check does not permit a start, or null. */
export function doctorReason(ctx) {
  const result = ctx.exec('node', ['scripts/doctor.mjs', '--dispatch'], { cwd: ctx.primary });
  if (result.error || result.status !== 0) return 'node scripts/doctor.mjs --dispatch failed';
  return /overrides the pinned effort/.test(result.stdout) ? result.stdout.trim() : null;
}

/** A warning if the queue will not get usage readings, or null. */
export function statuslineWarning(ctx, usage) {
  const fresh = ['five_hour', 'seven_day'].every(
    (name) => usage?.[name]?.age_seconds <= READING_MAX_AGE_SECONDS,
  );
  if (fresh) return null;
  const dir = ctx.env.CLAUDE_CONFIG_DIR || join(homedir(), '.claude');
  let command;
  try {
    command = JSON.parse(ctx.readText(join(dir, 'settings.json'))).statusLine?.command;
  } catch {
    command = undefined;
  }
  if (command?.includes('usage-limits')) return null;
  return 'the usage step of the statusline is not found, so the usage is unknown and the queue starts one session at a time. See docs/building.md, "Usage limits".';
}

export const stopFile = (dir) => join(dir, 'runner.stop');
export const runnerOutput = (dir) => join(dir, 'runner.out.log');

/**
 * The process id in a lock file; null if there is no lock or it names no process;
 * undefined if the lock cannot be read now. It asks the system nothing.
 */
function lockPid(path) {
  const text = readLock(path);
  if (typeof text !== 'string') return text;
  return parseLock(text)?.pid ?? null;
}

/**
 * Takes runner.lock, while this process holds queue.lock. A runner that lives
 * keeps it. Returns the function that releases it.
 */
export function takeRunnerLock(dir, { processStart } = {}) {
  const { runnerLock } = queuePaths(dir);
  let release;
  updateQueue(
    dir,
    () => {
      const holder = lockHolder(runnerLock, { processStart });
      if (holder && holder.alive !== false) {
        throw new QueueError(`a runner holds the lock: process ${holder.pid}`);
      }
      // Before the lock, so that a stop of this runner is never removed.
      rmSync(stopFile(dir), { force: true });
      release = acquireLock(runnerLock, { processStart, timeoutMs: 5_000 });
    },
    { processStart },
  );
  return release;
}

const asksStop = (dir) => {
  try {
    return readFileSync(stopFile(dir), 'utf8').trim() === String(process.pid);
  } catch {
    return false;
  }
};

/** The runner itself. Returns the exit code. */
export async function runRunner(
  ctx,
  { intervalMs = INTERVAL_MS, sleep = (ms) => new Promise((done) => setTimeout(done, ms)) } = {},
) {
  const release = takeRunnerLock(ctx.dir, { processStart: ctx.processStart });
  let interrupted = false;
  const interrupt = () => {
    interrupted = true;
  };
  process.on('SIGINT', interrupt);
  process.on('SIGTERM', interrupt);
  const { runnerLock } = queuePaths(ctx.dir);
  // Why the runner must end, or null. A lock that cannot be read now ends nothing.
  const stopReason = () => {
    if (interrupted) return 'a signal';
    if (asksStop(ctx.dir)) return 'the stop command';
    const holder = lockPid(runnerLock);
    if (holder === undefined || holder === process.pid) return null;
    return 'the runner lock is gone or names another process';
  };
  let why = null;
  // The first reason stays, so that the log says why the runner stopped.
  ctx.shouldStop = () => (why ??= stopReason()) !== null;
  try {
    const doctor = doctorReason(ctx);
    if (doctor) {
      ctx.log({ action: 'runner', result: `not started: ${doctor}` });
      ctx.err(`queue: ${doctor}. Nothing starts.`);
      return 1;
    }
    ctx.log({ action: 'runner', signal: `process ${process.pid}`, result: 'started' });
    ctx.out(`runner: process ${process.pid}. Stop it with: node scripts/queue.mjs stop`);
    const memory = newMemory();
    let lastFailure = null;
    while (!ctx.shouldStop()) {
      try {
        await runPass(ctx, memory);
        lastFailure = null;
      } catch (error) {
        const expected =
          error instanceof SourceError ||
          error instanceof QueueError ||
          error instanceof RefusedCommandError;
        if (!expected || error instanceof DamagedQueueError) throw error;
        // The same failure is logged one time.
        if (error.message !== lastFailure) {
          ctx.log({ action: 'pass', result: `failed, tried again later: ${error.message}` });
          ctx.err(`queue: ${error.message}. The pass is tried again later.`);
        }
        lastFailure = error.message;
      }
      for (let waited = 0; waited < intervalMs && !ctx.shouldStop(); waited += TICK_MS) {
        await sleep(Math.min(TICK_MS, intervalMs - waited));
      }
    }
    ctx.log({ action: 'runner', signal: `process ${process.pid}, ${why}`, result: 'stopped' });
    return 0;
  } catch (error) {
    ctx.log({ action: 'runner', result: `ended with an error: ${error.message}` });
    throw error;
  } finally {
    process.off('SIGINT', interrupt);
    process.off('SIGTERM', interrupt);
    rmSync(stopFile(ctx.dir), { force: true });
    if (lockPid(runnerLock) === process.pid) release();
  }
}

/**
 * Starts `run` as a detached process with no console window, and waits until it
 * holds the runner lock. Returns its process id.
 */
export async function startDetached(
  { dir, primary, env },
  {
    script = join(primary, 'scripts', 'queue.mjs'),
    waitMs = START_WAIT_MS,
    spawnProcess = spawn,
  } = {},
) {
  mkdirSync(dir, { recursive: true });
  const output = runnerOutput(dir);
  const file = openSync(output, 'a');
  let child;
  try {
    child = spawnProcess(process.execPath, [script, 'run'], {
      cwd: primary,
      env: withoutSessionEnv(env),
      detached: true,
      stdio: ['ignore', file, file],
      windowsHide: true,
    });
  } finally {
    closeSync(file);
  }
  let ended = false;
  child.on('exit', () => {
    ended = true;
  });
  child.on('error', () => {
    ended = true;
  });
  const { runnerLock } = queuePaths(dir);
  const end = Date.now() + waitMs;
  while (!ended && Date.now() < end) {
    if (child.pid && lockPid(runnerLock) === child.pid) {
      child.unref();
      return child.pid;
    }
    await new Promise((done) => setTimeout(done, 100));
  }
  // It is our own process, so end it: a later runner must not surprise the human.
  if (!ended) child.kill();
  throw new QueueError(
    `the runner did not take ${runnerLock}${ended ? ' and ended' : ` in ${waitMs / 1000} seconds`}. See ${output}`,
  );
}

/** Asks the runner to end, and waits for it. The bead sessions continue. */
export async function stopRunner(dir, { processStart, waitMs = STOP_WAIT_MS } = {}) {
  const { runnerLock } = queuePaths(dir);
  const holder = lockHolder(runnerLock, { processStart });
  if (!holder || holder.alive === false) return { pid: null };
  writeFileSync(stopFile(dir), `${holder.pid}\n`);
  const end = Date.now() + waitMs;
  while (Date.now() < end) {
    const now = lockPid(runnerLock);
    if (now !== undefined && now !== holder.pid) return { pid: holder.pid, ended: true };
    await new Promise((done) => setTimeout(done, 200));
  }
  return { pid: holder.pid, ended: false };
}
