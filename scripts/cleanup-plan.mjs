// The read-only plan of a cleanup: what can be closed and removed, and why each other item
// stays. The proofs are those of .claude/skills/cleanup/SKILL.md. Run:
// node scripts/cleanup-plan.mjs --help
//
// It changes nothing. Every command passes `assertPlanCommand`. It never prints a command line:
// for a process, it prints only the program name and the paths under the factory root.
import { existsSync, realpathSync } from 'node:fs';
import { basename, dirname, isAbsolute, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  assertReadOnly,
  BD_LIST,
  BEAD_PREFIX,
  beadIdFromBranch,
  collect,
  FACTORY_ROOT_NAME,
  GIT,
  isCodexDaemon,
  MERGED_PRS,
  mergeProof,
  parseNotes,
  parseSince,
  parseWorktreeList,
  run,
} from './factory-status.mjs';

/** The text output must fit in one tool result. */
export const TEXT_LIMIT = 20_000;
const DEFAULT_SINCE_DAYS = 7;
const IMAGE = 'ot-compose-caddy-test';

export const WINDOWS_PROCESSES = [
  '-NoProfile',
  '-NonInteractive',
  '-Command',
  'Get-CimInstance Win32_Process -ErrorAction Stop | Select-Object Name,ProcessId,ParentProcessId,' +
    "@{n='Start';e={if ($_.CreationDate) { $_.CreationDate.ToUniversalTime().ToString('o') }}}," +
    "@{n='CpuSeconds';e={[int](($_.KernelModeTime + $_.UserModeTime) / 1e7)}},CommandLine | " +
    'ConvertTo-Json -Compress',
];
/**
 * The ids of the processes that have ended. Windows can keep the entry of an ended process in
 * both process lists until a restart. A state that cannot be read is not "true" here, so such a
 * process counts as running.
 */
export const WINDOWS_EXITED = [
  '-NoProfile',
  '-NonInteractive',
  '-Command',
  'ConvertTo-Json -Compress -InputObject @(Get-Process -ErrorAction Stop | ' +
    'Where-Object { $_.HasExited } | ForEach-Object { $_.Id })',
];
export const POSIX_PROCESSES = ['-eo', 'pid=,ppid=,lstart=,time=,args='];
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
  'powershell.exe': [WINDOWS_PROCESSES, WINDOWS_EXITED],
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
export const expectedIgnored = (path) => path.startsWith('scratchpad/') || GENERATED.test(path);

// ---------------------------------------------------------------------------
// Processes
// ---------------------------------------------------------------------------

