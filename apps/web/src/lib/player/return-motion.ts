/**
 * The return to the path from a lesson (docs/design-standard/motion.md, motion 14): the path comes
 * in from 104%, and then the marks of the new progress show.
 *
 * The path is in the first chunk of the app, which has no room for more script
 * (scripts/check-bundle-size.mjs). Thus the lesson player, which loads on demand, leaves 2 marks
 * for the style sheet of the path (../path/path.css):
 *
 * - `data-return` on the root element: `done` after the lesson end, `left` for each other way out.
 * - `data-fresh` on the tile of the lesson, when the path shows it, after the lesson end.
 *
 * The marks go away at the next press or key, so that a later change of the path does not start
 * the motion again. No timer holds a duration: each duration is a token of the style sheet.
 */

/** The attribute of the root element. */
export const RETURN_ATTRIBUTE = 'data-return';
/** The attribute of the tile of the lesson that the learner completed. */
export const FRESH_ATTRIBUTE = 'data-fresh';

/** Removes the marks of the last return. */
let end: (() => void) | undefined;

/**
 * Call it when the learner leaves the lesson, before the path shows. `finished` is true after the
 * lesson end.
 */
export function markReturn(lessonId: string, finished: boolean, page: Document = document): void {
  end?.();
  const root = page.documentElement;
  root.setAttribute(RETURN_ATTRIBUTE, finished ? 'done' : 'left');

  let tile: Element | null = null;
  // The path shows its tiles some frames after its first part (Home.svelte).
  const watch = new MutationObserver(() => {
    tile = page.querySelector(`[data-focus="row-${CSS.escape(lessonId)}"]`);
    if (!tile) return;
    tile.setAttribute(FRESH_ATTRIBUTE, '');
    watch.disconnect();
  });
  if (finished) watch.observe(page.body, { childList: true, subtree: true });

  const stop = (): void => {
    watch.disconnect();
    root.removeAttribute(RETURN_ATTRIBUTE);
    tile?.removeAttribute(FRESH_ATTRIBUTE);
    page.removeEventListener('pointerdown', stop, true);
    page.removeEventListener('keydown', stop, true);
    end = undefined;
  };
  page.addEventListener('pointerdown', stop, true);
  page.addEventListener('keydown', stop, true);
  end = stop;
}
