/**
 * Stores the fact that the learner saw the newest release text (docs/specs/progress.md section 2.1,
 * rule 4). Home and the row in Settings use it.
 */
import { getAuth } from '../auth/auth.svelte';
import { getEventLog } from '../events/log';
import { markReleaseSeen } from '../events/release-seen';

/** Writes nothing if another user is signed in now. A failure only warns: the popup is closed. */
export function storeSeen(userId: string, newest: string): void {
  if (getAuth().ownerId !== userId) return;
  void markReleaseSeen(getEventLog(), newest).catch((error: unknown) =>
    console.warn("what's new: cannot store the seen version", error),
  );
}
