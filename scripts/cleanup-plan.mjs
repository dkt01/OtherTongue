// The read-only plan of a cleanup: what can be closed and removed, and why each other item
// stays. The proofs are those of .claude/skills/cleanup/SKILL.md. Run:
// node scripts/cleanup-plan.mjs --help
//
// It changes nothing. Every command passes `assertPlanCommand`. It never prints a command line:
// for a process, it prints only the program name and the path under the factory root.
import { existsSync, realpathSync } from 'node:fs';
import { basename, dirname, isAbsolute, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  assertReadOnly,
  BD,
  BEAD_PREFIX,
  collect,
  FACTORY_ROOT_NAME,
  GIT,
  parseNotes,
  parseSince,
  parseWorktreeList,
  PR_LIMIT,
  run,
} from './factory-status.mjs';

/** The text output must fit in one tool result. */
export const TEXT_LIMIT = 20_000;
const DEFAULT_SINCE_DAYS = 7;
const IMAGE = 'ot-compose-caddy-test';

const WINDOWS_PROCESSES = [
  '-NoProfile',
  '-NonInteractive',
  '-Command',
  'Get-CimInstance Win32_Process -ErrorAction Stop | Select-Object Name,ProcessId,ParentProcessId,' +
    "@{n='Start';e={if ($_.CreationDate) { $_.CreationDate.ToUniversalTime().ToString('o') }}}," +
    "@{n='CpuSeconds';e={[int](($_.KernelModeTime + $_.UserModeTime) / 1e7)}},CommandLine | " +
    'ConvertTo-Json -Compress',
];
const POSIX_PROCESSES = ['-eo', 'pid=,ppid=,lstart=,time=,args='];
const LS_REMOTE = [...GIT, 'ls-remote', '--heads', 'origin', 'refs/heads/bead/*'];
const MERGED_REFS = [
  ...GIT,
  'for-each-ref',
  '--merged',
  'origin/main',
  '--format=%(refname:short)',
  'refs/heads/',
];
const IMAGE_LIST = ['image', 'ls', IMAGE, '--format', '{{.Tag}}'];

/** The commands that this script adds to the list of factory-status. Each must match in full. */
const EXTRA = {
  git: [LS_REMOTE],
  docker: [IMAGE_LIST],
  'powershell.exe': [WINDOWS_PROCESSES],
  ps: [POSIX_PROCESSES],
};

export function assertPlanCommand(cmd, args) {
  const exact = EXTRA[cmd]?.some(
    (entry) => entry.length === args.length && entry.every((part, i) => args[i] === part),
  );
  if (!exact) assertReadOnly(cmd, args);
}

const planRun = (cmd, args, options) => run(cmd, args, { ...options, check: assertPlanCommand });

// ---------------------------------------------------------------------------
// Matching
// ---------------------------------------------------------------------------

const shortId = (id) => id.slice(BEAD_PREFIX.length);
const escape = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** True if the text names the bead as a whole token: 6l7.1 is not in 6l7.10 or in 6l7.1.2. */
export function namesBead(text, id) {
  const token = `(?<![A-Za-z0-9.])(?:${BEAD_PREFIX})?${escape(shortId(id))}(?![A-Za-z0-9]|\\.\\d)`;
  return new RegExp(token).test(text ?? '');
}

/** The beads that a container name can mean. */
export function containerBeads(name, ids) {
  return ids.filter((id) => {
    const short = shortId(id);
    if (name.startsWith(`ot-${short}-`)) return true;
    const dashed = short.replaceAll('.', '-');
    const letter = /\d$/.test(dashed) ? '[a-z]?' : '';
    return new RegExp(`^ot-(?:pg|mail)-${escape(dashed)}${letter}$`).test(name);
  });
}

