/**
 * Browser history for the steps of one lesson, so that the system back gesture works like "Back"
 * (design option C, "Back inside a lesson").
 *
 * The entry at depth 0 is the start screen. The entry at depth `n` shows step `n - 1`. Entries are
 * added when the learner presses a button, because a browser can skip an entry that a page adds
 * without a user action. So a back gesture that must not leave is undone with `go`, not with a
 * new entry.
 */
export interface LessonHistoryPlace {
  /** An open dialog. A back gesture closes it. */
  dialogOpen(): boolean;
  closeDialog(): void;
  /** The end screen. A back gesture goes to the path. */
  ended(): boolean;
  /** Shows a step. */
  showStep(view: number): void;
  /** Back on step 1: asks before the learner leaves. */
  askToLeave(): void;
  /** The history is at depth 0 again, and the player can close. */
  left(): void;
}

type BrowserHistory = Pick<History, 'pushState' | 'replaceState' | 'go'>;

const KEY = 'otLessonDepth';

function depthOf(state: unknown): number {
  const depth = (state as Record<string, unknown> | null)?.[KEY];
  return typeof depth === 'number' ? depth : 0;
}

export function createLessonHistory(history: BrowserHistory, place: LessonHistoryPlace) {
  /** The depth that matches the screen. */
  let depth = 0;
  /** The depth of the furthest step of this run. A restart leaves later entries behind. */
  let furthest = 0;
  let leaving = false;
  history.replaceState({ [KEY]: 0 }, '');

  /** Moves the browser to `target`. The `popstate` that follows then changes nothing. */
  function moveTo(target: number) {
    if (target === depth) return;
    const delta = target - depth;
    depth = target;
    history.go(delta);
  }

  return {
    /** The screen now shows step `view`, by a button press. */
    reached(view: number) {
      furthest = Math.max(furthest, view + 1);
      while (depth < view + 1) {
        depth += 1;
        history.pushState({ [KEY]: depth }, '');
      }
    },
    /** The "Back" button. The browser then sends `popstate`. */
    back() {
      history.go(-1);
    },
    /** "Do the lesson again": the screen shows step 1. */
    restart() {
      furthest = 1;
      moveTo(1);
    },
    /** Leaves the lesson. `left` is called when the history is ready. */
    leave() {
      leaving = true;
      if (depth === 0) place.left();
      else history.go(-depth);
    },
    popped(state: unknown) {
      const to = depthOf(state);
      if (leaving) {
        if (to === 0) place.left();
        return;
      }
      if (to === depth) return;
      const from = depth;
      depth = to;
      if (from === 0) {
        // Forward from the start screen, for example after a restart. There is no step to show.
        moveTo(0);
      } else if (to > furthest) {
        // Forward to a step of an earlier run. This run has not reached it.
        moveTo(furthest);
        if (furthest > from) place.showStep(furthest - 1);
      } else if (to > from) {
        place.showStep(to - 1);
      } else if (place.dialogOpen()) {
        moveTo(from);
        place.closeDialog();
      } else if (place.ended()) {
        leaving = true;
        if (to === 0) place.left();
        else history.go(-to);
      } else if (to === 0) {
        moveTo(1);
        place.askToLeave();
      } else {
        place.showStep(to - 1);
      }
    },
  };
}
