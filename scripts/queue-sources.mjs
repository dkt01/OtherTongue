// What the queue reads: the Claude sessions, the Codex processes, the beads, the
// open PRs, the worktrees and the usage. It changes nothing. Any source that
// fails throws, so a pass then changes nothing (docs/factory-queue.md section 6).

import { dirname, join, resolve, sep } from 'node:path';
import {
  BEAD_PREFIX,
  FACTORY_ROOT_NAME,
  POSIX_CODEX,
  NODE_CODEX,
  POWERSHELL_PROCESSES,
  PS_PROCESSES,
  WINDOWS_CODEX,
  beadIdForPr,
  beadIdFromBranch,
  beadIdFromCommandLine,
  parseWorktreeList,
} from './factory-status.mjs';
import { OPEN_PR_FIELDS, USAGE_MAX_AGE_MINUTES } from './queue-exec.mjs';

/** A source that is unknown. */
export class SourceError extends Error {}

function read(ctx, program, args, timeout) {
  const what = `${program} ${args.find((a) => !a.startsWith('-'))}`;
  const result = ctx.exec(program, args, { cwd: ctx.primary, timeout });
  if (result.error || result.status !== 0) {
    throw new SourceError(`${what} failed (${result.error?.code ?? `exit ${result.status}`})`);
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

export function readSessions(ctx) {
  const list = parseJson(read(ctx, 'claude', ['agents', '--json', '--all']), 'claude agents');
  if (!Array.isArray(list)) throw new SourceError('claude agents did not print a list');
  return list;
}

export function readBeads(ctx) {
  const args = ['--readonly', '--sandbox', 'list', '--all', '--limit', '0', '--json'];
  const list = parseJson(read(ctx, 'bd', args, 90_000), 'bd list');
  return new Map(list.map((bead) => [bead.id, bead]));
}

const ADR_FILE = /^docs\/adr\/\d{4}-[^/]+\.md$/;

/** The open PRs, each with the areas that its files give. */
function readPrs(ctx) {
  const args = ['pr', 'list', '--state', 'open', '--limit', '1000', '--json', OPEN_PR_FIELDS];
  return parseJson(read(ctx, 'gh', args), 'gh pr list').map((pr) => {
    const listed = pr.files ?? [];
    let paths = listed.map((f) => f.path);
    // gh pr list gives at most 100 files of a PR.
    if (pr.changedFiles > listed.length) {
      paths = read(ctx, 'gh', ['pr', 'diff', String(pr.number), '--name-only'])
        .split(/\r?\n/)
        .filter(Boolean);
    }
    const addsAdr = listed.some((f) => f.changeType === 'ADDED' && ADR_FILE.test(f.path));
    return {
      number: pr.number,
      title: pr.title,
      headRefName: pr.headRefName,
      areas: addsAdr ? [...paths, 'new-adr'] : paths,
    };
  });
}

function readCodex(ctx, known) {
  const windows = (ctx.platform ?? process.platform) === 'win32';
  let processes;
  if (windows) {
    const out = read(ctx, 'powershell.exe', POWERSHELL_PROCESSES).trim();
    const parsed = out ? parseJson(out, 'the process list', out.startsWith('{') ? '{' : '[') : [];
    processes = [parsed]
      .flat()
      .filter((p) => WINDOWS_CODEX.test(p.Name))
      .map((p) => ({ pid: p.ProcessId, name: p.Name, commandLine: p.CommandLine ?? '' }));
  } else {
    processes = read(ctx, 'ps', PS_PROCESSES)
      .split('\n')
      .map((line) => line.match(/^\s*(\d+)\s+(.*)$/))
      .filter((m) => m && (POSIX_CODEX.test(m[2]) || NODE_CODEX.test(m[2])))
      .map((m) => ({ pid: Number(m[1]), name: '', commandLine: m[2] }));
  }
  // An app-server daemon is not a session.
  return processes
    .filter((p) => !/app-server/.test(`${p.name} ${p.commandLine}`))
    .map((p) => ({ pid: p.pid, bead: beadIdFromCommandLine(p.commandLine, known) }));
}

function readUsage(ctx) {
  const args = ['scripts/usage-limits.mjs', '--max-age', String(USAGE_MAX_AGE_MINUTES)];
  const report = parseJson(read(ctx, 'node', args), 'usage-limits', '{');
  if (!report?.claude) throw new SourceError('usage-limits did not print the Claude windows');
  return report.claude;
}

const pathKey = (path) => {
  const full = resolve(path);
  return process.platform === 'win32' ? full.toLowerCase() : full;
};
const within = (path, parent) =>
  pathKey(path) === pathKey(parent) || pathKey(path).startsWith(pathKey(parent) + sep);

export const shortId = (id) => id.replace(BEAD_PREFIX, '');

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

/** All sources at one time. */
export function readSources(ctx) {
  const sessions = readSessions(ctx);
  const beads = readBeads(ctx);
  const codex = readCodex(ctx, beads);
  const prs = readPrs(ctx).map((pr) => ({ ...pr, bead: beadIdForPr(pr, beads) }));
  const worktrees = parseWorktreeList(read(ctx, 'git', ['worktree', 'list', '--porcelain']));
  const usage = readUsage(ctx);
  const factoryRoot = join(dirname(ctx.primary), FACTORY_ROOT_NAME);
  const owners = ownerOf({ beads, worktrees, primary: ctx.primary, factoryRoot });
  return { sessions, beads, codex, prs, usage, owners };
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
