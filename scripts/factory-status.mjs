// Report the state of the software factory: PRs, beads, worktrees, branches, agent sessions,
// test containers and CI on main. Run: node scripts/factory-status.mjs --help
//
// Read-only. Commands pass `assertReadOnly`; on Windows, its checked claude and codex commands
// can also invoke where.exe and cmd.exe directly to find and run their .cmd wrappers.
// The script prints only the fields that it selects. It never prints
// command lines, environment values, PR bodies, bead notes or the output of a failed command.
import { execFile } from 'node:child_process';
import { existsSync, readdirSync, realpathSync } from 'node:fs';
import { basename, dirname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

export const BEAD_PREFIX = 'OtherTongue-';
export const FACTORY_ROOT_NAME = 'OtherTongue-wt';
const DEFAULT_SINCE_DAYS = 7;
const PR_LIMIT = 1000;

/** Directory names that hold build output. Untracked and ignored files below them are not listed. */
const BUILD_OUTPUT = new Set([
  'node_modules',
  'target',
  'dist',
  'dist-e2e',
  '.svelte-kit',
  '.astro',
  '.vitest',
  'test-results',
  'playwright-report',
  '__pycache__',
]);

// `--no-optional-locks` stops `git status` from writing a refreshed index.
export const GIT = ['--no-optional-locks', '-c', 'core.fsmonitor=false'];
export const BD = ['--readonly', '--sandbox', '--dolt-auto-commit', 'off'];
/** Every bead. A script that reads the same list uses these arguments too. */
export const BD_LIST = [...BD, 'list', '--all', '--limit', '0', '--json'];
/** The merged PRs, newest first. */
export const MERGED_PRS = [
  'pr',
  'list',
  '--state',
  'merged',
  '--limit',
  String(PR_LIMIT),
  '--json',
  'number,title,headRefName,headRefOid,baseRefName,mergedAt',
];
export const POWERSHELL_PROCESSES = [
  '-NoProfile',
  '-NonInteractive',
  '-Command',
  "Get-CimInstance Win32_Process -Filter 'Name LIKE ''codex%''' -ErrorAction Stop | " +
    'Select-Object Name,ProcessId,CommandLine | ConvertTo-Json -Compress',
];
export const PS_PROCESSES = ['-eo', 'pid=,args='];

// Direct downloads include the target platform in the executable name.
export const WINDOWS_CODEX =
  /^codex(?:-app-server)?(?:-(?:aarch64|x86_64)-pc-windows-msvc)?\.exe$/i;
export const POSIX_CODEX =
  /^(?:\S*\/)?codex(?:-app-server)?(?:-(?:aarch64|x86_64)-(?:apple-darwin|unknown-linux-musl))?(?:\s|$)/;
export const NODE_CODEX = /^(?:\S*\/)?node\s+(?:\S*\/)?codex(?:\.js)?(?:\s|$)/;

/** The Codex processes in the output of `ps` (PS_PROCESSES). */
export const posixCodex = (out) =>
  out
    .split('\n')
    .map((line) => line.match(/^\s*(\d+)\s+(.*)$/))
    .filter((m) => m && (POSIX_CODEX.test(m[2]) || NODE_CODEX.test(m[2])))
    .map((m) => ({ pid: Number(m[1]), commandLine: m[2] }));

// An app-server daemon has the subcommand after the program and its options. The
// same words in the prompt of a session do not make it a daemon.
const APP_SERVER =
  /^\s*(?:"[^"]*"|[A-Za-z]:\\[^"]*?\.exe|(?:\S*[\\/])?node(?:\.exe)?\s+(?:"[^"]*"|\S+)|\S+)(?:\s+(?:-c|--config|--enable|--disable)\s+(?:"(?:\\.|[^"\\])*"|[^\s"-]\S*)|\s+-[\w-]+(?:=\S+)?)*\s+app-server(?:-broker)?(?:\s|$)/;

/**
 * True for a Codex `app-server` daemon. It is not a session (docs/factory-queue.md section 5).
 * These are the rules of `isDaemon` in scripts/queue-sources.mjs. `name` is the base name of the
 * program.
 */
export const isCodexDaemon = ({ name, commandLine }) =>
  /app-server/.test(name) || APP_SERVER.test(commandLine);

/** The only commands that the script can run. Each entry is a required start of the arguments. */
const ALLOWED = {
  git: [
    [...GIT, 'worktree', 'list'],
    [...GIT, 'status'],
    [...GIT, 'for-each-ref'],
    [...GIT, 'rev-parse', '--absolute-git-dir'],
  ],
  gh: [
    ['pr', 'list'],
    ['run', 'list'],
  ],
  bd: [[...BD, 'list']],
  claude: [['agents', '--json']],
  codex: [['--version']],
  docker: [['ps']],
  'powershell.exe': [POWERSHELL_PROCESSES],
  ps: [PS_PROCESSES],
};

export function assertReadOnly(cmd, args) {
  const ok = ALLOWED[cmd]?.some((prefix) => prefix.every((part, i) => args[i] === part));
  if (!ok) throw new Error(`factory-status: command is not on the read-only list: ${cmd}`);
}

/** Settings that turn off the automatic export, backup and push of `bd`. */
export const BD_ENV = {
  BD_EXPORT_AUTO: 'false',
  BD_BACKUP_ENABLED: 'false',
  BD_DOLT_AUTO_PUSH: 'false',
};

/** Environment for child processes. It turns off the automatic writes of `bd` and `gh`. */
const childEnv = () => ({
  ...process.env,
  ...BD_ENV,
  GIT_OPTIONAL_LOCKS: '0',
  GH_PROMPT_DISABLED: '1',
  GH_NO_UPDATE_NOTIFIER: '1',
});

/** Starts a process and waits for its end. A failed process gives an error, not a rejection. */
function start(cmd, args, options) {
  return new Promise((done) => {
    // execFile can also throw at once. The caller catches the rejection.
    const child = execFile(cmd, args, options, (error, stdout) => done({ error, stdout }));
    // Close stdin, so that no command waits for input.
    child.stdin?.end();
  });
}

/** Runs a command after `check` accepts it. A script with more commands gives its own check. */
export async function run(cmd, args, { cwd, check = assertReadOnly, timeout = 60_000 } = {}) {
  check(cmd, args);
  const options = {
    cwd,
    env: childEnv(),
    encoding: 'utf8',
    timeout,
    maxBuffer: 128 * 1024 * 1024,
    windowsHide: true,
  };
  let r = await start(cmd, args, options).catch((error) => ({ error }));
  // npm installs some tools on Windows as .cmd files, which only cmd.exe can start. The
  // arguments for these tools are constants with no spaces or shell characters.
  if (r.error?.code === 'ENOENT' && process.platform === 'win32' && /^(claude|codex)$/.test(cmd)) {
    const found = await start('where.exe', [cmd], { encoding: 'utf8', windowsHide: true });
    if (!found.error) {
      r = await start(process.env.ComSpec ?? 'cmd.exe', ['/d', '/c', cmd, ...args], options);
    }
  }
  if (!r.error) return { ok: true, stdout: r.stdout };
  return { ok: false, reason: failureReason(r.error), stdout: '' };
}

/** A short reason for a process error of execFile. It never holds output of the command. */
export function failureReason({ code, killed, signal }) {
  if (code === 'ENOENT') return 'command not found';
  if (typeof code === 'number') return `command failed (exit ${code})`;
  if (code) return `could not run (${code})`;
  // Without a code, the time limit or a signal ended the process.
  return `could not run (${killed ? 'ETIMEDOUT' : signal})`;
}

// ---------------------------------------------------------------------------
// Parsers
// ---------------------------------------------------------------------------

const SHORT_ID = '[a-z0-9]+(?:\\.\\d+)*';

/**
 * Turns a candidate short id into a full bead id, or null. With a list of known beads, the id
 * must be in it. Without a list (bd is not available), the id is unknown.
 */
function toBeadId(candidate, known) {
  if (!candidate) return null;
  const id = `${BEAD_PREFIX}${candidate}`;
  return known?.has(id) ? id : null;
}

export function beadIdFromBranch(branch, known) {
  const m = branch?.match(new RegExp(`^(?:bead|content)/(?:${BEAD_PREFIX})?(${SHORT_ID})(?:-|$)`));
  return toBeadId(m?.[1], known);
}

export function beadIdFromTitle(title, known) {
  const m = title?.match(new RegExp(`\\((?:${BEAD_PREFIX})?(${SHORT_ID})\\)\\s*$`));
  return toBeadId(m?.[1], known);
}

export function beadIdForPr(pr, known) {
  const fromBranch = beadIdFromBranch(pr.headRefName, known);
  const fromTitle = beadIdFromTitle(pr.title, known);
  // A branch such as content/i3w-45-... gives the epic. The title names its child, i3w.45.
  if (fromBranch && fromTitle?.startsWith(`${fromBranch}.`)) return fromTitle;
  return fromBranch ?? fromTitle;
}

/** The bead id in a command line of an agent process, or null. */
export function beadIdFromCommandLine(commandLine, known) {
  const patterns = [
    `build-bead\\s+(?:${BEAD_PREFIX})?(${SHORT_ID})`,
    `${FACTORY_ROOT_NAME}[\\\\/](?:stack-)?(${SHORT_ID})`,
    `${BEAD_PREFIX}(?!wt\\b)(${SHORT_ID})`,
  ];
  for (const pattern of patterns) {
    for (const m of (commandLine ?? '').matchAll(new RegExp(pattern, 'g'))) {
      const id = toBeadId(m[1], known);
      if (id) return id;
    }
  }
  return null;
}

/** Stack markers and the worktree path in bead notes. A later note wins over an earlier one. */
export function parseNotes(notes, known) {
  const text = notes ?? '';
  const last = (pattern) => {
    let found = null;
    for (const m of text.matchAll(pattern)) found = toBeadId(m[1], known) ?? found;
    return found;
  };
  const paths = [
    ...text.matchAll(
      new RegExp(
        `worktree[^\\n]*?((?:[A-Za-z]:[\\\\/]|\\.\\.[\\\\/]|/)[^\\n;,()'"\`]*?` +
          `${FACTORY_ROOT_NAME}[\\\\/][A-Za-z0-9._-]+)`,
        'gi',
      ),
    ),
  ];
  const markers = [
    ...text.matchAll(
      new RegExp(
        `\\bstacked on(?:(?:(?!\\bstacked on)[^\\n]){0,40}?\\bis cleared|\\s+(?:${BEAD_PREFIX})?(${SHORT_ID}))`,
        'gi',
      ),
    ),
  ];
  const marker = markers.filter((m) => !m[1] || toBeadId(m[1], known)).at(-1);
  const cleared = Boolean(marker && !marker[1]);
  return {
    stackedOn: cleared ? null : toBeadId(marker?.[1], known),
    stackedOnCleared: cleared,
    stackBottom: /\bstack bottom\b/i.test(text),
    stack: last(new RegExp(`\\b[Ss]tack\\s+(?:${BEAD_PREFIX})?(${SHORT_ID})`, 'g')),
    worktreePath: paths.at(-1)?.[1].replace(/\.+$/, '') ?? null,
  };
}

export function stackedOnPr(body) {
  const m = body?.trimStart().match(/^Stacked on #(\d+)/i);
  return m ? Number(m[1]) : null;
}

/** Parses `git worktree list --porcelain`. */
export function parseWorktreeList(text) {
  return text
    .split(/\r?\n\r?\n/)
    .map((block) => {
      const field = (name) => block.match(new RegExp(`^${name}(?: (.*))?$`, 'm'))?.[1] ?? null;
      return {
        path: field('worktree'),
        head: field('HEAD'),
        branch: field('branch')?.replace(/^refs\/heads\//, '') ?? null,
      };
    })
    .filter((w) => w.path);
}

const isBuildOutput = (path) =>
  path.split('/').some((part) => BUILD_OUTPUT.has(part)) ||
  /^apps\/web\/public\/packs(?:\/|$)/.test(path);

// A setting of the user must not hide untracked files.
export const STATUS = ['status', '--porcelain=v1', '-z', '--ignored', '--untracked-files=normal'];

/**
 * Parses the output of `git status` (STATUS). Build output is not in the lists. Untracked files
 * under a build folder name are in `untrackedBuild`, if there are some: git refuses to remove a
 * worktree that has them.
 */
export function parseStatus(text) {
  const result = { dirty: [], untracked: [], ignored: [] };
  const records = text.split('\0');
  for (let i = 0; i < records.length; i++) {
    if (!records[i]) continue;
    const code = records[i].slice(0, 2);
    const path = records[i].slice(3);
    // A rename or copy has the old path in the next record.
    if (/[RC]/.test(code)) i++;
    if (code === '??' || code === '!!') {
      if (!isBuildOutput(path)) result[code === '??' ? 'untracked' : 'ignored'].push(path);
      else if (code === '??') (result.untrackedBuild ??= []).push(path);
    } else {
      result.dirty.push(`${code.trim()} ${path}`);
    }
  }
  return result;
}

/** Operations use per-worktree Git metadata, even when the worktree is clean. */
export function worktreeOperations(gitDir) {
  // Reading the directory distinguishes an empty directory from an inaccessible one.
  const entries = new Set(readdirSync(gitDir));
  const markers = [
    ['rebase', ['rebase-merge', 'rebase-apply']],
    ['merge', ['MERGE_HEAD']],
    ['cherry-pick', ['CHERRY_PICK_HEAD']],
    ['revert', ['REVERT_HEAD']],
    ['sequencer', ['sequencer']],
  ];
  return markers
    .filter(([, paths]) => paths.some((path) => entries.has(path)))
    .map(([operation]) => operation);
}

/**
 * Squash-merge proof: the branch tip is the head commit of a PR merged into main.
 * `mergedPrs` is null when GitHub did not answer. The result is then unknown (null).
 */
export function mergeProof(branch, tip, mergedPrs) {
  if (!mergedPrs) return { tipIsMergedHead: null, mergedPr: null };
  const ofBranch = mergedPrs.filter((pr) => pr.headRefName === branch && pr.baseRefName === 'main');
  const exact = ofBranch.find((pr) => pr.headRefOid === tip);
  return {
    tipIsMergedHead: Boolean(exact),
    mergedPr: (exact ?? ofBranch[0])?.number ?? null,
  };
}

export const pathKey = (path) => {
  const full = resolve(path);
  return process.platform === 'win32' ? full.toLowerCase() : full;
};
export const isInside = (path, parent) => pathKey(path).startsWith(pathKey(parent) + sep);

/** Folders under the factory root that are not a git worktree and do not contain one. */
export function leftoverFolders(factoryRoot, worktreePaths) {
  if (!existsSync(factoryRoot)) return [];
  return readdirSync(factoryRoot, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => join(factoryRoot, entry.name))
    .filter((dir) => !worktreePaths.some((w) => pathKey(w) === pathKey(dir) || isInside(w, dir)));
}

/** `--since` value: "7d", a local date "YYYY-MM-DD", or an ISO time. Returns a Date. */
export function parseSince(value, now = new Date()) {
  const days = value.match(/^(\d+)d$/);
  if (days) return new Date(now.getTime() - Number(days[1]) * 86_400_000);
  if (!/^\d{4}-\d{2}-\d{2}(T[\d:.]+(Z|[+-]\d{2}:\d{2})?)?$/.test(value)) {
    throw new Error(`--since: not a date or a number of days: ${value}`);
  }
  const date = new Date(value.includes('T') ? value : `${value}T00:00:00`);
  if (Number.isNaN(date.getTime())) throw new Error(`--since: not a valid date: ${value}`);
  return date;
}

// ---------------------------------------------------------------------------
// Collection
// ---------------------------------------------------------------------------

export async function collect({
  since,
  now = new Date(),
  exec = run,
  platform = process.platform,
  repoDir = fileURLToPath(new URL('..', import.meta.url)),
  allMerged = false,
} = {}) {
  const sinceDate = since ?? new Date(now.getTime() - DEFAULT_SINCE_DAYS * 86_400_000);
  const warnings = [];
  const warn = (source, reason) => warnings.push(`${source}: ${reason}`);

  /** Runs a command and parses its output. Returns null and adds a warning on failure. */
  const read = async (source, cmd, args, parse, cwd, report = warn) => {
    const r = await exec(cmd, args, { cwd });
    if (!r.ok) {
      report(source, r.reason);
      return null;
    }
    try {
      return parse(r.stdout);
    } catch {
      // Do not print the parse error. It can quote the output.
      report(source, 'could not read the output');
      return null;
    }
  };

  const listed = await exec('git', [...GIT, 'worktree', 'list', '--porcelain'], { cwd: repoDir });
  if (!listed.ok) throw new Error(`git worktree list: ${listed.reason}`);
  const allWorktrees = parseWorktreeList(listed.stdout);
  const primary = resolve(allWorktrees[0].path);
  const factoryRoot = join(dirname(primary), FACTORY_ROOT_NAME);

  const beadList = await read('bd', 'bd', BD_LIST, JSON.parse, primary);
  const beadsById = new Map((beadList ?? []).map((b) => [b.id, b]));
  const known = beadList ? beadsById : null;

  const json = (source, cmd, args) => read(source, cmd, args, JSON.parse, primary);
  const merged = await collectMergedPrs({ json, warn });
  const openPrs = await collectOpenPrs({ json, known });
  const worktrees = await collectWorktrees({ allWorktrees, factoryRoot, read, warn, known });
  const branchData = await collectBranches({ read, primary, known, merged });
  const branches = branchData?.local ?? [];
  const recent = recentMergedPrs({ merged, sinceDate, known });
  // Without the open PRs or the branches, no merged PR is proven to be finished.
  const mergedPrs =
    allMerged || !openPrs || !branchData
      ? recent
      : recent.filter(
          needsAction({
            beadList,
            known,
            openPrs,
            worktrees,
            branches,
            branchNames: branchData.names,
          }),
        );
  const beads = collectBeads({
    mergedPrs,
    openPrs: openPrs ?? [],
    worktrees,
    branches,
    beadsById,
    known,
  });
  const sessions = await collectSessions({
    read,
    primary,
    factoryRoot,
    known,
    exec,
    warn,
    platform,
  });
  const containers = await collectContainers({ read });
  const mainCi = await collectMainCi({ json });

  return {
    generatedAt: now.toISOString(),
    since: sinceDate.toISOString(),
    factoryRoot,
    mergedPrs,
    allMerged,
    mergedPrsOmitted: recent.length - mergedPrs.length,
    openPrs: openPrs ?? [],
    beads,
    worktrees,
    leftoverFolders: leftoverFolders(
      factoryRoot,
      allWorktrees.map((w) => w.path),
    ),
    branches,
    sessions,
    containers,
    mainCi,
    warnings,
  };
}

async function collectMergedPrs({ json, warn }) {
  const merged = await json('gh merged PRs', 'gh', MERGED_PRS);
  if (merged?.length === PR_LIMIT) {
    warn('gh merged PRs', `only the newest ${PR_LIMIT} were read`);
  }
  return merged;
}

function recentMergedPrs({ merged, sinceDate, known }) {
  return (merged ?? [])
    .filter((pr) => new Date(pr.mergedAt) >= sinceDate)
    .sort((a, b) => b.mergedAt.localeCompare(a.mergedAt))
    .map((pr) => ({
      number: pr.number,
      title: pr.title,
      headRefName: pr.headRefName,
      headRefOid: pr.headRefOid,
      baseRefName: pr.baseRefName,
      mergedAt: pr.mergedAt,
      beadId: beadIdForPr(pr, known),
    }));
}

/**
 * A test for a merged PR: does something remain to do? False only if its bead is closed and
 * no branch, worktree, open PR or stacked bead still refers to it.
 */
function needsAction({ beadList, known, openPrs, worktrees, branches, branchNames }) {
  const stackParents = new Set(
    (beadList ?? [])
      .filter((b) => b.status !== 'closed')
      .map((b) => parseNotes(b.notes, known).stackedOn),
  );
  return (pr) => {
    const bead = pr.beadId ? known?.get(pr.beadId) : null;
    if (bead?.status !== 'closed') return true;
    return (
      branchNames.has(pr.headRefName) ||
      stackParents.has(pr.beadId) ||
      branches.some((b) => b.beadId === pr.beadId) ||
      worktrees.some((w) => w.beadId === pr.beadId || w.branch === pr.headRefName) ||
      openPrs.some(
        (o) => o.beadId === pr.beadId || o.base === pr.headRefName || o.stackedOnPr === pr.number,
      )
    );
  };
}

async function collectOpenPrs({ json, known }) {
  const open = await json('gh open PRs', 'gh', [
    'pr',
    'list',
    '--state',
    'open',
    '--limit',
    String(PR_LIMIT),
    '--json',
    'number,title,headRefName,baseRefName,isDraft,labels,mergeable,mergeStateStatus,body',
  ]);
  if (!open) return null;
  return open.map((pr) => ({
    number: pr.number,
    title: pr.title,
    headRefName: pr.headRefName,
    base: pr.baseRefName,
    draft: pr.isDraft,
    labels: pr.labels.map((l) => l.name),
    mergeable: pr.mergeable,
    mergeState: pr.mergeStateStatus,
    beadId: beadIdForPr(pr, known),
    stackedOnPr: stackedOnPr(pr.body),
  }));
}

/** The state of each worktree. The git commands of all worktrees run at the same time. */
async function collectWorktrees({ allWorktrees, factoryRoot, read, warn, known }) {
  const results = await Promise.all(
    allWorktrees
      .filter((w) => isInside(w.path, factoryRoot))
      .map((w) => collectWorktree({ w, read, known })),
  );
  // Add the warnings in worktree order, not in the order in which the commands ended.
  for (const { warnings } of results) {
    for (const [source, reason] of warnings) warn(source, reason);
  }
  return results.map((r) => r.worktree);
}

async function collectWorktree({ w, read, known }) {
  const path = resolve(w.path);
  const exists = existsSync(path);
  // One list for each command, so that the order does not depend on which command ends first.
  const statusWarnings = [];
  const gitDirWarnings = [];
  const inWorktree = (source, found, args, parse) =>
    exists
      ? read(
          `${source} in ${basename(path)}`,
          'git',
          [...GIT, ...args],
          parse,
          path,
          (...warning) => found.push(warning),
        )
      : null;
  const [status, gitDir] = await Promise.all([
    inWorktree('git status', statusWarnings, STATUS, parseStatus),
    inWorktree('git directory', gitDirWarnings, ['rev-parse', '--absolute-git-dir'], (out) => {
      const dir = out.trim();
      if (!dir) throw new Error('empty git directory');
      return dir;
    }),
  ]);
  const warnings = [...statusWarnings, ...gitDirWarnings];
  let operation = null;
  if (gitDir) {
    try {
      operation = worktreeOperations(gitDir);
    } catch {
      warnings.push([`git operations in ${basename(path)}`, 'could not read the git directory']);
    }
  }
  const worktree = {
    path,
    branch: w.branch,
    head: w.head,
    beadId: beadIdFromBranch(w.branch, known),
    exists,
    // null means unknown. It does not mean clean.
    dirty: status?.dirty ?? null,
    untracked: status?.untracked ?? null,
    ...(status?.untrackedBuild && { untrackedBuild: status.untrackedBuild }),
    ignored: status?.ignored ?? null,
    operation,
  };
  return { worktree, warnings };
}

/** The local bead branches, and the names of all local and origin branches. Null if unknown. */
async function collectBranches({ read, primary, known, merged }) {
  const refs = await read(
    'git branches',
    'git',
    [
      ...GIT,
      'for-each-ref',
      '--format=%(refname:short)%00%(objectname)%00%(upstream:short)%00%(upstream:track)',
      'refs/heads/',
      'refs/remotes/origin/',
    ],
    (out) => out.split(/\r?\n/).filter(Boolean),
    primary,
  );
  if (!refs) return null;
  const names = new Set(refs.map((line) => line.split('\0')[0].replace(/^origin\//, '')));
  const local = refs
    .filter((line) => line.startsWith('bead/'))
    .map((line) => {
      const [name, tip, upstream, track] = line.split('\0');
      let upstreamState = 'none';
      if (upstream) upstreamState = track ? track.replace(/^\[|\]$/g, '') : 'in sync';
      return {
        name,
        tip,
        beadId: beadIdFromBranch(name, known),
        ...mergeProof(name, tip, merged),
        upstream: upstream || null,
        upstreamState,
      };
    });
  return { local, names };
}

function collectBeads({ mergedPrs, openPrs, worktrees, branches, beadsById, known }) {
  const mapped = new Set(
    [...mergedPrs, ...openPrs, ...worktrees, ...branches].map((x) => x.beadId).filter(Boolean),
  );
  const beads = [...mapped]
    .filter((id) => beadsById.has(id))
    .sort()
    .map((id) => {
      const bead = beadsById.get(id);
      const labels = bead.labels ?? [];
      return {
        id,
        status: bead.status,
        labels,
        human: labels.includes('human'),
        ...parseNotes(bead.notes, known),
      };
    });
  return beads;
}

async function collectSessions({ read, primary, factoryRoot, known, exec, warn, platform }) {
  const sessions = [
    ...(await claudeSessions(read, [primary, factoryRoot], known)),
    ...(await codexSessions({ exec, read, warn, platform, known })),
  ];
  return sessions;
}

async function collectContainers({ read }) {
  const containers =
    (await read(
      'docker',
      'docker',
      ['ps', '--all', '--filter', 'name=ot-', '--format', '{{json .}}'],
      (out) =>
        out
          .split(/\r?\n/)
          .filter(Boolean)
          .map((line) => JSON.parse(line))
          // The Docker filter matches a part of the name. Keep only names that start with ot-.
          .filter((c) => c.Names.startsWith('ot-'))
          .map((c) => ({ name: c.Names, state: c.State, status: c.Status })),
    )) ?? [];
  return containers;
}

async function collectMainCi({ json }) {
  const mainCi = (
    (await json('gh runs on main', 'gh', [
      'run',
      'list',
      '--branch',
      'main',
      '--limit',
      '5',
      '--json',
      'workflowName,status,conclusion,headSha,createdAt',
    ])) ?? []
  ).map((r) => ({
    workflow: r.workflowName,
    status: r.status,
    conclusion: r.conclusion || null,
    headSha: r.headSha,
    createdAt: r.createdAt,
  }));
  return mainCi;
}

/** Claude Code sessions that run in this repository or its factory worktrees. */
async function claudeSessions(read, roots, known) {
  const list = (await read('claude', 'claude', ['agents', '--json'], JSON.parse)) ?? [];
  const ours = (cwd) =>
    cwd && roots.some((root) => pathKey(cwd) === pathKey(root) || isInside(cwd, root));
  return list
    .filter((s) => ours(s.cwd))
    .map((s) => {
      const name = s.name ?? null;
      const first = name?.split(/\s+/)[0];
      return {
        tool: 'claude',
        id: s.id ?? s.sessionId ?? null,
        name,
        kind: s.kind ?? null,
        state: s.state ?? s.status ?? null,
        waitingFor: s.waitingFor ?? null,
        beadId: (known && toBeadId(first, known)) || beadIdFromCommandLine(name, known),
      };
    });
}

/** Running Codex processes. Only the process id and the bead id leave this function. */
async function codexSessions({ exec, read, warn, platform, known }) {
  const processes =
    platform === 'win32'
      ? await read('codex processes', 'powershell.exe', POWERSHELL_PROCESSES, (out) => {
          const parsed = out.trim() ? JSON.parse(out) : [];
          return (Array.isArray(parsed) ? parsed : [parsed])
            .filter((p) => WINDOWS_CODEX.test(p.Name))
            .map((p) => ({ pid: p.ProcessId, commandLine: p.CommandLine }));
        })
      : await read('codex processes', 'ps', PS_PROCESSES, posixCodex);
  if (!processes?.length) {
    const installed = await exec('codex', ['--version'], {});
    if (!installed.ok) warn('codex', installed.reason);
    return [];
  }
  return processes.map((p) => ({
    tool: 'codex',
    pid: p.pid,
    beadId: beadIdFromCommandLine(p.commandLine, known),
  }));
}

// ---------------------------------------------------------------------------
// Output
// ---------------------------------------------------------------------------

export function formatText(status) {
  const short = (id) => id?.replace(BEAD_PREFIX, '') ?? '-';
  const beads = new Map(status.beads.map((b) => [b.id, b]));
  const beadCell = (id) => {
    const bead = beads.get(id);
    if (!bead) return short(id);
    return `${short(id)} (${bead.status}${bead.human ? ', human' : ''})`;
  };
  const table = (title, rows) => {
    const widths = [];
    for (const row of rows) {
      row.forEach((cell, i) => (widths[i] = Math.max(widths[i] ?? 0, String(cell).length)));
    }
    const lines = rows.map((row) =>
      `  ${row.map((cell, i) => String(cell).padEnd(widths[i])).join('  ')}`.trimEnd(),
    );
    return [`${title} (${rows.length})`, ...(lines.length ? lines : ['  none']), ''];
  };
  const count = (list, label) => (list === null ? `${label} ?` : `${label} ${list.length}`);

  return [
    `Factory status ${status.generatedAt} (merged since ${status.since})`,
    `Factory root: ${status.factoryRoot}`,
    '',
    ...table(
      status.allMerged
        ? 'Merged PRs, all'
        : `Merged PRs, ${status.mergedPrsOmitted} with no action omitted`,
      status.mergedPrs.map((p) => [`#${p.number}`, beadCell(p.beadId), p.headRefName]),
    ),
    ...table(
      'Open PRs',
      status.openPrs.map((p) => [
        `#${p.number}`,
        beadCell(p.beadId),
        p.draft ? 'draft' : 'ready',
        p.mergeable,
        p.stackedOnPr ? `on #${p.stackedOnPr}` : `base ${p.base}`,
        p.labels.join(', '),
      ]),
    ),
    ...table(
      'Worktrees',
      status.worktrees.map((w) => [
        basename(w.path),
        w.branch ?? 'detached',
        w.exists
          ? [
              count(w.dirty, 'dirty'),
              count(w.untracked, 'untracked'),
              count(w.ignored, 'ignored'),
              ...(w.operation === null ? ['operation unknown'] : w.operation),
            ].join(', ')
          : 'folder missing',
      ]),
    ),
    ...table(
      'Folders that git does not track',
      status.leftoverFolders.map((p) => [basename(p)]),
    ),
    ...table(
      'Local bead branches',
      status.branches.map((b) => [
        b.name,
        b.tipIsMergedHead === null
          ? 'merge unknown'
          : b.tipIsMergedHead
            ? `merged (#${b.mergedPr})`
            : b.mergedPr
              ? `tip differs from merged #${b.mergedPr}`
              : 'not merged',
        b.upstream ? `${b.upstream}: ${b.upstreamState}` : 'no upstream',
      ]),
    ),
    ...table(
      'Sessions',
      status.sessions.map((s) => [
        s.tool,
        s.id ?? `pid ${s.pid}`,
        short(s.beadId),
        s.state ?? 'running',
        s.waitingFor ? `waits for ${s.waitingFor}` : '',
        s.name ?? '',
      ]),
    ),
    ...table(
      'Containers',
      status.containers.map((c) => [c.name, c.state, c.status]),
    ),
    ...table(
      'CI on main',
      status.mainCi.map((r) => [r.conclusion ?? r.status, r.headSha.slice(0, 7), r.workflow]),
    ),
    ...table(
      'Warnings',
      status.warnings.map((w) => [w]),
    ),
  ].join('\n');
}

const HELP = `Usage: node scripts/factory-status.mjs [--since <value>] [--all-merged] [--text] [--help]

Reports the state of the software factory. It changes nothing.

  --since <value>  List PRs merged since this time. A number of days (3d), a local
                   date (YYYY-MM-DD) or an ISO time. Default: ${DEFAULT_SINCE_DAYS}d.
  --all-merged     List every merged PR of the period. By default, the report omits a
                   merged PR with a closed bead and nothing left to clean up.
  --text           Print short tables, not JSON.
  --help           Print this help.

JSON keys: mergedPrs, mergedPrsOmitted, openPrs, beads, worktrees, leftoverFolders, branches, sessions,
containers, mainCi, warnings. A tool that is missing or fails gives an empty list and
a warning. A value of null means unknown.
`;

export function parseArgs(argv) {
  const options = { text: false, help: false, since: undefined, allMerged: false };
  for (let i = 0; i < argv.length; i++) {
    const [flag, inline] = argv[i].split(/=(.*)/s);
    if (flag === '--text') options.text = true;
    else if (flag === '--all-merged') options.allMerged = true;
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
  const status = await collect({ since: options.since, allMerged: options.allMerged });
  process.stdout.write(
    options.text ? `${formatText(status)}\n` : `${JSON.stringify(status, null, 2)}\n`,
  );
  return 0;
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  // Set the exit code and let Node.js finish writing a large output to a pipe.
  process.exitCode = await main(process.argv.slice(2));
}
