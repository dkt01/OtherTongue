/**
 * The words of the sign-out question (design/OtherTongue-uei.42, "Sign out"; for unsent review
 * answers, docs/specs/review-portal.md section 8, rule 13).
 */
import { unsentText, type Unsent } from './review-unsent';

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

/** How to keep the answers and comments of /review, which are in the memory of this page. */
function keepReview(block: SyncBlock, one: boolean): string {
  const them = one ? 'it' : 'them';
  if (block === 'update') {
    return `This version of the app cannot send ${them} any more, and the new version cannot keep ${them}.`;
  }
  const texts = {
    offline: `connect to the internet, go back to Review and send ${them}`,
    signIn: 'go back to Review and sign in again',
    none: `go back to Review and send ${them} again`,
  };
  return `To keep ${them}, press Cancel, ${texts[block]}. Do not close or reload the app first.`;
}

/** The question when only review answers or comments are not sent. */
function reviewQuestion(review: Unsent, block: SyncBlock) {
  const total = review.answers + review.comments;
  const one = total === 1;
  const what = unsentText(review);
  return {
    title: `Sign out and lose ${what}?`,
    lose: `${what} from Review ${one ? 'is' : 'are'} not sent yet. If you sign out now, you lose ${one ? 'it' : 'them'}.`,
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
  if (review.answers + review.comments > 0) {
    if (count === 0) return reviewQuestion(review, block);
    // Both: the changes of the lessons and the answers of Review.
    const events = signOutQuestion(count, block);
    const other = reviewQuestion(review, block);
    return {
      title: 'Sign out and lose changes?',
      lose: `${events.lose} ${other.lose}`,
      keep: `${events.keep} For Review: ${other.keep}`,
      confirm: 'Sign out and lose them',
    };
  }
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
