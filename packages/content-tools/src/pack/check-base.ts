import { execFileSync } from 'node:child_process';
import { readLock } from './lock.ts';
import type { Lock } from './lock.ts';

export function compareLocks(base: Lock, current: Lock): string[] {
  const errors: string[] = [];
  for (const [id, old] of Object.entries(base)) {
    const next = current[id];
    if (!next) errors.push(`${id}: pack entry was removed`);
    else if (next.version < old.version) errors.push(`${id}: version went down`);
    else if (next.sha256 !== old.sha256 && next.version <= old.version) {
      errors.push(`${id}: changed sha256 needs a higher version`);
    }
  }
  return errors;
}

export function checkBase(base: string, root: string): string[] {
  const text = execFileSync('git', ['show', `${base}:content/pack-version.json`], {
    encoding: 'utf8',
  });
  const old: unknown = JSON.parse(text);
  if (!old || typeof old !== 'object' || Array.isArray(old))
    throw new Error('invalid base pack-version.json');
  return compareLocks(old as Lock, readLock(root));
}
