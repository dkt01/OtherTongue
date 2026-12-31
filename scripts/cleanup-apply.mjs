// The apply mode of the cleanup: removes the worktrees that pass the plan of cleanup-plan.mjs, with
// no question. It removes no branch, container or image, closes no bead and stops no process. Run:
// node scripts/cleanup-apply.mjs --help
//
// Each worktree gets a new plan immediately before its removal. Every doubt keeps it.
import { constants, copyFileSync, mkdirSync, readdirSync, realpathSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { plan } from './cleanup-plan.mjs';
import { BEAD_PREFIX, GIT, isInside, pathKey } from './factory-status.mjs';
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
  /^(?:(?:docker|docker images|codex|gh runs on main|git ls-remote): |gh merged PRs: only the newest )/;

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
// Apply
// ---------------------------------------------------------------------------

const wanted = (item, ids) => {
  if (!ids.length) return true;
  const folder = basename(item.path);
  return ids.some((id) => {
    const short = id.replace(BEAD_PREFIX, '');
    return folder === short || folder === `stack-${short}` || item.bead === BEAD_PREFIX + short;
  });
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
  const call = (cmd, args, options) =>
    (exec ?? removalExec(factoryRoot))(cmd, args, options, factoryRoot);
  const fresh = async () => {
    const data = await plan({
      now: now(),
      exec: call,
      platform,
      repoDir,
      env,
      pid,
      ignoreCodexDaemons: true,
    });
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
    if (item.status !== 'pass') return { reason: item.reason };
    if (item.codexNote) return { reason: 'a bead note names a Codex session' };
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
    if (!lstatOrNull(item.path)) return { files: null, missing: true };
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
    return { files: scratchpadFiles(item.path) };
  };

  /** A check that cannot run is a reason to keep, not a failed removal. */
  const tryChecks = (data, item) =>
    checks(data, item).catch((error) => ({ reason: `could not check: ${error.message}` }));

  const removeOne = async (seen) => {
    const { path, branch, bead } = seen;
    const result = (status, reason, extra) => ({
      path,
      branch,
      bead,
      status,
      reason,
      ...extra,
    });
    const entry = { bead, path };
    const before = await tryChecks(first, seen);
    if (before.reason) return result('kept', before.reason);

    let archive = null;
    if (before.files) {
      write({ ...entry, action: 'archive scratchpad', result: 'copying' });
      archive = archiveScratchpad(path, factoryRoot, before.files, now());
      const doubt = archiveDoubt(before.files, archive);
      const files = fileCount(before.files);
      write({
        ...entry,
        action: 'archive scratchpad',
        archive,
        result: doubt ?? `${files} files`,
      });
      if (doubt) return result('kept', doubt, { archive });
    }

    // Check each proof again, immediately before the removal.
    const data = await fresh();
    const item = data.worktrees.find((w) => pathKey(w.path) === pathKey(path));
    if (!item) return result('kept', 'the worktree is not in the new plan', { archive });
    const after = await tryChecks(data, item);
    if (after.reason) return result('kept', after.reason, { archive });
    if (item.branch !== branch || item.head !== seen.head) {
      return result('kept', 'the branch or the commit changed', { archive });
    }
    if (after.files && !(archive && sameFiles(before.files, after.files))) {
      return result('kept', 'scratchpad/ changed after the archive', { archive });
    }

    const removal = { ...entry, action: 'remove worktree', proof: 'pass in two plans' };
    write({ ...removal, result: 'deleting' });
    if (platform === 'win32' && !after.missing) {
      // git follows a junction and deletes the files of its target.
      removeLinks(path, (link) => write({ ...removal, path: link, result: 'removing link' }));
    }
    const git = await call('git', [...WORKTREE_REMOVE, path], { cwd: primary });
    const listed = await call('git', [...GIT, 'worktree', 'list', '--porcelain'], {
      cwd: primary,
    });
    const gone = !lstatOrNull(path);
    const stillListed =
      !listed.ok || listedWorktrees(listed.stdout).some((w) => pathKey(w.path) === pathKey(path));
    let outcome;
    if (git.ok && gone && !stillListed) outcome = result('removed', null, { archive });
    else {
      const holder = 'a process can hold the folder';
      const reason = !gone
        ? `${stillListed ? 'git did not remove it' : 'partial removal'} (${git.reason ?? 'the folder stays'}): ${holder}. Use /cleanup`
        : `git worktree remove: ${git.reason}`;
      outcome = result('failed', reason, { archive });
    }
    write({ ...removal, result: outcome.reason ?? 'removed' });
    return outcome;
  };

  for (const seen of first.worktrees.filter((w) => wanted(w, beads))) {
    try {
      results.push(await removeOne(seen));
    } catch (error) {
      const outcome = {
        path: seen.path,
        branch: seen.branch,
        bead: seen.bead,
        status: 'failed',
        reason: error.message,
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

  return { factoryRoot, warnings: first.warnings, beads, results };
}

// ---------------------------------------------------------------------------
// Command line
// ---------------------------------------------------------------------------

export function formatResults({ factoryRoot, warnings, results }) {
  const lines = [
    `Cleanup apply. Factory root: ${factoryRoot}`,
    `Warnings: ${warnings.length ? '' : 'none'}`,
    ...warnings.map((w) => `  ${w}`),
  ];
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

  --bead <id>  Only the worktree of this bead. Can be given more than one time.
  --json       Print the results as JSON.
  --help       Print this help.

Exit: 0 done. 1 a removal failed. 2 wrong option. 3 a worktree of --bead is kept.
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

export const exitCode = ({ beads, results }) => {
  if (results.some((r) => r.status === 'failed')) return 1;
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
