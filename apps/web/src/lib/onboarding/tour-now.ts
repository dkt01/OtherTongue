/**
 * The facts of the first-run tour, from the page. It loads with the home data, so that it is not
 * in the first chunk (docs/specs/whats-new.md section 6, rule 1).
 */
import { getAuth } from '../auth/auth.svelte';
import { getEventLog } from '../events/log';
import type { HomeData } from '../path/load';
import { appUpdate } from '../pwa/update.svelte';
import { updateNeeded } from '../pwa/update-needed.svelte';
import { syncStore } from '../sync/store.svelte';
import { decideTour, hasSynced } from './decide';

/** The users who got the tour in this page load. A later visit to home shows none. */
const tourDecided: string[] = [];

/** True when a sync of this account ran to its end on this device. */
export async function syncedNow(): Promise<boolean> {
  try {
    return await hasSynced(await getEventLog().database());
  } catch (error) {
    console.warn('tour: cannot read the sync state', error);
    return false;
  }
}

/** True when the tour is due, once for this user in this page load. */
export function tourNow(found: HomeData, synced: boolean): Promise<boolean> {
  const auth = getAuth();
  return decideTour({
    userId: auth.user?.userId,
    hasLessons: found.course.lessons.length > 0,
    signedUpHere: auth.signedUpHere,
    synced: async () => synced,
    onboardingDone: found.onboardingDone,
    hasProgress: Object.keys(found.progress).length > 0,
    busyPage: () => updateNeeded.active || appUpdate.visible || syncStore.failed,
    shown: tourDecided,
  });
}
