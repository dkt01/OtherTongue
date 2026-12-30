/**
 * Decides if a `click` on a panel key presses it (keyboard spec section 4.2, step 1). A key
 * presses on `pointerdown`. The `click` that follows that press must not type a second time.
 * A `click` from Enter, Space or assistive technology must type.
 */

/** A click this long after the `pointerup` is not the click of that press. */
const CLICK_WINDOW_MS = 1000;

/**
 * A pointer click this soon after a `pointerup` is the click of that press, even on another key.
 * Pressing a key can move a sticky key under the finger (the sign row after a consonant). The
 * browser then sends the click to that new key, and it must not type.
 */
const SAME_PRESS_MS = 300;

export function createClickRules(now: () => number = () => performance.now()) {
  /** The key that got the last `pointerdown`. */
  let flag: string | null = null;
  let down = false;
  let upAt = -Infinity;
  /** A key that acts on click only and got a `pointerdown` after the last press of another key. */
  let armed: string | null = null;
  return {
    /** A press on a key that acts on `click` only (the hide key). Its next click presses it. */
    clickOnlyDown(id: string): void {
      armed = id;
    },
    pointerDown(id: string): void {
      armed = null;
      flag = id;
      down = true;
    },
    pointerUp(): void {
      down = false;
      // A press that left its key (flag cleared) has no click to ignore.
      upAt = flag === null ? -Infinity : now();
    },
    /** A drag off the key. Touch and pen also leave on release, after `pointerup`. */
    pointerLeave(id: string): void {
      if (down && flag === id) flag = null;
    },
    pointerCancel(): void {
      armed = null;
      flag = null;
      down = false;
    },
    /** True if the click must press the key. `detail` is `event.detail`. */
    click(id: string, detail: number): boolean {
      if (detail === 0) return true;
      // The flag can still hold a key that left the DOM before its click (the sign row).
      if (armed === id) {
        armed = null;
        return true;
      }
      const since = now() - upAt;
      if (flag !== id) {
        if (flag === null || since > SAME_PRESS_MS) return true;
        flag = null;
        upAt = -Infinity;
        return false;
      }
      flag = null;
      return since > CLICK_WINDOW_MS;
    },
  };
}
