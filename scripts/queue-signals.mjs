// What the runner does when a session finishes, waits, stalls, fails or meets a
// usage limit: the classification of docs/factory-queue.md section 6, and the
// stop of a session with the proof of section 7. No model is called. Park
// (section 8) and the steps after a merge (section 7) are not here.

import { homedir } from 'node:os';
import { join } from 'node:path';
import { beadIdFromBranch } from './factory-status.mjs';
import { countBroken, listedSession, newTry } from './queue-sessions.mjs';
import { readSessions } from './queue-sources.mjs';
import { moveEntry, oneLine } from './queue-store.mjs';

export const QUIET_MS = 10 * 60_000;
export const STALL_MS = 180 * 60_000;
// One pass adds at most this, so the time of a sleeping computer does not count.
const MAX_STEP_MS = 5 * 60_000;
const BLOCKED_PASSES = 2;
const LOST_PASSES = 2;
const RESULTS = new Set(['ready', 'question', 'stopped']);
const READY_LABEL = 'ready for human';

/** The result record of this session on the bead, or null. */
function recordOf(bead, saved) {
  const { result, result_at: at, result_session: session, result_pr: pr } = bead?.metadata ?? {};
  if (!saved?.sessionId || session !== saved.sessionId) return null;
  return RESULTS.has(result) && typeof at === 'string' ? { result, at, pr: Number(pr) } : null;
}

/**
 * `new` becomes `idle` when the session is not busy, and `idle` becomes `old`
 * when it is busy again: a new turn started (section 6, "Result record").
 */
function phaseOf(saved, record, busy) {
  if (saved?.at !== record.at) return { at: record.at, phase: busy ? 'new' : 'idle' };
  if (saved.phase === 'new' && !busy) return { at: record.at, phase: 'idle' };
  if (saved.phase === 'idle' && busy) return { at: record.at, phase: 'old' };
  return saved;
}

/** The entry whose session the pass can judge. A `starting` one is not confirmed. */
const watched = (entry) =>
  entry.state !== 'done' && entry.state !== 'starting' && Boolean(entry.session);

/** The id of the session is the same, but Claude Code gave it a new sessionId. */
const changed = (saved, listed) =>
  Boolean(saved.sessionId && listed?.sessionId && saved.sessionId !== listed.sessionId);

/** The parts of the PR and of the bead whose change shows that work goes on. */
function progress(entry, sources) {
  const bead = sources.beads.get(entry.bead);
  const tree = sources.worktrees.find(
    (w) => beadIdFromBranch(w.branch, sources.beads) === entry.bead,
  );
  const pr = sources.prs.find((p) => p.number === entry.pr);
  return [bead?.updated_at, tree?.head, pr?.updatedAt, pr?.checks];
}

/**
 * The timers of one session. They are only in memory, so a restart begins at 0
 * and the runner acts later, not earlier.
 */
function observe(ctx, memory, entry, listed, sources) {
  const now = ctx.now().getTime();
  const key = entry.session.sessionId ?? entry.session.name;
  const busy = listed?.status === 'busy';
  const own = [Boolean(listed?.pid), listed?.state, listed?.status];
  const quietSign = JSON.stringify(own);
  const stallSign = JSON.stringify([own, progress(entry, sources)]);
  let seen = memory.watch.get(entry.bead);
  if (seen?.key !== key) seen = { key, at: now, quietMs: 0, stallMs: 0, blocked: 0 };
  const step = Math.min(Math.max(now - seen.at, 0), MAX_STEP_MS);
  const next = {
    key,
    at: now,
    quietSign,
    stallSign,
    quietMs: !busy && seen.quietSign === quietSign ? seen.quietMs + step : 0,
    stallMs: seen.stallSign === stallSign ? seen.stallMs + step : 0,
    blocked: listed?.state === 'blocked' && !busy ? seen.blocked + 1 : 0,
  };
  memory.watch.set(entry.bead, next);
  return next;
}

/** The number of background tasks of a session, or null if it is unknown. */
function backgroundTasks(ctx, id) {
  if (!/^[0-9a-f]+$/.test(id ?? '')) return null;
  const folder = ctx.env.CLAUDE_CONFIG_DIR || join(homedir(), '.claude');
  try {
    const text = ctx.readText(join(folder, 'jobs', id, 'state.json'));
    const tasks = JSON.parse(text).inFlight?.tasks;
    return Number.isInteger(tasks) ? tasks : null;
  } catch {
    return null;
  }
}

const windowFull = (usage) =>
  [usage?.five_hour, usage?.seven_day].some((w) => w?.used_percentage >= 100);

/** True if the PR of a `ready` record is the bead's own and has the label. */
function prReady(record, entry, sources) {
  const pr = sources.prs.find((p) => p.number === record.pr);
  return Boolean(
    pr &&
    beadIdFromBranch(pr.headRefName, sources.beads) === entry.bead &&
    pr.labels.includes(READY_LABEL),
  );
}