const pathKey = (path) => {
  // Git Bash writes C:\x as /c/x.
  const native = process.platform === 'win32' ? path.replace(/^\/([a-z])\//i, '$1:/') : path;
  const full = resolve(native);
  return process.platform === 'win32' ? full.toLowerCase() : full;
};
const isWithin = (path, parent) =>
  pathKey(path) === pathKey(parent) || pathKey(path).startsWith(pathKey(parent) + sep);

const AFTER_MERGE =
  /after[ -](?:the )?merge|post-merge|once merged|releas|deploy|publish|upload|native[- ]speaker|\bthe human\b|by a human|on `?main\b|real (?:device|phone)|\bNAS\b/i;

/** Why the bead can need a step after the merge, or null if a record says that none is left. */
export function afterMergeDoubt(bead, pr) {
  const hint = (bead.acceptance_criteria ?? '').match(AFTER_MERGE)?.[0];
  if (hint) return `a criterion says "${hint}"`;
  const meta = bead.metadata ?? {};
  if (meta.result !== 'ready' || String(meta.result_pr) !== String(pr)) {
    return 'no result record for this PR: read the criteria, the notes and the PR body';
  }
  if (meta.result_after_merge !== 'none') return 'the result record lists steps after the merge';
  return null;
}

const GENERATED =
  /^(?:packages\/api-client\/openapi\.json|packages\/api-client\/src\/generated\/.*|.*\.tsbuildinfo)$/;
const expectedIgnored = (path) => path.startsWith('scratchpad/') || GENERATED.test(path);

// ---------------------------------------------------------------------------
// Processes
// ---------------------------------------------------------------------------

function parseWindowsProcesses(out) {
  const parsed = JSON.parse(out);
  return (Array.isArray(parsed) ? parsed : [parsed]).map((p) => ({
    pid: p.ProcessId,
    ppid: p.ParentProcessId,
    name: p.Name,
    start: p.Start ?? null,
    cpuSeconds: p.CpuSeconds ?? null,
    commandLine: p.CommandLine ?? '',
  }));
}

function parsePosixProcesses(out) {
  const line = /^\s*(\d+)\s+(\d+)\s+(\S+\s+\S+\s+\d+\s+[\d:]+\s+\d+)\s+([\d:.-]+)\s+(.*)$/;
  return out
    .split('\n')
    .map((text) => text.match(line))
    .filter(Boolean)
    .map(([, pid, ppid, start, time, args]) => ({
      pid: Number(pid),
      ppid: Number(ppid),
      name: basename(args.split(' ')[0]),
      start: new Date(start).toISOString(),
      cpuSeconds: time.split(/[:-]/).reduce((sum, part) => sum * 60 + Number(part), 0),
      commandLine: args,
    }));
}

/** The first path under the factory root in a command line. It can hold no option value. */
const FACTORY_PATH = new RegExp(
  `${FACTORY_ROOT_NAME}[\\\\/]([A-Za-z0-9._-]+)[A-Za-z0-9._@\\\\/-]*`,
);

/** This process and its parents. They are never rogue. */
function ancestors(processes, pid) {
  const byPid = new Map(processes.map((p) => [p.pid, p]));
  const own = new Set([pid]);
  for (let p = byPid.get(pid); p && !own.has(p.ppid); p = byPid.get(p.ppid)) own.add(p.ppid);
  return own;
}

// ---------------------------------------------------------------------------
// The plan
// ---------------------------------------------------------------------------

const pass = (name, extra) => ({ name, status: 'pass', reason: null, ...extra });
const fail = (name, reason, extra) => ({ name, status: 'fail', reason, ...extra });
const judge = (name, reason, extra) => ({ name, status: 'judgment', reason, ...extra });

/** The sources that all proofs need (cleanup skill, step 1). */
const CORE = /^(bd|gh merged PRs|gh open PRs|git branches): /;

export async function plan({
  since,
  now = new Date(),
  exec = planRun,
  platform = process.platform,
  repoDir = fileURLToPath(new URL('..', import.meta.url)),
  env = process.env,
  pid = process.pid,
} = {}) {
  // factory-status and this script read the same sources. Run each command one time.
  const cache = new Map();
  const once = (cmd, args, options = {}) => {
    const key = JSON.stringify([cmd, args, options.cwd ?? null]);
    if (!cache.has(key)) cache.set(key, exec(cmd, args, options));
    return cache.get(key);
  };
  const sinceDate = since ?? new Date(now.getTime() - DEFAULT_SINCE_DAYS * 86_400_000);
  const status = await collect({
    since: sinceDate,
    now,
    exec: once,
    platform,
    repoDir,
    allMerged: true,
  });
  const warnings = [...status.warnings];
  const factoryRoot = status.factoryRoot;

  const listed = await once('git', [...GIT, 'worktree', 'list', '--porcelain'], { cwd: repoDir });
  const allWorktrees = parseWorktreeList(listed.stdout);
  const primary = resolve(allWorktrees[0].path);

  /** Runs a command and parses its output. Null and a warning if either fails. */
  const read = async (source, cmd, args, parse, cwd = primary) => {
    const r = await once(cmd, args, { cwd });
    let reason = r.reason;
    if (r.ok) {
      try {
        return parse(r.stdout);
      } catch {
        reason = 'could not read the output';
      }
    }
    const warning = `${source}: ${reason}`;
    if (!warnings.includes(warning)) warnings.push(warning);
    return null;
  };

  const lines = (out) => out.split(/\r?\n/).filter(Boolean);
  const beadList = await read(
    'bd',
    'bd',
    [...BD, 'list', '--all', '--limit', '0', '--json'],
    JSON.parse,
  );
  // The same command as factory-status, so the cache answers.
  const merged = await read(
    'gh merged PRs',
    'gh',
    [
      'pr',
      'list',
      '--state',
      'merged',
      '--limit',
      String(PR_LIMIT),
      '--json',
      'number,title,headRefName,headRefOid,baseRefName,mergedAt',
    ],
    JSON.parse,
  );
  // factory-status lists the sessions with no working directory. Use its answer.
  const agents = await read('claude', 'claude', ['agents', '--json'], JSON.parse, null);
  const allAgents = await read('claude', 'claude', ['agents', '--json', '--all'], JSON.parse);
  const remoteRefs = await read('git ls-remote', 'git', LS_REMOTE, (out) =>
    lines(out).map((line) => {
      const [tip, ref] = line.split('\t');
      return { tip, name: ref.replace(/^refs\/heads\//, '') };
    }),
  );
  const inMain = await read(
    'git merged branches',
    'git',
    MERGED_REFS,
    (out) => new Set(lines(out)),
  );
  const tags = await read('docker', 'docker', IMAGE_LIST, lines);
  const processes =
    platform === 'win32'
      ? await read('processes', 'powershell.exe', WINDOWS_PROCESSES, parseWindowsProcesses)
      : await read('processes', 'ps', POSIX_PROCESSES, parsePosixProcesses);

  const failed = (pattern) => warnings.find((w) => pattern.test(w)) ?? null;
  const coreWarning = failed(CORE);
  const core = coreWarning && `source unknown (${coreWarning})`;
  const sessionWarning = failed(/^(claude|codex processes): /);
  const noSessions = sessionWarning && `sessions unknown (${sessionWarning})`;

  const beads = new Map((beadList ?? []).map((b) => [b.id, b]));
  const ids = [...beads.keys()];
  const notes = new Map(ids.map((id) => [id, parseNotes(beads.get(id).notes, beads)]));
  const closed = (id) => beads.get(id)?.status === 'closed';
  const openPrs = status.openPrs;

  /** The beads of a worktree folder or image tag, or null if the name identifies none. */
  const beadsOf = (folder) => {
    const bottom = folder.match(/^stack-(.+)$/)?.[1];
    const id = `${BEAD_PREFIX}${bottom ?? folder}`;
    if (!beads.has(id)) return null;
    if (!bottom) return [id];
    // A child that was cleared from a stack keeps its "stack <bottom>" note. It is not a layer.
    const layers = ids.filter((b) => notes.get(b).stack === id && !notes.get(b).stackedOnCleared);
    return [...new Set([id, ...layers])];
  };

  /** Why the beads are not finished, or null. */
  const unfinished = (group, isStack) => {
    const open = group.find((id) => !closed(id));
    if (open) return `bead ${shortId(open)} is ${beads.get(open).status}`;
    const pr = isStack && openPrs.find((p) => group.includes(p.beadId));
    return pr ? `stack layer PR #${pr.number} is open` : null;
  };

  const own = (s) =>
    (env.CLAUDE_CODE_SESSION_ID && s.sessionId === env.CLAUDE_CODE_SESSION_ID) ||
    (env.CLAUDE_JOB_DIR && s.id === basename(env.CLAUDE_JOB_DIR));
  const liveAgents = (agents ?? []).filter((s) => s.state !== 'done' && !own(s));
  const codex = status.sessions.filter((s) => s.tool === 'codex');
  const anonymousCodex = codex.some((s) => !s.beadId);

  const belongs = (session, id) =>
    namesBead(session.name, id) ||
    [session.id, session.sessionId].some((x) => x && beads.get(id).notes?.includes(x));

  /** Why a live session can use the folder or the beads, or null. */
  const sessionUse = (group, folder) => {
    for (const s of liveAgents) {
      if ((s.cwd && isWithin(s.cwd, folder)) || group.some((id) => belongs(s, id))) {
        return `live claude session ${s.id ?? s.sessionId}`;
      }
    }
    const process = codex.find((s) => group.includes(s.beadId));
    return process ? `live codex process ${process.pid}` : null;
  };

  // --- Processes -----------------------------------------------------------

  const processItems = [];
  const holders = new Map();
  if (processes) {
    const mine = ancestors(processes, pid);
    const rogue = [];
    for (const p of processes) {
      const match = p.commandLine.match(FACTORY_PATH);
      if (!match || mine.has(p.pid)) continue;
      const folder = match[1];
      holders.set(folder.toLowerCase(), [...(holders.get(folder.toLowerCase()) ?? []), p.pid]);
      const group = beadsOf(folder);
      const item = {
        pid: p.pid,
        start: p.start,
        cpuSeconds: p.cpuSeconds,
        bead: group?.[0] ?? null,
        path: match[0],
      };
      const name = `${p.pid} ${p.name}`;
      const reason =
        core ??
        noSessions ??
        (group
          ? (unfinished(group, folder.startsWith('stack-')) ??
            sessionUse(group, join(factoryRoot, folder)))
          : 'the folder identifies no bead');
      if (reason) processItems.push(fail(name, reason, item));
      else {
        item.doneSessions = (allAgents ?? [])
          .filter((s) => s.state === 'done' && !own(s) && group.some((id) => belongs(s, id)))
          .map((s) => s.id ?? s.sessionId);
        rogue.push({ ...pass(name, item), process: p });
      }
    }
    // A child of a rogue process can name no folder. It has the bead of its parent.
    const seen = new Set(
      processes.filter((p) => FACTORY_PATH.test(p.commandLine)).map((p) => p.pid),
    );
    for (let i = 0; i < rogue.length; i++) {
      const parent = rogue[i];
      for (const p of processes) {
        if (p.ppid !== parent.process.pid || seen.has(p.pid) || mine.has(p.pid)) continue;
        // A process that started before its parent is not a child: the PID was used again.
        if (!p.start || !parent.process.start || p.start < parent.process.start) continue;
        seen.add(p.pid);
        rogue.push({
          ...pass(`${p.pid} ${p.name}`, {
            pid: p.pid,
            start: p.start,
            cpuSeconds: p.cpuSeconds,
            bead: parent.bead,
            path: `child of ${parent.pid}`,
            doneSessions: parent.doneSessions,
          }),
          process: p,
        });
      }
    }
    for (const item of rogue) {
      delete item.process;
      processItems.push(item);
    }
  }

  // --- Beads to close ------------------------------------------------------

  const close = [];
  for (const pr of status.mergedPrs) {
    const bead = pr.beadId && beads.get(pr.beadId);
    if (!bead || bead.status === 'closed') continue;
    if (close.some((c) => c.name === bead.id)) continue;
    const item = { pr: pr.number };
    const other = openPrs.find((p) => p.beadId === bead.id);
    const reason =
      core ??
      (pr.baseRefName !== 'main' ? `PR #${pr.number} did not merge into main` : null) ??
      (['open', 'in_progress'].includes(bead.status) ? null : `status is ${bead.status}`) ??
      (other ? `PR #${other.number} is open` : null) ??
      (bead.labels?.includes('human') ? 'label human' : null);
    const doubt = reason ? null : afterMergeDoubt(bead, pr.number);
    close.push(
      reason
        ? fail(bead.id, reason, item)
        : doubt
          ? judge(bead.id, doubt, item)
          : pass(bead.id, item),
    );
  }

  // --- Worktrees -----------------------------------------------------------

  const worktreeItem = (w) => {
    const folder = basename(w.path);
    const extra = { path: w.path, branch: w.branch };
    if (!w.exists) return pass(folder, { ...extra, action: 'git worktree prune' });
    if (core) return fail(folder, core, extra);
    const isStack = folder.startsWith('stack-');
    const group = isStack ? beadsOf(folder) : w.beadId && [w.beadId];
    if (!group) return fail(folder, 'the bead of the worktree is unknown', extra);
    const notDone = unfinished(group, isStack);
    if (notDone) return fail(folder, notDone, extra);
    if (pathKey(dirname(w.path)) !== pathKey(factoryRoot)) {
      return fail(folder, 'not a direct child of the factory root', extra);
    }
    const recorded = group.some((id) => {
      const path = notes.get(id).worktreePath;
      if (!path) return false;
      const full = isAbsolute(path) ? path : join(primary, path);
      const line = (beads.get(id).notes ?? '').split('\n').findLast((l) => l.includes(path));
      return pathKey(full) === pathKey(w.path) && !/host[- ]managed/i.test(line ?? '');
    });
    if (!recorded) return fail(folder, 'no bead note records it as a factory worktree', extra);
    if (!w.dirty || !w.untracked || !w.ignored || !w.operation) {
      return fail(folder, 'git state unknown', extra);
    }
    if (w.dirty.length) return fail(folder, `${w.dirty.length} changed files`, extra);
    if (w.untracked.length) return fail(folder, `${w.untracked.length} untracked files`, extra);
    if (w.operation.length) return fail(folder, `${w.operation.join(', ')} in progress`, extra);
    if (!w.branch) return fail(folder, 'detached HEAD', extra);
    const unknown = w.ignored.filter((path) => !expectedIgnored(path));
    if (unknown.length) {
      const names = unknown.slice(0, 3).join(', ');
      const more = unknown.length > 3 ? ` and ${unknown.length - 3} more` : '';
      return fail(folder, `ignored files: ${names}${more}`, { ...extra, ignored: unknown });
    }
    const used = noSessions ?? sessionUse(group, w.path);
    if (used) return fail(folder, used, extra);
    if (!processes) return fail(folder, 'processes unknown', extra);
    const holding = holders.get(folder.toLowerCase());
    if (holding) return fail(folder, `process ${holding.join(', ')} names the folder`, extra);
    if (w.ignored.some((path) => path.startsWith('scratchpad/'))) extra.archiveScratchpad = true;
    if (anonymousCodex) {
      return judge(folder, 'a Codex process with no bead id runs: ask the human', extra);
    }
    return pass(folder, extra);
  };
  const worktrees = status.worktrees.map(worktreeItem);
  const goes = new Set(worktrees.filter((w) => w.status !== 'fail').map((w) => pathKey(w.path)));

  // --- Branches ------------------------------------------------------------

  const localBranches = status.branches.map((b) => {
    const extra = { tip: b.tip };
    if (core) return fail(b.name, core, extra);
    if (!b.beadId) return fail(b.name, 'the bead of the branch is unknown', extra);
    if (!closed(b.beadId)) {
      return fail(b.name, `bead ${shortId(b.beadId)} is ${beads.get(b.beadId).status}`, extra);
    }
    const holder = allWorktrees.find((w) => w.branch === b.name);
    if (holder && !goes.has(pathKey(holder.path))) {
      return fail(b.name, `checked out in ${basename(holder.path)}`, extra);
    }
    if (!b.tipIsMergedHead && !inMain?.has(b.name)) {
      return fail(b.name, inMain ? 'no merge proof' : 'merge proof unknown', extra);
    }
    extra.proof = b.tipIsMergedHead ? `head of merged PR #${b.mergedPr}` : 'tip is in origin/main';
    if (holder) extra.after = `remove worktree ${holder.path}`;
    return pass(b.name, extra);
  });

  const remoteBranches = (remoteRefs ?? []).map(({ name, tip }) => {
    const extra = { tip };
    if (core) return fail(name, core, extra);
    const short = name.match(/^bead\/(?:OtherTongue-)?([a-z0-9]+(?:\.\d+)*)(?:-|$)/)?.[1];
    const id = `${BEAD_PREFIX}${short}`;
    if (!beads.has(id)) return fail(name, 'the bead of the branch is unknown', extra);
    if (!closed(id)) return fail(name, `bead ${short} is ${beads.get(id).status}`, extra);
    const proof = merged.find(
      (p) => p.headRefName === name && p.headRefOid === tip && p.baseRefName === 'main',
    );
    if (!proof) return fail(name, 'the tip is not the head of a PR merged into main', extra);
    const user = openPrs.find((p) => p.base === name || p.headRefName === name);
    if (user) return fail(name, `open PR #${user.number} uses it`, extra);
    return pass(name, { ...extra, proof: `head of merged PR #${proof.number}` });
  });

  // --- Containers and images -----------------------------------------------

  const dockerWarning = failed(/^docker: /);
  const containers = status.containers.map((c) => {
    if (core) return fail(c.name, core);
    const found = containerBeads(c.name, ids);
    if (found.length !== 1) {
      return fail(c.name, found.length ? 'the name can mean two beads' : 'the name names no bead');
    }
    const [id] = found;
    if (!closed(id)) return fail(c.name, `bead ${shortId(id)} is ${beads.get(id).status}`);
    return pass(c.name, { bead: id });
  });

  const images = (tags ?? []).map((tag) => {
    const name = `${IMAGE}:${tag}`;
    if (core) return fail(name, core);
    if (dockerWarning) return fail(name, `source unknown (${dockerWarning})`);
    const group = beadsOf(tag);
    if (!group) return fail(name, 'the tag names no bead');
    const notDone = unfinished(group, tag.startsWith('stack-'));
    if (notDone) return fail(name, notDone);
    const folder = join(factoryRoot, tag);
    const present = existsSync(folder) || allWorktrees.some((w) => basename(w.path) === tag);
    if (present && !goes.has(pathKey(folder))) return fail(name, 'the worktree folder exists');
    const used = noSessions ?? sessionUse(group, folder);
    if (used) return fail(name, used);
    return pass(name, present ? { after: `remove worktree ${folder}` } : {});
  });

  return {
    generatedAt: status.generatedAt,
    since: status.since,
    factoryRoot,
    warnings,
    close,
    worktrees,
    localBranches,
    remoteBranches,
    containers,
    images,
    // Null means unknown, not "no process".
    processes: processes ? processItems : null,
    leftoverFolders: status.leftoverFolders,
    unmappedPrs: status.mergedPrs.filter((p) => !p.beadId).map((p) => p.number),
    codexProcesses: codex.map((s) => ({ pid: s.pid, bead: s.beadId })),
    openPrs,
  };
}

