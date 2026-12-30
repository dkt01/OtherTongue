import type { EventLog } from './log';
import { rebuildProgress, rejectedRelease } from './progress';
import { compareReleases } from './release';
import type { UserEvent } from './types';

/**
 * Stores that the user saw the release text of `version` (docs/specs/progress.md section 2.1,
 * rule 4). It writes nothing, and gives `null`, if the log has this version or a higher one, seen
 * or rejected. The read and the write are one transaction, so two tabs write one event. It
 * rejects if the version is not valid or the database fails.
 */
export function markReleaseSeen(log: EventLog, version: string): Promise<UserEvent | null> {
  const covers = (value: string | null) => value !== null && compareReleases(value, version) >= 0;
  return log.append({ type: 'release.seen', payload: { version } }, (stored, now) =>
    covers(rebuildProgress(stored).releaseSeen) || covers(rejectedRelease(stored)) ? null : now,
  );
}
