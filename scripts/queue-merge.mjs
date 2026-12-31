// The steps after a merge (docs/factory-queue.md section 7, "After a merge"):
// update the primary checkout, close the bead if each proof holds, run the apply
// mode of the cleanup script and let a blocked entry start. It also marks an
// entry whose PR the human closed or wants changed. It merges nothing and calls
// no model. The script deletes nothing: scripts/cleanup-apply.mjs does.

import { GIT, parseNotes } from './factory-status.mjs';
import { listedSession, sameSession } from './queue-sessions.mjs';
import {
  hasWorktree,
  SourceError,
  liveSessions,
  outsideBlockers,
  readBeadPrs,
  readBeads,
  readEvents,
} from './queue-sources.mjs';
import { openBlockers } from './queue-start.mjs';
import { oneLine } from './queue-store.mjs';
import { localDate } from './tool-debt.mjs';

/** A removal of a large worktree takes minutes. A short limit can end it half done. */
const CLEANUP_TIMEOUT_MS = 30 * 60_000;
/** Section 6 decides first for these. A `starting` session is not confirmed. */
const WORKING = ['starting', 'running', 'waiting'];

const STACK_MARKER = 'it has a stack marker';

/** Each marker counts, also a cleared one (section 7, "Stack marker"). */
export function hasStackMarker(notes, beads) {
  // `any` accepts each id, to see a cleared marker. A short `stack <id>` line
  // counts only for a known bead, or each "a stack trace" line would count.
  const any = parseNotes(notes, { has: () => true });
  return Boolean(
    any.stackedOn || any.stackedOnCleared || any.stackBottom || parseNotes(notes, beads).stack,
  );
}

/**
 * Why the runner must not close the open bead, or null. `merged` maps the number
 * of each merged PR of the bead to its merge.
 */
export function closeDoubt(bead, beads, merged, prs) {
  if (hasStackMarker(bead.notes, beads)) return STACK_MARKER;
  if (!['open', 'in_progress'].includes(bead.status)) return `its status is ${bead.status}`;
  const open = prs.find((pr) => pr.bead === bead.id);
  if (open) return `PR #${open.number} is open`;
  if ((bead.labels ?? []).includes('human')) return 'it has the label human';
  const { result, result_pr: pr, result_after_merge: after } = bead.metadata ?? {};
  if (result !== 'ready' || !merged.has(Number(pr))) {
    return 'no ready result record names the merged PR';
  }
  if (after !== 'none') return 'the result record lists steps after the merge';
  // /cleanup writes these words when it keeps a bead open.
  if (/still open/i.test(bead.notes ?? '')) return 'a note says "Still open"';
  return null;
}

/**
 * Why the history of the bead does not permit a close, or null. bd keeps an event
 * for each close and reopen, also for those that no pass saw.
 */
function historyDoubt(ctx, id) {
  let events;
  try {
    events = readEvents(ctx, id);
  } catch (error) {
    if (!(error instanceof SourceError)) throw error;
    return 'bd history cannot be read';
  }
  const before = events.some((e) => ['closed', 'reopened'].includes(e.event_type));
  return before ? 'it was closed before and opened again' : null;
}

/** Closes the bead, with each proof read again. Returns why it stays open, or null. */
function close(ctx, sources, id, merged) {
  const beads = readBeads(ctx);
  const bead = beads.get(id);
  if (!bead) return 'bd does not list the bead';
  if (bead.status === 'closed') return null;
  const doubt = closeDoubt(bead, beads, merged, readBeadPrs(ctx, beads)) ?? historyDoubt(ctx, id);
  if (doubt) return doubt;
  const number = Number(bead.metadata.result_pr);
  const { at, sha } = merged.get(number);
  if (!sha) return 'the merge commit is unknown';
  const reason = `PR #${number} merged ${localDate(new Date(at))} (${sha.slice(0, 8)})`;
  const result = ctx.exec('bd', ['--sandbox', 'close', id, '--reason', reason], {
    cwd: ctx.primary,
    timeout: 90_000,
  });
  if (result.error || result.status !== 0) {
    return `bd close failed (${result.error?.code ?? `exit ${result.status}`})`;
  }
  ctx.log({ bead: id, action: 'close', signal: reason, result: 'closed' });
  // The later checks of this pass must see it.
  sources.beads.get(id).status = 'closed';
  return null;
}

/** Runs the apply mode of the cleanup script. Returns why a worktree stays, or null. */
function cleanUp(ctx, id) {
  const result = ctx.exec('node', ['scripts/cleanup-apply.mjs', '--bead', id, '--json'], {
    cwd: ctx.primary,
    timeout: CLEANUP_TIMEOUT_MS,
  });
  let left;
  try {
    if (result.error) throw result.error;
    const out = JSON.parse(result.stdout.slice(result.stdout.indexOf('{')));
    left = out.results
      .filter((r) => r.status !== 'removed')
      .map(
        (r) => `the worktree ${r.status === 'kept' ? 'is kept' : 'is not removed'}: ${r.reason}`,
      );
    if (out.unknown?.length) left.push('the cleanup cannot tell which worktree is the bead');
  } catch {
    left = [`the cleanup failed (${result.error?.code ?? `exit ${result.status}`})`];
  }
  const why = left.length ? oneLine(left.join('. ')) : null;
  ctx.log({ bead: id, action: 'cleanup', result: why ?? 'done' });
  return why;
}

