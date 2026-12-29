/**
 * The streak on the "Today" card of Learn: the place `card` of docs/specs/practice-days.md,
 * section 5. TodayCard.svelte draws the card, and bar.svelte.ts decides which page view has it.
 * This module decides the motion of the count (motion 15 of docs/design-standard/motion.md), and
 * it tells the store what the card showed. It is in a lazy chunk (section 8, rule 5).
 *
 * - **One card is one stay in a page view.** The page makes a card when the card comes into the
 *   page. The card saves the streak that it shows as seen at once, also with reduced motion and
 *   also with no motion (section 5, rules 3 and 5).
 * - **The motion plays only for a card that comes with its page view** (`fresh`). A card that
 *   comes later shows its count with no motion: the window got wide, or a sync brought the first
 *   practice day (section 5, rule 4).
 * - **A change in view** shows with no motion, and the store saves it as seen.
 */
import { reduced, same } from './bar.svelte';
import type { Streak } from './counts';
import { getPractice, type PracticeStore } from './store.svelte';
import type { StreakChange } from './streak';

const NONE: StreakChange = { kind: 'none' };

export interface CardOptions {
  store?: PracticeStore;
  /** The card comes into the page with its page view (`viewStartsNow` of bar.svelte.ts). */
  fresh: boolean;
  reducedMotion?: () => boolean;
}

export function createCard(options: CardOptions) {
  const { store = getPractice(), fresh, reducedMotion = reduced } = options;

  // With no streak in view, the store saves nothing and the kind is `none`.
  const kind = store.showStreak('card');
  /** The streak that the card showed last. */
  let shown = store.view.streak;
  /** The motion of the streak on this card. `none` after it ended. */
  let change = $state.raw<StreakChange>(fresh && !reducedMotion() ? kind : NONE);

  return {
    /** Reactive. Only `rise` has an old number, and only until `rest`. */
    get change() {
      return change;
    },
    /** The motion ended: the old number goes out of the markup. */
    rest() {
      change = NONE;
    },
    /** The streak in view, after each change. A new count shows with no motion. */
    inView(streak: Streak | null) {
      if (same(streak, shown)) return;
      shown = streak;
      change = NONE;
      store.showStreak('card');
    },
  };
}