/**
 * The first row of the table in section 6 that applies, or null. `to` is the
 * next state. `stop` is `alive` to stop a session that has a process, or
 * `listed` to stop it also with none.
 */
function classify(ctx, entry, facts, sources) {
  const { listed, lost, seen, record, phase } = facts;
  const quiet = seen.quietMs >= QUIET_MS;
  const stalled = seen.stallMs >= STALL_MS;
  const busy = listed?.status === 'busy';
  const state = listed?.state;
  const gone = !listed?.pid;

  const closed = sources.beads.get(entry.bead)?.status === 'closed';
  if (closed || sources.merged.has(entry.bead)) {
    const signal = closed ? 'the bead is closed' : 'the PR of the bead is merged';
    if (!gone && !quiet && !stalled) return null;
    // 2 passes must not find a running session before it counts as lost.
    if (!listed && entry.state === 'running' && !lost) return null;
    // Each other state keeps its reason: the start step can change it.
    const moves = ['running', 'waiting', 'review'].includes(entry.state);
    if (!moves && gone) return null;
    return {
      signal,
      stop: 'alive',
      to: moves ? 'review' : entry.state,
      reason: `${signal}: use /cleanup`,
    };
  }
  if (entry.state !== 'running' && entry.state !== 'waiting') return null;
  if (entry.state === 'waiting' && busy) {
    return { signal: 'the session is busy again', to: 'running', reason: null };
  }
  // 2 passes must not find a running session before it counts as lost.
  if (!listed && entry.state === 'running' && !lost) return null;

  const usable =
    record &&
    quiet &&
    (record.result === 'ready' ? prReady(record, entry, sources) : phase !== 'old');
  if (usable && record.result === 'ready') {
    return {
      signal: `finished: result record ready, PR #${record.pr}`,
      stop: 'alive',
      to: 'review',
      reason: `PR #${record.pr} is ready for the human`,
      used: true,
    };
  }
  if (usable && record.result === 'stopped') {
    return {
      signal: 'result record stopped',
      stop: 'alive',
      to: 'failed',
      reason: `the session stopped with a reason: see the bead note "result ${record.at}"`,
      used: true,
    };
  }
  const prompt = listed?.waitingFor ? `: ${oneLine(listed.waitingFor)}` : '';
  if (usable) {
    return {
      signal: 'result record question',
      to: 'waiting',
      reason: `it has a question${prompt}`,
      used: true,
    };
  }
  const blocked = seen.blocked >= BLOCKED_PASSES;
  if (blocked || (entry.state === 'waiting' && gone)) {
    return {
      signal: blocked ? `the state is blocked${prompt}` : 'the waiting session has no process',
      to: 'waiting',
      reason: gone && !blocked ? 'it waits, and its session has no process' : `it waits${prompt}`,
      broken: entry.state === 'running' && !record,
    };
  }
  // A record that is not usable yet, because the session is not quiet.
  if (lost && record && !quiet) return null;
  if ((quiet || lost) && state !== 'working' && state !== 'blocked' && windowFull(sources.usage)) {
    return {
      signal: 'the session ended and a usage window is at 100%',
      stop: 'listed',
      to: 'usage',
    };
  }
  let failed = null;
  if (lost) failed = 'the session is lost';
  else if (quiet && gone && state !== 'blocked') failed = 'the session ended with no result record';
  else if (quiet && (state === 'failed' || state === 'stopped')) {
    failed = `the session is ${state} with no result record`;
  } else if (quiet && state === 'done' && backgroundTasks(ctx, listed.id) === 0) {
    failed = 'the session is done with no result record and no background task';
  } else if (stalled && state !== 'blocked') failed = 'no change for 180 minutes';
  return failed && { signal: failed, stop: 'listed', to: 'try', broken: true };
}

/**
 * Stops the session with the proof of section 7, read again immediately before.
 * Returns null if it has no process now, else why the entry keeps its state.
 */
