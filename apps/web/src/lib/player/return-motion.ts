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
 * The marks go away after the next press, key or activation, and after the next step in the
 * history of the browser. If a motion runs at that time, they wait until no motion runs: without
 * the marks, that motion would jump. So a later change of the path does not start the motion
 * again. No timer holds a duration: each duration is a token of the style sheet.
 */

/** The attribute of the root element. */
export const RETURN_ATTRIBUTE = 'data-return';
/** The attribute of the tile of the lesson that the learner completed. */
export const FRESH_ATTRIBUTE = 'data-fresh';

/**
 * The events of the page that end the marks. An assistive technology can activate a control with
 * no press and no key: the page then gets only `click`.
 */
const ENDS = ['pointerdown', 'keydown', 'click'];

/** Counts the returns. The mark on the root element is the mark of the last one. */
let turn = 0;
/** Removes the marks of the last return at once. */
let end: (() => void) | undefined;

/** The motions that run now. `getAnimations` is not in each test DOM. */
const running = (page: Document): Animation[] =>
  (page.getAnimations?.() ?? []).filter((animation) => animation.playState === 'running');

/**
 * Call it when the learner leaves the lesson, before the path shows. `finished` is true after the
 * lesson end.
 */
export function markReturn(lessonId: string, finished: boolean, page: Document = document): void {
  end?.();
  const mine = ++turn;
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

  const unmark = (): void => {
    // A later return has its own mark on the root element.
    if (mine === turn) root.removeAttribute(RETURN_ATTRIBUTE);
    tile?.removeAttribute(FRESH_ATTRIBUTE);
  };
  /**
   * Without the marks, the style sheet gives a motion other values. A motion that runs at that
   * time would jump. So the marks stay until no motion runs.
   */
  const unmarkAtRest = (): void => {
    const motions = running(page);
    if (motions.length === 0) {
      unmark();
      return;
    }
    // A motion that ends can start the next one, and a motion that the browser cancels rejects:
    // so this looks again.
    void Promise.all(motions.map((motion) => motion.finished)).then(unmarkAtRest, unmarkAtRest);
  };
  const unlisten = (): void => {
    watch.disconnect();
    for (const type of ENDS) page.removeEventListener(type, stop, true);
    page.defaultView?.removeEventListener('popstate', stop);
    end = undefined;
  };
  const stop = (): void => {
    unlisten();
    unmarkAtRest();
  };
  for (const type of ENDS) page.addEventListener(type, stop, true);
  // "Back" and "Forward" of the browser show another page with no press in the page.
  page.defaultView?.addEventListener('popstate', stop);
  end = () => {
    unlisten();
    unmark();
  };
}
