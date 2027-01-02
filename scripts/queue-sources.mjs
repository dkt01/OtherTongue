// What the queue reads: the Claude sessions, the Codex processes, the beads, the
// open PRs, the worktrees and the usage. It changes nothing. Any source that
// fails throws, so a pass then changes nothing (docs/factory-queue.md section 6).

import { basename, dirname, join } from 'node:path';
import {
  POSIX_PROCESSES,
  WINDOWS_PROCESSES,
  parsePosixProcesses,
  parseWindowsProcesses,
} from './cleanup-plan.mjs';
import {
  BEAD_PREFIX,
  FACTORY_ROOT_NAME,
  POWERSHELL_PROCESSES,
  PS_PROCESSES,
  WINDOWS_CODEX,
  beadIdForPr,
  beadIdFromBranch,
  beadIdFromCommandLine,
  isCodexDaemon,
  isInside,
  parseWorktreeList,
  pathKey,
  posixCodex,
} from './factory-status.mjs';
import {
  MERGED_PR_LIST,
  OPEN_PR_FIELDS,
  PR_VIEW_FIELDS,
  RefusedCommandError,
  USAGE_COMMAND,
  USAGE_MAX_AGE_MINUTES,
} from './queue-exec.mjs';
import { BLOCKING, shortId } from './queue-store.mjs';

/** A source that is unknown. */
export class SourceError extends Error {}

function read(ctx, program, args, timeout) {
  const what = `${program} ${args.find((a) => !a.startsWith('-'))}`;
  const result = ctx.exec(program, args, { cwd: ctx.primary, timeout });
  if (result.error || result.status !== 0) {
    const error = new SourceError(
      `${what} failed (${result.error?.code ?? `exit ${result.status}`})`,
    );
    error.stderr = result.stderr;
    throw error;
  }
  return result.stdout;
}

function parseJson(text, what, start = '[') {
  try {
    // bd can print a line of text before the JSON.
    return JSON.parse(text.slice(Math.max(0, text.indexOf(start))));
  } catch {
    throw new SourceError(`${what} did not print valid JSON`);
  }
}

function parseList(text, what) {
  const list = parseJson(text, what);
  if (!Array.isArray(list)) throw new SourceError(`${what} did not print a list`);
  return list;
}

export function readSessions(ctx) {
  return parseList(read(ctx, 'claude', ['agents', '--json', '--all']), 'claude agents');
}

export function readBeads(ctx) {
  const args = ['--readonly', '--sandbox', 'list', '--all', '--limit', '0', '--json'];
  const list = parseList(read(ctx, 'bd', args, 90_000), 'bd list');
  return new Map(list.map((bead) => [bead.id, bead]));
}

/** The events of one bead, for example `closed` and `reopened`. */
export function readEvents(ctx, id) {
  const args = ['--readonly', '--sandbox', 'history', id, '--events', '--json'];
  return parseList(read(ctx, 'bd', args, 90_000), 'bd history');
}

const ADR_FILE = /^docs\/adr\/\d{4}-[^/]+\.md$/;

/** All changed files of a PR, or null if they cannot be read. */
function diffPaths(ctx, number) {
  try {
    return read(ctx, 'gh', ['pr', 'diff', String(number), '--name-only'])
      .split(/\r?\n/)
      .filter(Boolean);
  } catch (error) {
    if (!(error instanceof SourceError)) throw error;
    return null;
  }
}

// The repository is public, so only a reviewer with access counts.
const REVIEWERS = new Set(['OWNER', 'MEMBER', 'COLLABORATOR']);

/** The time of the newest request for changes that still stands, or null. */
const changesRequestedAt = (pr) =>
  (pr.latestReviews ?? [])
    .filter((r) => r.state === 'CHANGES_REQUESTED' && REVIEWERS.has(r.authorAssociation))
    .map((r) => r.submittedAt)
    .sort()
    .at(-1) ?? null;

const checkText = (c) => [c.name ?? c.context, c.status ?? c.state, c.conclusion].join(' ');

/** The result metadata of a bead if this session wrote it, or null. */
export const sessionResult = (bead, sessionId) =>
  sessionId && bead?.metadata?.result_session === sessionId ? bead.metadata : null;

// gh prints this for a number that is not a PR. Each other failure is unknown.
const NO_SUCH_PR = /Could not resolve to a PullRequest/;

