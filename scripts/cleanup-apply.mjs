// The apply mode of the cleanup: removes the worktrees that pass the plan of cleanup-plan.mjs, with
// no question. It removes no branch, container or image, closes no bead and stops no process. Run:
// node scripts/cleanup-apply.mjs --help
//
// Each worktree gets a new plan immediately before its removal. Every doubt keeps it.
import { constants, copyFileSync, mkdirSync, readdirSync, realpathSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';

import { expectedIgnored, plan } from './cleanup-plan.mjs';
import { BEAD_PREFIX, GIT, isInside, parseStatus, pathKey, STATUS } from './factory-status.mjs';
import { acquireLock, QueueError } from './queue-store.mjs';
import {
  factoryLog,
  INDEX_FLAGS,
  isPlainChild,
  listedWorktrees,
  lstatOrNull,
  removalExec,
  removeLinks,
  worktreeDoubt,
  WORKTREE_REMOVE,
} from './remove-folder.mjs';

export const ARCHIVE = '_scratchpad-archive';
const SCRIPT_DIR = dirname(fileURLToPath(import.meta.url));

/** These warnings are from sources that prove nothing about a worktree. */
const NOT_A_PROOF =
  /^(?:(?:docker|docker images|codex|gh runs on main|git ls-remote|ended processes): |gh merged PRs: only the newest )/;

/** The first warning that concerns the worktree of this folder, or undefined. */
export function blockingWarning(warnings, folder) {
  return warnings.find((warning) => {
    const other = warning.match(/^git (?:status|directory|operations) in ([^:]+): /)?.[1];
    return other ? other === folder : !NOT_A_PROOF.test(warning);
  });
}

// ---------------------------------------------------------------------------
// The scratchpad archive
// ---------------------------------------------------------------------------

/**
 * The files and folders below a folder, as `path → size and time`. A folder has no value. Throws
 * for a link or a special file, because a copy of it can lose or take the wrong data.
 */
export function listFiles(dir, prefix = '', found = new Map()) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const name = prefix + entry.name;
    const path = join(dir, entry.name);
    const stat = lstatOrNull(path);
    if (stat?.isDirectory() && isPlainChild(path)) {
      found.set(`${name}/`, null);
      listFiles(path, `${name}/`, found);
    } else if (stat?.isFile()) {
      found.set(name, { size: stat.size, time: stat.mtimeMs });
    } else throw new Error(`scratchpad/ holds a link or a special file: ${name}`);
  }
  return found;
}

const fileCount = (list) => [...list.values()].filter(Boolean).length;

/** The files of `scratchpad/` of a worktree, or null if there is none to archive. */
function scratchpadFiles(worktree) {
  const dir = join(worktree, 'scratchpad');
  const stat = lstatOrNull(dir);
  if (stat?.isSymbolicLink()) throw new Error('scratchpad/ is a link');
  if (!stat?.isDirectory()) return null;
  const files = listFiles(dir);
  return fileCount(files) ? files : null;
}

/** Why the archive does not hold each file of the scratchpad, or null. */
function archiveDoubt(source, archive) {
  const copy = listFiles(archive);
  const [wanted, got] = [fileCount(source), fileCount(copy)];
  if (wanted !== got) return `the archive has ${got} files and scratchpad/ has ${wanted}`;
  for (const [name, file] of source) {
    if (file && copy.get(name)?.size !== file.size) return `the archive differs: ${name}`;
  }
  return null;
}

const sameFiles = (a, b) =>
  a.size === b.size &&
  [...a].every(([name, file]) => {
    const other = b.get(name);
    return other !== undefined && (!file || (other.size === file.size && other.time === file.time));
  });

/** Copies `scratchpad/` to a new folder of the archive. It never writes over a file. */
function archiveScratchpad(worktree, factoryRoot, files, now) {
  const stamp = now.toISOString().slice(0, 19).replace('T', '-').replaceAll(':', '');
  let dir = factoryRoot;
  for (const part of [ARCHIVE, basename(worktree)]) {
    dir = join(dir, part);
    mkdirSync(dir, { recursive: true });
    // A link here can put the archive in the folder that is removed.
    if (lstatOrNull(dir).isSymbolicLink() || !isPlainChild(dir)) {
      throw new Error(`the archive folder is a link: ${dir}`);
    }
  }
  dir = join(dir, stamp);
  mkdirSync(dir);
  for (const [name, file] of files) {
    const target = join(dir, name);
    if (!file) mkdirSync(target);
    else copyFileSync(join(worktree, 'scratchpad', name), target, constants.COPYFILE_EXCL);
  }
  return dir;
}

