/** What the place "You", the page "You" and Settings show now. Read it in `$derived`. */
import { getAuth } from '../auth/auth.svelte';
import { updateNeeded } from '../pwa/update-needed.svelte';
import { syncStore } from './store.svelte';
import { needsLearner, syncState, syncWords } from './words';

export function syncView() {
  const auth = getAuth();
  const counts = syncStore.counts;
  // An ended session shows even before the counts, or with none: the learner must sign in.
  if (auth.status !== 'signedIn' || (!counts && !auth.expired)) return null;
  const pending = counts?.pending ?? 0;
  const lastSuccessAt = counts?.lastSuccessAt ?? null;
  const rejected = counts?.rejected ?? 0;
  const state = syncState({
    updateNeeded: updateNeeded.active,
    expired: auth.expired,
    online: syncStore.online,
    syncing: syncStore.syncing,
    pending,
    lastSuccessAt,
  });
  // Not a spread: it would read `line`, which formats a date only when a screen shows it.
  return Object.assign(syncWords(state, pending, lastSuccessAt), {
    state,
    rejected,
    /** A rejected change that the learner did not close yet. */
    newNotice: rejected > (counts?.rejectedSeen ?? 0),
    /** The place "You" then shows `icon` before `short`. */
    needsLearner: needsLearner(state),
  });
}