/** `gh pr view` of one PR, or null if the number is not a PR. */
function viewPr(ctx, number) {
  const args = ['pr', 'view', String(number), '--json', PR_VIEW_FIELDS];
  try {
    return parseJson(read(ctx, 'gh', args), 'gh pr view', '{');
  } catch (error) {
    if (!(error instanceof SourceError) || !NO_SUCH_PR.test(error.stderr)) throw error;
    return null;
  }
}

/** True if a worktree of the bead is listed: by its branch or its folder name. */
export const hasWorktree = ({ worktrees, beads }, primary, id) =>
  worktrees.some(
    (w) =>
      pathKey(w.path) !== pathKey(primary) &&
      (beadIdFromBranch(w.branch, beads) === id || basename(w.path) === shortId(id)),
  );

/**
 * The beads that block an entry that is not done, have no such entry and have
 * something left to do: they are open, or have a worktree. Each one maps to the
 * entries that it blocks.
 */
export function outsideBlockers(queue, { beads, worktrees }, primary) {
  const live = queue.entries.filter((e) => e.state !== 'done');
  const queued = new Set(live.map((e) => e.bead));
  const found = new Map();
  for (const entry of live) {
    for (const d of beads.get(entry.bead)?.dependencies ?? []) {
      const id = d.depends_on_id;
      if (!BLOCKING.has(d.type) || queued.has(id) || !beads.has(id)) continue;
      if (beads.get(id).status === 'closed' && !hasWorktree({ worktrees, beads }, primary, id)) {
        continue;
      }
      found.set(id, [...(found.get(id) ?? []), entry]);
    }
  }
  return found;
}

const mergeOf = (pr) => ({ at: pr.mergedAt, sha: pr.mergeCommit?.oid ?? '' });

/** Adds the merged PRs of the blocking beads that have no entry. */
function readBlockerPrs(ctx, known, merged) {
  const { beads } = known;
  const blockers = outsideBlockers(ctx.queue(), known, ctx.primary);
  if (!blockers.size) return;
  for (const pr of parseList(read(ctx, 'gh', MERGED_PR_LIST), 'gh pr list')) {
    const id = beadIdFromBranch(pr.headRefName, beads);
    if (pr.isCrossRepository !== false || pr.baseRefName !== 'main' || !blockers.has(id)) continue;
    if (!merged.has(id)) merged.set(id, new Map());
    merged.get(id).set(pr.number, mergeOf(pr));
  }
}

/**
 * What became of the PRs that left the open list, for each entry of the queue.
 * `merged`: the beads whose PR is merged into main, with each merge. It also has
 * the blocking beads with no entry. `closedPrs`: a PR closed without a merge.
 * If there are two, the one of the record of the session wins. `unknownPrs`: a
 * number that gh cannot resolve. It counts as not merged.
 */
function readLeftPrs(ctx, known, open) {
  const { beads } = known;
  const merged = new Map();
  const closedPrs = new Map();
  const unknownPrs = [];
  const listed = new Set(open.map((pr) => pr.number));
  for (const entry of ctx.queue().entries) {
    const bead = beads.get(entry.bead);
    if (entry.state === 'done' || !bead || bead.status === 'closed') continue;
    // The PR of a record counts also if no pass saw it open.
    const result = sessionResult(bead, entry.session?.sessionId);
    const recorded = result ? Number(result.result_pr) : null;
    for (const number of new Set([entry.pr, recorded])) {
      if (!Number.isSafeInteger(number) || number <= 0 || listed.has(number)) continue;
      const view = viewPr(ctx, number);
      if (!view) {
        unknownPrs.push([entry.bead, number]);
        continue;
      }
      const own =
        view.isCrossRepository === false &&
        beadIdFromBranch(view.headRefName, beads) === entry.bead;
      if (!own) continue;
      if (view.state === 'MERGED' && view.baseRefName === 'main') {
        if (!merged.has(entry.bead)) merged.set(entry.bead, new Map());
        merged.get(entry.bead).set(number, mergeOf(view));
      }
      // The PR of the record comes last, so it wins.
      if (view.state === 'CLOSED') closedPrs.set(entry.bead, number);
    }
  }
  readBlockerPrs(ctx, known, merged);
  return { merged, closedPrs, unknownPrs };
}

/**
 * The open PRs of this repository, each with the areas that its files give. The
 * repository is public, so a PR from a fork is dropped before anything reads it.
 * `unread` marks a PR whose file list is not complete.
 */
