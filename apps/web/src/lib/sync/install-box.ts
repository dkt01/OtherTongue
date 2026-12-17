/**
 * The status box of the install steps (design/OtherTongue-6l7.36, option C, "The sync state on
 * iPhone and iPad"). The trigger of "did not finish" is the end of a run, not a timer.
 */
export type BoxState = 'syncing' | 'synced' | 'refused' | 'unfinished' | 'offline';

export interface BoxInput {
  /** `null` until the database is read. */
  pending: number | null;
  /** Changes that the server refused for good. They left the outbox. */
  rejected: number;
  /** Refused changes that the learner closed with "Got it". */
  rejectedSeen: number;
  syncing: boolean;
  online: boolean;
  /** Sign-in is needed, or the app is too old to sync: no run can finish the job. */
  blocked: boolean;
  /**
   * The last run ended with HTTP 429 and `Retry-After` of 1 s or less. Another push of the same
   * user runs, so this does not end the run.
   */
  shortRetry: boolean;
}

export interface BoxMemory {
  /** The box showed "did not finish" and no empty outbox came since. */
  unfinished: boolean;
  /** `syncing` at the last step. */
  wasSyncing: boolean;
}

export const BOX_START: BoxMemory = { unfinished: false, wasSyncing: false };

export function stepBox(
  memory: BoxMemory,
  input: BoxInput,
): { state: BoxState; memory: BoxMemory } {
  const ended = memory.wasSyncing && !input.syncing && !input.shortRetry;
  const next = (state: BoxState, unfinished: boolean) => ({
    state,
    memory: { unfinished, wasSyncing: input.syncing },
  });
  // An empty outbox is synced, also after "did not finish". Rejected events leave the outbox, so
  // refused changes that the learner did not see are not "synced".
  if (input.pending === 0)
    return next(input.rejected > input.rejectedSeen ? 'refused' : 'synced', false);
  if (input.blocked) return next('unfinished', true);
  if (!input.online) return next('offline', memory.unfinished);
  if (memory.unfinished || (ended && input.pending !== null)) return next('unfinished', true);
  return next('syncing', false);
}

export interface BoxWords {
  text: string;
  /** The warning style. */
  warn: boolean;
}

const WAIT =
  'Do these steps after your changes sync. The app on the home screen starts empty and gets only synced progress.';

export function boxWords(state: BoxState, pending: number | null): BoxWords {
  switch (state) {
    case 'synced':
      return { text: 'Your changes synced. You can add the app now.', warn: false };
    case 'refused':
      return {
        text: 'The server refused some of your changes. They stay only on this device. The other changes synced. If you add the app now, the refused changes are not in it.',
        warn: true,
      };
    case 'offline': {
      const n = pending ?? 0;
      const waiting = n > 0 ? ` ${n} ${n === 1 ? 'change is' : 'changes are'} waiting.` : '';
      return { text: `You are offline.${waiting} Connect to the internet. ${WAIT}`, warn: true };
    }
    case 'unfinished':
      return {
        text: 'Your changes have not synced yet. Do not add the app yet. Check your internet connection. If the app asks you to sign in or to update, do that first. Then open “Install the app” in Help again.',
        warn: true,
      };
    case 'syncing':
      return { text: `Syncing your progress. Do not add the app yet. ${WAIT}`, warn: true };
  }
}
