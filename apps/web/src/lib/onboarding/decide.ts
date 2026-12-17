/**
 * Decides, once, whether the first-run tour shows (design/OtherTongue-6l7.36, "A message is
 * decided once"). Nothing here runs after the page is on screen.
 */
import type { UserDb } from '../events/db';
import { LAST_SUCCESS_KEY } from '../sync/engine';

export interface TourFacts {
  /** The event log has `onboarding.done`. */
  onboardingDone: boolean;
  /** The event log has progress on a lesson. */
  hasProgress: boolean;
  /**
   * The device has all the data of the account: the account was made on this device, or a sync
   * ran to its end. A sign-in on a new device can render home before its first pull ends.
   */
  dataReady: boolean;
  /** The page has "Update ready", "Update needed" or "could not sync" (design, rules 5 and 6). */
  busyPage: boolean;
}

/** True when the page gets the tour. */
export function tourDue(facts: TourFacts): boolean {
  return !facts.onboardingDone && !facts.hasProgress && facts.dataReady && !facts.busyPage;
}

/** True when a sync of this account ran to its end on this device. */
export async function hasSynced(db: UserDb): Promise<boolean> {
  const last = await db.kv.get(LAST_SUCCESS_KEY);
  return typeof last?.value === 'string';
}
