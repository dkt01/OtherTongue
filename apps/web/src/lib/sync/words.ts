/** The sync states and their words (design/OtherTongue-uei.42, "Sync state"). */

export type SyncState = 'update' | 'signIn' | 'offline' | 'syncing' | 'waiting' | 'synced';

/** The order of the design: the first state that applies shows. */
export function syncState(s: {
  updateNeeded: boolean;
  expired: boolean;
  online: boolean;
  syncing: boolean;
  pending: number;
  lastSuccessAt: string | null;
}): SyncState {
  if (s.updateNeeded) return 'update';
  if (s.expired) return 'signIn';
  if (!s.online) return 'offline';
  if (s.syncing) return 'syncing';
  return s.pending > 0 || s.lastSuccessAt === null ? 'waiting' : 'synced';
}

/**
 * True for the 2 states in which the sync waits for the learner: to update the app, or to sign in
 * again. Only these 2 states show their icon in the place "You" (design standard, "Place bar and
 * rail", rule 2).
 */
export const needsLearner = (state: SyncState) => state === 'update' || state === 'signIn';

export const changes = (n: number) => `${n} ${n === 1 ? 'change' : 'changes'}`;

/** `2:05 PM`, with the date too if it is not today. */
export function syncTime(iso: string, now = new Date()): string {
  const at = new Date(iso);
  const today = at.toDateString() === now.toDateString();
  return new Intl.DateTimeFormat('en-US', {
    ...(today ? {} : { month: 'short', day: 'numeric' }),
    hour: 'numeric',
    minute: '2-digit',
  }).format(at);
}

export interface SyncWords {
  /** The word under the place "You". */
  short: string;
  /** The first line in Settings. */
  line: string;
  detail: string;
  icon: 'check' | 'sync' | 'offline' | 'clock' | 'alert' | 'update';
}

export function syncWords(
  state: SyncState,
  pending: number,
  lastSuccessAt: string | null,
  now = new Date(),
): SyncWords {
  const count = changes(pending);
  const one = pending === 1;
  switch (state) {
    case 'update':
      return {
        short: 'Update needed',
        line: 'Update needed',
        detail: `This version of the app is too old to sync.${pending ? ` ${count} ${one ? 'stays' : 'stay'} on this device.` : ''}`,
        icon: 'update',
      };
    case 'signIn':
      return {
        short: 'Sign in',
        line: 'Sign in again to sync',
        detail: `Your session ended.${pending ? ` ${count} ${one ? 'is' : 'are'} saved on this device.` : ''}`,
        icon: 'alert',
      };
    case 'offline':
      return {
        short: 'Offline',
        line: pending ? `Offline. ${count} waiting` : 'Offline. Saved on this device',
        detail: 'Your progress is saved on this device. It syncs when you are online again.',
        icon: 'offline',
      };
    case 'syncing':
      return {
        short: 'Syncing',
        line: 'Syncing…',
        detail: 'The app is sending your latest answers.',
        icon: 'sync',
      };
    case 'waiting':
      // With nothing waiting, the app did not reach the server yet.
      return {
        short: pending ? `${pending} waiting` : 'Not synced',
        line: pending ? `${count} waiting to sync` : 'Not synced yet',
        detail: 'You are online. The app tries again by itself.',
        icon: 'clock',
      };
    case 'synced':
      return {
        short: 'Synced',
        // A getter: the first date format of a page costs much CPU time on a slow phone, and the
        // home screen does not show this line.
        get line() {
          return `All synced at ${syncTime(lastSuccessAt!, now)}`;
        },
        detail: 'Your progress is saved to your account.',
        icon: 'check',
      };
  }
}

/** The notice for changes that the server rejected for good (design, "Changes that could not sync"). */
export function rejectedWords(rejected: number) {
  const one = rejected === 1;
  const title = `${changes(rejected)} could not sync`;
  return {
    title,
    text: `The server did not accept ${one ? 'it, so it does' : 'them, so they do'} not count in your progress. Your other progress is fine. You do not need to do anything.`,
    after: `${title}. ${one ? 'It does' : 'They do'} not count in your progress.`,
  };
}