// ---------------------------------------------------------------------------
// Output
// ---------------------------------------------------------------------------

/** One line for a `pass` or `judgment` item. It names what an apply mode would delete. */
function itemLine(section, item) {
  const parts = [item.status.padEnd(8), item.name];
  if (section === 'close') parts.push(`PR #${item.pr}`);
  if (section === 'worktrees') parts.splice(1, 1, item.path, `[${item.branch ?? 'detached'}]`);
  if (section === 'localBranches') parts.push(item.tip, `(${item.proof})`);
  if (section === 'remoteBranches') parts.splice(1, 1, `origin ${item.name}`, item.tip);
  if (section === 'processes') {
    parts.push(
      `bead ${item.bead ? shortId(item.bead) : '?'}`,
      `start ${item.start}`,
      `cpu ${item.cpuSeconds}s`,
      item.path,
    );
    if (item.doneSessions?.length) parts.push(`done sessions: ${item.doneSessions.join(', ')}`);
  }
  if (item.action) parts.push(`(folder missing: ${item.action})`);
  if (item.archiveScratchpad) parts.push('(archive scratchpad/ first)');
  if (item.after) parts.push(`(after: ${item.after})`);
  if (item.reason) parts.push(`- ${item.reason}`);
  return `  ${parts.join('  ')}`;
}

