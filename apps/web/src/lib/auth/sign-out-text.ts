/** The words of the sign-out question (design/OtherTongue-uei.42, "Sign out"). */

/** What stops the sync now. */
export type SyncBlock = 'offline' | 'signIn' | 'update' | 'none';

export function syncBlock(state: {
  online: boolean;
  expired: boolean;
  updateNeeded: boolean;
}): SyncBlock {
  // The order of the sync states in the design.
  if (state.updateNeeded) return 'update';
  if (state.expired) return 'signIn';
  return state.online ? 'none' : 'offline';
}

const KEEP: Record<SyncBlock, string> = {
  offline:
    'To keep them, press Cancel and connect to the internet. Sign out later, after they sync.',
  none: 'To keep them, press Cancel. Sign out later, after they sync.',
  signIn: 'To keep them, press Cancel, connect to the internet and sign in again.',
  update: 'To keep them, press Cancel, connect to the internet and load the new version.',
};

/** `count` is `null` when the app cannot read the outbox. */
export function signOutQuestion(count: number | null, block: SyncBlock) {
  if (count === null) {
    return {
      title: 'Sign out and lose changes?',
      lose: 'We could not check for changes that are not synced. If you sign out now, you lose them.',
      keep: KEEP[block],
      confirm: 'Sign out and lose them',
    };
  }
  const one = count === 1;
  const changes = one ? '1 change' : `${count} changes`;
  return {
    title: `Sign out and lose ${changes}?`,
    lose: `${changes} on this device ${one ? 'is' : 'are'} not synced yet. If you sign out now, you lose ${one ? 'it' : 'them'}.`,
    keep: one
      ? KEEP[block].replace('keep them', 'keep it').replace('they sync', 'it syncs')
      : KEEP[block],
    confirm: one ? 'Sign out and lose it' : 'Sign out and lose them',
  };
}
