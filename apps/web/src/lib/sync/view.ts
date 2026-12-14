/** What the masthead and Settings show now. Read it in `$derived`. */
import { getAuth } from '../auth/auth.svelte';
import { updateNeeded } from '../pwa/update-needed.svelte';
import { syncStore } from './store.svelte';
import { syncState, syncWords } from './words';

export function syncView() {
  const auth = getAuth();
  const counts = syncStore.counts;
  if (!counts || auth.status !== 'signedIn') return null;
  const state = syncState({
    updateNeeded: updateNeeded.active,
    expired: auth.expired,
    online: syncStore.online,
    syncing: syncStore.syncing,
    pending: counts.pending,
    lastSuccessAt: counts.lastSuccessAt,
  });
  return {
    state,
    ...syncWords(state, counts.pending, counts.lastSuccessAt),
    rejected: counts.rejected,
    /** A rejected change that the learner did not close yet. */
    newNotice: counts.rejected > counts.rejectedSeen,
    /** The states that need the learner. */
    warn: state === 'signIn' || state === 'update',
  };
}
