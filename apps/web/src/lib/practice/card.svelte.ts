/**
 * The streak on the "Today" card of Learn: the place `card` of docs/specs/practice-days.md,
 * section 5. TodayCard.svelte draws the card, and bar.svelte.ts decides which page view has it.
 * This module decides if the motion of the count plays (motion 15 of
 * docs/design-standard/motion.md). streak-motion.svelte.ts keeps the state of that motion, and it
 * tells the store what the card showed. It is in a lazy chunk (section 8, rule 5).
 *
 * - **One card is one stay in a page view.** The page makes a card when the card comes into the
 *   page. The card saves the streak that it shows as seen at once, also with reduced motion and
 *   also with no motion (section 5, rules 3 and 5).
 * - **The motion plays only for a card that comes with its page view** (`fresh`). A card that
 *   comes later shows its count with no motion: the window got wide, or a sync brought the first
 *   practice day (section 5, rule 4).
 * - **A change in view** shows with no motion, and the store saves it as seen.
 */
import { getPractice, type PracticeStore } from './store.svelte';
import { createStreakMotion, type StreakMotion } from './streak-motion.svelte';

export interface CardOptions {
  store?: PracticeStore;
  /** The card comes into the page with its page view (`viewStartsNow` of bar.svelte.ts). */
  fresh: boolean;
  reducedMotion?: () => boolean;
}

export function createCard(options: CardOptions): Pick<StreakMotion, 'change' | 'rest' | 'inView'> {
  const { store = getPractice(), fresh, reducedMotion } = options;
  const motion = createStreakMotion(store, 'card', reducedMotion);
  motion.show(fresh);
  return motion;
}
