/**
 * "Back", "Next step", "Return to step N" and the main button ignore key repeat and a double press
 * (design option C, "Focus order"). Without this, a double tap on "Check" also presses "Continue".
 */
export const DOUBLE_PRESS_MS = 300;

export function createPressGuard(now: () => number = () => performance.now()) {
  const last = new Map<string, number>();
  /** True if this press of the control counts. `clicks` is `MouseEvent.detail`. */
  return function accept(control: string, clicks = 0): boolean {
    const time = now();
    const before = last.get(control);
    if (clicks > 1 || (before !== undefined && time - before < DOUBLE_PRESS_MS)) return false;
    last.set(control, time);
    return true;
  };
}

/** `onkeydown` of a guarded button: a held key does not press it again. */
export function ignoreKeyRepeat(event: KeyboardEvent): void {
  if (event.repeat) event.preventDefault();
}
