/**
 * The motion of a change of lesson step (docs/design-standard/motion.md, motions 3 and 4). The
 * style sheet (lesson.css) has each start state, duration and easing. This module only says the
 * direction, starts the motion of a part again, and keeps a copy of the old step in the page for
 * the time of its way out.
 *
 * Nothing here waits: the new step is in the page, and it has the focus, before a motion starts.
 */

/** Where a step or a word comes from: `next` from the right, `back` from the left. */
export type Move = 'next' | 'back';

/** The direction of a change from the step or word `before` to `now` (their indexes). */
export const moveFrom = (before: number, now: number): Move => (now < before ? 'back' : 'next');

/** The class of the copy of the old step. lesson.css gives it its place and its motion. */
export const LEAVING_CLASS = 'leaving';

/** The parts of a step that move. The parts that each step has (the helper switches) do not. */
const STAGE = '.stim, .resp';

/** `getAnimations` is not in each test DOM. With no motion, each caller has nothing to do. */
const animationsOf = (element: Element, subtree = false): Animation[] =>
  element.getAnimations?.({ subtree }) ?? [];

/**
 * Starts the motion of the step again. The parts of a step stay in the page from step to step, so
 * the browser does not start their motion again by itself. With reduced motion, this starts the
 * one fade again. With no style sheet (a unit test), it does nothing.
 */
export function replayStage(panes: Element): void {
  for (const part of panes.children) {
    for (const animation of part.matches(STAGE) ? animationsOf(part) : []) {
      animation.currentTime = 0;
      animation.play();
    }
  }
}

/** The box of an element in the viewport, in CSS px. */
type Box = Pick<DOMRect, 'top' | 'left' | 'width' | 'height'>;

/**
 * Makes the copy of the step that `panes` shows now. The copy has no ids and no field names, so
 * that no label, no `aria-describedby` and no radio group of the page finds a part of it.
 */
export function copyStep(panes: HTMLElement, move: Move, box: Box): HTMLElement {
  const host = panes.ownerDocument.createElement('div');
  host.className = LEAVING_CLASS;
  host.dataset.move = move;
  host.inert = true;
  host.setAttribute('aria-hidden', 'true');
  for (const side of ['top', 'left', 'width', 'height'] as const) {
    host.style.setProperty(side, `${box[side]}px`);
  }
  const copy = panes.cloneNode(true) as HTMLElement;
  // The copy does not come in: it only goes out. So it has no mark of a direction.
  for (const name of ['id', 'data-move']) copy.removeAttribute(name);
  for (const part of copy.querySelectorAll('[id], [name], [for], [data-turn]')) {
    for (const name of ['id', 'name', 'for', 'data-turn']) part.removeAttribute(name);
  }
  // The copy of a canvas is empty. It gets the lines that the learner traced.
  const drawn = panes.querySelectorAll('canvas');
  copy.querySelectorAll('canvas').forEach((canvas, at) => {
    const from = drawn[at]!;
    // An empty canvas cannot be a source.
    if (from.width && from.height) canvas.getContext('2d')?.drawImage(from, 0, 0);
  });
  host.append(copy);
  return host;
}

/**
 * Shows the old step on its way out, on top of the part that scrolls. Call it before the page
 * changes to the new step. The copy goes away when its motion ends. If it has no motion (reduced
 * motion, or a browser with no style sheet yet), it goes away before the browser paints it.
 *
 * It returns a function that removes the copy at once: for the next change of step, and for the
 * end of the step screen.
 */
export function leaveStep(panes: HTMLElement, move: Move): () => void {
  const page = panes.parentElement;
  if (!page) return () => {};
  const host = copyStep(panes, move, panes.getBoundingClientRect());
  page.append(host);
  // The copy shows the same part of the step as the page did. Its wrapper is the box that
  // scrolls: the copy in it is as high as its content.
  host.scrollTop = panes.scrollTop;
  const remove = (): void => host.remove();
  const running = animationsOf(host, true);
  if (running.length === 0) remove();
  // A motion that the browser cancels (the copy goes away) rejects: nothing is left to do then.
  else void Promise.all(running.map((animation) => animation.finished)).then(remove, remove);
  return remove;
}
