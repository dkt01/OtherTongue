/**
 * Decides if a `click` on a panel key presses it (keyboard spec section 4.2, step 1). A key
 * presses on `pointerdown`. The `click` that follows that press must not type a second time.
 * A `click` from Enter, Space or assistive technology must type.
 */

/** A click this long after the `pointerup` is not the click of that press. */
const CLICK_WINDOW_MS = 1000;

export function createClickRules(now: () => number = () => performance.now()) {
  /** The key that got the last `pointerdown`. */
  let flag: string | null = null;
  let down = false;
  let upAt = -Infinity;
  return {
    pointerDown(id: string): void {
      flag = id;
      down = true;
    },
    pointerUp(): void {
      down = false;
      upAt = now();
    },
    /** A drag off the key. Touch and pen also leave on release, after `pointerup`. */
    pointerLeave(id: string): void {
      if (down && flag === id) flag = null;
    },
    pointerCancel(): void {
      flag = null;
      down = false;
    },
    /** True if the click must press the key. `detail` is `event.detail`. */
    click(id: string, detail: number): boolean {
      if (detail === 0 || flag !== id) return true;
      flag = null;
      return now() - upAt > CLICK_WINDOW_MS;
    },
  };
}