const TITLES = {
  close: 'Close beads',
  worktrees: 'Remove worktrees',
  localBranches: 'Delete local branches',
  remoteBranches: 'Delete remote branches',
  containers: 'Remove containers',
  images: 'Remove images',
  processes: 'Stop processes (ask the human first)',
};

export function formatText(data, limit = TEXT_LIMIT) {
  const out = [
    `Cleanup plan ${data.generatedAt} (merged since ${data.since}). It changed nothing.`,
    `Factory root: ${data.factoryRoot}`,
    `Warnings: ${data.warnings.length ? '' : 'none'}`,
    ...data.warnings.map((w) => `  ${w}`),
  ];
  // All items to act on come first, so that a cut never hides one of them.
  const kept = [];
  for (const [section, title] of Object.entries(TITLES)) {
    const items = data[section];
    if (items === null) {
      out.push('', `${title}: unknown`);
      continue;
    }
    const act = items.filter((i) => i.status !== 'fail');
    out.push('', `${title} (${act.length} of ${items.length})`);
    out.push(...(act.length ? act.map((i) => itemLine(section, i)) : ['  none']));
    const reasons = new Map();
    for (const item of items.filter((i) => i.status === 'fail')) {
      reasons.set(item.reason, [...(reasons.get(item.reason) ?? []), item.name]);
    }
    if (reasons.size) {
      kept.push('', `${title}: kept`);
      for (const [reason, names] of reasons) kept.push(`  fail (${reason}): ${names.join(', ')}`);
    }
  }
  const list = (values) => (values.length ? values.join(', ') : 'none');
  out.push(
    ...kept,
    '',
    `Folders that git does not track (never removed): ${list(data.leftoverFolders.map((p) => basename(p)))}`,
    `Merged PRs with no bead: ${list(data.unmappedPrs.map((n) => `#${n}`))}`,
    `Codex processes: ${list(data.codexProcesses.map((p) => `${p.pid} (${p.bead ? shortId(p.bead) : 'no bead'})`))}`,
  );

  const text = out.join('\n');
  if (text.length <= limit) return text;
  const note = (count) => `\n(${count} more lines are cut. Run with --json to see all.)`;
  const shown = [];
  let size = note(out.length).length;
  for (const line of out) {
    if (size + line.length + 1 > limit) break;
    size += line.length + 1;
    shown.push(line);
  }
  return `${shown.join('\n')}${note(out.length - shown.length)}`;
}