// ---------------------------------------------------------------------------
// One remover for each worktree
// ---------------------------------------------------------------------------

/**
 * Each blocked worktree can wait 15 minutes. One removal can take 10 minutes. The runner gives
 * one run 30 minutes (CLEANUP_TIMEOUT_MS in scripts/queue-merge.mjs), so two blocked worktrees
 * use all of it.
 */
const LOCK_WAIT_MS = 15 * 60_000;
const LOCK_RETRY_MS = 2_000;
/** One try must be long enough to replace the lock of a process that is gone. */
const LOCK_TRY_MS = 500;

/**
 * Takes the lock of one worktree, so that the queue runner and /cleanup do not remove it at the
 * same time. Returns `{ release }`, the function that frees it. If it cannot take the lock in the
 * wait time, returns `{ doubt }`, the reason to keep the worktree.
 * It waits with a timer: `acquireLock` blocks the process while it waits.
 */
async function lockWorktree(factoryRoot, worktree, { waitMs, processStart }) {
  const dir = join(factoryRoot, '_queue');
  mkdirSync(dir, { recursive: true });
  const path = join(dir, `remove-${basename(worktree)}.lock`);
  const end = Date.now() + waitMs;
  for (;;) {
    try {
      return { release: acquireLock(path, { processStart, timeoutMs: LOCK_TRY_MS }) };
    } catch (error) {
      if (!(error instanceof QueueError)) throw error;
      if (Date.now() >= end) {
        // `blocker` is the file of a lock that is held or left over. Other errors have no blocker.
        const { blocker, message } = error;
        const doubt = blocker
          ? `another cleanup still works on it (${blocker}). ` +
            'If no cleanup-apply.mjs process runs, delete that file.'
          : `cleanup cannot lock this worktree (${message})`;
        return { doubt };
      }
    }
    await sleep(LOCK_RETRY_MS);
  }
}

// ---------------------------------------------------------------------------
// Apply
// ---------------------------------------------------------------------------

const isOf = (item, id) => {
  const folder = basename(item.path);
  const short = id.replace(BEAD_PREFIX, '');
  const full = BEAD_PREFIX + short;
  return (
    folder === short ||
    folder === `stack-${short}` ||
    item.bead === full ||
    Boolean(item.beads?.includes(full))
  );
};

/**
 * The output for a command of the plan that reads nothing about a worktree, or null. Each plan
 * then does not wait for Docker, the CI runs and the remote.
 */
const unused = (cmd, args) => {
  if (cmd === 'docker' || (cmd === 'git' && args.includes('ls-remote'))) return '';
  return cmd === 'gh' && args[0] === 'run' ? '[]' : null;
};

