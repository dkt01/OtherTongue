// The start checks and the launch of a session (docs/factory-queue.md section 5,
// "Start checks" and "Start of a session").

import { ANSWERED_SAFETY_LINE, SAFETY_LINE, launchArgs } from './claude-launch.mjs';
import { removalReason } from './dispatch-candidates.mjs';
import { beadIdFromBranch } from './factory-status.mjs';
import { dispatchedSession, liveSessions, readSessions, readSources } from './queue-sources.mjs';
import { staleAnswer } from './queue-questions.mjs';
import { confirmStart, listedSession, writeNotes } from './queue-sessions.mjs';
import { BLOCKING, NO_AREAS, isStacked, oneLine, shortId } from './queue-store.mjs';
import { localDate } from './tool-debt.mjs';

export const QUEUE_LINE = 'The factory queue started this session. Do not open a question dialog.';
/** A reading of the usage that is older than this is unknown, unless it is at the limit. */
export const READING_MAX_AGE_SECONDS = 30 * 60;

export const openBlockers = (bead, beads) =>
  (bead.dependencies ?? [])
    .filter((d) => BLOCKING.has(d.type) && beads.get(d.depends_on_id)?.status !== 'closed')
    .map((d) => d.depends_on_id);

const localTime = (iso) => {
  const date = new Date(iso);
  const clock = [date.getHours(), date.getMinutes()].map((n) => String(n).padStart(2, '0'));
  return `${localDate(date)} ${clock.join(':')}`;
};

/**
 * Why the usage does not permit a start, or null. A reading at its limit counts
 * until its reset time, also when it is old. With an unknown reading, only one
 * probe session starts, and only while no Claude session is busy.
 */
export function usageReason(usage, settings, { busy, starting }) {
  const windows = [
    ['5-hour', usage.five_hour, settings.limit5h],
    ['weekly', usage.seven_day, settings.limitWeek],
  ];
  for (const [name, reading, limit] of windows) {
    const used = reading?.used_percentage;
    if (typeof used === 'number' && used >= limit) {
      return `the ${name} window is at ${used}% (limit ${limit}%) until ${localTime(reading.resets_at)}`;
    }
  }
  const known = windows.every(
    ([, reading]) =>
      typeof reading?.used_percentage === 'number' &&
      reading.age_seconds <= READING_MAX_AGE_SECONDS,
  );
  if (known) return null;
  if (busy) return 'the usage is unknown and a Claude session is busy';
  if (starting) return 'the usage is unknown, so only one probe session starts';
  return null;
}

/** True if one path is equal to the other or inside it. */
const overlaps = (a, b) => a === b || a.startsWith(`${b}/`) || b.startsWith(`${a}/`);

function areaReason(entry, queue, sources, live) {
  const hit = (areas) => entry.areas.find((a) => areas.some((b) => overlaps(a, b)));
  const busy = new Set(live.flatMap((l) => [...l.beads]));
  for (const other of queue.entries) {
    if (other.bead === entry.bead || other.state === 'done') continue;
    if (!['starting', 'running', 'waiting'].includes(other.state) && !busy.has(other.bead))
      continue;
    const area = hit(other.areas);
    if (area) return `area ${area} is taken by ${other.bead}`;
  }
  for (const pr of sources.prs) {
    // Only the branch makes a PR the own one. A title can name any bead.
    if (beadIdFromBranch(pr.headRefName, sources.beads) === entry.bead) continue;
    const area = hit(pr.areas);
    if (area) return `area ${area} is changed by open PR #${pr.number}`;
    if (pr.unread) return `the files of open PR #${pr.number} cannot be read`;
  }
  return null;
}

