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

/** How to keep the changes. `one`: there is one change. */
function keep(block: SyncBlock, one: boolean): string {
  const press = `To keep ${one ? 'it' : 'them'}, press Cancel`;
  const later = `Sign out later, after ${one ? 'it syncs' : 'they sync'}.`;
  const texts: Record<SyncBlock, string> = {
    offline: `${press} and connect to the internet. ${later}`,
    none: `${press}. ${later}`,
    signIn: `${press}, connect to the internet and sign in again.`,
    update: `${press}, connect to the internet and load the new version.`,
  };
  return texts[block];
}

/** `count` is `null` when the app cannot read the outbox. */
export function signOutQuestion(count: number | null, block: SyncBlock) {
  if (count === null) {
    return {
      title: 'Sign out and lose changes?',
      lose: 'We could not check for changes that are not synced. If you sign out now, you lose them.',
      keep: keep(block, false),
      confirm: 'Sign out and lose them',
    };
  }
  const one = count === 1;
  const changes = one ? '1 change' : `${count} changes`;
  return {
    title: `Sign out and lose ${changes}?`,
    lose: `${changes} on this device ${one ? 'is' : 'are'} not synced yet. If you sign out now, you lose ${one ? 'it' : 'them'}.`,
    keep: keep(block, one),
    confirm: one ? 'Sign out and lose it' : 'Sign out and lose them',
  };
}
