/**
 * Stops the mouse events and the Tab key before the app and the browser act on them, until the
 * caller aborts the result. Runs in the page, so it must not use anything outside its body.
 *
 * Guidepup clicks the page and presses Tab (`navigateToWebContent`). The click could press a button
 * or follow a link. Tab could move the focus to a field. NVDA then goes into focus mode, the two
 * mode toggles of Guidepup make it a manual one, and its Escape does not leave a manual focus mode.
 * A key such as `e` then goes into the field. This stops the Tab that reaches the page. It cannot
 * stop NVDA if NVDA moves the focus itself.
 */
export function ignoreInput(): AbortController {
  const stop = new AbortController();
  const ignore = (event: Event) => {
    if (event instanceof KeyboardEvent && event.key !== 'Tab') return;
    event.preventDefault();
    event.stopImmediatePropagation();
  };
  for (const type of ['pointerdown', 'pointerup', 'mousedown', 'mouseup', 'click', 'keydown']) {
    window.addEventListener(type, ignore, { capture: true, signal: stop.signal });
  }
  return stop;
}