const HELP = `Usage: node scripts/cleanup-plan.mjs [--since <value>] [--json] [--help]

Prints what a cleanup can close and remove, with "pass", "judgment" or "fail" and the first
reason for each item. It changes nothing. Run "git fetch --prune origin" first.

  --since <value>  Close candidates: PRs merged since this time. A number of days (3d), a
                   local date (YYYY-MM-DD) or an ISO time. Default: ${DEFAULT_SINCE_DAYS}d.
  --json           Print the same data as JSON.
  --help           Print this help.
`;

export function parseArgs(argv) {
  const options = { json: false, help: false, since: undefined };
  for (let i = 0; i < argv.length; i++) {
    const [flag, inline] = argv[i].split(/=(.*)/s);
    if (flag === '--json') options.json = true;
    else if (flag === '--help' || flag === '-h') options.help = true;
    else if (flag === '--since') {
      const value = inline ?? argv[++i];
      if (!value) throw new Error('--since needs a value');
      options.since = parseSince(value);
    } else throw new Error(`unknown option: ${argv[i]}`);
  }
  return options;
}

async function main(argv) {
  let options;
  try {
    options = parseArgs(argv);
  } catch (error) {
    process.stderr.write(`${error.message}\n\n${HELP}`);
    return 2;
  }
  if (options.help) {
    process.stdout.write(HELP);
    return 0;
  }
  const data = await plan({ since: options.since });
  process.stdout.write(`${options.json ? JSON.stringify(data, null, 2) : formatText(data)}\n`);
  return 0;
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = await main(process.argv.slice(2));
}
