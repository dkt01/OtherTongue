#!/usr/bin/env node
// The commands of the factory queue that a person or an agent runs. No command
// calls a model. Only the runner (`start` or `run`) starts sessions. The contract
// is docs/factory-queue.md, and the store is scripts/queue-store.mjs.

import { readFileSync, readdirSync, realpathSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { removalReason } from './dispatch-candidates.mjs';
import { BEAD_PREFIX, beadIdForPr } from './factory-status.mjs';
import { guarded, runProgram } from './queue-exec.mjs';
import {
  doctorReason,
  runRunner,
  runnerOutput,
  startDetached,
  statuslineWarning,
  stopRunner,
} from './queue-runner.mjs';
import { formatQuestions, openQuestions } from './queue-questions.mjs';
import { SourceError, liveSessions, readBeads, readSources, readUsage } from './queue-sources.mjs';
import { localDate } from './tool-debt.mjs';
import {
  BLOCKING,
  DEFAULT_SETTINGS,
  NO_AREAS,
  QueueError,
  answerEntry,
  appendLog,
  checkAnswerable,
  findEntry,
  findPrimary,
  isStacked,
  lockHolder,
  moveEntry,
  newEntry,
  oneLine,
  processStartTime,
  shortId,
  queueDirFor,
  queuePaths,
  readQueue,
  removeEntry,
  retryEntry,
  updateQueue,
} from './queue-store.mjs';

export { isStacked };

export const HELP = `Usage: node scripts/queue.mjs <command>

  add <id>... [--areas <id>=<paths>]... [--count N] [--dry-run]
  add [--priority P] [--label L]... [--parent <epic>] [--type T] [--count N]
      [--areas <id>=<paths>]... [--dry-run]
  list
  remove <id>
  move <id> <position>
  pause
  resume
  set <max|limit5h|limitWeek> <number>
  retry <id>
  questions      The open questions, oldest first
  answer <id> --file <path>
  start          Start the runner in the background
  stop           End the runner. The bead sessions continue.
  run            The runner in the foreground of this terminal

An id can omit "${BEAD_PREFIX}". An entry with no areas never starts.
Exit codes: 0 done, 1 refused or failed, 2 wrong arguments (nothing changed).`;

/** An error in the arguments. Nothing is changed. */
class UsageError extends Error {}

const OPTIONS = {
  add: {
    areas: { type: 'string', multiple: true },
    count: { type: 'string' },
    'dry-run': { type: 'boolean' },
    priority: { type: 'string' },
    label: { type: 'string', multiple: true },
    parent: { type: 'string' },
    type: { type: 'string' },
  },
  list: {},
  remove: {},
  move: {},
  pause: {},
  resume: {},
  set: {},
  retry: {},
  questions: {},
  answer: { file: { type: 'string' } },
  start: {},
  stop: {},
  run: {},
};
// The number of arguments of each command. add takes any number.
const ARGUMENTS = {
  list: 0,
  remove: 1,
  move: 2,
  pause: 0,
  resume: 0,
  set: 2,
  retry: 1,
  questions: 0,
  answer: 1,
  start: 0,
  stop: 0,
  run: 0,
};

// bd show takes about 0.2 s for each bead, so one call must not name many.
const SHOW_BATCH = 20;
// A longer text does not fit in one command line on Windows.
const MAX_ANSWER = 20_000;

export function fullId(text) {
  const short = text.startsWith(BEAD_PREFIX) ? text.slice(BEAD_PREFIX.length) : text;
  if (!/^[a-z0-9]+(\.\d+)*$/.test(short)) throw new UsageError(`not a bead id: ${oneLine(text)}`);
  return `${BEAD_PREFIX}${short}`;
}

function positiveInteger(text, name) {
  const value = Number(text);
  if (!/^\d+$/.test(text) || !Number.isSafeInteger(value) || value < 1) {
    throw new UsageError(`${name} must be a whole number from 1`);
  }
  return value;
}

function areaPath(text) {
  const path = text.trim().replaceAll('\\', '/').replace(/^\.\//, '').replace(/\/+$/, '');
  if (
    !path ||
    path === '.' ||
    /[*?[]/.test(path) ||
    /^([A-Za-z]:|\/)/.test(path) ||
    path.split('/').includes('..') ||
    /\p{Cc}/u.test(path)
  ) {
    throw new UsageError(`not a path in the repository: ${oneLine(text)}`);
  }
  return path;
}

function parseAreas(values) {
  const areas = new Map();
  for (const value of values) {
    const split = value.indexOf('=');
    if (split < 1) throw new UsageError('--areas needs <id>=<path>,<path>');
    const id = fullId(value.slice(0, split));
    const paths = value
      .slice(split + 1)
      .split(',')
      .map(areaPath);
    areas.set(id, [...new Set([...(areas.get(id) ?? []), ...paths])]);
  }
  return areas;
}

/** The filter arguments of `bd list`. */
function filterArgs(values) {
  const args = [];
  if (values.priority !== undefined) {
    const priority = /^P?([0-4])$/i.exec(values.priority)?.[1];
    if (!priority) throw new UsageError('--priority must be 0 to 4, or P0 to P4');
    args.push(`--priority=${priority}`);
  }
  for (const label of values.label ?? []) args.push(`--label=${label}`);
  if (values.parent !== undefined) args.push(`--parent=${fullId(values.parent)}`);
  if (values.type !== undefined) args.push(`--type=${values.type}`);
  return args;
}

/** The JSON of a command, or an error that names the command. */
function readJson(ctx, program, args) {
  const result = ctx.run(program, args, { cwd: ctx.primary });
  const name = `${program} ${args.find((a) => !a.startsWith('-'))}`;
  if (result.error || result.status !== 0) {
    // bd show ends with an error if it finds none of the ids.
    if (/no issues? found/i.test(`${result.stdout}${result.stderr}`)) return [];
    throw new QueueError(`${name} failed (${result.error?.code ?? `exit ${result.status}`})`);
  }
  try {
    // bd can print a line of text before the JSON.
    return JSON.parse(result.stdout.slice(result.stdout.indexOf('[')));
  } catch {
    throw new QueueError(`${name} did not print valid JSON`);
  }
}

const READ = ['--readonly', '--sandbox'];

/** The beads that the filters select, by priority and then by age. */
function selectByFilters(ctx, filters) {
  // A bead in progress is taken work, so a filter does not select it.
  const beads = readJson(ctx, 'bd', [
    ...READ,
    'list',
    '--status',
    'open,blocked',
    '--limit',
    '0',
    ...filters,
    '--json',
  ]);
  return beads.sort(
    (a, b) => a.priority - b.priority || String(a.created_at).localeCompare(String(b.created_at)),
  );
}

/** Why `add` refuses the bead, or null. */
function refusal(bead, queued) {
  if (!bead) return 'not found';
  if (bead.status === 'closed') return 'closed';
  const reason = removalReason(bead);
  if (reason) return reason;
  if (queued.has(bead.id)) return 'already in the queue';
  if (isStacked(bead.notes)) return 'stacked bead';
  return null;
}

/**
 * Runs bd show only for the beads that `count` can need, in small batches. A bead
 * that the data of bd list already refuses is not requested. Returns the ids that
 * were considered, and the beads of bd show.
 */
function showBeads(ctx, ids, { listed, queued, count }) {
  const beads = new Map();
  const considered = [];
  let addable = 0;
  let next = 0;
  while (addable < count && next < ids.length) {
    const batch = [];
    while (next < ids.length && batch.length < Math.min(SHOW_BATCH, count - addable)) {
      const id = ids[next++];
      considered.push(id);
      if (!listed || !refusal(listed.get(id), queued)) batch.push(id);
    }
    if (!batch.length) continue;
    const found = readJson(ctx, 'bd', [...READ, 'show', ...batch, '--json', '--brief-deps']);
    for (const bead of found) {
      beads.set(bead.id, bead);
      if (!refusal(bead, queued)) addable++;
    }
  }
  return { considered, beads };
}

const openBlockers = (bead) =>
  (bead.dependencies ?? [])
    .filter((d) => BLOCKING.has(d.dependency_type) && d.status !== 'closed')
    .map((d) => d.id);

/** A warning for each blocker that is not in the queue and has no open PR. */
function blockerWarnings(ctx, picks, queued) {
  const inQueue = new Set([...queued, ...picks.map((p) => p.bead)]);
  const outside = picks.flatMap((p) =>
    p.blockers.filter((id) => !inQueue.has(id)).map((id) => ({ bead: p.bead, id })),
  );
  if (!outside.length) return [];
  const known = new Set(outside.map((b) => b.id));
  let prs;
  try {
    prs = readJson(ctx, 'gh', [
      'pr',
      'list',
      '--state',
      'open',
      '--limit',
      '1000',
      '--json',
      'number,title,headRefName,isCrossRepository',
    ]);
  } catch (error) {
    if (!(error instanceof QueueError)) throw error;
    return outside.map(
      (b) =>
        `${b.bead}: blocker ${b.id} is not in the queue. ${error.message}, so its PR is unknown.`,
    );
  }
  // The repository is public, so a PR from a fork must not hide a warning.
  const own = prs.filter((pr) => pr.isCrossRepository === false);
  const withPr = new Set(own.map((pr) => beadIdForPr(pr, known)));
  return outside
    .filter((b) => !withPr.has(b.id))
    .map((b) => `${b.bead}: blocker ${b.id} is not in the queue and has no open PR`);
}

function add(ctx, values, positionals) {
  const count = values.count === undefined ? Infinity : positiveInteger(values.count, '--count');
  const filters = filterArgs(values);
  if (positionals.length && filters.length) {
    throw new UsageError('give either ids or filters, not both');
  }
  if (!positionals.length && !filters.length && count === Infinity) {
    throw new UsageError('give ids, filters or --count');
  }
  const areas = parseAreas(values.areas ?? []);
  const named = [...new Set(positionals.map(fullId))];
  const listed = named.length
    ? null
    : new Map(selectByFilters(ctx, filters).map((bead) => [bead.id, bead]));
  const ids = listed ? [...listed.keys()] : named;
  const unused = [...areas.keys()].filter((id) => !ids.includes(id));
  if (unused.length) {
    throw new UsageError(`--areas names a bead that is not selected: ${unused.join(', ')}`);
  }

  // A done entry is no longer in the queue, and the next add removes it.
  const liveEntries = (queue) => queue.entries.filter((e) => e.state !== 'done');
  const queuedBefore = new Set(liveEntries(readQueue(ctx.dir)).map((e) => e.bead));
  const { considered, beads } = showBeads(ctx, ids, { listed, queued: queuedBefore, count });
  const added = ctx.now().toISOString();

  const pick = (queue) => {
    const live = liveEntries(queue);
    const queued = new Set(live.map((e) => e.bead));
    const picks = [];
    const refused = [];
    for (const id of considered) {
      if (picks.length >= count) break;
      const bead = beads.get(id);
      let reason = refusal(bead ?? listed?.get(id), queued);
      // Another command removed the entry after the first read, so bd show did not run.
      if (!reason && !bead) reason = 'the queue changed during this command. Run add again';
      if (reason) {
        refused.push(`${id}: ${reason}`);
        continue;
      }
      const blockers = openBlockers(bead);
      picks.push({ bead: id, blockers, status: bead.status, areas: areas.get(id) ?? [] });
    }
    return { live, queued, picks, refused };
  };
  const entryFor = ({ bead, blockers, areas: paths }) => {
    const reasons = [
      ...(blockers.length ? [`blocked by ${blockers.join(', ')}`] : []),
      ...(paths.length ? [] : [NO_AREAS]),
    ];
    return newEntry({
      bead,
      areas: paths,
      added,
      state: blockers.length ? 'blocked' : 'queued',
      reason: reasons.join('; ') || null,
    });
  };

  const dryRun = values['dry-run'];
  let selection;
  if (dryRun) selection = pick(readQueue(ctx.dir));
  else {
    selection = ctx.update((queue) => {
      const result = pick(queue);
      if (result.picks.length) {
        queue.entries = [...result.live, ...result.picks.map(entryFor)];
      }
      return result;
    });
  }
  return report(ctx, selection, { entryFor, dryRun });
}

/** Logs and prints the result of `add`, with its warnings. Returns the exit code. */
function report(ctx, { picks, refused, live, queued }, { entryFor, dryRun }) {
  picks.forEach((p, i) => {
    const entry = entryFor(p);
    if (!dryRun) ctx.log({ bead: p.bead, action: 'add', result: entry.state });
    ctx.out(
      `${dryRun ? 'would add' : 'added'} ${p.bead} at ${live.length + i + 1}: ${entry.state}` +
        `${entry.reason ? ` (${oneLine(entry.reason)})` : ''}; areas: ${oneLine(entry.areas.join(', ') || 'none')}`,
    );
  });
  for (const line of refused) ctx.err(`refused ${oneLine(line)}`);
  for (const p of picks) {
    if (p.status === 'in_progress') {
      ctx.err(`warning: ${p.bead} is in progress, so it cannot start while it is claimed`);
    }
  }
  for (const line of blockerWarnings(ctx, picks, queued)) ctx.err(`warning: ${line}`);
  if (dryRun) ctx.out('dry run: nothing is changed');
  if (!picks.length) {
    ctx.err('queue: no bead to add');
    return 1;
  }
  return 0;
}

const COLUMNS = ['BEAD', 'STATE', 'POS', 'SESSION', 'PR', 'WAITS FOR'];

export function formatTable(entries) {
  const rows = [
    COLUMNS,
    ...entries.map((e, i) =>
      [
        shortId(e.bead),
        e.state,
        i + 1,
        e.session?.id ?? e.session?.name ?? '-',
        e.pr ? `#${e.pr}` : '-',
        e.reason ?? '-',
      ].map(oneLine),
    ),
  ];
  const widths = COLUMNS.map((_, c) => Math.max(...rows.map((row) => row[c].length)));
  return rows
    .map((row) =>
      row
        .map((cell, c) => cell.padEnd(widths[c]))
        .join('  ')
        .trimEnd(),
    )
    .join('\n');
}

function list(ctx) {
  const { settings, entries } = readQueue(ctx.dir);
  ctx.out(entries.length ? formatTable(entries) : 'The queue is empty.');
  ctx.out(
    Object.keys(DEFAULT_SETTINGS)
      .map((name) => `${name} ${settings[name]}`)
      .join(', '),
  );
  const runner = lockHolder(queuePaths(ctx.dir).runnerLock, { processStart: ctx.processStart });
  if (runner?.alive) ctx.out(`runner: process ${runner.pid}`);
  else if (runner && runner.alive === undefined) {
    ctx.out(`runner: unknown. The lock names process ${runner.pid}.`);
  } else ctx.out('runner: none. Start it with: node scripts/queue.mjs start');
  if (settings.paused && settings.pausedReason) {
    ctx.out(`paused: ${oneLine(settings.pausedReason)}`);
  }
  listOutside(ctx, { settings, entries });
  return 0;
}

/** The usage warning and the live bead sessions that the queue did not start. */
function listOutside(ctx, queue) {
  let sources;
  try {
    sources = readSources(ctx);
  } catch (error) {
    if (!(error instanceof SourceError)) throw error;
    ctx.err(`warning: sessions from outside the queue are unknown. ${error.message}`);
    return;
  }
  const warning = statuslineWarning(ctx, sources.usage);
  if (warning) ctx.err(`warning: ${warning}`);
  // An entry with no session must not hide a session that has no id or no name.
  const own = new Set(
    queue.entries.flatMap((e) => [e.session?.id, e.session?.name]).filter(Boolean),
  );
  const lines = [
    ...liveSessions(sources, queue)
      .filter(({ session }) => !own.has(session.id) && !own.has(session.name))
      .map(
        ({ session, beads }) =>
          `claude ${session.id ?? session.sessionId}: ${[...beads].map(shortId).join(', ')} (${session.name ?? 'no name'})`,
      ),
    ...sources.codex.map(
      (c) => `codex process ${c.pid}: ${c.bead ? shortId(c.bead) : 'bead unknown'}`,
    ),
  ];
  if (!lines.length) return;
  ctx.out('Sessions from outside the queue (the queue cannot see their areas with no PR):');
  lines.forEach((line) => ctx.out(`  ${oneLine(line)}`));
}

async function start(ctx) {
  const holder = lockHolder(queuePaths(ctx.dir).runnerLock, { processStart: ctx.processStart });
  if (holder && holder.alive !== false) {
    ctx.out(`a runner holds the lock already: process ${holder.pid}`);
    return holder.alive ? 0 : 1;
  }
  const doctor = doctorReason(ctx);
  if (doctor) throw new QueueError(`${doctor}. The runner is not started.`);
  let windows;
  try {
    windows = readUsage(ctx);
  } catch (error) {
    if (!(error instanceof SourceError)) throw error;
  }
  const warning = statuslineWarning(ctx, windows);
  if (warning) ctx.err(`warning: ${warning}`);
  const pid = await startDetached(ctx, ctx.startOptions);
  ctx.out(`runner: process ${pid}`);
  ctx.out(`log: ${queuePaths(ctx.dir).log}`);
  ctx.out(`output: ${runnerOutput(ctx.dir)}`);
  return 0;
}

async function stop(ctx) {
  const { pid, ended } = await stopRunner(ctx.dir, { processStart: ctx.processStart });
  if (!pid) ctx.out('no runner works');
  else if (ended) ctx.out(`the runner (process ${pid}) ended. The bead sessions continue.`);
  else ctx.out(`the runner (process ${pid}) is asked to end. It ends after its pass.`);
  return 0;
}

/** Prints the open questions. It changes nothing. */
function questions(ctx) {
  const queue = readQueue(ctx.dir);
  let beads;
  try {
    beads = readBeads(ctx);
  } catch (error) {
    if (!(error instanceof SourceError)) throw error;
    throw new QueueError(error.message);
  }
  ctx.out(formatQuestions(openQuestions(queue, beads)));
  return 0;
}

/** Writes the answer of the human to the bead and to the entry. */
function answer(ctx, bead, file) {
  if (file === undefined) throw new UsageError('answer needs --file <path>');
  const caller = ctx.env.CLAUDE_CODE_SESSION_ID || 'unknown';
  const log = (result, saved) =>
    ctx.log({ bead, action: 'answer', session: caller, result }, saved);
  const refuseQueueSession = (queue) => {
    if (queue.entries.some((e) => [e.session?.sessionId, e.session?.changed].includes(caller))) {
      throw new QueueError(
        `refused: session ${oneLine(caller)} is the session of an entry, and it must not answer`,
      );
    }
  };
  let bytes;
  try {
    bytes = ctx.read(file);
  } catch (error) {
    throw new UsageError(`cannot read ${oneLine(file)} (${error.code})`);
  }
  let text;
  try {
    // The decoder also removes the byte order mark that Windows PowerShell writes.
    text = new TextDecoder('utf-8', { fatal: true }).decode(bytes).trim();
  } catch {
    throw new UsageError(`${oneLine(file)} is not UTF-8. Save the file as UTF-8.`);
  }
  if (!text || text.length > MAX_ANSWER || text.includes('\0')) {
    throw new UsageError(`the answer file must hold 1 to ${MAX_ANSWER} characters of text`);
  }

  let onBead = false;
  try {
    // Check before the bead changes. The check under the lock decides.
    const before = readQueue(ctx.dir);
    refuseQueueSession(before);
    checkAnswerable(findEntry(before, bead));

    const date = localDate(ctx.now());
    const note = `answer of the human, ${date} (queue.mjs answer):\n${text}`;
    const written = ctx.run('bd', ['--sandbox', 'update', bead, '--append-notes', note], {
      cwd: ctx.primary,
      timeout: 90_000,
    });
    if (written.error || written.status !== 0) {
      throw new QueueError(
        `bd update failed (${written.error?.code ?? `exit ${written.status}`}). The queue is not changed.`,
      );
    }
    onBead = true;
    ctx.update((queue) => {
      refuseQueueSession(queue);
      answerEntry(queue, bead, { text, date, at: ctx.now().toISOString() });
    });
  } catch (error) {
    if (!(error instanceof QueueError)) throw error;
    log(`refused or failed: ${error.message}`, onBead);
    if (!onBead) throw error;
    throw new QueueError(
      `${error.message}\nThe answer is on the bead, but the queue did not take it. Run answer again.`,
    );
  }
  log('saved');
  ctx.out(`${bead}: the answer is on the bead. The entry is queued at position 1.`);
  return 0;
}

/** Changes the queue, logs the action and prints one line. */
function change(ctx, record, apply, message) {
  const value = ctx.update(apply);
  ctx.log({ ...record, result: 'done' });
  ctx.out(message(value));
  return 0;
}

function setting(name, text) {
  if (name === 'max') return positiveInteger(text, 'max');
  if (name !== 'limit5h' && name !== 'limitWeek') {
    throw new UsageError('set takes max, limit5h or limitWeek');
  }
  const value = positiveInteger(text, name);
  if (value > 100) throw new UsageError(`${name} is a percentage, from 1 to 100`);
  return value;
}

const COMMANDS = {
  add,
  list,
  questions,
  start,
  stop,
  run: (ctx) => runRunner(ctx),
  remove(ctx, _, [id]) {
    const bead = fullId(id);
    return change(
      ctx,
      { bead, action: 'remove' },
      (queue) => removeEntry(queue, bead),
      (entry) =>
        `removed ${bead}` +
        (entry.session?.id
          ? `. This does not stop its session: claude stop ${oneLine(entry.session.id)}`
          : ''),
    );
  },
  move(ctx, _, [id, text]) {
    const bead = fullId(id);
    const position = positiveInteger(text, 'the position');
    return change(
      ctx,
      { bead, action: 'move', signal: `position ${position}` },
      (queue) => moveEntry(queue, bead, position),
      () => `moved ${bead} to ${position}`,
    );
  },
  pause(ctx) {
    return change(
      ctx,
      { action: 'pause' },
      (queue) => {
        queue.settings.paused = true;
      },
      () => 'paused: nothing starts',
    );
  },
  resume(ctx) {
    return change(
      ctx,
      { action: 'resume' },
      (queue) => {
        queue.settings.paused = false;
        delete queue.settings.pausedReason;
      },
      () => 'resumed',
    );
  },
  set(ctx, _, [name, text]) {
    const value = setting(name, text);
    return change(
      ctx,
      { action: 'set', signal: `${name} ${value}` },
      (queue) => {
        queue.settings[name] = value;
      },
      () => `${name} is ${value}`,
    );
  },
  retry(ctx, _, [id]) {
    const bead = fullId(id);
    return change(
      ctx,
      { bead, action: 'retry' },
      (queue) => retryEntry(queue, bead),
      () => `${bead} is queued at position 1`,
    );
  },
  answer(ctx, values, [id]) {
    return answer(ctx, fullId(id), values.file);
  },
};

function parse(command, args) {
  let parsed;
  try {
    parsed = parseArgs({ args, allowPositionals: true, options: OPTIONS[command] });
  } catch (error) {
    throw new UsageError(error.message);
  }
  const count = ARGUMENTS[command];
  if (count !== undefined && parsed.positionals.length !== count) {
    throw new UsageError(`${command} takes ${count} argument${count === 1 ? '' : 's'}`);
  }
  return parsed;
}

/** Returns the exit code, or a promise of it for start, stop and run. */
export function main(
  argv,
  {
    run = runProgram,
    out = console.log,
    err = console.error,
    env = process.env,
    now = () => new Date(),
    read = (file) => readFileSync(file),
    processStart = processStartTime,
    platform = process.platform,
    startOptions,
  } = {},
) {
  if (argv.includes('--help') || argv.includes('-h')) {
    out(HELP);
    return 0;
  }
  const [command, ...args] = argv;
  const failure = (error) => {
    if (error instanceof UsageError) {
      err(`queue: ${error.message}\nNothing is changed. See --help.`);
      return 2;
    }
    if (!(error instanceof QueueError)) throw error;
    err(`queue: ${error.message}`);
    return 1;
  };
  try {
    if (command === undefined) throw new UsageError('give a command');
    if (!Object.hasOwn(COMMANDS, command)) {
      throw new UsageError(`unknown command: ${oneLine(command)}`);
    }
    const { values, positionals } = parse(command, args);
    const primary = findPrimary(run);
    const dir = queueDirFor(primary);
    const ctx = {
      run,
      out,
      err,
      env,
      now,
      read,
      processStart,
      platform,
      startOptions,
      primary,
      dir,
      // Only for the runner and the reads of its sources: the allowlist applies.
      exec: guarded(run),
      readText: (file) => readFileSync(file, 'utf8'),
      listFiles: (folder) => readdirSync(folder, { recursive: true }),
      modifiedAt: (file) => statSync(file).mtimeMs,
      shouldStop: () => false,
      queue: () => readQueue(dir),
      update: (apply) => updateQueue(dir, apply, { processStart }),
      // The log comes after the change, so a failed line must not end the command.
      log: (record, saved = true) => {
        try {
          appendLog(dir, record, now);
        } catch (error) {
          const what = saved ? 'The change is saved, but it is not logged.' : 'It is not logged.';
          err(`warning: cannot write queue.log (${error.code}). ${what}`);
        }
      },
    };
    const code = COMMANDS[command](ctx, values, positionals);
    return code instanceof Promise ? code.catch(failure) : code;
  } catch (error) {
    return failure(error);
  }
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = await main(process.argv.slice(2));
}
