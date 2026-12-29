/**
 * Helpers for the motion of the app (docs/design-standard/motion.md).
 *
 * The end-to-end tests run with reduced motion (playwright.config.ts), so that a test of the layout
 * never reads a part while it moves. A part then only fades. `motionEnd` waits for that fade.
 * motion.spec.ts turns the motion on.
 */
import { expect, type Page } from '@playwright/test';

/** One motion that started in the page: an animation or a transition. */
export interface Motion {
  /** The name of the keyframes, or `transition`. */
  name: string;
  /** The part that moves: its tag and its classes, for example `div.stim`. */
  on: string;
  /** The properties that change, in the order of the alphabet: `opacity transform`. */
  props: string;
  /** The transform of the first keyframe and of the middle keyframe, if it has them. */
  from: string;
  mid: string;
  /** The transform of the last keyframe. */
  to: string;
  /** The opacity of the first keyframe. */
  fromOpacity: string;
  /** The time of one run, and the time from the start to the end with the delay, in ms. */
  duration: number;
  end: number;
  easing: string;
  iterations: number;
  /** The element that had the focus when the motion started: its tag and its text. */
  focus: string;
  /** True if the part is in a part that takes no input (`inert`). */
  inert: boolean;
  /**
   * True if the part has a box. A part with no box (`display: contents`) shows no motion, although
   * the browser lists its animation.
   */
  box: boolean;
}

interface MotionWindow {
  otMotions?: Motion[];
  /** Records, and with `hold` stops, each motion that the watcher did not see yet. */
  otNoteMotions?: () => void;
}

/**
 * Records each motion that starts, from the first script of the page. Call it before `goto`. With
 * `hold`, each motion stops at its start: the page then shows the start state until `release`.
 */
export async function watchMotion(page: Page, { hold = false } = {}): Promise<void> {
  await page.addInitScript((stop) => {
    /** The start time of each motion that the list has, or `held` for one that `hold` stopped. */
    const seen = new WeakMap<Animation, number | null | 'held'>();
    const list: Motion[] = [];
    (window as MotionWindow).otMotions = list;
    const describe = (element: Element | null | undefined) =>
      element ? [element.localName, ...element.classList].join('.') : '';
    const record = (animation: Animation) => {
      const effect = animation.effect as KeyframeEffect;
      const frames = effect.getKeyframes();
      const props = new Set(frames.flatMap((frame) => Object.keys(frame)));
      for (const name of ['offset', 'computedOffset', 'easing', 'composite']) props.delete(name);
      const timing = effect.getComputedTiming();
      const target = effect.target;
      const active = document.activeElement;
      const at = (offset: number, name: string) =>
        String(frames.find((frame) => frame.computedOffset === offset)?.[name] ?? '');
      list.push({
        name: 'animationName' in animation ? String(animation.animationName) : 'transition',
        on: describe(target) + (effect.pseudoElement ?? ''),
        props: [...props].sort().join(' '),
        from: at(0, 'transform'),
        mid: at(0.5, 'transform'),
        to: at(1, 'transform'),
        fromOpacity: at(0, 'opacity'),
        duration: Number(timing.duration),
        end: Number(timing.endTime),
        easing: String(frames[0]?.easing ?? ''),
        iterations: Number(timing.iterations),
        focus: active ? `${active.localName}: ${active.textContent?.trim().slice(0, 40)}` : '',
        inert: !!target?.closest('[inert]'),
        box: !!target && target.getClientRects().length > 0,
      });
    };
    /** True for a motion that is new, and for one that the app started again. */
    const started = (animation: Animation): boolean => {
      const before = seen.get(animation);
      if (stop) return before === undefined || animation.playState === 'running';
      const now = animation.startTime === null ? null : Number(animation.startTime);
      seen.set(animation, now);
      if (before === undefined) return true;
      return typeof before === 'number' && now !== null && Math.abs(now - before) > 1;
    };
    const note = () => {
      for (const animation of document.getAnimations()) {
        if (!started(animation)) continue;
        record(animation);
        if (!stop) continue;
        seen.set(animation, 'held');
        animation.pause();
        animation.currentTime = 0;
      }
    };
    (window as MotionWindow).otNoteMotions = note;
    // A style change makes its motions before the next frame shows.
    const frame = () => {
      note();
      requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
    for (const type of ['animationstart', 'transitionrun']) {
      document.addEventListener(type, note, true);
    }
  }, hold);
}

/** The motions since the last call, or since the page loaded. */
export const takeMotions = (page: Page): Promise<Motion[]> =>
  page.evaluate(() => (window as MotionWindow).otMotions?.splice(0) ?? []);

/**
 * Lets each motion that `hold` stopped run to its end, also one that started after the last frame.
 * The watcher sees each motion first. It would otherwise find an ended motion that is new to it in
 * the next frame, stop it at its start, and leave the part there.
 */
export const release = (page: Page): Promise<void> =>
  page.evaluate(() => {
    (window as MotionWindow).otNoteMotions?.();
    for (const animation of document.getAnimations()) animation.finish();
  });

/**
 * Waits until no part of the page moves or fades. A scan of the contrast (axe) must not read a
 * part while it fades in: its text then has less contrast than at rest.
 */
export const motionEnd = (page: Page): Promise<void> =>
  page.evaluate(async () => {
    // A motion with no end does not count: the wait would have no end.
    const running = () =>
      document
        .getAnimations()
        .filter(
          (animation) =>
            (animation.playState === 'running' || animation.pending) &&
            Number.isFinite(animation.effect?.getComputedTiming().endTime ?? 0),
        );
    // A motion that ends can start the next one, so look again.
    for (let list = running(); list.length > 0; list = running()) {
      await Promise.all(list.map((animation) => animation.finished.catch(() => {})));
    }
  });

/** The loading blocks of Learn or Script, while the lessons load (Home.svelte). */
const HOME_LOADS = 'main > .contents > .page > [aria-hidden] > .skeleton';

/**
 * The page, when no part of it moves or fades: `new AxeBuilder({ page: await atRest(page) })`.
 *
 * Learn and Script show their title while the lessons load. The page that follows fades in. So a
 * test that waits for the title only can start its scan before that fade. This waits for that
 * page first.
 */
export async function atRest(page: Page): Promise<Page> {
  await expect(page.locator(HOME_LOADS)).toHaveCount(0);
  await motionEnd(page);
  return page;
}
