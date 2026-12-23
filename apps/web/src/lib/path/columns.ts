/**
 * The count of tile columns of a path (docs/design-standard/layout-navigation.md, "Home on a
 * phone", rules 3 to 5, and "Home on desktop", rule 4). The count is 1 or 2.
 */
import type { Attachment } from 'svelte/attachments';

/** The breakpoint `desktop` of the standard. A media query cannot read a custom property. */
export const DESKTOP = '(min-width: 48rem)';

export function pathColumns({
  box,
  min,
  token,
  desktop,
}: {
  /** The width of the path, in px. */
  box: number;
  /** `--c-layout-width-columns` in px: the path has 2 columns only if it is this wide or more. */
  min: number;
  /** `--s-layout-path-columns`: the count of columns that the language skin gives for a phone. */
  token: number;
  /** The window has the desktop layout, where the path has 2 columns in each language. */
  desktop: boolean;
}): 1 | 2 {
  if (!(box >= min)) return 1;
  return desktop || token >= 2 ? 2 : 1;
}

/**
 * Gives the count of columns of a list at the start, and again when the width of the list, the
 * text size or the window changes it.
 */
export const watchColumns =
  (onChange: (count: 1 | 2) => void): Attachment<HTMLElement> =>
  (list) => {
    let last: number | undefined;
    const desktop = window.matchMedia(DESKTOP);
    const update = () => {
      const style = getComputedStyle(list);
      // The layout tokens are in rem (docs/design-standard/tokens.md, "Units").
      const rem = parseFloat(getComputedStyle(document.documentElement).fontSize);
      const count = pathColumns({
        box: list.clientWidth,
        min: parseFloat(style.getPropertyValue('--c-layout-width-columns')) * rem,
        token: Number(style.getPropertyValue('--s-layout-path-columns')),
        desktop: desktop.matches,
      });
      if (count !== last) onChange((last = count));
    };
    update();
    // In the next frame: the count changes the height of the list, and a change inside the observer
    // would make the browser report a loop.
    let frame = 0;
    const later = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(update);
    };
    const observer = new ResizeObserver(later);
    observer.observe(list);
    desktop.addEventListener('change', later);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
      desktop.removeEventListener('change', later);
    };
  };
