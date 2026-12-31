// The one place of the factory scripts that deletes: the checks of a worktree path, the removal
// of links, and the removal of a listed build folder (docs/factory-queue.md section 8). Every
// doubt keeps the folder. The apply mode of the cleanup script uses it, and the park step of the
// queue runner can import it.
import { lstatSync, readdirSync, readFileSync, realpathSync, rmdirSync, unlinkSync } from 'node:fs';
import { basename, dirname, isAbsolute, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { assertPlanCommand, recordedWorktree } from './cleanup-plan.mjs';
import {
  BD_LIST,
  BEAD_PREFIX,
  beadIdFromBranch,
  FACTORY_ROOT_NAME,
  GIT,
  isInside,
  parseNotes,
  parseWorktreeList,
  pathKey,
  run,
} from './factory-status.mjs';
import { appendLog } from './queue-store.mjs';

/** The build folders that can be removed, as full names from the root of a worktree. */
export const BUILD_FOLDERS = Object.freeze([
  'node_modules',
  'apps/web/node_modules',
  'apps/site/node_modules',
  'packages/api-client/node_modules',
  'packages/content-tools/node_modules',
  'packages/design-tokens/node_modules',
  'packages/lang-te/node_modules',
  'target',
  'apps/web/dist',
  'apps/web/dist-e2e',
  'apps/site/dist',
]);

/** A removal of many files takes longer than the limit of a read command. */
const REMOVE_TIMEOUT_MS = 600_000;

// This list has no `--force`, and the check compares it in full.
// git must see untracked files also if a setting of the user hides them, or it deletes them.
export const WORKTREE_REMOVE = [
  '--no-optional-locks',
  '-c',
  'core.fsmonitor=false',
  '-c',
  'status.showUntrackedFiles=normal',
  '-c',
  'core.longpaths=true',
  'worktree',
  'remove',
  '--',
];
/** The index entries: a tag, then the mode. */
export const INDEX_FLAGS = [...GIT, 'ls-files', '-z', '-v', '-s'];
const CHECK_IGNORE = [...GIT, 'check-ignore', '-q', '--'];
const TRACKED = [...GIT, 'ls-files', '-z', '--'];

const equal = (a, b) => a.length === b.length && a.every((part, i) => b[i] === part);

/**
 * The commands of a script that deletes: those of the plan, the reads of the removal proofs, and
 * `git worktree remove` for one direct child of the factory root.
 */
export function assertApplyCommand(cmd, args, factoryRoot) {
  if (cmd === 'git') {
    if (equal(args, INDEX_FLAGS)) return;
    for (const start of [CHECK_IGNORE, TRACKED]) {
      const last = args.at(-1);
      if (equal(args.slice(0, -1), start) && BUILD_FOLDERS.includes(last)) return;
    }
    const target = args.at(-1);
    if (
      equal(args.slice(0, -1), WORKTREE_REMOVE) &&
      factoryRoot &&
      isAbsolute(target) &&
      pathKey(dirname(target)) === pathKey(factoryRoot)
    ) {
      return;
    }
  }
  assertPlanCommand(cmd, args);
}

/** The default `exec` of a removal. The factory root is the sibling of the primary checkout. */
export function removalExec(factoryRoot) {
  return (cmd, args, options) =>
    run(cmd, args, {
      ...options,
      check: (c, a) => assertApplyCommand(c, a, factoryRoot),
      timeout: args.includes('remove') ? REMOVE_TIMEOUT_MS : undefined,
    });
}

/** Writes one line for each action to the local log of the factory. Throws if it cannot. */
export function factoryLog(factoryRoot, now = () => new Date()) {
  const dir = join(factoryRoot, '_queue');
  return (entry) => appendLog(dir, entry, now);
}

/** `lstat`, or null if nothing is at the path. Another error is thrown: it is not "missing". */
export function lstatOrNull(path) {
  try {
    return lstatSync(path);
  } catch (error) {
    if (error.code === 'ENOENT') return null;
    throw error;
  }
}

/** True if the folder is where its name says: no link and no mount point leads elsewhere. */
export function isPlainChild(path) {
  return (
    pathKey(realpathSync.native(path)) ===
    pathKey(join(realpathSync.native(dirname(path)), basename(path)))
  );
}

/** The top-most links in a folder. It does not follow a link. Throws if it cannot read. */
export function findLinks(dir) {
  const links = [];
  const folders = [dir];
  while (folders.length) {
    const folder = folders.pop();
    for (const entry of readdirSync(folder, { withFileTypes: true })) {
      const path = join(folder, entry.name);
      if (entry.isSymbolicLink()) links.push(path);
      else if (entry.isDirectory()) {
        if (!isPlainChild(path)) throw new Error(`a folder leads elsewhere: ${path}`);
        folders.push(path);
      }
    }
  }
  return links;
}

/** Removes a link and keeps its target. */
function removeLink(path) {
  if (!lstatSync(path).isSymbolicLink()) throw new Error(`not a link: ${path}`);
  try {
    unlinkSync(path);
  } catch {
    // A link to a folder on some Windows systems. This never removes the files of a target.
    rmdirSync(path);
  }
}

/** Removes each link in a folder, and calls `before` with each path. Throws if a link stays. */
export function removeLinks(dir, before = () => {}) {
  for (const link of findLinks(dir)) {
    before(link);
    removeLink(link);
  }
  const left = findLinks(dir);
  if (left.length) throw new Error(`a link stays: ${left[0]}`);
}

/** Removes a folder and what is in it. It removes a link, and never follows it. */
function removeTree(path) {
  const stat = lstatSync(path);
  if (stat.isSymbolicLink()) return removeLink(path);
  if (!stat.isDirectory()) return unlinkSync(path);
  if (!isPlainChild(path)) throw new Error(`a folder leads elsewhere: ${path}`);
  for (const name of readdirSync(path)) removeTree(join(path, name));
  rmdirSync(path);
}

/** The records of `git worktree list --porcelain`, with `locked`. */
export function listedWorktrees(porcelain) {
  const locked = new Set(
    porcelain
      .split(/\r?\n\r?\n/)
      .filter((block) => /^locked\b/m.test(block))
      .map((block) => parseWorktreeList(block)[0]?.path),
  );
  return parseWorktreeList(porcelain).map((w) => ({ ...w, locked: locked.has(w.path) }));
}

/**
 * Why `path` is not a factory worktree that can be touched, or null. It must be a direct child of
 * the factory root and in `git worktree list`. A folder that exists must be a real folder that git
 * links back to.
 */
export function worktreeDoubt(path, factoryRoot, listed) {
  if (basename(factoryRoot) !== FACTORY_ROOT_NAME) return 'the factory root is not known';
  if (!isAbsolute(path) || pathKey(dirname(path)) !== pathKey(factoryRoot)) {
    return 'not a direct child of the factory root';
  }
  const at = listed.findIndex((w) => pathKey(w.path) === pathKey(path));
  if (at === -1) return 'git worktree list does not list it';
  if (at === 0) return 'it is the primary checkout';
  if (listed[at].locked) return 'the worktree is locked';
  if (listed.some((w) => isInside(w.path, path))) return 'another worktree is inside it';
  const stat = lstatOrNull(path);
  if (!stat) return listed[at].branch ? null : 'the folder is missing and HEAD is detached';
  if (stat.isSymbolicLink() || !stat.isDirectory() || !isPlainChild(path)) {
    return 'the path is a link or not a folder';
  }
  const file = join(path, '.git');
  if (!lstatOrNull(file)?.isFile()) return 'it has no .git file of a linked worktree';
  const gitDir = readFileSync(file, 'utf8').match(/^gitdir: (.+?)\r?$/m)?.[1];
  const back = gitDir && join(resolve(path, gitDir), 'gitdir');
  if (!back || !lstatOrNull(back)) return 'git does not link back to it';
  const target = resolve(dirname(back), readFileSync(back, 'utf8').trim());
  return lstatOrNull(target) && realpathSync.native(target) === realpathSync.native(file)
    ? null
    : 'git does not link back to it';
}

const kept = (path, reason) => ({ path, status: 'kept', reason });

/**
 * The beads whose notes can record a worktree: the bead of its branch and of its folder name, and
 * each layer of a stack folder. The plan has its own rule for the beads that must be closed.
 */
function worktreeBeads(w, beads) {
  const folder = basename(w.path);
  const bottom = folder.match(/^stack-(.+)$/)?.[1];
  const layers = bottom
    ? [...beads.keys()].filter(
        (id) => parseNotes(beads.get(id).notes, beads).stack === `${BEAD_PREFIX}${bottom}`,
      )
    : [];
  const named = [beadIdFromBranch(w.branch, beads), `${BEAD_PREFIX}${bottom ?? folder}`];
  return [...new Set([...named, ...layers])].filter((id) => id && beads.has(id));
}

/**
 * Removes one listed build folder of a verified worktree (docs/factory-queue.md section 8). It
 * checks the proof itself. `inUse` is required: it gives the reason why a live session or a
 * process uses the worktree, or null. The worktree itself stays.
 *
 * Returns `{ path, status, reason }`. The status is `removed`, `absent`, `kept`, or `failed` if
 * the removal ended before all files were gone.
 */
export async function removeBuildFolder({
  worktree,
  folder,
  inUse,
  exec,
  log,
  platform = process.platform,
  repoDir = fileURLToPath(new URL('..', import.meta.url)),
}) {
  if (typeof inUse !== 'function') throw new TypeError('removeBuildFolder needs inUse');
  if (!BUILD_FOLDERS.includes(folder)) return kept(folder, 'not in the list of build folders');
  const read = exec ?? removalExec(null);

  const listed = await read('git', [...GIT, 'worktree', 'list', '--porcelain'], { cwd: repoDir });
  if (!listed.ok) return kept(folder, `git worktree list: ${listed.reason}`);
  const worktrees = listedWorktrees(listed.stdout);
  const primary = resolve(worktrees[0].path);
  const factoryRoot = join(dirname(primary), FACTORY_ROOT_NAME);
  const path = join(resolve(worktree), folder);
  const write = log ?? factoryLog(factoryRoot);

  try {
    const doubt = worktreeDoubt(resolve(worktree), factoryRoot, worktrees);
    if (doubt) return kept(path, doubt);
    if (!lstatOrNull(worktree)) return { path, status: 'absent', reason: null };

    const list = await read('bd', BD_LIST, { cwd: primary });
    if (!list.ok) return kept(path, `bd: ${list.reason}`);
    const beads = new Map(JSON.parse(list.stdout).map((b) => [b.id, b]));
    const tree = worktrees.find((w) => pathKey(w.path) === pathKey(worktree));
    const group = worktreeBeads(tree, beads);
    if (!recordedWorktree(tree.path, group, beads, primary)) {
      return kept(path, 'no bead note records it as a factory worktree');
    }

    // Each folder between the root of the worktree and the path.
    let step = resolve(worktree);
    const parts = folder.split('/');
    for (const [i, part] of parts.entries()) {
      step = join(step, part);
      const stat = lstatOrNull(step);
      if (!stat) return { path, status: 'absent', reason: null };
      if (i === parts.length - 1) break;
      if (stat.isSymbolicLink() || !stat.isDirectory() || !isPlainChild(step)) {
        return kept(path, `a folder above it is a link: ${step}`);
      }
    }

    const ignored = await read('git', [...CHECK_IGNORE, folder], { cwd: worktree });
    if (!ignored.ok) return kept(path, `git does not ignore it (${ignored.reason})`);
    const tracked = await read('git', [...TRACKED, folder], { cwd: worktree });
    if (!tracked.ok) return kept(path, `git ls-files: ${tracked.reason}`);
    if (tracked.stdout) return kept(path, 'git tracks files in it');

    const used = await inUse(resolve(worktree));
    if (used) return kept(path, used);

    const entry = { bead: group[0], action: 'remove build folder', proof: 'listed and ignored' };
    const before = (target) => write({ ...entry, path: target, result: 'deleting' });
    const stat = lstatSync(path);
    if (!stat.isSymbolicLink() && !stat.isDirectory()) return kept(path, 'not a folder');
    before(path);
    // A log error after this point does not change what happened to the files.
    const finish = (status, reason, text) => {
      try {
        write({ ...entry, path, result: text });
      } catch (error) {
        const lost = `the log was not written: ${error.message}`;
        return { path, status, reason: reason ? `${reason}. ${lost}` : lost };
      }
      return { path, status, reason };
    };
    try {
      if (stat.isSymbolicLink()) removeLink(path);
      else {
        if (platform === 'win32') removeLinks(path, before);
        removeTree(path);
      }
    } catch (error) {
      return finish('failed', error.message, `failed: ${error.message}`);
    }
    return finish('removed', null, 'removed');
  } catch (error) {
    return kept(path, `could not check: ${error.message}`);
  }
}
