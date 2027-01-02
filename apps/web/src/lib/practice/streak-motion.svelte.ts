/**
 * The motion of the streak in one place that shows it with the page: the top bar or the "Today"
 * card (docs/specs/practice-days.md, section 5; motion 15 of docs/design-standard/motion.md).
 * bar.svelte.ts and card.svelte.ts decide when their place shows the streak. This module keeps the
 * state of the motion, and it tells the store what the place showed. StreakNumber.svelte draws the
 * number. It is in a lazy chunk (section 8, rule 5).
 *
 * - **Seen at once.** The store saves the streak that a place shows as seen at once, also with
 *   reduced motion and also with no motion (section 5, rules 3 and 5).
 * - **A change in view** shows with no motion, and the store saves it as seen (section 5, rule 4).
 */
import type { Streak } from './counts';
import type { PracticeStore } from './store.svelte';
import type { Place, StreakChange } from './streak';

const NONE: StreakChange = { kind: 'none' };

/** The device asks for reduced motion now. */
const reduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** The 2 streaks are the same: the count and the start. */
const same = (one: Streak | null, other: Streak | null) =>
  one?.count === other?.count && one?.start === other?.start;

export function createStreakMotion(
  store: Pick<PracticeStore, 'view' | 'showStreak'>,
  place: Place,
  reducedMotion: () => boolean = reduced,
) {
  /** The motion of the streak in this place (motion 15). `none` after it ended. */
  let change = $state.raw<StreakChange>(NONE);
  /** The streak that the place showed last. */
  let shown: Streak | null = null;

  return {
    /** Reactive. Only `rise` has an old number, and only until `rest`. */
    get change() {
      return change;
    },
    /**
     * The place shows the streak of the store now. `play`: the motion of the change can play. With
     * no streak in view, the store saves nothing and the kind is `none`.
     */
    show(play: boolean) {
      const kind = store.showStreak(place);
      shown = store.view.streak;
      change = play && !reducedMotion() ? kind : NONE;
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
      store.showStreak(place);
    },
  };
}

export type StreakMotion = ReturnType<typeof createStreakMotion>;

/**
 * An attachment for the row of the streak. It calls `rest` at the end of the motion of the part
 * with the class `last`: the part that moves longest. A motion that the browser cancels is at its
 * end too. The device can start to ask for reduced motion while the number moves: without this,
 * the old number stays on top of the new one.
 */
export function restAfter(last: string, rest: () => void) {
  const end = (event: Event) => {
    if ((event.target as Element).classList.contains(last)) rest();
  };
  return (row: HTMLElement) => {
    row.addEventListener('animationend', end);
    row.addEventListener('animationcancel', end);
    return () => {
      row.removeEventListener('animationend', end);
      row.removeEventListener('animationcancel', end);
    };
  };
}
