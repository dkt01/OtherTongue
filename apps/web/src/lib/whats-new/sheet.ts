/** The rules of the popup "What's new" that need no page (WhatsNewSheet.svelte). */

/** The popup ignores a press of a pointer for this long after it shows (feedback.md). */
export const LATE_PRESS_MS = 500;

/**
 * The bar stays at the top only while it takes 25% or less of the height of the sheet
 * (docs/design-standard/components/feedback.md, "Sheet and side panel", rule 6).
 */
export const barStays = (bar: number, sheet: number): boolean => bar * 4 <= sheet;

/**
 * A press of a pointer that starts on a control, before the popup showed for `LATE_PRESS_MS`,
 * does nothing. A key and a click with no press of a pointer (a screen reader) work at once.
 */
export function latePressGuard(now: () => number) {
  let until = Infinity;
  let late = false;
  return {
    /** The first frame that shows the popup is painted. */
    shown() {
      until = now() + LATE_PRESS_MS;
    },
    /** A pointer goes down. True if the press is a late one. */
    down(onControl: boolean): boolean {
      late = onControl && now() < until;
      return late;
    },
    key() {
      late = false;
    },
    /** The browser cancels the press (for example for a scroll): no click follows it. */
    cancel() {
      late = false;
    },
    /** True if this click must do nothing. */
    click(): boolean {
      const ignore = late;
      late = false;
      return ignore;
    },
  };
}