/** Why the bead itself cannot start, or null. */
function beadReason(entry, sources) {
  const bead = sources.beads.get(entry.bead);
  if (!bead) return 'bd does not list the bead';
  if (bead.status === 'closed' || bead.status === 'deferred') return `the bead is ${bead.status}`;
  // The label `human` has its own check, with its exception.
  const unfit = removalReason({ ...bead, labels: [] });
  if (unfit) return unfit;
  if (sources.merged.has(entry.bead)) return 'its PR is merged';
  const blockers = openBlockers(bead, sources.beads);
  if (blockers.length) {
    const why = blockers.map((id) => sources.keptOpen?.get(id)).filter(Boolean);
    return [`blocked by ${blockers.join(', ')}`, ...why].join('. ');
  }
  if (isStacked(bead.notes)) return 'stacked bead';
  if (entry.resume) return null;
  let taken = null;
  if (bead.status === 'in_progress') taken = 'the bead is claimed (in progress)';
  else if (sources.prs.some((pr) => pr.bead === entry.bead)) taken = 'the bead has an open PR';
  else if (/^dispatched /m.test(bead.notes ?? '') || dispatchedSession(bead)) {
    taken = 'the bead has a dispatched note';
  }
  return taken && `${taken}. If the queue may take it, run retry.`;
}

/**
 * The first start check that fails, as text, or null. `launched` holds the beads
 * that this pass started, because the session list can be older than them.
 */
export function startReason(entry, queue, sources, launched = new Set()) {
  if (!entry.areas.length) return NO_AREAS;
  const live = liveSessions(sources, queue);
  const counted = new Set(live.flatMap((l) => [...l.beads]));
  const pending = queue.entries.filter(
    (e) => (e.state === 'starting' || launched.has(e.bead)) && !counted.has(e.bead),
  );
  const codex = new Set(sources.codex.map((c) => c.bead).filter(Boolean));
  // A Codex process with no bead id can be any bead session, so each one counts.
  const unknown = sources.codex.filter((c) => !c.bead).length;
  const count = live.length + codex.size + unknown + pending.length;
  if (count >= queue.settings.max) {
    return `${count} bead sessions are live, and the maximum is ${queue.settings.max}`;
  }
  const usage = usageReason(sources.usage, queue.settings, {
    busy: launched.size > 0 || sources.sessions.some((s) => s.pid && s.status === 'busy'),
    starting: queue.entries.some((e) => e.state === 'starting'),
  });
  if (usage) return usage;
  const own = live.find((l) => l.beads.has(entry.bead));
  if (own)
    return `a live session works on the bead: ${oneLine(own.session.id ?? own.session.name)}`;
  if (codex.has(entry.bead)) return 'a Codex session works on the bead';
  const unfit = beadReason(entry, sources);
  if (unfit) return unfit;
  const bead = sources.beads.get(entry.bead);
  const answered = entry.answer && !staleAnswer(entry.answer, bead);
  if ((bead.labels ?? []).includes('human') && !answered) {
    return 'the bead has the label human: run answer, or the human removes the label';
  }
  return areaReason(entry, queue, sources, live);
}

export function buildPrompt(entry, queue, bead) {
  // An answer must not go to a question that was asked after it.
  const answer = staleAnswer(entry.answer, bead) ? null : entry.answer;
  const others = queue.entries
    .filter((e) => e.bead !== entry.bead && ['starting', 'running', 'waiting'].includes(e.state))
    .map((e) => `- ${shortId(e.bead)}: ${e.areas.map(oneLine).join(', ')}`);
  const lines = [`/build-bead ${entry.bead}`, '', QUEUE_LINE];
  if (others.length) {
    lines.push('Other sessions change these areas. Do not change files there:', ...others);
  }
  if (entry.resume) {
    const files = entry.buildFilesRemoved
      ? 'The queue removed the build files of its worktree, so'
      : 'Build files can be gone, so';
    lines.push(
      `An earlier session worked on this bead. Continue in its worktree if one exists. ${files} run npm ci there first.`,
    );
  }
  if (answer) {
    lines.push(
      `The human answered a question on this bead on ${answer.date}. The answer is also in the bead notes. If the bead has the label human, remove it only if this answer resolves the question that is open now. Section 1b of /build-bead gives the command. If the notes hold a newer question or escalation with no answer, keep the label. In that case, also stop and report it. The exact words:`,
      answer.text,
    );
  }
  lines.push(answer ? ANSWERED_SAFETY_LINE : SAFETY_LINE);
  return lines.join('\n');
}