export function readPrs(ctx) {
  const args = ['pr', 'list', '--state', 'open', '--limit', '1000', '--json', OPEN_PR_FIELDS];
  return parseList(read(ctx, 'gh', args), 'gh pr list')
    .filter((pr) => pr.isCrossRepository === false)
    .map((pr) => {
      const listed = pr.files ?? [];
      let paths = listed.map((f) => f.path);
      let unread = false;
      // gh pr list gives at most 100 files of a PR.
      if (pr.changedFiles > listed.length) {
        const all = diffPaths(ctx, pr.number);
        if (all) paths = all;
        else unread = true;
      }
      const addsAdr = listed.some((f) => f.changeType === 'ADDED' && ADR_FILE.test(f.path));
      return {
        number: pr.number,
        title: pr.title,
        headRefName: pr.headRefName,
        areas: addsAdr ? [...paths, 'new-adr'] : paths,
        unread,
        labels: (pr.labels ?? []).map((label) => label.name),
        changesAt: changesRequestedAt(pr),
        // Sorted, so that only a change of a check gives another list.
        checks: (pr.statusCheckRollup ?? []).map(checkText).sort(),
      };
    });
}

export function readCodex(ctx, known) {
  const windows = (ctx.platform ?? process.platform) === 'win32';
  let processes;
  if (windows) {
    const out = read(ctx, 'powershell.exe', POWERSHELL_PROCESSES).trim();
    const parsed = out ? parseJson(out, 'the process list', out.startsWith('{') ? '{' : '[') : [];
    processes = [parsed]
      .flat()
      .filter((p) => WINDOWS_CODEX.test(p?.Name))
      .map((p) => ({ pid: p.ProcessId, name: p.Name, commandLine: p.CommandLine ?? '' }));
  } else {
    // The name is the base name of the program, as a daemon can have its own program.
    processes = posixCodex(read(ctx, 'ps', PS_PROCESSES)).map((p) => ({
      ...p,
      name: p.commandLine.trim().split(/\s+/)[0].split('/').at(-1),
    }));
  }
  return processes
    .filter((p) => !isCodexDaemon(p))
    .map((p) => ({ pid: p.pid, bead: beadIdFromCommandLine(p.commandLine, known) }));
}

/** Every process with its command line, to see which one names a worktree. */
export function readProcesses(ctx) {
  const windows = (ctx.platform ?? process.platform) === 'win32';
  const out = windows
    ? read(ctx, 'powershell.exe', WINDOWS_PROCESSES)
    : read(ctx, 'ps', POSIX_PROCESSES);
  try {
    return (windows ? parseWindowsProcesses : parsePosixProcesses)(out);
  } catch {
    throw new SourceError('the process list cannot be read');
  }
}

/** A reading of the usage that is older than this is unknown, unless it is at the limit. */
export const READING_MAX_AGE_SECONDS = 30 * 60;

/** How long one answer of `claude -p /usage`, also a failure, is used again. */
export const ASK_AGAIN_SECONDS = 5 * 60;

const USAGE_LINES = {
  five_hour: { label: 'Current session', seconds: 5 * 3600 },
  seven_day: { label: 'Current week \\(all models\\)', seconds: 7 * 86400 },
};
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** The date and time in a time zone, as if they were UTC (milliseconds). */
function wallClock(time, timeZone) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hourCycle: 'h23',
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
    hour: 'numeric',
    minute: 'numeric',
  }).formatToParts(time);
  const of = (type) => Number(parts.find((p) => p.type === type).value);
  return Date.UTC(of('year'), of('month') - 1, of('day'), of('hour'), of('minute'));
}

/**
 * The time (Unix seconds) of a reset text such as "Jan 2, 8am" or "7:30pm" in a
 * time zone, or undefined. The text has no year, and can have no date. So this
 * takes the first such time after `now`.
 */
