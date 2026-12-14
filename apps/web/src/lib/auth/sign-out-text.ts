/**
 * The words of the sign-out question (design/OtherTongue-uei.42, "Sign out"; for unsent review
 * answers, docs/specs/review-portal.md section 8, rule 13).
 */
import { unsentCount, unsentText, type Unsent } from './review-unsent';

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

// No step goes back to /review: no control here opens it, and a typed address loads the page
// again, which loses the answers. A new "Sign out" tries to send, and so does a new sign-in.
const STAY = 'Do not close or reload the app.';
const SIGN_IN = 'Connect to the internet and sign in again.';

/** How to keep the answers and comments of /review, which are in the memory of this page. */
function keepReview(block: SyncBlock, one: boolean): string {
  const them = one ? 'it' : 'them';
  if (block === 'update') {
    return `This version of the app cannot send ${them} any more, and the new version cannot keep ${them}.`;
  }
  const again = `Then press Sign out again. The app tries to send ${them} first.`;
  const texts = {
    offline: `${STAY} Connect to the internet. ${again}`,
    signIn: `${STAY} ${SIGN_IN} The app then sends ${them}.`,
    none: `${STAY} Wait a moment. ${again}`,
  };
  return `To keep ${them}, press Cancel. ${texts[block]}`;
}

const reviewState = (review: Unsent) =>
  `${unsentText(review)} from Review ${unsentCount(review) === 1 ? 'is' : 'are'} not sent yet.`;

function eventsState(count: number | null): string {
  if (count === null) return 'We could not check for changes that are not synced.';
  return count === 1
    ? '1 change on this device is not synced yet.'
    : `${count} changes on this device are not synced yet.`;
}

/** How to keep both: the changes of the lessons sync, and Review sends its answers. */
function keepBoth(block: SyncBlock): string {
  if (block === 'update') {
    return 'This version of the app cannot send from Review any more. To keep the changes of your lessons, press Cancel. Connect to the internet and load the new version. That loses what Review did not send.';
  }
  const later =
    'When the changes sync, press Sign out again. The app tries to send from Review first.';
  const steps = {
    offline: `Connect to the internet. ${later}`,
    signIn: `${SIGN_IN} The app then sends them. Sign out after that.`,
    none: later,
  };
  return `To keep them, press Cancel. ${STAY} ${steps[block]}`;
}

/** The question when only review answers or comments are not sent. */
function reviewQuestion(review: Unsent, block: SyncBlock) {
  const total = unsentCount(review);
  const one = total === 1;
  const what = unsentText(review);
  return {
    title: `Sign out and lose ${what}?`,
    lose: `${reviewState(review)} If you sign out now, you lose ${one ? 'it' : 'them'}.`,
    keep: keepReview(block, one),
    confirm: one ? 'Sign out and lose it' : 'Sign out and lose them',
  };
}

export interface Question {
  title: string;
  lose: string;
  keep: string;
  confirm: string;
}

/** `count` is `null` when the app cannot read the outbox. */
export function signOutQuestion(
  count: number | null,
  block: SyncBlock,
  review: Unsent = { answers: 0, comments: 0 },
): Question {
  if (unsentCount(review) > 0) {
    if (count === 0) return reviewQuestion(review, block);
    // Both: the changes of the lessons and the answers of Review.
    return {
      title: 'Sign out and lose changes?',
      lose: `${eventsState(count)} ${reviewState(review)} If you sign out now, you lose them.`,
      keep: keepBoth(block),
      confirm: 'Sign out and lose them',
    };
  }
  if (count === null) {
    return {
      title: 'Sign out and lose changes?',
      lose: `${eventsState(count)} If you sign out now, you lose them.`,
      keep: keep(block, false),
      confirm: 'Sign out and lose them',
    };
  }
  const one = count === 1;
  const changes = one ? '1 change' : `${count} changes`;
  return {
    title: `Sign out and lose ${changes}?`,
    lose: `${eventsState(count)} If you sign out now, you lose ${one ? 'it' : 'them'}.`,
    keep: keep(block, one),
    confirm: one ? 'Sign out and lose it' : 'Sign out and lose them',
  };
}
