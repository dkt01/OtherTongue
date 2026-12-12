/**
 * The words of "Update needed" (ADR-0015 section 5; design/OtherTongue-uei.42, "Sync state" and
 * the `update_required` message). Each case says what to do next, because "Load new version"
 * cannot work offline, or when no newer build exists.
 */

/** What the app knows about a new version, for the words. */
export type UpdateSituation =
  /** A new version waits. */
  | 'ready'
  /** The app looks for one. */
  | 'checking'
  /** The check found no newer version. */
  | 'none'
  /** The check failed, or the device is offline. */
  | 'unreachable'
  /** The tap on "Load new version" is working. */
  | 'reloading';

export const LEAD = 'Update needed.';
const BASE = ' This version of the app is too old to sync. Your progress stays on this device.';

const REST: Record<UpdateSituation, string> = {
  ready: `${BASE} Load the new version to sync again.`,
  checking: `${BASE} Checking for a new version…`,
  none: `${BASE} No newer version is ready yet. Close and open the app later, or check again later.`,
  unreachable: `${BASE} We could not check for a new version. Connect to the internet, then check again.`,
  reloading: 'Reloading…',
};

/** `lead` is empty while the page reloads, so the status region changes to one short word. */
export const updateNeededText = (situation: UpdateSituation): { lead: string; rest: string } => ({
  lead: situation === 'reloading' ? '' : LEAD,
  rest: REST[situation],
});

/** The label of the button. While the app checks, the button stays (aria-disabled), so focus stays. */
export const updateNeededButton = (situation: UpdateSituation): string => {
  switch (situation) {
    case 'ready':
    case 'reloading':
      return 'Load new version';
    case 'checking':
      return 'Checking…';
    case 'none':
    case 'unreachable':
      return 'Check again';
  }
};