function resetTime(text, timeZone, now) {
  const match =
    /^(?:([A-Z][a-z]{2}) (\d{1,2})(?:, (\d{4}))?(?:,| at) )?(\d{1,2})(?::(\d\d))?(am|pm)$/.exec(
      text,
    );
  if (!match) return undefined;
  const [, monthName, day, year, hour, minute = '0', half] = match;
  const month = MONTHS.indexOf(monthName);
  if (monthName && month < 0) return undefined;
  const today = new Date(wallClock(now * 1000, timeZone));
  const clock = [(Number(hour) % 12) + (half === 'pm' ? 12 : 0), Number(minute)];
  const at = (y, m, d) => {
    const wanted = Date.UTC(y, m, d, ...clock);
    // The offset at the first guess can differ from the offset at the result.
    let time = wanted;
    for (let i = 0; i < 2; i += 1) time = wanted - (wallClock(time, timeZone) - time);
    return time / 1000;
  };
  const thisYear = today.getUTCFullYear();
  const candidates = monthName
    ? (year ? [Number(year)] : [thisYear, thisYear + 1]).map((y) => at(y, month, Number(day)))
    : [0, 1].map((days) => at(thisYear, today.getUTCMonth(), today.getUTCDate() + days));
  return candidates.find((time) => time > now);
}

/**
 * The windows of the text that `claude -p /usage` prints, in the form of the
 * usage script. The format is not documented, so a window whose line does not fit
 * is left out.
 */
export function parseUsage(text, now) {
  const windows = {};
  for (const [name, { label, seconds }] of Object.entries(USAGE_LINES)) {
    const line = new RegExp(`^${label}: (\\d+(?:\\.\\d+)?)% used\\b(.*?)\\r?$`, 'm').exec(text);
    if (!line) continue;
    const used = Number(line[1]);
    const reset = /· resets (.+?) \(([\w+/-]+)\)\s*$/.exec(line[2]);
    // A window with no use has not started, so it has no reset time.
    if (!reset) {
      if (used === 0 && !line[2].includes('resets')) {
        windows[name] = { used_percentage: used, resets_at: 'unknown' };
      }
      continue;
    }
    let resets;
    try {
      resets = resetTime(reset[1], reset[2], now);
    } catch {
      // Intl does not know the time zone.
    }
    if (resets === undefined || resets > now + seconds + 3600) continue;
    windows[name] = { used_percentage: used, resets_at: new Date(resets * 1000).toISOString() };
  }
  return windows;
}

/** One run of `claude -p /usage`: the windows, or why there are none. */
function askUsage(ctx, now) {
  let result;
  try {
    result = ctx.exec('claude', USAGE_COMMAND, { cwd: ctx.primary, timeout: 30_000 });
  } catch (error) {
    if (error instanceof RefusedCommandError) throw error;
    return { windows: {}, why: 'the command failed' };
  }
  let output = null;
  try {
    output = JSON.parse(result.stdout);
  } catch {
    // Checked below, after the exit status.
  }
  // Before the exit status: a model call can also end in a failure.
  if (output?.num_turns > 0 || output?.total_cost_usd > 0) {
    const why = 'it made a model call, so it does not run again';
    return { windows: {}, why, stopAsking: true };
  }
  if (result.error || result.status !== 0) return { windows: {}, why: 'the command failed' };
  if (!output) return { windows: {}, why: 'its output cannot be read' };
  const windows = output.is_error ? {} : parseUsage(String(output.result), now);
  const complete = Object.keys(windows).length === Object.keys(USAGE_LINES).length;
  return { windows, why: complete ? null : 'its output has no usage of both windows' };
}

/** The windows that Claude Code gives on demand, as readings of the usage script. */
function usageOnDemand(ctx) {
  const now = Math.floor(ctx.now().getTime() / 1000);
  let last = ctx.usageAnswer;
  if (!last || (!last.stopAsking && now - last.at >= ASK_AGAIN_SECONDS)) {
    last = { ...askUsage(ctx, now), at: now };
    // A failure is logged one time.
    if (last.why && last.why !== ctx.usageAnswer?.why) {
      ctx.log?.({ action: 'usage', result: `claude -p /usage gave no reading: ${last.why}` });
    }
    ctx.usageAnswer = last;
  }
  const current = Object.entries(last.windows).filter(
    // An answer from before a reset says nothing about the new window.
    ([, w]) => w.resets_at === 'unknown' || Date.parse(w.resets_at) / 1000 > now,
  );
  return Object.fromEntries(
    current.map(([name, w]) => [name, { ...w, age_seconds: Math.max(0, now - last.at) }]),
  );
}

/** True if a reading has a percentage and is not too old. */
export const isCurrent = (reading) =>
  typeof reading?.used_percentage === 'number' && reading.age_seconds <= READING_MAX_AGE_SECONDS;

/**
 * The Claude windows. The usage script reads what the statusline of a session
 * saved. If a window has no current reading there, Claude Code is asked. Of the
 * two readings of a window, the newer one counts.
 */
