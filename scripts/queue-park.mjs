// Park: the runner saves the question of a waiting session, stops the session and
// removes the build files of its worktree (docs/factory-queue.md section 8). It
// has no deletion command of its own: only the shared helper in
// scripts/remove-folder.mjs deletes. No model is called.

import { mkdirSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { factoryMentions } from './cleanup-plan.mjs';
import { beadIdFromBranch, pathKey } from './factory-status.mjs';
import { openRecord, staleAnswer } from './queue-questions.mjs';
import { LOST_PASSES, listedSession } from './queue-sessions.mjs';
import { QUIET_MS, stopSession } from './queue-signals.mjs';
import { liveSessions, readCodex, readProcesses, readSessions } from './queue-sources.mjs';
import { startReason } from './queue-start.mjs';
import { appendLog, moveEntry, oneLine, queuePaths, shortId } from './queue-store.mjs';
import { BUILD_FOLDERS, lstatOrNull, removeBuildFolder } from './remove-folder.mjs';

/** The end of a session log that is kept. */
const LOG_LENGTH = 20_000;
// Terminal color, cursor and title codes.
// eslint-disable-next-line no-control-regex
const TERMINAL_CODES = /\x1b(?:\][^\x07\x1b]*(?:\x07|\x1b\\)|\[[0-9;?]*[ -/]*[@-~]|[@-_])/g;

/** The end of `claude logs`, or null. */
function sessionLog(ctx, id) {
  if (!/^[0-9a-f]{8}$/.test(id ?? '')) return null;
  const result = ctx.exec('claude', ['logs', id], { cwd: ctx.primary, timeout: 90_000 });
  if (result.error || result.status !== 0) return null;
  const text = (result.stdout ?? '').replace(TERMINAL_CODES, '').trim();
  return text ? `${text.slice(-LOG_LENGTH)}\n` : null;
}

/** Saves the question in the entry, or the end of the session log in the queue folder. */
function saveQuestion(ctx, sources, entry, listed) {
  const { sessionId, id } = entry.session;
  const old = entry.question?.sessionId === sessionId ? entry.question : null;
  const record = openRecord(entry, sources.beads.get(entry.bead));
  const waitingFor = listed?.waitingFor ? oneLine(listed.waitingFor) : (old?.waitingFor ?? null);
  let question;
  if (record) {
    question = { ...record, structured: true, sessionId, waitingFor };
  } else {
    const text = sessionLog(ctx, id);
    let log = old?.log ?? null;
    if (text) {
      const folder = join(queuePaths(ctx.dir).dir, 'questions');
      mkdirSync(folder, { recursive: true });
      log = join(folder, `${shortId(entry.bead)}.txt`);
      writeFileSync(log, text);
    }
    const at = old?.at ?? ctx.now().toISOString();
    question = { structured: false, at, log, sessionId, waitingFor };
  }
  ctx.update((queue) => {
    const now = queue.entries.find((e) => e.bead === entry.bead);
    if (now?.session?.sessionId === sessionId) now.question = question;
  });
  if (old) return;
  ctx.log({
    bead: entry.bead,
    action: 'save-question',
    session: id,
    result: question.structured ? 'saved' : 'not structured',
    ...(question.log ? { path: question.log } : {}),
  });
}

/**
 * The queued entry that passes all start checks when the areas and the place of
 * `entry` are ignored, or null. `claimed` holds the entries that already caused
 * a park in this pass.
 */
function workInPlace(ctx, sources, entry, listed, claimed) {
  const queue = ctx.queue();
  if (queue.settings.paused) return null;
  const rest = { ...queue, entries: queue.entries.filter((e) => e.bead !== entry.bead) };
  const without = { ...sources, sessions: sources.sessions.filter((s) => s.id !== listed.id) };
  const next = rest.entries.find(
    (e) => e.state === 'queued' && !claimed.has(e.bead) && !startReason(e, rest, without),
  );
  return next?.bead ?? null;
}

/** Stops the session. Returns false if it still has a process, and reports why. */
function stopped(ctx, memory, sources, entry, listed, signal) {
  // A lost session cannot be stopped.
  if (!listed) return true;
  const refused = stopSession(ctx, sources, entry, listed, signal);
  if (!refused) {
    memory.refused.delete(entry.bead);
    return true;
  }
  ctx.update((queue) => {
    const now = queue.entries.find((e) => e.bead === entry.bead);
    if (now?.state === 'waiting') now.reason = refused;
  });
  if (memory.refused.get(entry.bead) !== refused) {
    memory.refused.set(entry.bead, refused);
    ctx.log({ bead: entry.bead, action: 'park', signal, result: refused });
  }
  return false;
}

/** An answer that the session did not get: the next session of the entry gets it. */
function requeueForAnswer(ctx, entry) {
  ctx.update((queue) => {
    const now = queue.entries.find((e) => e.bead === entry.bead);
    if (now?.state !== 'waiting' || now.session?.sessionId !== entry.session.sessionId) return;
    Object.assign(now, {
      state: 'queued',
      resume: true,
      question: null,
      reason: 'its session did not get the answer. It gets a new session.',
    });
    moveEntry(queue, entry.bead, 1);
  });
  ctx.log({ bead: entry.bead, action: 'answer-not-got', result: 'queued' });
}

/**
 * What to do with one waiting entry. Returns the entry if it is stopped and
 * ready to park, else null.
 */
function consider(ctx, memory, sources, saved, claimed) {
  let entry = saved;
  const bead = sources.beads.get(entry.bead);
  // Rule 1: a closed or merged bead is not parked.
  if (!bead || bead.status === 'closed' || sources.merged.has(entry.bead)) return null;
  const listed = listedSession(sources.sessions, entry.session);
  if (listed) {
    memory.unseen.delete(entry.bead);
    const { sessionId } = entry.session;
    if (sessionId && listed.sessionId !== sessionId) return null;
    if (listed.status === 'busy') return null;
  } else {
    // 2 passes must not find the session before it counts as lost.
    const count = (memory.unseen.get(entry.bead) ?? 0) + 1;
    memory.unseen.set(entry.bead, count);
    if (count < LOST_PASSES) return null;
  }
  const gone = !listed?.pid;
  const quiet = (memory.timers.get(entry.bead)?.quietMs ?? 0) >= QUIET_MS;

  if (entry.answer && !entry.answer.got) {
    if (!staleAnswer(entry.answer, bead)) {
      if (!gone && !quiet) return null;
      const signal = 'the session did not get the answer';
      if (stopped(ctx, memory, sources, entry, listed, signal)) requeueForAnswer(ctx, entry);
      return null;
    }
    entry = { ...entry, answer: null };
    ctx.update((queue) => {
      const now = queue.entries.find((e) => e.bead === entry.bead);
      if (now) now.answer = null;
    });
    const result = 'a newer question was asked, so the saved answer is not used';
    ctx.log({ bead: entry.bead, action: 'answer-old', result });
  }

  // A `ready` or `stopped` record decides the state when the session is quiet.
  const { result, result_session: by } = bead.metadata ?? {};
  if (!quiet && by === entry.session.sessionId && ['ready', 'stopped'].includes(result)) {
    return null;
  }
  let signal = 'the waiting session has no process';
  if (!gone) {
    if (!quiet) return null;
    const next = workInPlace(ctx, sources, entry, listed, claimed);
    if (!next) return null;
    claimed.add(next);
    signal = `the session is quiet, and ${next} can start in its place`;
  }
  saveQuestion(ctx, sources, entry, listed);
  return stopped(ctx, memory, sources, entry, listed, signal) ? { entry, signal } : null;
}

/** Why a session or a process uses the worktree of the bead, or null. */
function userOf(ctx, sources, entry, worktree) {
  const sessions = readSessions(ctx);
  const live = liveSessions({ ...sources, sessions }, ctx.queue()).find((l) =>
    l.beads.has(entry.bead),
  );
  if (live) return `a live session works on the bead: ${oneLine(live.session.id ?? 'no id')}`;
  if (readCodex(ctx, sources.beads).some((c) => c.bead === entry.bead)) {
    return 'a Codex session works on the bead';
  }
  const platform = ctx.platform ?? process.platform;
  const folder = basename(worktree);
  const wanted = platform === 'win32' ? folder.toLowerCase() : folder;
  for (const p of readProcesses(ctx)) {
    if (p.pid === process.pid) continue;
    for (const mention of factoryMentions(p.commandLine, platform)) {
      if (mention.folders.includes(wanted)) return `process ${p.pid} names the worktree`;
      if (mention.unreadable) return `process ${p.pid} has a path that cannot be read`;
    }
  }
  return null;
}

/** The runner's own commands, in the shape that the removal helper expects. */
const helperExec =
  (ctx) =>
  (program, args, options = {}) => {
    const result = ctx.exec(program, args, { ...options, timeout: 90_000 });
    const ok = !result.error && result.status === 0;
    const reason = ok ? null : (result.error?.code ?? `exit ${result.status}`);
    return { ok, stdout: result.stdout ?? '', reason };
  };

/**
 * Removes the listed build folders of one worktree. `report` gets the reason for
 * each folder that stays or is partly removed. Returns true if any file is gone.
 */
async function removeBuildFiles(ctx, sources, entry, worktree, report) {
  const present = BUILD_FOLDERS.filter((folder) => lstatOrNull(join(worktree, folder)));
  if (!present.length) return false;
  let used = null;
  const inUse = () => (used = userOf(ctx, sources, entry, worktree));
  const keepAll = (reason) => {
    ctx.log({ bead: entry.bead, action: 'keep-build-files', path: worktree, result: reason });
    report(`build files are kept: ${reason}`);
  };
  if (inUse()) {
    keepAll(used);
    return false;
  }
  let removed = false;
  for (const folder of present) {
    const result = await removeBuildFolder({
      worktree,
      folder,
      inUse,
      exec: helperExec(ctx),
      // Throws if it cannot write, so that no path goes before it is in the log.
      log: (record) => appendLog(ctx.dir, record, ctx.now),
      platform: ctx.platform ?? process.platform,
      repoDir: ctx.primary,
    });
    if (used) {
      keepAll(used);
      break;
    }
    if (result.status === 'removed') removed = true;
    if (result.status === 'kept') {
      const line = { bead: entry.bead, action: 'keep-build-folder', path: result.path };
      ctx.log({ ...line, result: result.reason });
      report(`${folder} is kept: ${result.reason}`);
    }
    if (result.status === 'failed') {
      // A process can hold a file. It is not tried again.
      const line = { bead: entry.bead, action: 'partial-removal', path: result.path };
      ctx.log({ ...line, result: result.reason });
      report(`partial removal of ${result.path}`);
      return true;
    }
  }
  return removed;
}

/** Sets `parked`, if the entry did not change since the stop. */
function setParked(ctx, { entry, signal }, { removed, problems }) {
  const parked = ctx.update((queue) => {
    const now = queue.entries.find((e) => e.bead === entry.bead);
    if (now?.state !== 'waiting' || now.session?.sessionId !== entry.session.sessionId) {
      return false;
    }
    now.state = 'parked';
    now.resume = true;
    if (removed) now.buildFilesRemoved = true;
    now.reason = ['it has a question: run queue.mjs questions', ...problems].join('. ');
    return true;
  });
  if (parked) {
    ctx.log({
      bead: entry.bead,
      action: 'park',
      session: entry.session.id,
      signal,
      result: 'parked',
    });
  }
}

const worktreesOf = (ctx, sources, bead) =>
  sources.worktrees
    .filter(
      (w) =>
        beadIdFromBranch(w.branch, sources.beads) === bead &&
        pathKey(w.path) !== pathKey(ctx.primary),
    )
    .map((w) => w.path);

/** Removes the build files of a stopped entry and parks it. */
async function finish(ctx, sources, stoppedEntry, worktrees) {
  const { entry } = stoppedEntry;
  const problems = [];
  let removed = false;
  for (const worktree of worktrees) {
    try {
      const report = (text) => problems.push(oneLine(text));
      removed = (await removeBuildFiles(ctx, sources, entry, worktree, report)) || removed;
    } catch (error) {
      // A check that cannot run keeps the files. The entry is parked in each case.
      const result = `could not check: ${error.message}`;
      ctx.log({ bead: entry.bead, action: 'keep-build-files', path: worktree, result });
      problems.push(oneLine(`build files are kept: ${result}`));
    }
  }
  setParked(ctx, stoppedEntry, { removed, problems });
}

/**
 * The step between actOnSignals and startEntries. It returns a promise only if a
 * worktree has files to check, so that the next step waits for the removal.
 */
export function parkEntries(ctx, memory, sources) {
  const claimed = new Set();
  const removals = [];
  for (const { bead } of ctx.queue().entries.filter((e) => e.state === 'waiting')) {
    if (ctx.shouldStop()) break;
    const entry = ctx.queue().entries.find((e) => e.bead === bead);
    if (entry?.state !== 'waiting' || !entry.session) continue;
    const ready = consider(ctx, memory, sources, entry, claimed);
    if (!ready) continue;
    const worktrees = worktreesOf(ctx, sources, bead);
    if (worktrees.length) removals.push([ready, worktrees]);
    else setParked(ctx, ready, { removed: false, problems: [] });
  }
  if (!removals.length) return undefined;
  return removals.reduce(
    (before, [ready, worktrees]) => before.then(() => finish(ctx, sources, ready, worktrees)),
    Promise.resolve(),
  );
}