/**
 * Fetches origin, and moves a clean `main` of the primary checkout forward.
 * Returns `{ fetched, reason }`.
 */
function updatePrimary(ctx) {
  const git = (...args) => {
    const result = ctx.exec('git', [...GIT, ...args], { cwd: ctx.primary, timeout: 120_000 });
    return !result.error && result.status === 0 ? (result.stdout ?? '') : null;
  };
  if (git('fetch', '--prune', 'origin') === null) {
    return { fetched: false, reason: 'git fetch failed' };
  }
  const afterFetch = (reason) => ({ fetched: true, reason });
  const branch = git('branch', '--show-current');
  const status = git('status', '--porcelain', '--untracked-files=normal');
  if (branch === null || status === null) return afterFetch('the state of the checkout is unknown');
  if (branch.trim() !== 'main') return afterFetch('it is not on main');
  if (status.trim()) return afterFetch('it has changed or untracked files');
  const pulled = git('pull', '--ff-only', 'origin', 'main') !== null;
  return afterFetch(pulled ? null : 'git pull --ff-only failed');
}

/**
 * Updates the checkout in the first pass of a runner, one time for each new merge,
 * and in each pass while the last update failed.
 */
function updateBase(ctx, memory, keys) {
  const newMerges = keys.filter((key) => !memory.updated.has(key));
  if (memory.baseChecked && !newMerges.length && !memory.notUpdated) return;
  memory.baseChecked = true;
  const { fetched, reason } = updatePrimary(ctx);
  if (reason !== memory.notUpdated || (newMerges.length && !reason)) {
    ctx.log({ action: 'update-primary', result: reason ?? 'updated' });
  }
  memory.notUpdated = reason;
  // A session must not start from a base without the merge.
  memory.staleBase = fetched ? null : 'origin is not fetched';
  keys.forEach((key) => memory.updated.add(key));
}

/**
 * Why the human must look at the entry, or null: the PR was closed without a
 * merge, or has requested changes. `key` marks it, so that a `retry` or an
 * `answer` of the human is not undone.
 */
function humanMark(entry, sources) {
  const changes = sources.prs.find((pr) => pr.number === entry.pr)?.changesAt;
  if (changes) {
    return {
      key: `changes ${entry.pr} ${changes}`,
      reason: `changes are requested on PR #${entry.pr}: run /build-bead ${entry.bead} with the request`,
    };
  }
  const closed = sources.closedPrs.get(entry.bead);
  if (!closed || sources.prs.some((pr) => pr.bead === entry.bead)) return null;
  return { key: `closed ${closed}`, reason: `PR #${closed} is closed without a merge` };
}

/** Writes a change to an entry, if no command changed the entry since `seen`. */
function change(ctx, seen, apply) {
  return ctx.update((queue) => {
    const now = queue.entries.find((e) => e.bead === seen.bead);
    const same =
      now?.state === seen.state &&
      now.answer?.at === seen.answer?.at &&
      sameSession(now.session, seen.session);
    return same ? apply(queue, now) !== false : false;
  });
}

function markEntries(ctx, sources) {
  for (const entry of ctx.queue().entries) {
    if (entry.state === 'done' || WORKING.includes(entry.state)) continue;
    if (sources.beads.get(entry.bead)?.status === 'closed' || sources.merged.has(entry.bead)) {
      continue;
    }
    const mark = humanMark(entry, sources);
    if (!mark || entry.marked === mark.key) continue;
    const done = change(ctx, entry, (_, now) => {
      Object.assign(now, { state: 'failed', reason: mark.reason, marked: mark.key });
    });
    if (done) ctx.log({ bead: entry.bead, action: 'mark', signal: mark.reason, result: 'failed' });
  }
}

/**
 * The entries whose PR is merged or whose bead is closed, and the other blocking
 * beads whose PR is merged.
 */
function finishedItems(ctx, sources) {
  const { entries } = ctx.queue();
  const finished = (id) => sources.beads.get(id)?.status === 'closed' || sources.merged.has(id);
  const own = entries
    .filter((e) => e.state !== 'done' && e.state !== 'starting' && finished(e.bead))
    .map((entry) => ({ id: entry.bead, entry }));
  const others = [...outsideBlockers({ entries }, sources, ctx.primary)]
    .filter(([id]) => sources.merged.has(id))
    .map(([id, dependents]) => ({ id, dependents }));
  return [...own, ...others];
}

