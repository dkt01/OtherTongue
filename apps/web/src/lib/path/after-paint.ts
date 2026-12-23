/**
 * Waits until the browser painted what is on the page now, so that the work after it is a new
 * task. A tab in the background has no animation frames: the time limit ends the wait there.
 */
export function afterPaint(limitMs = 100): Promise<void> {
  return new Promise((resolve) => {
    requestAnimationFrame(() => setTimeout(resolve));
    setTimeout(resolve, limitMs);
  });
}
