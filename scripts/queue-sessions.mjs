// The runner's view of the sessions that it started: it confirms a start, counts
// the passes that do not find a session, keeps a changed session id away from
// each action and writes the `dispatched` note. What a finished, waiting,
// stalled, failed or lost session gets is in queue-signals.mjs
// (docs/factory-queue.md section 6).

import { beadIdFromBranch } from './factory-status.mjs';
import { moveEntry, oneLine } from './queue-store.mjs';

export const LOST_PASSES = 2;
const BROKEN_BEADS = 3;
const MAX_TRIES = 2;

/** The values that only the memory of the runner holds. A restart sets them to 0. */
export const newMemory = () => ({
  missing: new Map(),
  // The timers of each session, and the sessions that had no process in the
  // first pass.
  timers: new Map(),
  ended: new Map(),
  firstPassDone: false,
  // The PR numbers of records that gh cannot resolve, already in the log.
  namedPrs: new Set(),
  // For park: the passes that do not find a waiting session, and the refused
  // stops that are already in the log.
  unseen: new Map(),
  refused: new Map(),
  brokenBeads: [],
  // For the steps after a merge: if the primary checkout was updated one time,
  // the merges that it was updated for, why it is not updated, and the beads that
  // this runner cleaned or reported.
  baseChecked: false,
  updated: new Set(),
  notUpdated: null,
  staleBase: null,
  cleaned: new Set(),
  kept: new Map(),
  pausedByRunner: false,
  // null: no pass has read the records yet. '': a pass read them and found none.
  lastRecordAt: null,
});

/**
 * True if both are the same session of an entry. A `sessionId` can be null, so
 * the id and the unique name count too.
 */
export const sameSession = (a, b) =>
  ['sessionId', 'id', 'name'].every((key) => (a?.[key] ?? null) === (b?.[key] ?? null));

/** The listed session of an entry: its id, or its exact name if no id is saved. */
export function listedSession(sessions, saved) {
  if (!saved) return undefined;
  return (
    (saved.id ? sessions.find((s) => s.id === saved.id) : undefined) ??
    (!saved.sessionId && saved.name ? sessions.find((s) => s.name === saved.name) : undefined)
  );
}

/** Saves what the session list says about a new session, and sets `running`. */
export function confirmStart(entry, listed) {
  entry.session = {
    id: listed.id ?? entry.session.id,
    sessionId: listed.sessionId ?? null,
    name: entry.session.name,
    noted: false,
  };
  entry.state = 'running';
  entry.reason = null;
  entry.resume = true;
  entry.question = null;
  entry.buildFilesRemoved = false;
  if (entry.answer) entry.answer.got = true;
}

/**
 * Counts, in a row, the beads whose session was lost, or ended or waits with no
 * record. At 3 different beads, the queue pauses.
 */
export function countBroken(queue, memory, bead, log) {
  if (!memory.brokenBeads.includes(bead)) memory.brokenBeads.push(bead);
  if (memory.brokenBeads.length < BROKEN_BEADS) return;
  const reason = `${BROKEN_BEADS} beads in a row had a session that was lost, ended or waited with no result record: ${memory.brokenBeads.join(', ')}. Check the tools. Then run resume.`;
  Object.assign(queue.settings, { paused: true, pausedReason: reason });
  memory.pausedByRunner = true;
  memory.brokenBeads = [];
  log({ action: 'pause', signal: 'broken tool', result: reason });
}

/**
 * One try ended with no result record. The first one goes back to the front of
 * the queue with `resume`, and the second one fails.
 */
export function newTry(queue, entry, cause, log) {
  entry.tries += 1;
  entry.resume = true;
  if (entry.tries >= MAX_TRIES) {
    entry.state = 'failed';
    entry.reason = `${cause}. This was try ${entry.tries}. Run retry to start it again.`;
  } else {
    entry.state = 'queued';
    entry.reason = `${cause}. It gets a new try.`;
    moveEntry(queue, entry.bead, 1);
  }
  log({ bead: entry.bead, action: 'new-try', signal: cause, result: entry.state });
}

/** A new result record from any session shows that the tools work. */
function resetAfterRecord(memory, beads) {
  let newest = memory.lastRecordAt ?? '';
  for (const bead of beads.values()) {
    const at = bead.metadata?.result_at;
    if (typeof at === 'string' && at > newest) newest = at;
  }
  if (memory.lastRecordAt !== null && newest > memory.lastRecordAt) memory.brokenBeads = [];
  memory.lastRecordAt = newest;
}