/** A name that no other session has. It begins with the short id. */
export function sessionName(bead, sessions, now) {
  const words = (bead.title ?? '').match(/\p{L}{2,}/gu)?.slice(0, 4) ?? [];
  const taken = new Set(sessions.map((s) => s.name));
  let number = Math.floor(now.getTime() / 1000);
  let name;
  do {
    name = [shortId(bead.id), ...words, `q${number++}`].join(' ');
  } while (taken.has(name));
  return name;
}

/** The short id in the output of `claude --bg`, or null. */
export const printedId = (output) =>
  // eslint-disable-next-line no-control-regex -- terminal color codes
  output.replace(/\x1b\[[0-9;]*m/g, '').match(/\b[0-9a-f]{8}\b/)?.[0] ?? null;

/** Saves `starting`, runs the launch command and confirms the session. */
function start(ctx, bead, sources, launched) {
  let prompt;
  let name;
  ctx.update((queue) => {
    const entry = queue.entries.find((e) => e.bead === bead);
    // Another command can have changed the queue since the checks.
    if (entry?.state !== 'queued' || queue.settings.paused) return;
    if (startReason(entry, queue, sources, launched)) return;
    name = sessionName(sources.beads.get(bead), sources.sessions, ctx.now());
    prompt = buildPrompt(entry, queue, sources.beads.get(bead));
    Object.assign(entry, {
      state: 'starting',
      reason: null,
      session: { id: null, sessionId: null, name },
    });
  });
  if (!name) return 'skipped';
  launched.add(bead);
  ctx.log({ bead, action: 'start', session: name, result: 'starting' });

  const result = ctx.exec('claude', launchArgs(name, prompt), {
    cwd: ctx.primary,
    timeout: 90_000,
  });
  const failed = result.error || result.status !== 0;
  const id = failed ? null : printedId(result.stdout ?? '');
  if (failed) {
    ctx.log({
      bead,
      action: 'start',
      session: name,
      result: `the command failed (${result.error?.code ?? `exit ${result.status}`}). The session list decides.`,
    });
  }

  let sessions = [];
  try {
    sessions = readSessions(ctx);
  } catch (error) {
    ctx.log({ bead, action: 'confirm', result: error.message });
  }
  ctx.update((queue) => {
    const entry = queue.entries.find((e) => e.bead === bead);
    if (entry?.state !== 'starting' || entry.session?.name !== name) return;
    entry.session.id = id;
    const listed = listedSession(sessions, entry.session);
    if (listed) confirmStart(entry, listed);
  });
  writeNotes(ctx);
  return failed ? 'failed' : 'started';
}

/** Saves why each queued entry waits. */
function saveReasons(ctx, reasons) {
  ctx.update((queue) => {
    for (const entry of queue.entries) {
      if (entry.state === 'queued' && reasons.has(entry.bead)) {
        entry.reason = reasons.get(entry.bead);
      }
    }
  });
}

/** The last step of a pass: start each queued entry that passes all checks. */
export function startEntries(ctx, memory, sources) {
  const launched = new Set();
  const reasons = new Map();
  const queued = ctx.queue().entries.filter((e) => e.state === 'queued');
  let current = sources;
  for (const { bead } of queued) {
    if (ctx.shouldStop()) break;
    const queue = ctx.queue();
    const entry = queue.entries.find((e) => e.bead === bead);
    if (entry?.state !== 'queued') continue;
    const held = queue.settings.paused ? 'the queue is paused' : memory.staleBase;
    if (held) {
      reasons.set(bead, entry.areas.length ? held : NO_AREAS);
      continue;
    }
    let reason = startReason(entry, queue, current, launched);
    if (!reason) {
      // Check again immediately before the start.
      // The step after a merge found why a blocker stays open. Keep that.
      current = { ...readSources(ctx), keptOpen: sources.keptOpen };
      reason = startReason(entry, queue, current, launched);
    }
    if (reason) {
      reasons.set(bead, reason);
      continue;
    }
    // The reads take time, and a stop can arrive during them.
    if (ctx.shouldStop()) break;
    // A launch that failed is likely to fail for the next entry also.
    if (start(ctx, bead, current, launched) === 'failed') break;
  }
  saveReasons(ctx, reasons);
}
