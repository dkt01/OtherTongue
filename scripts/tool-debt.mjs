// Record problems with factory and developer tools as beads, and count repeats.
// Run: node scripts/tool-debt.mjs --help
//
// It searches the open tool-debt beads before it creates one. Every call to bd goes through
// `assertAllowed`, so the script cannot sync or export the beads data. Values go to bd as
// separate arguments, never through a shell.
import { spawnSync } from 'node:child_process';
import { existsSync, realpathSync } from 'node:fs';
import { isAbsolute, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

import { BD_ENV, BEAD_PREFIX, parseSince, parseWorktreeList } from './factory-status.mjs';

const LABEL = 'tool-debt';
const DEFAULT_AREA = 'factory';
const DEFAULT_SINCE = '14d';
const ACCEPTANCE = 'The expected behavior holds and the reproduce steps no longer fail.';
const REPO_DIR = fileURLToPath(new URL('..', import.meta.url));

export const EXIT = { ok: 0, failed: 1, usage: 2, candidates: 3 };

export const THRESHOLD = `Record a problem with a factory tool: a skill, agent prompt, doc, script, hook, CI
config, test harness, or the use of bd, gh, git or an agent CLI. Such a tool is
broken, outdated or wrong, lacks a feature that you need, or fails on files that
your bead did not change.
Record it if it forced a workaround, cost 2 or more failed attempts, blocked a gate
or a bead, or was seen before.
Do not record: your own one-off mistake when the doc was right; a one-time outage of
an outside service; a style preference. A product bug is not tool debt. File it as a
normal bug bead with discovered-from. If its code is merged, add the label "escaped".
Never record details of a home network.`;

export const HELP = `${THRESHOLD}

Usage:
  node scripts/tool-debt.mjs file --target <path or tool> --title "<symptom>"
      --what "<what happened>" --expected "<expected behavior>"
      --workaround "<what you did>" --from <bead-id>
      [--repro "<steps>"] [--cost "<time or tokens>"] [--area <label>] [--blocks]
      [--seen-again <id> | --new]
  node scripts/tool-debt.mjs file --target <path or tool> --dry-run [--all]
  node scripts/tool-debt.mjs report [--since <date or 14d>] [--json]

  --target      A file path, or a tool name. Write a skill name without the slash
                (build-bead). Git Bash changes /build-bead into a Windows path.
  --blocks      The problem blocks a gate or the --from bead. Priority P1, and
                the --from bead depends on the tool debt bead.
  --seen-again  The same problem as bead <id>: add a note there. Needs --what,
                --workaround and --from.
  --new         A different problem from the listed candidates: create a bead.
  --dry-run     Only search. Writes nothing. --all also searches closed beads and
                beads without the ${LABEL} label.

Exit codes: 0 done, 1 bd failed, 2 wrong arguments, 3 candidates found (nothing written).
`;

// ---------------------------------------------------------------------------
// bd
// ---------------------------------------------------------------------------

const READS = [['list'], ['show']];
const WRITES = [['create'], ['update'], ['dep', 'add']];
const startsWith = (args, prefix) => prefix.every((part, i) => args[i] === part);

/** Throws unless the arguments start with a bd command that the script is allowed to run. */
export function assertAllowed(args) {
  if (![...READS, ...WRITES].some((prefix) => startsWith(args, prefix))) {
    throw new Error(`tool-debt: bd command is not on the allowed list: ${args[0]}`);
  }
}

/**
 * Returns a function that runs bd with the given arguments and returns its output.
 * `command` is the program and its first arguments. Tests use it to run a stub.
 */
export function bdRunner(command = ['bd'], cwd = REPO_DIR) {
  return (args) => {
    assertAllowed(args);
    const readOnly = READS.some((prefix) => startsWith(args, prefix)) ? ['--readonly'] : [];
    const [program, ...first] = command;
    const result = spawnSync(program, [...first, ...readOnly, '--sandbox', ...args], {
      cwd,
      env: { ...process.env, ...BD_ENV },
      encoding: 'utf8',
      timeout: 60_000,
      maxBuffer: 128 * 1024 * 1024,
      windowsHide: true,
    });
    if (result.error) throw new BdError(args, `could not run bd (${result.error.code})`);
    if (result.status !== 0) {
      throw new BdError(args, result.stderr.trim() || `exit ${result.status}`);
    }
    return result.stdout;
  };
}

class BdError extends Error {
  constructor(args, reason) {
    const command = startsWith(args, ['dep']) ? args.join(' ') : args[0];
    super(`bd ${command} failed: ${reason}`);
  }
}

class UsageError extends Error {}

const listBeads = (bd, ...filter) =>
  JSON.parse(bd(['list', '--all', '--limit', '0', ...filter, '--json']));

// ---------------------------------------------------------------------------
// Target and search
// ---------------------------------------------------------------------------

/** A path has a slash or a file extension, or it exists in the repository (`Dockerfile`). */
const isPath = (target, root) =>
  target.includes('/') ||
  /\.[A-Za-z][A-Za-z0-9]{0,7}$/.test(target) ||
  existsSync(join(root, target));

/** The repository folders: this checkout, and each worktree that git knows. */
function repoRoots() {
  const result = spawnSync('git', ['worktree', 'list', '--porcelain'], {
    cwd: REPO_DIR,
    encoding: 'utf8',
    windowsHide: true,
  });
  const worktrees = result.status === 0 ? parseWorktreeList(result.stdout).map((w) => w.path) : [];
  return [REPO_DIR, ...worktrees];
}

/**
 * One spelling for one target. A path gets forward slashes and is relative to the repository
 * root, with no line number. A tool name is lowercase.
 */
export function normalizeTarget(raw, { roots = repoRoots(), cwd = process.cwd() } = {}) {
  const slashes = (path) => path.replaceAll('\\', '/').replace(/\/+$/, '');
  let target = slashes(raw.trim())
    .replace(/(?::\d+)+$/, '')
    .replace(/^(\.\/)+/, '');
  // A skill name such as /build-bead is a tool name, not a path.
  target = target.replace(/^\/(?=[A-Za-z0-9-]+$)/, '');
  if (!target) throw new UsageError('--target is empty');
  const fold = (path) => (process.platform === 'win32' ? path.toLowerCase() : path);
  if (isAbsolute(target) || /^[A-Za-z]:\//.test(target)) {
    // The longest root wins, for a worktree inside another checkout.
    const root = roots
      .map(slashes)
      .sort((a, b) => b.length - a.length)
      .find((r) => fold(target).startsWith(`${fold(r)}/`));
    return root ? target.slice(root.length + 1) : target;
  }
  const root = roots[0];
  if (!existsSync(join(root, target)) && existsSync(resolve(cwd, target))) {
    const fromRoot = slashes(relative(root, resolve(cwd, target)));
    if (!fromRoot.startsWith('..') && !isAbsolute(fromRoot)) return fromRoot;
  }
  return isPath(target, root) ? target : target.toLowerCase().replace(/\s+/g, ' ');
}

const isDebt = (bead) => (bead.labels ?? []).includes(LABEL);
const isOpen = (bead) => bead.status !== 'closed';
const seenCount = (bead) => Number(bead.metadata?.seen) || 1;
/** The sightings that the notes show: the first one, and each `seen again` note. */
const notedCount = (bead) =>
  1 + (bead.notes?.match(/^\s*seen again \d{4}-\d{2}-\d{2} from /gm)?.length ?? 0);
const FLAKY_TITLE = /\bflak(?:y|i)|\bintermittent|\bat random\b/i;

/** File names that many folders have. A bead must name the folder too. */
const GENERIC_NAMES = new Set([
  '+layout.svelte',
  '+page.svelte',
  '+page.ts',
  'agents.md',
  'cargo.toml',
  'claude.md',
  'config.toml',
  'dockerfile',
  'index.html',
  'index.js',
  'index.md',
  'index.mjs',
  'index.ts',
  'lib.rs',
  'main.rs',
  'main.ts',
  'mod.rs',
  'package-lock.json',
  'package.json',
  'readme.md',
  'skill.md',
  'tsconfig.json',
  'types.ts',
]);

const escapeRegExp = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const wholeName = (source) => new RegExp(`(?<![\\w.-])${source}(?![\\w-])`, 'i');

/** How a bead text can name a file. */
function fileMentions(key) {
  const [name, folder] = key.split('/').reverse();
  if (!GENERIC_NAMES.has(name)) return [wholeName(escapeRegExp(name))];
  // A generic name at the repository root counts only where no folder comes before it.
  if (!folder) return [new RegExp(`(?<![\\w./\\\\-])${escapeRegExp(name)}(?![\\w-])`, 'i')];
  return [wholeName(`${escapeRegExp(folder)}[/\\\\]${escapeRegExp(name)}`)];
}

/**
 * Beads that can be the same problem. First the beads with the same `debt_target`, then the
 * beads that name the file in the title or the description. A generic file name such as
 * `SKILL.md` counts only with its folder. A skill file also matches the skill name, as
 * `/name` in the text or as the target of the bead. For a tool name, only the title counts,
 * because short names such as `bd` are in most descriptions.
 */
export function findCandidates(beads, target, root = REPO_DIR) {
  const key = target.toLowerCase();
  const path = isPath(target, root);
  const skill = key.match(/(?:^|\/)skills\/([^/]+)\/skill\.md$/)?.[1];
  const mentions = path ? fileMentions(key) : [wholeName(escapeRegExp(key))];
  if (skill) {
    mentions.push(new RegExp(`(?<![\\w./\\\\-])/${escapeRegExp(skill)}(?![\\w/\\\\-])`, 'i'));
  }
  const found = beads.flatMap((bead) => {
    const own = String(bead.metadata?.debt_target ?? '').toLowerCase();
    if (own === key) return [{ bead, match: 'target' }];
    const text = path ? `${bead.title}\n${bead.description ?? ''}` : bead.title;
    const named = (skill && own === skill) || mentions.some((mention) => mention.test(text));
    return named ? [{ bead, match: 'name' }] : [];
  });
  return found.sort(
    (a, b) => (a.match === 'name') - (b.match === 'name') || a.bead.id.localeCompare(b.bead.id),
  );
}

const formatCandidates = (candidates) =>
  candidates
    .map(({ bead, match }) =>
      [
        `  ${bead.id}`,
        `P${bead.priority}`,
        bead.status,
        `seen ${seenCount(bead)}`,
        `by ${match}`,
        bead.title,
      ].join('  '),
    )
    .join('\n');

// ---------------------------------------------------------------------------
// File
// ---------------------------------------------------------------------------

/** The local date, as `date +%F` prints it. */
export function localDate(date) {
  const two = (n) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`;
}

/** P3 at the first sighting, P2 at the second, P1 from the third. A blocker is P1 at once. */
export function priorityFor(seen, blocks) {
  if (blocks || seen >= 3) return 1;
  return seen === 2 ? 2 : 3;
}

function requireValues(values, names) {
  const missing = names.filter((name) => !values[name]?.trim());
  if (missing.length) {
    const options = missing.map((name) => `--${name}`).join(', ');
    throw new UsageError(`Add these required options: ${options}`);
  }
}

function findBead(bd, id) {
  try {
    return JSON.parse(bd(['show', id, '--json']))[0];
  } catch (error) {
    throw new Error(`--from: cannot read bead ${id}. ${error.message}`, { cause: error });
  }
}

const hasEdge = (bead, to) => (bead.dependencies ?? []).some((d) => d.depends_on_id === to);

/** Runs the steps that follow the first write, and says what to do if one of them fails. */
function afterWrite(bd, done, steps) {
  steps.forEach((args, i) => {
    try {
      bd(args);
    } catch (error) {
      const left = steps.slice(i).map((rest) => `  bd ${rest.join(' ')}`);
      throw new Error(
        `${done}, but a later step failed. Do not file again. Run:\n${left.join('\n')}\n` +
          error.message,
        { cause: error },
      );
    }
  });
}

function createBead({ bd, values, target, now, out }) {
  const area = values.area ?? DEFAULT_AREA;
  const from = findBead(bd, values.from).id;
  const description = [
    ['Target', target],
    ['What happened', values.what],
    ['Expected', values.expected],
    ['Workaround', values.workaround],
    ['Reproduce', values.repro || 'Not recorded.'],
    ['Cost', values.cost || 'Unknown.'],
    ['Seen', `Count 1, first on ${localDate(now)}. Later sightings are in the notes.`],
  ]
    .map(([heading, text]) => `## ${heading}\n\n${text}`)
    .join('\n\n');
  const priority = priorityFor(1, values.blocks);
  const id = bd([
    'create',
    '--title',
    `${target}: ${values.title}`,
    '--type',
    'bug',
    '--labels',
    [...new Set([LABEL, area])].join(','),
    '--description',
    description,
    '--acceptance',
    ACCEPTANCE,
    '--deps',
    `discovered-from:${from}`,
    '--metadata',
    JSON.stringify({ debt_target: target, seen: 1 }),
    '--priority',
    `P${priority}`,
    '--silent',
  ]).trim();
  afterWrite(bd, `Created ${id}`, values.blocks ? [['dep', 'add', from, id]] : []);
  out(`Created ${id} (P${priority}).${values.blocks ? ` It now blocks ${from}.` : ''}\n`);
  return EXIT.ok;
}

function seenAgain({ bd, values, target, now, out }) {
  const wanted = values['seen-again'];
  const bead = listBeads(bd, '--label', LABEL).find(
    (b) => b.id === wanted || b.id === `${BEAD_PREFIX}${wanted}`,
  );
  if (!bead) throw new UsageError(`--seen-again: ${wanted} is not a ${LABEL} bead`);
  if (!isOpen(bead)) {
    throw new UsageError(
      `--seen-again: ${bead.id} is closed. If the problem is back, use --new instead, ` +
        `and write ${bead.id} in --what.`,
    );
  }
  const from = findBead(bd, values.from);
  const sentence = (text) => (/[.!?]\s*$/.test(text) ? text : `${text}.`);
  const note = [
    `seen again ${localDate(now)} from ${from.id}: ${sentence(values.what)}`,
    `Workaround: ${values.workaround}`,
    ...(values.repro ? [`Reproduce: ${values.repro}`] : []),
    ...(values.cost ? [`Cost: ${values.cost}`] : []),
  ].join(' ');
  // A note that someone added by hand did not raise the count, so read the notes too.
  const seen = Math.max(seenCount(bead), notedCount(bead)) + 1;
  // A lower number is a higher priority. Never lower the priority of a bead.
  const priority = Math.min(bead.priority, priorityFor(seen, values.blocks));
  const update = ['update', bead.id, '--append-notes', note, '--set-metadata', `seen=${seen}`];
  // A bead that was filed by hand has no target. Add it, so the next search finds it.
  if (target && !bead.metadata?.debt_target) {
    update.push('--set-metadata', `debt_target=${target}`);
  }
  if (priority !== bead.priority) update.push('--priority', `P${priority}`);
  bd(update);

  const steps = [];
  if (from.id !== bead.id) {
    // bd keeps one link for each pair and direction, so leave any existing link alone.
    if (!hasEdge(bead, from.id)) {
      steps.push(['dep', 'add', bead.id, from.id, '--type', 'discovered-from']);
    }
    // `bd show` gives the dependencies of `from` as beads with a `dependency_type`.
    const blocked = (from.dependencies ?? []).some(
      (d) => d.id === bead.id && d.dependency_type === 'blocks',
    );
    if (values.blocks && !blocked) steps.push(['dep', 'add', from.id, bead.id]);
  }
  afterWrite(bd, `Added the note to ${bead.id}`, steps);
  out(`Added the note to ${bead.id} (seen ${seen}, P${priority}).\n`);
  return EXIT.ok;
}

/** All tool debt beads, split into open and closed. */
function debtBeads(bd) {
  const all = listBeads(bd, '--label', LABEL).filter(isDebt);
  return { open: all.filter(isOpen), closed: all.filter((b) => !isOpen(b)) };
}

function file({ bd, values, now, out, roots }) {
  if (values['seen-again'] && values.new) {
    throw new UsageError('use --seen-again or --new, not both');
  }
  if (values.all && !values['dry-run']) throw new UsageError('--all works only with --dry-run');
  const normalize = () => normalizeTarget(values.target, roots ? { roots } : {});

  if (values['dry-run']) {
    requireValues(values, ['target']);
    const target = normalize();
    const beads = values.all ? listBeads(bd) : debtBeads(bd).open;
    const candidates = findCandidates(beads, target, roots?.[0]);
    const scope = values.all ? 'all beads' : `open ${LABEL} beads`;
    out(`Dry run. Target: ${target}. Searched ${scope}. Nothing is written.\n`);
    out(candidates.length ? `${formatCandidates(candidates)}\n` : 'No candidates.\n');
    return candidates.length ? EXIT.candidates : EXIT.ok;
  }

  if (values['seen-again']) {
    requireValues(values, ['what', 'workaround', 'from']);
    const target = values.target ? normalize() : null;
    return seenAgain({ bd, values, target, now, out });
  }

  requireValues(values, ['target', 'title', 'what', 'expected', 'workaround', 'from']);
  if (values.area && !/^[a-z0-9][a-z0-9:_-]*$/.test(values.area)) {
    throw new UsageError('--area must be one label in lowercase');
  }
  const target = normalize();
  if (!values.new) {
    const { open, closed } = debtBeads(bd);
    const candidates = findCandidates(open, target, roots?.[0]);
    if (candidates.length) {
      out(`Open ${LABEL} beads that can be the same problem as ${target}:\n`);
      out(`${formatCandidates(candidates)}\n`);
      out(
        'Nothing is written. Read them (node scripts/bead.mjs <id>), then run the command again with\n',
      );
      out('--seen-again <id> (same problem) or --new (different problem).\n');
      return EXIT.candidates;
    }
    const old = findCandidates(closed, target, roots?.[0]);
    if (old.length) {
      out(`Similar ${LABEL} beads (closed, may be a regression):\n`);
      out(`${formatCandidates(old)}\n`);
    }
  }
  return createBead({ bd, values, target, now, out });
}

// ---------------------------------------------------------------------------
// Report
// ---------------------------------------------------------------------------

const isDuplicate = (bead) =>
  bead.status === 'closed' &&
  ((bead.dependencies ?? []).some((d) => d.type === 'duplicates') ||
    /^\s*duplicate\b|\bduplicate of\b/i.test(bead.close_reason ?? ''));

function median(numbers) {
  if (!numbers.length) return null;
  const sorted = [...numbers].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  const value = sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
  return oneDecimal(value);
}

/** True if the duplicate link or the close reason of the bead names one of the beads in `ids`. */
function repeatsOneOf(bead, ids) {
  const reason = new RegExp(`\\bduplicate of\\s+(?:${BEAD_PREFIX})?([a-z0-9]+(?:\\.\\d+)*)`, 'i');
  const named = bead.close_reason?.match(reason)?.[1];
  return (
    (bead.dependencies ?? []).some((d) => d.type === 'duplicates' && ids.has(d.depends_on_id)) ||
    ids.has(`${BEAD_PREFIX}${named}`)
  );
}

const oneDecimal = (number) => Math.round(number * 10) / 10;

/**
 * What is wrong in the data of an open bead, so that the priority rule does not work for it.
 * It looks at tool debt beads, and at beads with a title that says the problem is intermittent.
 */
function dataProblems(bead) {
  const flaky = FLAKY_TITLE.test(bead.title);
  if (!isDebt(bead) && !flaky) return [];
  const noted = notedCount(bead);
  const expected = priorityFor(Math.max(seenCount(bead), noted), false);
  return [
    !isDebt(bead) && `no ${LABEL} label`,
    flaky && !bead.metadata?.seen && 'no seen count',
    bead.metadata?.seen &&
      seenCount(bead) < noted &&
      `seen ${seenCount(bead)}, notes show ${noted}`,
    bead.priority > expected && `P${bead.priority}, should be P${expected}`,
  ].filter(Boolean);
}

/** The measures of the tool-debt rule, from a list of all beads. */
export function buildReport(beads, since) {
  const inPeriod = (time) => Boolean(time) && new Date(time) >= since;
  const debt = beads.filter(isDebt).sort((a, b) => a.id.localeCompare(b.id));
  const debtIds = new Set(debt.map((b) => b.id));
  const openDebt = new Set(debt.filter(isOpen).map((b) => b.id));
  const current = (b) => isOpen(b) || inPeriod(b.closed_at);
  const days = (b) => oneDecimal((new Date(b.closed_at) - new Date(b.created_at)) / 86_400_000);
  // A duplicate often has no label, so the bead that it repeats also counts.
  const duplicates = beads.filter((b) => isDuplicate(b) && (isDebt(b) || repeatsOneOf(b, debtIds)));
  const p1 = debt
    .filter((b) => b.priority === 1 && !isOpen(b) && inPeriod(b.closed_at) && !isDuplicate(b))
    .map((b) => ({ id: b.id, days: days(b) }));
  return {
    since: since.toISOString(),
    newItems: debt.filter((b) => inPeriod(b.created_at)).map((b) => b.id),
    seenAgain: debt
      .filter((b) => seenCount(b) >= 2 && current(b) && !isDuplicate(b))
      .map((b) => ({ id: b.id, seen: seenCount(b) }))
      .sort((a, b) => b.seen - a.seen),
    closedAsDuplicate: duplicates
      .filter((b) => inPeriod(b.closed_at))
      .map((b) => b.id)
      .sort((a, b) => a.localeCompare(b)),
    blockedBeads: beads.filter(isOpen).flatMap((bead) => {
      const blockedBy = (bead.dependencies ?? [])
        .filter((d) => d.type === 'blocks' && openDebt.has(d.depends_on_id))
        .map((d) => d.depends_on_id);
      return blockedBy.length ? [{ id: bead.id, blockedBy }] : [];
    }),
    p1DaysToClose: { median: median(p1.map((item) => item.days)), items: p1 },
    wrongData: beads
      .filter(isOpen)
      .flatMap((bead) => {
        const problems = dataProblems(bead);
        return problems.length ? [{ id: bead.id, problems }] : [];
      })
      .sort((a, b) => a.id.localeCompare(b.id)),
  };
}

export function formatReport(report) {
  const line = (title, items) =>
    `${title}: ${items.length}${items.length ? ` (${items.join(', ')})` : ''}`;
  const { median: middle, items } = report.p1DaysToClose;
  return [
    `Tool debt since ${localDate(new Date(report.since))}`,
    line('New items', report.newItems),
    line(
      'Items seen 2 or more times',
      report.seenAgain.map((i) => `${i.id} seen ${i.seen}`),
    ),
    line('Closed as duplicates (target 0)', report.closedAsDuplicate),
    line(
      'Beads blocked by an open item',
      report.blockedBeads.map((b) => `${b.id} by ${b.blockedBy.join(' and ')}`),
    ),
    items.length
      ? `Days to close P1 items: median ${middle} (${items.map((i) => `${i.id} ${i.days}`).join(', ')})`
      : 'Days to close P1 items: no P1 item closed',
    line(
      'Items with a wrong count, label or priority',
      report.wrongData.map((b) => `${b.id}: ${b.problems.join('; ')}`),
    ),
    '',
  ].join('\n');
}

// ---------------------------------------------------------------------------
// Command line
// ---------------------------------------------------------------------------

const text = { type: 'string' };
const flag = { type: 'boolean' };
const OPTIONS = {
  file: {
    target: text,
    title: text,
    what: text,
    expected: text,
    workaround: text,
    from: text,
    repro: text,
    cost: text,
    area: text,
    'seen-again': text,
    blocks: flag,
    new: flag,
    'dry-run': flag,
    all: flag,
  },
  report: { since: text, json: flag },
};

export function main(
  argv,
  {
    bd = bdRunner(),
    now = new Date(),
    out = (s) => process.stdout.write(s),
    err = (s) => process.stderr.write(s),
    roots,
  } = {},
) {
  const [command, ...rest] = argv;
  if (command === '--help' || command === '-h' || rest.includes('--help')) {
    out(HELP);
    return EXIT.ok;
  }
  try {
    if (!Object.hasOwn(OPTIONS, command ?? '')) {
      throw new UsageError(command ? `unknown command: ${command}` : 'no command');
    }
    let values;
    try {
      ({ values } = parseArgs({ args: rest, options: OPTIONS[command] }));
    } catch (error) {
      throw new UsageError(error.message);
    }
    if (command === 'file') return file({ bd, values, now, out, roots });
    let since;
    try {
      since = parseSince(values.since ?? DEFAULT_SINCE, now);
    } catch (error) {
      throw new UsageError(error.message);
    }
    const report = buildReport(listBeads(bd), since);
    out(values.json ? `${JSON.stringify(report, null, 2)}\n` : formatReport(report));
    return EXIT.ok;
  } catch (error) {
    if (error instanceof UsageError) {
      err(`${error.message}\nRun: node scripts/tool-debt.mjs --help\n`);
      return EXIT.usage;
    }
    err(`${error.message}\n`);
    return EXIT.failed;
  }
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = main(process.argv.slice(2));
}
