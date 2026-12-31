// Park: the runner saves the question of a waiting session, stops the session and
// removes the build files of its worktree (docs/factory-queue.md section 8). It
// has no deletion command of its own: only the shared helper in
// scripts/remove-folder.mjs deletes. No model is called.

import { mkdirSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { stripVTControlCharacters } from 'node:util';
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

/** The end of `claude logs`, or null. */
function sessionLog(ctx, id) {
  if (!/^[0-9a-f]{8}$/.test(id ?? '')) return null;
  const result = ctx.exec('claude', ['logs', id], { cwd: ctx.primary, timeout: 90_000 });
  if (result.error || result.status !== 0) return null;
  const text = stripVTControlCharacters(result.stdout ?? '').trim();
  return text ? `${text.slice(-LOG_LENGTH)}\n` : null;
}

/** Saves the question in the entry, or the end of the session log in the queue folder. */
function saveQuestion(ctx, sources, entry, listed) {
  const { sessionId, id } = entry.session;
  const previous = entry.question?.sessionId === sessionId ? entry.question : null;
  const record = openRecord(entry, sources.beads.get(entry.bead));
  const waitingFor = listed?.waitingFor
    ? oneLine(listed.waitingFor)
    : (previous?.waitingFor ?? null);
  let question;
  if (record) {
    question = { ...record, structured: true, sessionId, waitingFor };
  } else {
    const text = sessionLog(ctx, id);
    let log = previous?.log ?? null;
    if (text) {
      const folder = join(queuePaths(ctx.dir).dir, 'questions');
      mkdirSync(folder, { recursive: true });
      log = join(folder, `${shortId(entry.bead)}.txt`);
      writeFileSync(log, text, { mode: 0o600 });
    }
    const at = previous?.at ?? entry.waitingAt ?? ctx.now().toISOString();
    question = { structured: false, at, log, sessionId, waitingFor };
  }
  ctx.update((queue) => {
    const now = queue.entries.find((e) => e.bead === entry.bead);
    if (now?.session?.sessionId === sessionId) now.question = question;
  });
  if (previous) return;
  ctx.log({
    bead: entry.bead,
    action: 'save-question',
    session: id,
    result: question.structured ? 'saved' : 'not structured',
    ...(question.log ? { path: question.log } : {}),
  });
}

/**
 * A queued entry that `entry` holds back: it fails the start checks now, and
 * passes them all without the areas and the place of `entry`. Null if there is
 * none. `claimed` holds the entries that already caused a park in this pass.
 */
function heldBack(ctx, sources, entry, listed, claimed) {
  const queue = ctx.queue();
  if (queue.settings.paused) return null;
  const rest = { ...queue, entries: queue.entries.filter((e) => e.bead !== entry.bead) };
  const without = { ...sources, sessions: sources.sessions.filter((s) => s.id !== listed.id) };
  const next = rest.entries.find(
    (e) =>
      e.state === 'queued' &&
      !claimed.has(e.bead) &&
      startReason(e, queue, sources) &&
      !startReason(e, rest, without),
  );
  return next?.bead ?? null;
}

/**
 * Stops the session. Returns false if it still has a process, and reports why.
 * A reason that is the same as `before`, of the last pass, is not logged again.
 */
function stopOrReport(ctx, memory, sources, entry, listed, signal, before) {
  // A lost session cannot be stopped.
  if (!listed) return true;
  const refused = stopSession(ctx, sources, entry, listed, signal);
  if (!refused) return true;
  ctx.update((queue) => {
    const now = queue.entries.find((e) => e.bead === entry.bead);
    if (now?.state === 'waiting') now.reason = refused;
  });
  memory.refused.set(entry.bead, refused);
  if (before !== refused) {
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
 * The key of the count of passes that do not find a session. It has the bead,
 * because more than one entry can have no session id.
 */
const unseenKey = (entry) => `${entry.bead} ${entry.session?.sessionId}`;

/**
 * Stops the session of one waiting entry, if the rules say so. Returns the entry
 * if it is ready to park, else null. `refusedBefore` is why the last pass could
 * not stop it.
 */
function stopIfDue(ctx, memory, sources, saved, claimed, refusedBefore) {
  let entry = saved;
  const bead = sources.beads.get(entry.bead);
  // Rule 1: a closed or merged bead is not parked.
  if (!bead || bead.status === 'closed' || sources.merged.has(entry.bead)) return null;
  const listed = listedSession(sources.sessions, entry.session);
  if (listed) {
    memory.unseen.delete(unseenKey(entry));
    const { sessionId } = entry.session;
    if (sessionId && listed.sessionId !== sessionId) return null;
    if (listed.status === 'busy') return null;
  } else {
    // 2 passes must not find the session before it counts as lost.
    const count = (memory.unseen.get(unseenKey(entry)) ?? 0) + 1;
    memory.unseen.set(unseenKey(entry), count);
    if (count < LOST_PASSES) return null;
  }
  const gone = !listed?.pid;
  const quiet = (memory.timers.get(entry.bead)?.quietMs ?? 0) >= QUIET_MS;

  if (entry.answer && !entry.answer.got) {
    if (!staleAnswer(entry.answer, bead)) {
      if (!gone && !quiet) return null;
      const signal = 'the session did not get the answer';
      if (stopOrReport(ctx, memory, sources, entry, listed, signal, refusedBefore)) {
        requeueForAnswer(ctx, entry);
      }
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
    const next = heldBack(ctx, sources, entry, listed, claimed);
    if (!next) return null;
    claimed.add(next);
    signal = `the session is quiet, and ${next} can start in its place`;
  }
  saveQuestion(ctx, sources, entry, listed);
  const done = stopOrReport(ctx, memory, sources, entry, listed, signal, refusedBefore);
  return done ? { entry, signal } : null;
}

/** Why no more file of the entry can be removed, though nothing uses its worktree. */
function haltReason(ctx, entry) {
  if (ctx.shouldStop()) return 'the runner stops';
  const now = ctx.queue().entries.find((e) => e.bead === entry.bead);
  const same = now?.state === 'waiting' && now.session?.sessionId === entry.session.sessionId;
  return same ? null : 'the queue changed';
}

/**
 * Why the build files of the worktree must stay, or null: a session or a process
 * uses it, the runner stops, or the entry changed.
 */
function blockerOf(ctx, sources, entry, worktree) {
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
  // Last, because the reads above take time.
  return haltReason(ctx, entry);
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
  const inUse = () => blockerOf(ctx, sources, entry, worktree);
  const keepAll = (reason) => {
    ctx.log({ bead: entry.bead, action: 'keep-build-files', path: worktree, result: reason });
    report(`build files are kept: ${reason}`);
  };
  const blocker = inUse();
  if (blocker) {
    keepAll(blocker);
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
    // The helper asks inUse again. A blocker that came keeps each later folder too.
    const late = result.status === 'kept' ? inUse() : null;
    if (late) {
      keepAll(late);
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
async function removeFilesAndPark(ctx, sources, stoppedEntry, worktrees) {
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

/** The step between actOnSignals and startEntries. */
export async function parkEntries(ctx, memory, sources) {
  const claimed = new Set();
  const waiting = ctx.queue().entries.filter((e) => e.state === 'waiting');
  // A session that works again gets a new count of passes that do not find it.
  const keys = new Set(waiting.map(unseenKey));
  for (const key of memory.unseen.keys()) if (!keys.has(key)) memory.unseen.delete(key);
  for (const { bead } of waiting) {
    if (ctx.shouldStop()) break;
    const entry = ctx.queue().entries.find((e) => e.bead === bead);
    if (entry?.state !== 'waiting' || !entry.session) continue;
    const before = memory.refused.get(bead);
    memory.refused.delete(bead);
    const due = stopIfDue(ctx, memory, sources, entry, claimed, before);
    if (due) await removeFilesAndPark(ctx, sources, due, worktreesOf(ctx, sources, bead));
    else if (before && !memory.refused.has(bead)) {
      // The reason of the last pass is not true now.
      ctx.update((queue) => {
        const now = queue.entries.find((e) => e.bead === bead);
        if (now?.state === 'waiting' && now.reason === before) now.reason = 'it waits';
      });
    }
  }
}