export async function apply({
  beads = [],
  exec,
  log,
  now = () => new Date(),
  platform = process.platform,
  repoDir = fileURLToPath(new URL('..', import.meta.url)),
  env = process.env,
  pid = process.pid,
  cwd = process.cwd(),
  lockWaitMs = LOCK_WAIT_MS,
  processStart,
} = {}) {
  // These send each git command to another repository.
  const redirect = ['GIT_DIR', 'GIT_WORK_TREE', 'GIT_INDEX_FILE', 'GIT_COMMON_DIR'].find(
    (name) => env[name],
  );
  if (redirect) throw new Error(`${redirect} is set: run the script outside of a git hook`);

  const listing = await removalExec(null)('git', [...GIT, 'worktree', 'list', '--porcelain'], {
    cwd: repoDir,
  });
  if (!listing.ok) throw new Error(`git worktree list: ${listing.reason}`);
  const primary = listedWorktrees(listing.stdout)[0].path;

  let factoryRoot = null;
  const call = (cmd, args, options) => {
    const stdout = unused(cmd, args);
    if (stdout !== null) return Promise.resolve({ ok: true, stdout });
    return (exec ?? removalExec(factoryRoot))(cmd, args, options);
  };
  const fresh = async () => {
    const data = await plan({ now: now(), exec: call, platform, repoDir, env, pid });
    factoryRoot = data.factoryRoot;
    return data;
  };

  const first = await fresh();
  const write = log ?? factoryLog(factoryRoot, now);
  const results = [];

  /** The proofs that the plan does not have. Returns the reason to keep, or the files to save. */
  const checks = async (data, item) => {
    const folder = basename(item.path);
    const warning = blockingWarning(data.warnings, folder);
    if (warning) return { reason: `a source gave a warning (${warning})` };
    if (item.status === 'fail') return { reason: item.reason };
    if (item.ownSession) return { reason: 'your own session is in the folder' };
    if (
      [cwd, SCRIPT_DIR].some((p) => pathKey(p) === pathKey(item.path) || isInside(p, item.path))
    ) {
      return { reason: 'this script runs in the folder' };
    }
    const listed = await call('git', [...GIT, 'worktree', 'list', '--porcelain'], {
      cwd: primary,
    });
    if (!listed.ok) return { reason: `git worktree list: ${listed.reason}` };
    const doubt = worktreeDoubt(item.path, factoryRoot, listedWorktrees(listed.stdout));
    if (doubt) return { reason: doubt };
    // The two Codex reasons come last: a human can then remove the worktree by hand, so no
    // other doubt can be left.
    const codex = (found) => {
      if (item.status !== 'pass') return { reason: item.reason };
      return item.codexNote ? { reason: 'a bead note names a Codex session' } : found;
    };
    if (!lstatOrNull(item.path)) return codex({ files: null, missing: true });
    // The plan read no git state of a folder that was missing.
    if (item.action) return { reason: 'the missing folder came back' };
    const index = await call('git', INDEX_FLAGS, { cwd: item.path });
    if (!index.ok) return { reason: `git ls-files: ${index.reason}` };
    for (const record of index.stdout.split('\0').filter(Boolean)) {
      // Another tag than H can hide a changed file from git status.
      if (!record.startsWith('H ')) return { reason: 'the index hides changes of a file' };
      // git does not remove a worktree whose tracked link was removed before.
      if (platform === 'win32' && record.startsWith('H 120000 ')) {
        return { reason: 'git tracks a link in it' };
      }
    }
    return codex({ files: scratchpadFiles(item.path) });
  };

  /** A check that cannot run is a reason to keep, not a failed removal. */
  const tryChecks = (data, item) =>
    checks(data, item).catch((error) => ({ reason: `could not check: ${error.message}` }));

  /**
   * The proofs that can change in a short time, read again directly before `git worktree remove`.
   * Returns why the worktree stays, or null.
   */
  const lastDoubt = async (item, archived) => {
    const status = await call('git', [...GIT, ...STATUS], { cwd: item.path });
    if (!status.ok) return `git status: ${status.reason}`;
    const { dirty, untracked, untrackedBuild = [], ignored } = parseStatus(status.stdout);
    if (dirty.length + untracked.length + untrackedBuild.length) return 'a file changed';
    const unknown = ignored.filter((path) => !expectedIgnored(path));
    if (unknown.length) return `ignored files: ${unknown.slice(0, 3).join(', ')}`;
    const files = scratchpadFiles(item.path);
    if (files && !(archived && sameFiles(archived, files))) {
      return 'scratchpad/ changed after the archive';
    }
    const lists = [];
    for (const [args, cwd] of [
      [['agents', '--json'], null],
      [['agents', '--json', '--all'], primary],
    ]) {
      const list = await call('claude', args, { cwd });
      if (!list.ok) return `claude: ${list.reason}`;
      lists.push(JSON.parse(list.stdout));
    }
    return item.claudeUser(...lists);
  };

  /** `progress` keeps the path of the archive, also if a later step throws. */
  const removeOne = async (seen, progress) => {
    const { path, branch, bead } = seen;
    const result = (status, reason) => ({
      path,
      branch,
      bead,
      status,
      reason,
      ...progress,
    });
    const entry = { bead, path };
    const beforeArchive = await tryChecks(first, seen);
    if (beforeArchive.reason) return result('kept', beforeArchive.reason);

    const archived = beforeArchive.files;
    if (archived) {
      write({ ...entry, action: 'archive scratchpad', result: 'copying' });
      const archive = archiveScratchpad(path, factoryRoot, archived, now());
      progress.archive = archive;
      const doubt = archiveDoubt(archived, archive);
      write({
        ...entry,
        action: 'archive scratchpad',
        archive,
        result: doubt ?? `${fileCount(archived)} files`,
      });
      if (doubt) return result('kept', doubt);
    }

    // Check each proof again, immediately before the removal.
    const data = await fresh();
    const item = data.worktrees.find((w) => pathKey(w.path) === pathKey(path));
    if (!item) return result('kept', 'the worktree is not in the new plan');
    const again = await tryChecks(data, item);
    if (again.reason) return result('kept', again.reason);
    if (item.branch !== branch || item.head !== seen.head) {
      return result('kept', 'the branch or the commit changed');
    }
    if (again.files && !(archived && sameFiles(archived, again.files))) {
      return result('kept', 'scratchpad/ changed after the archive');
    }

    const removal = { ...entry, action: 'remove worktree', proof: 'pass in two plans' };
    write({ ...removal, result: 'deleting' });
    let links = 0;
    if (platform === 'win32' && !again.missing) {
      // git follows a junction and deletes the files of its target.
      removeLinks(path, (link) => {
        write({ ...removal, path: link, result: 'removing link' });
        links++;
      });
    }
    let doubt;
    try {
      if (!again.missing) doubt = await lastDoubt(item, archived);
      else if (lstatOrNull(path)) doubt = 'the missing folder came back';
    } catch (error) {
      doubt = `could not check: ${error.message}`;
    }

    /** A log error after this point does not change the status. */
    const finish = (status, reason) => {
      try {
        write({ ...removal, result: reason ?? status });
      } catch (error) {
        const lost = `the log was not written: ${error.message}`;
        return result(status, reason ? `${reason}. ${lost}` : lost);
      }
      return result(status, reason);
    };
    if (doubt) {
      const gone = links ? '. Its links are removed already: install the packages again' : '';
      return finish('kept', `${doubt}${gone}`);
    }

    const git = await call('git', [...WORKTREE_REMOVE, path], { cwd: primary });
    const listed = await call('git', [...GIT, 'worktree', 'list', '--porcelain'], {
      cwd: primary,
    });
    const gone = !lstatOrNull(path);
    const stillListed =
      !listed.ok || listedWorktrees(listed.stdout).some((w) => pathKey(w.path) === pathKey(path));
    if (git.ok && gone && !stillListed) return finish('removed', null);
    if (gone) return finish('failed', `git worktree remove: ${git.reason}`);
    const what = stillListed ? 'git did not remove it' : 'partial removal';
    return finish(
      'failed',
      `${what} (${git.reason ?? 'the folder stays'}): a process can hold the folder, or a file ` +
        'changed after the last check. Use /cleanup',
    );
  };

  /** True if git does not list the worktree and its folder is gone. */
  const isGone = async (path) => {
    const listed = await call('git', [...GIT, 'worktree', 'list', '--porcelain'], { cwd: primary });
    return (
      listed.ok &&
      !lstatOrNull(path) &&
      !listedWorktrees(listed.stdout).some((w) => pathKey(w.path) === pathKey(path))
    );
  };

  /** `removeOne`, while no other cleanup works on the worktree. */
  const removeLocked = async (seen, progress) => {
    const { path, branch, bead } = seen;
    const lock = { waitMs: lockWaitMs, processStart };
    const { release, doubt } = await lockWorktree(factoryRoot, path, lock);
    if (!release) return { path, branch, bead, status: 'kept', reason: doubt };
    try {
      // The other cleanup can remove the worktree after the first plan.
      if (await isGone(path)) {
        return { path, branch, bead, status: 'removed', reason: 'another cleanup removed it' };
      }
      return await removeOne(seen, progress);
    } finally {
      try {
        release();
      } catch (error) {
        // The removal result is kept. A later run replaces this lock after this process ends.
        try {
          write({ bead, path, action: 'free worktree lock', result: error.message });
        } catch {
          // A log error must not change the result.
        }
      }
    }
  };

  const missing = beads.filter((id) => !first.worktrees.some((w) => isOf(w, id)));
  // Without the beads, an id of a layer or of a second worktree matches nothing.
  const noBeads = first.warnings.some((w) => w.startsWith('bd: '));
  const unmatched = noBeads ? [] : missing;
  const unknown = noBeads ? missing : [];
  const chosen = first.worktrees.filter((w) => !beads.length || beads.some((id) => isOf(w, id)));
  for (const seen of chosen) {
    const progress = {};
    try {
      results.push(await removeLocked(seen, progress));
    } catch (error) {
      const outcome = {
        path: seen.path,
        branch: seen.branch,
        bead: seen.bead,
        status: 'failed',
        reason: error.message,
        ...progress,
      };
      results.push(outcome);
      try {
        write({
          bead: seen.bead,
          path: seen.path,
          action: 'remove worktree',
          result: error.message,
        });
      } catch {
        // The result already says why. Without a log, no later removal starts.
      }
    }
  }

  return { factoryRoot, warnings: first.warnings, beads, unmatched, unknown, results };
}