function stopSession(ctx, sources, entry, seen, signal) {
  const saved = entry.session;
  const fresh = readSessions(ctx);
  const listed = listedSession(fresh, saved);
  if (!listed) {
    sources.sessions = fresh;
    return null;
  }
  const manual = `run claude stop ${oneLine(saved.id ?? listed.id ?? saved.name)}`;
  if (!saved.id || !saved.sessionId || listed.sessionId !== saved.sessionId) {
    return listed.pid ? `the queue cannot prove that it started the session: ${manual}` : null;
  }
  // The session changed after the pass read it, so the signal is not true now.
  const same =
    listed.state === seen?.state &&
    listed.status === seen?.status &&
    Boolean(listed.pid) === Boolean(seen?.pid);
  if (!same) return 'the session changed, so it is not stopped now';
  const now = ctx.queue().entries.find((e) => e.bead === entry.bead);
  if (now?.session?.sessionId !== saved.sessionId || now.state !== entry.state) {
    return 'the queue changed, so the session is not stopped now';
  }

  // Logged before the command, so that a failed read after it does not hide it.
  const record = { bead: entry.bead, action: 'stop', session: saved.id };
  ctx.log({ ...record, signal, result: 'asked' });
  const result = ctx.exec('claude', ['stop', saved.id], { cwd: ctx.primary, timeout: 90_000 });
  const after = readSessions(ctx);
  sources.sessions = after;
  const alive = Boolean(listedSession(after, saved)?.pid);
  const failed = result.error?.code ?? (result.status !== 0 ? `exit ${result.status}` : null);
  ctx.log({
    ...record,
    result: alive ? 'the session still has a process' : 'no process',
    ...(failed ? { error: failed } : {}),
  });
  return alive ? `the session does not end: ${manual}` : null;
}

/** Applies one decision to the entry. */
function apply(queue, memory, entry, action, log) {
  const before = `${entry.state} ${entry.reason}`;
  // A later session of the entry starts with a new count.
  memory.missing.delete(entry.bead);
  if (action.used && entry.answer?.got) entry.answer = null;
  if (action.to === 'try' || action.to === 'usage') {
    const rebooted = memory.ended.get(entry.bead) === entry.session.sessionId;
    if (action.to === 'try' && !rebooted) {
      newTry(queue, entry, action.signal, log);
      if (action.broken) countBroken(queue, memory, entry.bead, log);
      return;
    }
    Object.assign(entry, {
      state: 'queued',
      resume: true,
      reason:
        action.to === 'usage'
          ? 'its session ended at a usage limit. It starts again after the reset.'
          : 'its session had no process when the runner started. It gets a new session.',
    });
    moveEntry(queue, entry.bead, 1);
  } else {
    entry.state = action.to;
    entry.reason = action.reason;
    if (action.broken) countBroken(queue, memory, entry.bead, log);
  }
  if (`${entry.state} ${entry.reason}` !== before) {
    log({
      bead: entry.bead,
      action: 'classify',
      session: entry.session.id,
      signal: action.signal,
      result: entry.state,
    });
  }
}

/** The values of the pass for each entry with a session, and the record phase. */
function readFacts(ctx, memory, sources) {
  const facts = new Map();
  const first = !memory.watched;
  memory.watched = true;
  ctx.update((queue) => {
    for (const entry of queue.entries) {
      if (!watched(entry)) continue;
      const listed = listedSession(sources.sessions, entry.session);
      if (changed(entry.session, listed)) continue;
      // After a reboot, a session that ended uses no try (section 6, "New try").
      if (first && listed && !listed.pid) memory.ended.set(entry.bead, entry.session.sessionId);
      else if (listed?.pid) memory.ended.delete(entry.bead);
      const record = recordOf(sources.beads.get(entry.bead), entry.session);
      if (record && record.result !== 'ready') {
        entry.record = phaseOf(entry.record, record, listed?.status === 'busy');
      }
      facts.set(entry.bead, {
        sessionId: entry.session.sessionId,
        listed,
        lost: !listed && (memory.missing.get(entry.bead) ?? 0) >= LOST_PASSES,
        seen: observe(ctx, memory, entry, listed, sources),
        record,
        phase: entry.record?.phase,
      });
    }
  });
  return facts;
}

/** The step between trackSessions and startEntries. */
export function actOnSignals(ctx, memory, sources) {
  const records = [];
  const log = (record) => records.push(record);
  const flush = () => records.splice(0).forEach((record) => ctx.log(record));
  for (const [bead, facts] of readFacts(ctx, memory, sources)) {
    if (ctx.shouldStop()) break;
    const entry = ctx.queue().entries.find((e) => e.bead === bead);
    if (!entry || !watched(entry) || entry.session.sessionId !== facts.sessionId) continue;
    const action = classify(ctx, entry, facts, sources);
    if (!action) continue;

    const { listed } = facts;
    if (action.stop && listed && (listed.pid || action.stop === 'listed')) {
      const refused = stopSession(ctx, sources, entry, listed, action.signal);
      if (refused) {
        const news = ctx.update((queue) => {
          const now = queue.entries.find((e) => e.bead === bead);
          if (now?.state !== entry.state || now.reason === refused) return false;
          now.reason = refused;
          return true;
        });
        if (news) ctx.log({ bead, action: 'classify', signal: action.signal, result: refused });
        continue;
      }
    }
    ctx.update((queue) => {
      const now = queue.entries.find((e) => e.bead === bead);
      // Another command can have changed the queue since the read.
      if (now?.state !== entry.state || now.session?.sessionId !== facts.sessionId) return;
      apply(queue, memory, now, action, log);
    });
    flush();
  }
}