export function parseWindowsProcesses(out) {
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

/** Throws for output that is not a list of ids, so that no process then counts as ended. */
function parseExited(out) {
  const ids = JSON.parse(out);
  if (!Array.isArray(ids) || !ids.every(Number.isInteger)) throw new Error('not a list of ids');
  return new Set(ids);
}

/** The `time` column of ps, as seconds: [days-]hours:minutes:seconds or minutes:seconds. */
function cpuSeconds(time) {
  const [days, clock] = time.includes('-') ? time.split('-') : [0, time];
  const seconds = clock.split(':').reduce((sum, part) => sum * 60 + Number(part), 0);
  return Math.floor(Number(days) * 86_400 + seconds);
}

/** Throws for a line that it cannot read, so that the process list is then unknown. */
export function parsePosixProcesses(out) {
  const line = /^\s*(\d+)\s+(\d+)\s+(\S+\s+\S+\s+\d+\s+[\d:]+\s+\d+)\s+([\d:.-]+)(?:\s+(.*))?$/;
  return out
    .split(/\r?\n/)
    .filter((text) => text.trim())
    .map((text) => {
      const match = text.match(line);
      if (!match) throw new Error('unknown ps line');
      const [, pid, ppid, start, time, args = ''] = match;
      return {
        pid: Number(pid),
        ppid: Number(ppid),
        name: basename(args.split(' ')[0]),
        start: new Date(start).toISOString(),
        cpuSeconds: cpuSeconds(time),
        commandLine: args,
      };
    });
}

// The holds are simple and careful on purpose, not a command line parser. A name after the
// factory root holds that folder, whatever follows it. What cannot be read holds every worktree.

/** Between the factory root name and its separator: quotes and, on Windows, dots can stand here. */
const ROOT_GAP = `[."']*[\\\\/]+["'\\\\/]*`;

/** The folders that the text after a factory root names, with "." and ".." resolved. */
function readFolders(tail) {
  // The root folder itself: nothing follows the separator.
  if (!tail || /^\s/.test(tail)) return { folders: [], unreadable: false };
  const folders = [];
  let unreadable = false;
  let depth = 0;
  for (const part of tail.split(/[<>|;&\r\n]/)[0].split(/[\\/]+/)) {
    const segment = part.replace(/^["']+/, '');
    // A variable, a pattern or a short name, at any depth: the path can mean another folder.
    // Only up to the first space, so that the arguments after a path are not read as a name.
    if (/[$%*?[{~`]/.test(segment.match(/^\S*/)[0])) unreadable = true;
    if (!segment || /^\.(?![\w.-])/.test(segment)) continue;
    if (/^\.\.(?![\w-])/.test(segment)) {
      if (depth) depth--;
      else unreadable = true;
      continue;
    }
    if (depth++) continue;
    const folder = segment.match(/^[\w.-]*/)[0].replace(/\.+$/, '');
    if (folder) folders.push(folder);
    else unreadable = true;
  }
  return { folders, unreadable: unreadable || !folders.length };
}

/**
 * Each mention of the factory root in a command line, with the folders that it names. The path
 * holds only path characters, so it can hold no option value.
 */
export function factoryMentions(commandLine, platform = process.platform) {
  // A separator can be doubled or escaped. Windows ignores case.
  const root = new RegExp(`${FACTORY_ROOT_NAME}${ROOT_GAP}`, platform === 'win32' ? 'gi' : 'g');
  return [...commandLine.matchAll(root)].map((m) => {
    const { folders, unreadable } = readFolders(commandLine.slice(m.index + m[0].length));
    const path = commandLine.slice(m.index).match(/^[A-Za-z0-9._@\\/-]*/)[0];
    return {
      folders: platform === 'win32' ? folders.map((f) => f.toLowerCase()) : folders,
      unreadable,
      path: folders.length ? path : null,
    };
  });
}

/** This process and its parents. They are never rogue. */
function ancestors(processes, pid) {
  const byPid = new Map(processes.map((p) => [p.pid, p]));
  const own = new Set([pid]);
  for (let p = byPid.get(pid); p && !own.has(p.ppid); p = byPid.get(p.ppid)) own.add(p.ppid);
  return own;
}

// ---------------------------------------------------------------------------
// Worktree proofs that the removal helper uses too
// ---------------------------------------------------------------------------

/** True if a note of one of the beads records the path as a factory worktree. */
export function recordedWorktree(path, group, beads, primary) {
  return group.some((id) => {
    const noted = parseNotes(beads.get(id).notes, beads).worktreePath;
    if (!noted) return false;
    const full = isAbsolute(noted) ? noted : join(primary, noted);
    const line = (beads.get(id).notes ?? '').split('\n').findLast((l) => l.includes(noted));
    return pathKey(full) === pathKey(path) && !/host[- ]managed/i.test(line ?? '');
  });
}

// ---------------------------------------------------------------------------
// The plan
// ---------------------------------------------------------------------------

const pass = (name, extra) => ({ name, status: 'pass', reason: null, ...extra });
const fail = (name, reason, extra) => ({ name, status: 'fail', reason, ...extra });
const judge = (name, reason, extra) => ({ name, status: 'judgment', reason, ...extra });

const ANONYMOUS_CODEX = 'a Codex process with no bead id runs: ask the human';

/**
 * The sources that all proofs need (cleanup skill, step 1). The limit of the merged PRs is not
 * a failed source: an item whose PR was not read has no proof.
 */
const CORE = /^(bd|gh merged PRs|gh open PRs|git branches): (?!only the newest )/;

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
  // The same commands as factory-status, so the cache answers.
  const beadList = await read('bd', 'bd', BD_LIST, JSON.parse);
  const merged = await read('gh merged PRs', 'gh', MERGED_PRS, JSON.parse);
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
  const tags = await read('docker images', 'docker', IMAGE_LIST, lines);
  const processes =
    platform === 'win32'
      ? await read('processes', 'powershell.exe', WINDOWS_PROCESSES, parseWindowsProcesses)
      : await read('processes', 'ps', POSIX_PROCESSES, parsePosixProcesses);

  const codexProcesses = status.sessions.filter((s) => s.tool === 'codex');
  // One call, and only if a process names the factory root or a Codex process runs.
  // No answer: each process runs.
  const mentionsRoot = (p) => factoryMentions(p.commandLine, platform).length > 0;
  const exited =
    (platform === 'win32' && (processes?.some(mentionsRoot) || codexProcesses.length)
      ? await read('ended processes', 'powershell.exe', WINDOWS_EXITED, parseExited)
      : null) ?? new Set();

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

  const sameName = (a, b) => (platform === 'win32' ? a.toLowerCase() === b.toLowerCase() : a === b);

  /**
   * The beads of a worktree folder or image tag, or null if they are not all known. A stack
   * worktree also has the bead of its checked-out branch, whatever the notes of that bead say.
   * Without that branch they are unknown. Only the image of a removed stack worktree then uses
   * the notes alone.
   */
  const beadsOf = (folder, { image = false } = {}) => {
    const bottom = folder.match(/^stack-(.+)$/)?.[1];
    const id = `${BEAD_PREFIX}${bottom ?? folder}`;
    if (!beads.has(id)) return null;
    if (!bottom) return [id];
    // A child that was cleared from a stack keeps its "stack <bottom>" note. It is not a layer.
    const layers = ids.filter((b) => notes.get(b).stack === id && !notes.get(b).stackedOnCleared);
    const tree = allWorktrees.find((w) => sameName(basename(w.path), folder));
    const removed = !tree && !existsSync(join(factoryRoot, folder));
    let current = image && removed ? id : null;
    if (tree?.branch) current = beadIdFromBranch(tree.branch, beads);
    return current ? [...new Set([id, ...layers, current])] : null;
  };

  /** Why `beadsOf` gave null. */
  const noGroup = (folder, otherwise) => {
    const bottom = folder.match(/^stack-(.+)$/)?.[1];
    return bottom && beads.has(`${BEAD_PREFIX}${bottom}`)
      ? 'the branch of the stack worktree is unknown'
      : otherwise;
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
  /**
   * The sessions that are live for the removal of a worktree, from the outputs of
   * `claude agents --json` and `claude agents --json --all`. A session with a process is live,
   * also in state done. The `--all` list also has ended sessions, so only a process counts there.
   */
  const removalSessions = (list, all) => [
    ...list.filter((s) => !own(s) && (s.state !== 'done' || s.pid)),
    ...all.filter((s) => !own(s) && s.pid),
  ];
  // An app-server daemon is not a session (docs/factory-queue.md section 5).
  const daemons = new Set((processes ?? []).filter(isCodexDaemon).map((p) => p.pid));
  const codexSessions = codexProcesses.filter((s) => !daemons.has(s.pid) && !exited.has(s.pid));
  const anonymousCodex = codexSessions.some((s) => !s.beadId);

  const belongs = (session, id) =>
    namesBead(session.name, id) ||
    // A note often has only the first 8 characters of a session id.
    [session.id, session.sessionId, session.sessionId?.slice(0, 8)].some(
      (x) => x && beads.get(id).notes?.includes(x),
    );

  /** Why a live session can use the folder or the beads, or null. */
  const sessionUse = (group, folder, agentList = liveAgents) => {
    for (const s of agentList) {
      if ((s.cwd && isWithin(s.cwd, folder)) || group.some((id) => belongs(s, id))) {
        return `live claude session ${s.id ?? s.sessionId}`;
      }
    }
    const session = codexSessions.find((s) => group.includes(s.beadId));
    return session ? `live codex process ${session.pid}` : null;
  };

  // --- Processes -----------------------------------------------------------

  const processItems = [];
  /** The processes that name the factory root. */
  const users = [];
  if (processes) {
    const mine = ancestors(processes, pid);
    const rogue = [];
    const seen = new Set();
    for (const p of processes) {
      const mentions = factoryMentions(p.commandLine, platform);
      if (!mentions.length) continue;
      seen.add(p.pid);
      if (mine.has(p.pid)) continue;
      // One path for each folder. Each folder is held, and each must pass.
      const folders = new Map();
      for (const mention of mentions) {
        for (const folder of mention.folders) {
          if (!folders.has(folder)) folders.set(folder, mention.path);
        }
      }
      const unreadable = mentions.some((m) => m.unreadable);
      users.push({
        pid: p.pid,
        ended: exited.has(p.pid),
        folders: new Set([...folders.keys()].map((f) => f.toLowerCase())),
        unreadable,
      });
      const groups = [];
      let blocked = null;
      if (unreadable) blocked = 'a path under the factory root cannot be read';
      else if (!folders.size) blocked = 'it names no folder under the factory root';
      for (const folder of folders.keys()) {
        const group = beadsOf(folder);
        if (group) {
          groups.push(...group);
          blocked ??=
            unfinished(group, folder.startsWith('stack-')) ??
            sessionUse(group, join(factoryRoot, folder));
        } else blocked ??= noGroup(folder, 'the folder identifies no bead');
      }
      const item = {
        pid: p.pid,
        start: p.start,
        cpuSeconds: p.cpuSeconds,
        bead: groups[0] ?? null,
        path: [...new Set(folders.values())].join(', ') || FACTORY_ROOT_NAME,
      };
      const name = `${p.pid} ${p.name}`;
      const reason = core ?? noSessions ?? blocked;
      if (reason) processItems.push(fail(name, reason, item));
      else {
        item.doneSessions = (allAgents ?? [])
          .filter((s) => s.state === 'done' && !own(s) && groups.some((id) => belongs(s, id)))
          .map((s) => s.id ?? s.sessionId);
        const rated = anonymousCodex ? judge(name, ANONYMOUS_CODEX, item) : pass(name, item);
        rogue.push({ ...rated, process: p });
      }
    }
    // A child of a rogue process can name no folder. It has the bead of its parent.
    // An ended process is still in `rogue` here, so that its live children are found.
    for (let i = 0; i < rogue.length; i++) {
      const parent = rogue[i];
      for (const p of processes) {
        if (p.ppid !== parent.process.pid || seen.has(p.pid) || mine.has(p.pid)) continue;
        // A process that started before its parent is not a child: the PID was used again.
        if (!p.start || !parent.process.start || p.start < parent.process.start) continue;
        seen.add(p.pid);
        rogue.push({
          name: `${p.pid} ${p.name}`,
          status: parent.status,
          reason: parent.reason,
          pid: p.pid,
          start: p.start,
          cpuSeconds: p.cpuSeconds,
          bead: parent.bead,
          path: `child of ${parent.pid}`,
          doneSessions: parent.doneSessions,
          process: p,
        });
      }
    }
    for (const item of rogue) {
      delete item.process;
      processItems.push(item);
    }
  }
  // Nothing can stop an ended process, so it is not an item to act on.
  const running = processItems.filter((item) => !exited.has(item.pid));
  const ended = processItems
    .filter((item) => exited.has(item.pid))
    .map(({ name, pid: id, bead, path }) => ({ name, pid: id, bead, path }));

  // --- Beads to close ------------------------------------------------------

  const close = [];
  for (const pr of status.mergedPrs) {
    const bead = pr.beadId && beads.get(pr.beadId);
    if (!bead || bead.status === 'closed') continue;
    if (close.some((c) => c.name === bead.id)) continue;
    const item = { pr: pr.number, bead: bead.id };
    const other = openPrs.find((p) => p.beadId === bead.id);
    const reason =
      core ??
      noSessions ??
      (pr.baseRefName !== 'main' ? `PR #${pr.number} did not merge into main` : null) ??
      (['open', 'in_progress'].includes(bead.status) ? null : `status is ${bead.status}`) ??
      (other ? `PR #${other.number} is open` : null) ??
      (bead.labels?.includes('human') ? 'label human' : null);
    let doubt = null;
    if (!reason) {
      if (/still open/i.test(bead.notes ?? '')) doubt = 'a note says "Still open"';
      else if (notes.get(bead.id).stackedOn) doubt = 'a stack marker in the notes is not cleared';
      else doubt = afterMergeDoubt(bead, pr.number);
    }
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
    const isStack = folder.startsWith('stack-');
    // A folder that has the name of a bead must have that bead closed too.
    const named = `${BEAD_PREFIX}${folder}`;
    const group = isStack
      ? beadsOf(folder)
      : w.beadId && [...new Set([w.beadId, ...(beads.has(named) ? [named] : [])])];
    const extra = { path: w.path, branch: w.branch, head: w.head, bead: group?.[0] ?? null };
    // For --bead of the apply mode: each bead of a stack.
    if (group) extra.beads = group;
    if (core) return fail(folder, core, extra);
    // Without a branch, the current layer of a stack is unknown.
    if (isStack && !w.branch) return fail(folder, 'detached HEAD', extra);
    if (!group) return fail(folder, 'the bead of the worktree is unknown', extra);
    const notDone = unfinished(group, isStack);
    if (notDone) return fail(folder, notDone, extra);
    if (pathKey(dirname(w.path)) !== pathKey(factoryRoot)) {
      return fail(folder, 'not a direct child of the factory root', extra);
    }
    if (!w.exists) return pass(folder, { ...extra, action: 'git worktree remove' });
    if (!recordedWorktree(w.path, group, beads, primary)) {
      return fail(folder, 'no bead note records it as a factory worktree', extra);
    }
    if (!w.dirty || !w.untracked || !w.ignored || !w.operation) {
      return fail(folder, 'git state unknown', extra);
    }
    if (w.dirty.length) return fail(folder, `${w.dirty.length} changed files`, extra);
    const untracked = w.untracked.length + (w.untrackedBuild?.length ?? 0);
    if (untracked) return fail(folder, `${untracked} untracked files`, extra);
    if (w.operation.length) return fail(folder, `${w.operation.join(', ')} in progress`, extra);
    if (!w.branch) return fail(folder, 'detached HEAD', extra);
    // The tip must be in a merged PR or in origin/main: no commit is only on this machine.
    if (!mergeProof(w.branch, w.head, merged).tipIsMergedHead && !inMain?.has(w.branch)) {
      return fail(folder, inMain ? 'no merge proof for the tip' : 'merge proof unknown', extra);
    }
    const unknown = w.ignored.filter((path) => !expectedIgnored(path));
    if (unknown.length) {
      const names = unknown.slice(0, 3).join(', ');
      const more = unknown.length > 3 ? ` and ${unknown.length - 3} more` : '';
      return fail(folder, `ignored files: ${names}${more}`, { ...extra, ignored: unknown });
    }
    const used =
      noSessions ?? sessionUse(group, w.path, removalSessions(agents ?? [], allAgents ?? []));
    if (used) return fail(folder, used, extra);
    if (!processes) return fail(folder, 'processes unknown', extra);
    // A running process is the reason before an ended one: a human can stop it.
    const holding = users.filter((u) => u.folders.has(folder.toLowerCase()));
    const liveHolders = holding.filter((u) => !u.ended);
    const pids = (list) => list.map((u) => u.pid).join(', ');
    if (liveHolders.length)
      return fail(folder, `process ${pids(liveHolders)} names the folder`, extra);
    if (holding.length) {
      const reason = `ended process ${pids(holding)} still names the folder: a restart clears it`;
      return fail(folder, reason, extra);
    }
    const unreadable =
      users.find((u) => u.unreadable && !u.ended) ?? users.find((u) => u.unreadable);
    if (unreadable) {
      const kind = unreadable.ended ? 'ended process' : 'process';
      return fail(folder, `${kind} ${unreadable.pid} has a path that cannot be read`, extra);
    }
    if (w.ignored.some((path) => path.startsWith('scratchpad/'))) extra.archiveScratchpad = true;
    // For the apply mode: it cannot ask, so it keeps these two.
    const namesCodexSession = (line) =>
      /\bcodex\b/i.test(line) && /\b(session|dispatched|worktree)\b/i.test(line);
    if (group.some((id) => (beads.get(id).notes ?? '').split('\n').some(namesCodexSession))) {
      extra.codexNote = true;
    }
    // For the apply mode: the same rule for session lists that it reads later. JSON drops it.
    extra.claudeUser = (list, all) => sessionUse(group, w.path, removalSessions(list, all));
    if ((agents ?? []).some((s) => own(s) && s.cwd && isWithin(s.cwd, w.path))) {
      extra.ownSession = true;
    }
    if (anonymousCodex) return judge(folder, ANONYMOUS_CODEX, extra);
    return pass(folder, extra);
  };
  const worktrees = status.worktrees.map(worktreeItem);
  const goes = new Set(worktrees.filter((w) => w.status !== 'fail').map((w) => pathKey(w.path)));

  // --- Branches ------------------------------------------------------------

  const localBranches = status.branches.map((b) => {
    const extra = { tip: b.tip, bead: b.beadId };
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

  // Null means that the source did not answer. It does not mean "none".
  const remoteBranches =
    remoteRefs &&
    remoteRefs.map(({ name, tip }) => {
      const id = beadIdFromBranch(name, beads);
      const extra = { tip, bead: id };
      if (core) return fail(name, core, extra);
      if (!id) return fail(name, 'the bead of the branch is unknown', extra);
      if (!closed(id)) {
        return fail(name, `bead ${shortId(id)} is ${beads.get(id).status}`, extra);
      }
      const proof = mergeProof(name, tip, merged);
      if (!proof.tipIsMergedHead) {
        return fail(name, 'the tip is not the head of a PR merged into main', extra);
      }
      const user = openPrs.find((p) => p.base === name || p.headRefName === name);
      if (user) return fail(name, `open PR #${user.number} uses it`, extra);
      return pass(name, { ...extra, proof: `head of merged PR #${proof.mergedPr}` });
    });

  // --- Containers and images -----------------------------------------------

  const containerItem = (c) => {
    const found = containerBeads(c.name, ids);
    const [id] = found;
    const extra = { bead: found.length === 1 ? id : null };
    if (core) return fail(c.name, core, extra);
    if (found.length !== 1) {
      const reason = found.length ? 'the name can mean two beads' : 'the name names no bead';
      return fail(c.name, reason, extra);
    }
    if (!closed(id)) return fail(c.name, `bead ${shortId(id)} is ${beads.get(id).status}`, extra);
    return pass(c.name, extra);
  };
  const containers = failed(/^docker: /) ? null : status.containers.map(containerItem);

  const imageItem = (tag) => {
    const name = `${IMAGE}:${tag}`;
    const group = beadsOf(tag, { image: true });
    const extra = { bead: group?.[0] ?? null };
    if (core) return fail(name, core, extra);
    if (!group) return fail(name, noGroup(tag, 'the tag names no bead'), extra);
    const notDone = unfinished(group, tag.startsWith('stack-'));
    if (notDone) return fail(name, notDone, extra);
    const folder = join(factoryRoot, tag);
    const present = existsSync(folder) || allWorktrees.some((w) => basename(w.path) === tag);
    if (present && !goes.has(pathKey(folder))) {
      return fail(name, 'the worktree folder exists', extra);
    }
    const used = noSessions ?? sessionUse(group, folder);
    if (used) return fail(name, used, extra);
    return pass(name, { ...extra, ...(present && { after: `remove worktree ${folder}` }) });
  };
  const images = tags && tags.map(imageItem);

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
    processes: processes ? running : null,
    endedProcesses: processes ? ended : null,
    leftoverFolders: status.leftoverFolders,
    unmappedPrs: status.mergedPrs.filter((p) => !p.beadId).map((p) => p.number),
    codexProcesses: codexProcesses.map((s) => ({
      pid: s.pid,
      bead: s.beadId,
      daemon: daemons.has(s.pid),
      ended: exited.has(s.pid),
    })),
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
  // The kept items come last, so that a cut removes their lines first.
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
  if (data.endedProcesses?.length) {
    out.push('', 'Ended processes (nothing to stop, do not ask)');
    for (const p of data.endedProcesses) {
      const bead = p.bead ? shortId(p.bead) : '?';
      out.push(
        `  ${p.name}  bead ${bead}  ${p.path}  - ended, Windows still lists it; a restart clears it`,
      );
    }
  }
  const list = (values) => (values.length ? values.join(', ') : 'none');
  out.push(
    '',
    `Folders that git does not track (never removed): ${list(data.leftoverFolders.map((p) => basename(p)))}`,
    `Merged PRs with no bead: ${list(data.unmappedPrs.map((n) => `#${n}`))}`,
    `Codex processes: ${list(data.codexProcesses.map((p) => `${p.pid} (${p.bead ? shortId(p.bead) : 'no bead'}${p.daemon ? ', daemon' : ''}${p.ended ? ', ended' : ''})`))}`,
    ...kept,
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
  let data;
  try {
    data = await plan({ since: options.since });
  } catch (error) {
    process.stderr.write(`cleanup plan failed: ${error.message}\n`);
    return 1;
  }
  process.stdout.write(`${options.json ? JSON.stringify(data, null, 2) : formatText(data)}\n`);
  return 0;
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = await main(process.argv.slice(2));
}
