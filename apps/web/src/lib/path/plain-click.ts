/**
 * Runs `action` in place of a plain click on a link. A click with a modifier key or another mouse
 * button keeps the browser behavior, for example "open in a new tab".
 */
export function plainClick(action: () => void) {
  return (event: MouseEvent) => {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
      return;
    }
    event.preventDefault();
    action();
  };
}