/** True if the entry was handled, because Claude Code gave its session a new id. */
function changedSessionId(entry, sources, log) {
  const saved = entry.session;
  if (!saved?.id || !saved.sessionId) return false;
  const listed = sources.sessions.find((s) => s.id === saved.id);
  if (!listed?.sessionId || listed.sessionId === saved.sessionId) return false;
  if (saved.changed !== listed.sessionId) {
    saved.changed = listed.sessionId;
    entry.state = 'failed';
    entry.reason = `the session id of ${oneLine(saved.id)} changed, so the queue does not act on it. Run claude stop ${oneLine(saved.id)}, then retry (or answer, for a question).`;
    log({ bead: entry.bead, action: 'changed-session', session: saved.id, result: 'failed' });
  }
  return true;
}

const ENDED = 'the session has no process';

function track(queue, entry, sources, memory, log) {
  if (entry.state === 'done' || changedSessionId(entry, sources, log)) return;
  const listed = listedSession(sources.sessions, entry.session);

  if (entry.state === 'starting' || entry.state === 'running' || entry.state === 'waiting') {
    if (listed) {
      memory.missing.delete(entry.bead);
      if (entry.state === 'starting') {
        confirmStart(entry, listed);
        log({ bead: entry.bead, action: 'confirm', session: entry.session.id, result: 'running' });
      } else if (entry.state === 'running') {
        // Only information. The next step decides what an ended session means.
        if (!listed.pid) entry.reason = `${ENDED} (${oneLine(listed.state ?? 'unknown state')})`;
        else if (entry.reason?.startsWith(ENDED)) entry.reason = null;
      }
      return;
    }
    // A waiting entry with no session is not a new try (section 6, "Waiting").
    if (entry.state === 'waiting') return;
    const count = (memory.missing.get(entry.bead) ?? 0) + 1;
    memory.missing.set(entry.bead, count);
    // The next step decides for a running session: it can have a result record.
    if (entry.state === 'running' || count < LOST_PASSES) {
      entry.reason = 'the session list does not show the session';
      return;
    }
    memory.missing.delete(entry.bead);
    newTry(queue, entry, 'the session is lost', log);
    countBroken(queue, memory, entry.bead, log);
    return;
  }

  // The session has a process again, for example because the human opened it.
  if (entry.state !== 'blocked' && listed?.pid) {
    entry.state = 'running';
    entry.question = null;
    entry.reason = 'its session has a process again';
    log({ bead: entry.bead, action: 'session-again', session: listed.id, result: 'running' });
  }
}

/** The step that runs first in each pass. */
export function trackSessions(ctx, memory, sources) {
  resetAfterRecord(memory, sources.beads);
  const records = [];
  ctx.update((queue) => {
    if (memory.pausedByRunner && !queue.settings.paused) {
      memory.pausedByRunner = false;
      memory.brokenBeads = [];
    }
    for (const entry of [...queue.entries]) {
      // Only the branch: a title can name any bead.
      const open = sources.prs
        .filter((pr) => beadIdFromBranch(pr.headRefName, sources.beads) === entry.bead)
        .map((pr) => pr.number);
      if (open.length && entry.state !== 'done') entry.pr = Math.max(...open);
      track(queue, entry, sources, memory, (record) => records.push(record));
    }
  });
  records.forEach((record) => ctx.log(record));
  writeNotes(ctx);
}

/** The `dispatched` note of each confirmed session. A failed write is tried again. */
export function writeNotes(ctx) {
  for (const { bead, session } of ctx.queue().entries) {
    if (session?.noted !== false || !session.id) continue;
    const at = ctx
      .now()
      .toISOString()
      .replace(/\.\d+Z$/, 'Z');
    const note = `dispatched ${at} claude session ${session.id}`;
    const written = ctx.exec('bd', ['--sandbox', 'update', bead, '--append-notes', note], {
      cwd: ctx.primary,
      timeout: 90_000,
    });
    if (written.error || written.status !== 0) {
      ctx.log({ bead, action: 'note', session: session.id, result: 'failed, tried again later' });
      continue;
    }
    ctx.update((queue) => {
      const entry = queue.entries.find((e) => e.bead === bead);
      if (entry?.session?.id === session.id) entry.session.noted = true;
    });
    ctx.log({ bead, action: 'note', session: session.id, result: 'written' });
  }
}