/** True if the session of the entry ended, and section 6 is done with it. */
function sessionEnded(sources, { entry }) {
  if (!entry) return true;
  if (entry.state === 'running' || entry.state === 'waiting') return false;
  return !listedSession(sources.sessions, entry.session)?.pid;
}

/**
 * Closes the bead and cleans up. Returns `{ closed, why }`: `why` says what is
 * left for `/cleanup` or the human, or null.
 */
function finish(ctx, memory, sources, { id, entry, dependents }) {
  const bead = sources.beads.get(id);
  const wasClosed = bead.status === 'closed';
  if (hasStackMarker(bead.notes, sources.beads)) {
    return { closed: wasClosed, why: STACK_MARKER };
  }
  const merged = sources.merged.get(id) ?? new Map();
  if (!wasClosed) {
    let doubt = closeDoubt(bead, sources.beads, merged, sources.prs);
    // For a blocker with no entry, a merge before the entry was added can be old work.
    if (!doubt && dependents) {
      const first = dependents.map((e) => e.added).sort()[0];
      const at = merged.get(Number(bead.metadata.result_pr)).at;
      if (new Date(at) < new Date(first)) doubt = 'its PR merged before the entry was added';
    }
    doubt ??= close(ctx, sources, id, merged);
    if (doubt) return { closed: false, why: doubt };
  }
  if (!hasWorktree(sources, ctx.primary, id) || memory.cleaned.has(id)) {
    return { closed: true, why: null };
  }
  // The script keeps the worktree of a live session, so wait for its end.
  if (!entry) {
    const live = liveSessions(sources, ctx.queue()).some((l) => l.beads.has(id));
    if (live) return { closed: true, why: null };
  }
  memory.cleaned.add(id);
  return { closed: true, why: cleanUp(ctx, id) };
}

/** Saves the result of an entry: `done` for a closed bead, else `review`. */
function saveEntry(ctx, memory, entry, { closed, why }) {
  const state = closed ? 'done' : 'review';
  const left = [
    why,
    memory.notUpdated && `the primary checkout is not updated: ${memory.notUpdated}`,
  ]
    .filter(Boolean)
    .join('. ');
  let reason;
  if (closed) reason = why ? `the bead is closed. ${left}. Use /cleanup` : left || null;
  else reason = `its PR is merged, and the bead stays open: ${left}. Use /cleanup`;
  if (entry.state === state && entry.reason === reason) return;
  const done = change(ctx, entry, (_, now) => {
    Object.assign(now, { state, reason, question: null });
  });
  if (done) {
    ctx.log({ bead: entry.bead, action: 'after-merge', result: state, ...(reason && { reason }) });
  }
}

/** Tells each entry that waits for a blocker why the blocker stays open. */
function saveBlocker(ctx, memory, sources, { id, dependents }, { closed, why }) {
  if (closed) return;
  const numbers = [...sources.merged.get(id).keys()].map((n) => `#${n}`).join(', ');
  const text = `PR ${numbers} of ${id} is merged, and the bead stays open: ${why}. Use /cleanup`;
  // The start step writes the reason of a queued entry again.
  sources.keptOpen.set(id, text);
  for (const entry of dependents) {
    if (entry.state === 'blocked' && entry.reason !== text) {
      change(ctx, entry, (_, now) => {
        now.reason = text;
      });
    }
  }
  if (memory.kept.get(id) === why) return;
  memory.kept.set(id, why);
  ctx.log({ bead: id, action: 'keep-open', result: why });
}

/** The `blocked` entries whose blockers are all closed. */
const unblockable = (entries, beads) =>
  entries.filter((entry) => {
    const bead = beads.get(entry.bead);
    if (entry.state !== 'blocked' || !bead || bead.status === 'closed') return false;
    return !openBlockers(bead, beads).length;
  });

function unblock(ctx, sources) {
  for (const entry of unblockable(ctx.queue().entries, sources.beads)) {
    const done = change(ctx, entry, (_, now) => {
      Object.assign(now, { state: 'queued', reason: null });
    });
    if (done) ctx.log({ bead: entry.bead, action: 'unblock', result: 'queued' });
  }
}

/** The step between actOnSignals and parkEntries. */
export function afterMerges(ctx, memory, sources) {
  sources.keptOpen = new Map();
  markEntries(ctx, sources);
  const items = finishedItems(ctx, sources);
  const keys = items.map(
    ({ id }) => `${id} ${[...(sources.merged.get(id)?.keys() ?? ['closed'])].join(' ')}`,
  );
  for (const e of unblockable(ctx.queue().entries, sources.beads)) {
    keys.push(`${e.bead} unblocked`);
  }
  updateBase(ctx, memory, keys);
  for (const item of items) {
    if (ctx.shouldStop()) return;
    if (!sessionEnded(sources, item)) continue;
    const result = finish(ctx, memory, sources, item);
    if (item.entry) saveEntry(ctx, memory, item.entry, result);
    else saveBlocker(ctx, memory, sources, item, result);
  }
  unblock(ctx, sources);
}
