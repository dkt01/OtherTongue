import { execFileSync } from 'node:child_process';
import { parseLock, readLock } from './lock.ts';
import type { Lock } from './lock.ts';
import { parseShippedIds, readShippedIds } from '../shipped-ids.ts';
import type { ShippedId } from '../shipped-ids.ts';

/** Errors for a lock that removes a pack, lowers a version, or changes a hash with no higher version. */
export function compareLocks(base: Lock, current: Lock): string[] {
  const errors: string[] = [];
  for (const [id, old] of Object.entries(base)) {
    const next = Object.hasOwn(current, id) ? current[id] : undefined;
    if (!next) errors.push(`${id}: pack entry was removed`);
    else if (next.version < old.version) errors.push(`${id}: version went down`);
    else if (
      (next.sha256 !== old.sha256 || next.alphaSha256 !== old.alphaSha256) &&
      next.version <= old.version
    ) {
      errors.push(`${id}: changed sha256 needs a higher version`);
    }
  }
  return errors;
}

/**
 * Errors for shipped IDs that are new since the base. A new ID must name the version that its
 * pack has now. A second `--bump` in one PR moves the pack on, and the first run's IDs would name
 * a version that never reaches the base. The rule applies only to a pack whose version is higher
 * than at the base (or that is new): while the version is unchanged, new IDs are not checked here,
 * because the build already fails for a changed pack with no bump. A version above the current
 * one is always an error.
 */
export function compareShipped(
  baseIds: ShippedId[],
  baseLock: Lock,
  current: ShippedId[],
  currentLock: Lock,
): string[] {
  const known = new Set(baseIds.map((entry) => entry.id));
  const errors: string[] = [];
  for (const { id, first_pack: first } of current) {
    if (known.has(id)) continue;
    const now = Object.hasOwn(currentLock, first.packId) ? currentLock[first.packId] : undefined;
    const before = Object.hasOwn(baseLock, first.packId) ? baseLock[first.packId] : undefined;
    const bumped = now !== undefined && now.version > (before?.version ?? 0);
    if (
      now === undefined ||
      first.version > now.version ||
      (bumped && first.version !== now.version)
    ) {
      errors.push(
        `${id}: first_pack.version ${first.version} is not the pack version ${now?.version ?? 'none'} of ${first.packId}. Take content/pack-version.json and content/shipped-ids.json from the base, then run "npm run content:pack -- --bump --register" once.`,
      );
    }
  }
  return errors;
}

/**
 * Compare the working pack version file and shipped ID file in `root` with the files at `base`.
 * `cwd` is the git repository (default: the current folder). A missing base shipped ID file is
 * empty. Throws if the base is unreadable.
 */
export function checkBase(base: string, root: string, cwd?: string): string[] {
  const show = (file: string) =>
    execFileSync('git', ['show', `${base}:content/${file}`], {
      encoding: 'utf8',
      cwd,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
  const baseLock = parseLock(JSON.parse(show('pack-version.json')));
  const lock = readLock(root);
  let baseIds: ShippedId[] = [];
  try {
    baseIds = parseShippedIds(JSON.parse(show('shipped-ids.json')));
  } catch (e) {
    // The lock was read from the same ref, so a failed `git show` means the file is missing.
    if ((e as { status?: unknown }).status === undefined) throw e;
  }
  return [
    ...compareLocks(baseLock, lock),
    ...compareShipped(baseIds, baseLock, readShippedIds(root), lock),
  ];
}
