#!/usr/bin/env node
// Reports the 5-hour and weekly usage limits of Claude Code and Codex from local
// files. It makes no model call and opens no network connection. Its messages
// hold no account id, session id, token or file path. See docs/building.md.

import { randomBytes } from 'node:crypto';
import {
  closeSync,
  fstatSync,
  mkdirSync,
  openSync,
  readdirSync,
  readFileSync,
  readSync,
  realpathSync,
  renameSync,
  statSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs';
import { homedir } from 'node:os';
import { basename, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const HELP = `Usage: node scripts/usage-limits.mjs [--max-age <minutes>]
       node scripts/usage-limits.mjs record | <statusline command>

Without "record", prints JSON with each usage window of Claude Code and Codex.
A missing, old or invalid value is "unknown". --max-age sets the age from which
a reading is old (default 30).

"record" copies stdin to stdout and saves the rate_limits of the Claude Code
statusline input.`;

export const DEFAULT_MAX_AGE_MINUTES = 30;

const WINDOWS = {
  five_hour: { seconds: 5 * 3600, minutes: 300 },
  seven_day: { seconds: 7 * 86400, minutes: 10080 },
};
const NAMES = Object.keys(WINDOWS);
const UNKNOWN = 'unknown';

// Two reset times this close to each other are the same window.
const SAME_WINDOW_SECONDS = 120;
const CLOCK_SKEW_SECONDS = 300;

const MAX_INPUT_BYTES = 4 * 1024 * 1024;
const LOCK_TRIES = 10;
const STALE_LOCK_MS = 10_000;

const CHUNK_BYTES = 256 * 1024;
const MAX_TAIL_BYTES = 8 * 1024 * 1024;
const MAX_FILES = 50;
// A reading that is older than this belongs to a window that has reset.
const MAX_FILE_AGE_SECONDS = 8 * 86400;

export function stateFile(env) {
  const dir = env.CLAUDE_CONFIG_DIR || join(homedir(), '.claude');
  return join(dir, 'othertongue-usage-limits.json');
}

function isObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

/** True if the reading {used_percentage, resets_at, seen_at} (Unix seconds) can be real. */
function isValid(reading, name, now) {
  if (!isObject(reading)) return false;
  const { used_percentage: used, resets_at: resets, seen_at: seen } = reading;
  return (
    Number.isFinite(used) &&
    used >= 0 &&
    Number.isFinite(resets) &&
    resets > 0 &&
    resets <= now + WINDOWS[name].seconds + 3600 &&
    Number.isFinite(seen) &&
    seen <= now + CLOCK_SKEW_SECONDS
  );
}

// Claude Code: record mode

/**
 * The stored state after one more observation. A later window replaces the
 * stored one, and an earlier window does not. In the same window the reading
 * with the newer activity wins, also when it is lower. With equal activity
 * times the higher percentage wins.
 */
export function merge(stored, limits, seenAt, now) {
  const next = {};
  for (const name of NAMES) {
    const old = isValid(stored?.[name], name, now) ? stored[name] : undefined;
    const value = limits?.[name];
    const incoming = {
      used_percentage: value?.used_percentage,
      resets_at: value?.resets_at,
      seen_at: seenAt,
    };
    if (!isValid(incoming, name, now)) {
      if (old) next[name] = old;
    } else if (!old || incoming.resets_at > old.resets_at + SAME_WINDOW_SECONDS) {
      next[name] = incoming;
    } else if (
      incoming.resets_at < old.resets_at - SAME_WINDOW_SECONDS ||
      seenAt < old.seen_at ||
      (seenAt === old.seen_at && incoming.used_percentage < old.used_percentage)
    ) {
      next[name] = old;
    } else {
      next[name] = incoming;
    }
  }
  return next;
}

function pause(ms) {
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
}

/** Runs `action` while this process holds the lock file. Does nothing if it cannot get it. */
function withLock(lock, action) {
  for (let attempt = 0; attempt < LOCK_TRIES; attempt += 1) {
    let handle;
    try {
      handle = openSync(lock, 'wx');
    } catch {
      try {
        // A process that was stopped can leave its lock. Accepted race: two
        // processes see the same stale lock, and one removes the new lock of the
        // other. Both then write. The rename keeps the file whole, and a lost
        // value comes back at the next statusline refresh.
        if (Date.now() - statSync(lock).mtimeMs > STALE_LOCK_MS) unlinkSync(lock);
      } catch {
        // Another process removed it.
      }
      pause(10);
      continue;
    }
    try {
      action();
    } finally {
      closeSync(handle);
      unlinkSync(lock);
    }
    return;
  }
}

/** Writes a temporary file and renames it over `file`, so a reader never sees half a file. */
function writeAtomic(file, text) {
  const temp = `${file}.${process.pid}-${randomBytes(4).toString('hex')}.tmp`;
  writeFileSync(temp, text);
  for (let attempt = 1; ; attempt += 1) {
    try {
      renameSync(temp, file);
      return;
    } catch (error) {
      // On Windows the rename fails while another process has the file open.
      if (attempt === 20) {
        unlinkSync(temp);
        throw error;
      }
      pause(10);
    }
  }
}

/** The stored state: null if there is none, {} if the file is not JSON. */
function loadState(file) {
  let text;
  try {
    text = readFileSync(file, 'utf8');
  } catch (error) {
    if (error.code === 'ENOENT') return null;
    throw error;
  }
  try {
    const state = JSON.parse(text);
    return isObject(state) ? state : {};
  } catch {
    return {};
  }
}

/**
 * The time (Unix seconds) of the last real API response in one transcript file,
 * or undefined. Claude Code adds lines in time order, so the last one counts.
 * A synthetic or API error entry is not a response.
 */
function responseTime(path) {
  let time;
  readLinesBackward(path, (line) => {
    if (!line.includes('"assistant"')) return false;
    let entry;
    try {
      entry = JSON.parse(line.toString('utf8'));
    } catch {
      return false;
    }
    if (entry?.type !== 'assistant' || entry.isApiErrorMessage) return false;
    if (entry.message?.model === '<synthetic>') return false;
    const seconds = Math.floor(Date.parse(entry.timestamp) / 1000);
    if (!Number.isFinite(seconds)) return false;
    time = seconds;
    return true;
  });
  return time;
}

/** The subagent transcripts of a session, newest change first. */
function subagentFiles(transcript) {
  if (!transcript.endsWith('.jsonl')) return [];
  const root = join(transcript.slice(0, -'.jsonl'.length), 'subagents');
  return jsonlFiles(root, () => true);
}

/**
 * The time of the last API response of the session or its subagents, which use
 * the same rate limits. The file time does not show this: Claude Code also
 * writes lines with no response, so an idle session would look active.
 * Undefined if the transcript cannot be read or no response is found. The
 * transcript format is internal to Claude Code, so there is no other source.
 */
function activityTime(transcript, now) {
  let time;
  try {
    time = responseTime(transcript);
  } catch {
    return undefined;
  }
  for (const file of subagentFiles(transcript)) {
    // A file has no response that is newer than its last change.
    if (time !== undefined && file.changed <= time) break;
    try {
      const found = responseTime(file.path);
      if (found !== undefined && !(time >= found)) time = found;
    } catch {
      // A file that cannot be read gives no time.
    }
  }
  return time === undefined ? undefined : Math.min(now, time);
}

/** Saves the rate limits of one statusline input. It keeps no other field. */
export function save(text, env, now) {
  const input = JSON.parse(text);
  const limits = input?.rate_limits;
  if (!isObject(limits)) return;
  const seenAt = activityTime(input.transcript_path, now);
  // With no activity time, an old reading could look new.
  if (seenAt === undefined) return;
  const file = stateFile(env);
  mkdirSync(dirname(file), { recursive: true });
  withLock(`${file}.lock`, () => {
    const stored = loadState(file);
    const next = merge(stored, limits, seenAt, now);
    if (Object.keys(next).length === 0) return;
    const json = JSON.stringify(next);
    if (json !== JSON.stringify(stored)) writeAtomic(file, json);
  });
}

/** Copies stdin to stdout without a change, then saves. It never fails the statusline. */
function record(env) {
  // The statusline must work even if this script cannot.
  process.on('uncaughtException', () => process.exit(0));
  process.stdout.on('error', () => {});
  const chunks = [];
  let size = 0;
  process.stdin.on('data', (chunk) => {
    process.stdout.write(chunk);
    size += chunk.length;
    if (size <= MAX_INPUT_BYTES) chunks.push(chunk);
  });
  process.stdin.on('error', () => process.stdout.end());
  process.stdin.on('end', () => {
    // The next command gets the end of its input only when this process exits.
    // So it waits for the save, and LOCK_TRIES keeps that wait short.
    process.stdout.end();
    if (size > MAX_INPUT_BYTES) return;
    try {
      save(Buffer.concat(chunks).toString('utf8'), env, Math.floor(Date.now() / 1000));
    } catch {
      // Bad input or a folder that cannot be written: keep the old state.
    }
  });
}

// Files of both tools

/** The files under `root` with a name that `wanted` accepts, newest change first. */
function jsonlFiles(root, wanted) {
  let names;
  try {
    names = readdirSync(root, { recursive: true });
  } catch {
    return [];
  }
  const files = [];
  for (const name of names) {
    if (!name.endsWith('.jsonl') || !wanted(basename(name))) continue;
    const path = join(root, name);
    try {
      files.push({ path, changed: statSync(path).mtimeMs / 1000 });
    } catch {
      // The file is gone.
    }
  }
  return files.sort((a, b) => b.changed - a.changed);
}

/** The session files, newest change first. A resumed session can be in an old date folder. */
function sessionFiles(env) {
  const root = join(env.CODEX_HOME || join(homedir(), '.codex'), 'sessions');
  return jsonlFiles(root, (name) => name.startsWith('rollout-'));
}

/** Calls `visit` for each line from the end of the file until it returns true. */
function readLinesBackward(path, visit) {
  const handle = openSync(path, 'r');
  try {
    let position = fstatSync(handle).size;
    const limit = Math.max(0, position - MAX_TAIL_BYTES);
    // The parts of a line that starts before the bytes that were read.
    let pending = [];
    while (position > limit) {
      const length = Math.min(CHUNK_BYTES, position - limit);
      position -= length;
      const chunk = Buffer.alloc(length);
      readSync(handle, chunk, 0, length, position);
      let end = length;
      for (let i = length - 1; i >= 0; i -= 1) {
        if (chunk[i] !== 10) continue;
        const line = Buffer.concat([chunk.subarray(i + 1, end), ...pending]);
        pending = [];
        end = i;
        if (visit(line)) return;
      }
      pending.unshift(chunk.subarray(0, end));
    }
    if (position === 0) visit(Buffer.concat(pending));
  } finally {
    closeSync(handle);
  }
}

// Codex: session files

/** The windows of one line of a session file, or [] if it holds no Codex limits. */
function codexWindows(line) {
  if (!line.includes('"token_count"')) return [];
  let entry;
  try {
    entry = JSON.parse(line.toString('utf8'));
  } catch {
    return [];
  }
  const limits = entry?.payload?.rate_limits;
  // Other limit ids (for example "premium") are not these windows.
  if (entry.payload?.type !== 'token_count' || limits?.limit_id !== 'codex') return [];
  const seenAt = Date.parse(entry.timestamp) / 1000;
  return [limits.primary, limits.secondary].flatMap((window) => {
    const name = NAMES.find((n) => WINDOWS[n].minutes === window?.window_minutes);
    if (!name) return [];
    const reading = {
      used_percentage: window.used_percent,
      resets_at: window.resets_at,
      seen_at: seenAt,
    };
    return [{ name, reading }];
  });
}

/** The newest valid reading of each window, and the windows that had an invalid one. */
export function readCodex(env, now) {
  const readings = {};
  const invalid = new Set();
  for (const file of sessionFiles(env).slice(0, MAX_FILES)) {
    if (file.changed < now - MAX_FILE_AGE_SECONDS) break;
    // A file has no reading that is newer than its last change.
    if (NAMES.every((name) => readings[name]?.seen_at >= file.changed)) break;
    const found = new Set();
    try {
      readLinesBackward(file.path, (line) => {
        for (const { name, reading } of codexWindows(line)) {
          if (found.has(name)) continue;
          if (!isValid(reading, name, now)) {
            invalid.add(name);
            continue;
          }
          found.add(name);
          if (!(readings[name]?.seen_at >= reading.seen_at)) readings[name] = reading;
        }
        return found.size === NAMES.length;
      });
    } catch {
      // A file that cannot be read gives no reading.
    }
  }
  return { readings, invalid };
}

function readClaude(env, now) {
  const readings = {};
  const invalid = new Set();
  let state = null;
  try {
    state = loadState(stateFile(env));
  } catch {
    // A file that cannot be read gives no reading.
  }
  for (const name of NAMES) {
    if (isValid(state?.[name], name, now)) readings[name] = state[name];
    // loadState gives {} for a file that is not JSON.
    else if (state && (state[name] !== undefined || Object.keys(state).length === 0)) {
      invalid.add(name);
    }
  }
  return { readings, invalid };
}

// Report

function describe(reading, isInvalid, now, maxAgeSeconds) {
  if (!reading) {
    return {
      used_percentage: UNKNOWN,
      resets_at: UNKNOWN,
      age_seconds: UNKNOWN,
      reason: isInvalid ? 'invalid' : 'missing',
    };
  }
  const age = Math.max(0, Math.round(now - reading.seen_at));
  let reason;
  if (reading.resets_at <= now) reason = 'reset';
  else if (age > maxAgeSeconds) reason = 'old';
  return {
    used_percentage: reason ? UNKNOWN : reading.used_percentage,
    resets_at: new Date(reading.resets_at * 1000).toISOString(),
    age_seconds: age,
    ...(reason && { reason }),
  };
}

export function report(env, now, maxAgeMinutes = DEFAULT_MAX_AGE_MINUTES) {
  const section = ({ readings, invalid }) =>
    Object.fromEntries(
      NAMES.map((name) => [
        name,
        describe(readings[name], invalid.has(name), now, maxAgeMinutes * 60),
      ]),
    );
  return {
    generated_at: new Date(now * 1000).toISOString(),
    max_age_minutes: maxAgeMinutes,
    claude: section(readClaude(env, now)),
    codex: section(readCodex(env, now)),
  };
}

export function main(args, env = process.env, print = console.log, printError = console.error) {
  if (args.length === 1 && (args[0] === '--help' || args[0] === '-h')) {
    print(HELP);
    return 0;
  }
  let maxAge = DEFAULT_MAX_AGE_MINUTES;
  if (args.length) {
    maxAge = Number(args[1]);
    if (args.length !== 2 || args[0] !== '--max-age' || !(maxAge > 0) || maxAge === Infinity) {
      // The argument is not repeated here: it can be a path.
      printError(`Wrong arguments.\n${HELP}`);
      return 2;
    }
  }
  try {
    print(JSON.stringify(report(env, Math.floor(Date.now() / 1000), maxAge), null, 2));
    return 0;
  } catch {
    // No error text and no stack: both can hold a path.
    printError('usage-limits: could not make the report');
    return 1;
  }
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  if (args[0] === 'record') record(process.env);
  else process.exitCode = main(args);
}