// ---------------------------------------------------------------------------
// Command line
// ---------------------------------------------------------------------------

export function formatResults({ factoryRoot, warnings, unmatched, unknown, results }) {
  const lines = [
    `Cleanup apply. Factory root: ${factoryRoot}`,
    `Warnings: ${warnings.length ? '' : 'none'}`,
    ...warnings.map((w) => `  ${w}`),
  ];
  if (unmatched.length) lines.push(`No worktree of: ${unmatched.join(', ')}`);
  if (unknown.length) lines.push(`Worktrees not known (bd warning): ${unknown.join(', ')}`);
  // The kept worktrees come last, so that a long report shows each change first.
  for (const status of ['removed', 'failed', 'kept']) {
    const items = results.filter((r) => r.status === status);
    lines.push('', `${status} (${items.length})`);
    for (const item of items) {
      const archive = item.archive ? `  (archive: ${item.archive})` : '';
      const reason = item.reason ? `  - ${item.reason}` : '';
      lines.push(`  ${item.path}  [${item.branch ?? 'detached'}]${reason}${archive}`);
    }
    if (!items.length) lines.push('  none');
  }
  return lines.join('\n');
}

const HELP = `Usage: node scripts/cleanup-apply.mjs [--bead <id>]... [--json] [--help]

Removes each factory worktree that passes the cleanup plan, with no question. It archives
scratchpad/ first. It removes no branch, container or image, and it stops no process. Run
"git fetch --prune origin" first. Each action goes to <factory root>/_queue/queue.log.

  --bead <id>  Only the worktrees of this bead, or of its stack. Can be given more than one
               time. An id with no worktree is reported.
  --json       Print the results as JSON.
  --help       Print this help.

Exit: 0 done. 1 a removal failed, or the command could not run. 2 wrong option. 3 a worktree of
--bead is kept, or bd gave a warning and an id of --bead is not known.
`;

