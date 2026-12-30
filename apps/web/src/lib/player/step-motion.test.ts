// The motion of a change of step: the direction, the start of the motion of a part that stays in
// the page, and the copy of the old step for its way out.
import { afterEach, describe, expect, it, vi } from 'vitest';

import { copyStep, LEAVING_CLASS, leaveStep, moveFrom, replayStage } from './step-motion';

/** A motion of the browser, with the 2 calls and the promise that the module uses. */
function fakeAnimation() {
  let end: () => void = () => {};
  let fail: (reason: Error) => void = () => {};
  const finished = new Promise<void>((resolve, reject) => {
    end = resolve;
    fail = reject;
  });
  return { currentTime: 250, play: vi.fn(), finished, end, fail };
}

/** A step in a lesson page: the part that scrolls, with the 2 parts of a step and a part of all steps. */
function page() {
  document.body.innerHTML = `
    <main class="lesson">
      <div class="panes" id="scroller" data-move="next">
        <div class="stim"><h1 id="title" tabindex="-1">New word</h1></div>
        <div class="resp" data-turn="back">
          <label for="answer">Answer</label>
          <input id="answer" name="choice" type="radio" checked />
        </div>
        <div class="helpers"><button type="button">English</button></div>
      </div>
      <div class="abar"><button type="button">Continue</button></div>
    </main>`;
  return document.querySelector<HTMLElement>('.panes')!;
}

/** Gives `element` these motions, as a browser that has the style sheet does. */
function withAnimations(element: Element, animations: unknown[]) {
  Object.defineProperty(element, 'getAnimations', { value: () => animations, configurable: true });
}

afterEach(() => {
  document.body.innerHTML = '';
  vi.restoreAllMocks();
});

describe('moveFrom', () => {
  it('comes from the right for a later step or word, and for the same one', () => {
    expect(moveFrom(0, 1)).toBe('next');
    expect(moveFrom(2, 7)).toBe('next');
    expect(moveFrom(3, 3)).toBe('next');
  });

  it('comes from the left after "Back"', () => {
    expect(moveFrom(1, 0)).toBe('back');
    expect(moveFrom(7, 2)).toBe('back');
  });
});

describe('replayStage', () => {
  it('starts the motion of the 2 parts of the step again, from its start', () => {
    const panes = page();
    const [stim, resp, helpers] = [...panes.children];
    const moves = [fakeAnimation(), fakeAnimation(), fakeAnimation()];
    withAnimations(stim!, [moves[0]]);
    withAnimations(resp!, [moves[1]]);
    withAnimations(helpers!, [moves[2]]);

    replayStage(panes);

    for (const move of moves.slice(0, 2)) {
      expect(move.currentTime).toBe(0);
      expect(move.play).toHaveBeenCalledOnce();
    }
    // A part that each step has does not move.
    expect(moves[2]!.currentTime).toBe(250);
    expect(moves[2]!.play).not.toHaveBeenCalled();
  });

  it('does nothing in a DOM with no motion', () => {
    const panes = page();
    for (const part of panes.children) {
      Object.defineProperty(part, 'getAnimations', { value: undefined, configurable: true });
    }
    expect(() => replayStage(panes)).not.toThrow();
  });
});

describe('copyStep', () => {
  const box = { top: 64, left: 0, width: 360, height: 500.5 };

  it('has the box of the part that scrolls, and says its direction', () => {
    const host = copyStep(page(), 'back', box);
    expect(host.className).toBe(LEAVING_CLASS);
    expect(host.dataset.move).toBe('back');
    expect(host.style.top).toBe('64px');
    expect(host.style.left).toBe('0px');
    expect(host.style.width).toBe('360px');
    expect(host.style.height).toBe('500.5px');
  });

  it('takes no input and is not in the accessibility tree', () => {
    const host = copyStep(page(), 'next', box);
    expect(host.inert).toBe(true);
    expect(host.getAttribute('aria-hidden')).toBe('true');
  });

  it('holds the step, with no id, no field name and no direction of its own', () => {
    const panes = page();
    const host = copyStep(panes, 'next', box);
    const copy = host.firstElementChild!;
    expect(copy.className).toBe('panes');
    expect(copy.textContent).toContain('New word');
    expect(copy.hasAttribute('data-move')).toBe(false);
    expect(host.querySelectorAll('[id], [name], [for], [data-turn]')).toHaveLength(0);
    // The page keeps its own.
    expect(panes.querySelector('#answer')?.getAttribute('name')).toBe('choice');
    expect(panes.dataset.move).toBe('next');
  });

  it('shows the lines that the learner traced: the copy of a canvas gets its picture', () => {
    const panes = page();
    const traced = document.createElement('canvas');
    traced.width = 200;
    traced.height = 120;
    const empty = document.createElement('canvas');
    empty.width = 0;
    panes.querySelector('.resp')!.append(traced, empty);
    const drawImage = vi.fn();
    const getContext = vi
      .spyOn(HTMLCanvasElement.prototype, 'getContext')
      .mockReturnValue({ drawImage } as unknown as CanvasRenderingContext2D);

    const host = copyStep(panes, 'next', box);

    const [copy] = host.querySelectorAll('canvas');
    expect(getContext.mock.contexts).toEqual([copy]);
    expect(drawImage).toHaveBeenCalledExactlyOnceWith(traced, 0, 0);
  });
});

describe('leaveStep', () => {
  it('removes the copy at once when it has no motion: reduced motion', () => {
    const panes = page();
    leaveStep(panes, 'next');
    expect(document.querySelector(`.${LEAVING_CLASS}`)).toBeNull();
  });

  it('keeps the copy in the lesson page until its motion ends', async () => {
    const panes = page();
    const move = fakeAnimation();
    vi.spyOn(HTMLElement.prototype, 'getAnimations').mockImplementation(function (
      this: HTMLElement,
    ) {
      return this.classList.contains(LEAVING_CLASS) ? [move as unknown as Animation] : [];
    });

    leaveStep(panes, 'next');

    const host = document.querySelector<HTMLElement>(`.${LEAVING_CLASS}`)!;
    // The last part of the page: the title of the new step stays the first `h1`.
    expect(host.parentElement).toBe(panes.parentElement);
    expect(host.nextElementSibling).toBeNull();
    move.end();
    await move.finished;
    await Promise.resolve();
    expect(host.isConnected).toBe(false);
  });

  it('removes the copy when the browser cancels its motion', async () => {
    const panes = page();
    const move = fakeAnimation();
    vi.spyOn(HTMLElement.prototype, 'getAnimations').mockReturnValue([
      move as unknown as Animation,
    ]);

    leaveStep(panes, 'back');
    move.fail(new Error('cancelled'));
    await move.finished.catch(() => {});
    await Promise.resolve();

    expect(document.querySelector(`.${LEAVING_CLASS}`)).toBeNull();
  });

  it('gives a function that removes the copy at once, for the next change of step', () => {
    const panes = page();
    vi.spyOn(HTMLElement.prototype, 'getAnimations').mockReturnValue([
      fakeAnimation() as unknown as Animation,
    ]);

    const end = leaveStep(panes, 'next');
    expect(document.querySelector(`.${LEAVING_CLASS}`)).not.toBeNull();
    end();
    expect(document.querySelector(`.${LEAVING_CLASS}`)).toBeNull();
  });

  it('does nothing for a part that is in no page', () => {
    const loose = document.createElement('div');
    expect(() => leaveStep(loose, 'next')()).not.toThrow();
  });
});
