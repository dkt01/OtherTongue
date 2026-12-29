/**
 * The texts of the two live regions of a list of cards: what the reviewer did, and the answers
 * that were not sent. QuestionSet.svelte and AudioQueue.svelte use it.
 */
import { untrack } from 'svelte';

/**
 * Call it while the component starts, because it makes an effect. `failures` returns each text
 * that is not sent now, with an id that is new for each new failure.
 */
export function createLive(failures: () => readonly { id: string; text: string }[]) {
  /** For the live region. */
  let said = $state('');
  /** For the alert region. */
  let failed = $state('');
  let failing: string[] = [];

  // A new failure is said one time. A retry that fails again is new again.
  $effect(() => {
    const now = failures();
    untrack(() => {
      const fresh = now.filter((each) => !failing.includes(each.id));
      failing = now.map((each) => each.id);
      if (fresh.length > 0) failed = fresh.map((each) => each.text).join(' ');
      else if (now.length === 0) failed = '';
    });
  });

  return {
    get said() {
      return said;
    },
    get failed() {
      return failed;
    },
    /** A text that repeats gets a space at its end, so that a screen reader says it again. */
    say(text: string) {
      said = said === text ? `${text}\u00a0` : text;
    },
    clear() {
      said = '';
    },
  };
}