export function parseApplyArgs(argv) {
  const options = { beads: [], json: false, help: false };
  for (let i = 0; i < argv.length; i++) {
    const [flag, inline] = argv[i].split(/=(.*)/s);
    if (argv[i] === '--json') options.json = true;
    else if (argv[i] === '--help' || argv[i] === '-h') options.help = true;
    else if (flag === '--bead') {
      const value = inline ?? argv[++i];
      // An empty or wrong value must not mean "all worktrees".
      if (!/^(?:OtherTongue-)?[a-z0-9]+(?:\.\d+)*$/.test(value ?? '')) {
        throw new Error('--bead needs a bead id');
      }
      options.beads.push(value);
    } else throw new Error(`unknown option: ${argv[i]}`);
  }
  return options;
}

export const exitCode = ({ beads, unknown = [], results }) => {
  if (results.some((r) => r.status === 'failed')) return 1;
  if (unknown.length) return 3;
  return beads.length && results.some((r) => r.status === 'kept') ? 3 : 0;
};

async function main(argv) {
  let options;
  try {
    options = parseApplyArgs(argv);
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
    data = await apply({ beads: options.beads });
  } catch (error) {
    process.stderr.write(`cleanup apply failed: ${error.message}\n`);
    return 1;
  }
  process.stdout.write(`${options.json ? JSON.stringify(data, null, 2) : formatResults(data)}\n`);
  return exitCode(data);
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = await main(process.argv.slice(2));
}