export function readUsage(ctx) {
  const args = ['scripts/usage-limits.mjs', '--max-age', String(USAGE_MAX_AGE_MINUTES)];
  const report = parseJson(read(ctx, 'node', args), 'usage-limits', '{');
  if (!report?.claude) throw new SourceError('usage-limits did not print the Claude windows');
  const saved = report.claude;
  if (isCurrent(saved.five_hour) && isCurrent(saved.seven_day)) return saved;
  const windows = { ...saved };
  for (const [name, asked] of Object.entries(usageOnDemand(ctx))) {
    const kept = saved[name];
    const newer = typeof kept?.used_percentage === 'number' && kept.age_seconds < asked.age_seconds;
    if (!newer) windows[name] = asked;
  }
  return windows;
}

const within = (path, parent) => pathKey(path) === pathKey(parent) || isInside(path, parent);

/** The last `dispatched` Claude session of a bead, or null. */
export const dispatchedSession = (bead) =>
  [...(bead.notes ?? '').matchAll(/^dispatched \S+ (\w+) session (\S+)/gm)]
    .filter((m) => m[1] === 'claude')
    .at(-1)?.[2] ?? null;

/** The bead ids that a session name holds as whole ids. */
function idsInName(name, known) {
  const tokens = (name ?? '').match(/[A-Za-z0-9]+(?:[.-][A-Za-z0-9]+)*/g) ?? [];
  return tokens
    .flatMap((token) => token.replace(BEAD_PREFIX, '').split('-'))
    .map((short) => `${BEAD_PREFIX}${short}`)
    .filter((id) => known.has(id));
}

/**
 * The beads that a Claude session belongs to: by its name, by a `cwd` in the
 * worktree of the bead, or by its id in a `dispatched` note
 * (docs/factory-queue.md section 5, "Live sessions"). The ids of the queue
 * entries are checked by the caller, with the queue that it holds.
 */
function ownerOf({ beads, worktrees, primary, factoryRoot }) {
  const noted = new Map();
  for (const bead of beads.values()) {
    const id = dispatchedSession(bead);
    if (id) noted.set(id, bead.id);
  }
  const folders = worktrees
    .map((w) => ({ path: w.path, bead: beadIdFromBranch(w.branch, beads) }))
    .filter((w) => w.bead && pathKey(w.path) !== pathKey(primary));

  return (session) => {
    const owners = new Set();
    const { cwd, name, id } = session;
    const here = !cwd || within(cwd, primary) || within(cwd, factoryRoot);
    if (here) idsInName(name, beads).forEach((bead) => owners.add(bead));
    if (cwd) {
      folders.filter((w) => within(cwd, w.path)).forEach((w) => owners.add(w.bead));
      for (const bead of beads.keys()) {
        const short = shortId(bead);
        if (within(cwd, join(factoryRoot, short))) owners.add(bead);
      }
    }
    if (noted.has(id)) owners.add(noted.get(id));
    return [...owners];
  };
}

/** The open PRs, each with the bead that it belongs to. */
export const readBeadPrs = (ctx, beads) =>
  readPrs(ctx).map((pr) => ({ ...pr, bead: beadIdForPr(pr, beads) }));

/** All sources at one time. */
export function readSources(ctx) {
  const sessions = readSessions(ctx);
  const beads = readBeads(ctx);
  const codex = readCodex(ctx, beads);
  const prs = readBeadPrs(ctx, beads);
  const worktrees = parseWorktreeList(read(ctx, 'git', ['worktree', 'list', '--porcelain']));
  const usage = readUsage(ctx);
  const factoryRoot = join(dirname(ctx.primary), FACTORY_ROOT_NAME);
  const owners = ownerOf({ beads, worktrees, primary: ctx.primary, factoryRoot });
  const left = readLeftPrs(ctx, { beads, worktrees }, prs);
  return { sessions, beads, codex, prs, worktrees, ...left, usage, owners };
}

/**
 * The live Claude sessions that have a bead. A session is live if it has a pid,
 * in any state. An id of a queue entry also gives the bead.
 */
export function liveSessions(sources, queue) {
  return sources.sessions
    .filter((s) => s.pid)
    .map((session) => {
      const beads = new Set(sources.owners(session));
      for (const e of queue.entries) {
        if (e.session?.id && e.session.id === session.id) beads.add(e.bead);
      }
      return { session, beads };
    })
    .filter((live) => live.beads.size);
}
