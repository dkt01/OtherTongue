// The marks that the lesson player leaves for the path when the learner leaves a lesson.
import { afterEach, describe, expect, it } from 'vitest';

import { FRESH_ATTRIBUTE, markReturn, RETURN_ATTRIBUTE } from './return-motion';

const root = document.documentElement;

/** Puts the tile of a lesson into the page, as the path does some frames after it shows. */
function showTile(lessonId: string) {
  const tile = document.createElement('a');
  tile.dataset.focus = `row-${lessonId}`;
  document.body.append(tile);
  return tile;
}

/** The observer of the module gets the change in a later task. */
const observed = () => new Promise((resolve) => setTimeout(resolve));

const press = () => document.body.dispatchEvent(new Event('pointerdown', { bubbles: true }));

/** Gives the page these motions, as a browser that has the style sheet does. */
function withMotions(list: () => unknown[]) {
  Object.defineProperty(document, 'getAnimations', { value: list, configurable: true });
}

afterEach(() => {
  // No motion runs, so the press ends the marks of the test at once.
  delete (document as { getAnimations?: unknown }).getAnimations;
  press();
  document.body.innerHTML = '';
});

describe('markReturn', () => {
  it('says "done" after the lesson end, and marks the tile of the lesson when it shows', async () => {
    markReturn('greetings-1', true);
    expect(root.getAttribute(RETURN_ATTRIBUTE)).toBe('done');

    const other = showTile('greetings-2');
    const tile = showTile('greetings-1');
    await observed();

    expect(tile.hasAttribute(FRESH_ATTRIBUTE)).toBe(true);
    expect(other.hasAttribute(FRESH_ATTRIBUTE)).toBe(false);
  });

  it('says "left" for a lesson that did not end, and marks no tile', async () => {
    markReturn('greetings-1', false);
    expect(root.getAttribute(RETURN_ATTRIBUTE)).toBe('left');

    const tile = showTile('greetings-1');
    await observed();

    expect(tile.hasAttribute(FRESH_ATTRIBUTE)).toBe(false);
  });

  it('removes the marks at the next press', async () => {
    markReturn('greetings-1', true);
    const tile = showTile('greetings-1');
    await observed();

    press();

    expect(root.hasAttribute(RETURN_ATTRIBUTE)).toBe(false);
    expect(tile.hasAttribute(FRESH_ATTRIBUTE)).toBe(false);
  });

  it('removes the marks at the next key', () => {
    markReturn('greetings-1', false);
    document.body.dispatchEvent(new Event('keydown', { bubbles: true }));
    expect(root.hasAttribute(RETURN_ATTRIBUTE)).toBe(false);
  });

  it('removes the marks at an activation with no press and no key', () => {
    markReturn('greetings-1', false);
    document.body.dispatchEvent(new Event('click', { bubbles: true }));
    expect(root.hasAttribute(RETURN_ATTRIBUTE)).toBe(false);
  });

  it('removes the marks at a step in the history of the browser', () => {
    markReturn('greetings-1', false);
    window.dispatchEvent(new Event('popstate'));
    expect(root.hasAttribute(RETURN_ATTRIBUTE)).toBe(false);
  });

  it('keeps the marks while a motion runs, also a motion that started after the press', async () => {
    const motion = (playState: string) => {
      let end: () => void = () => {};
      const finished = new Promise<void>((resolve) => (end = resolve));
      return { playState, finished, end };
    };
    const first = motion('running');
    const second = motion('running');
    const list = [first, motion('finished')];
    withMotions(() => list);
    markReturn('greetings-1', true);
    const tile = showTile('greetings-1');
    await observed();

    press();
    expect(root.getAttribute(RETURN_ATTRIBUTE)).toBe('done');
    expect(tile.hasAttribute(FRESH_ATTRIBUTE)).toBe(true);

    // The first motion ends, and a motion of a new page runs.
    first.playState = 'finished';
    list.push(second);
    first.end();
    await observed();
    expect(root.getAttribute(RETURN_ATTRIBUTE)).toBe('done');

    second.playState = 'finished';
    second.end();
    await observed();
    expect(root.hasAttribute(RETURN_ATTRIBUTE)).toBe(false);
    expect(tile.hasAttribute(FRESH_ATTRIBUTE)).toBe(false);
  });

  it('does not remove the mark of a later return when the motions of an earlier one end', async () => {
    let end: () => void = () => {};
    const motion = {
      playState: 'running',
      finished: new Promise<void>((resolve) => (end = resolve)),
    };
    withMotions(() => [motion]);
    markReturn('greetings-1', false);
    press();

    markReturn('greetings-2', true);
    motion.playState = 'finished';
    end();
    await observed();

    expect(root.getAttribute(RETURN_ATTRIBUTE)).toBe('done');
  });

  it('marks no tile that shows after the marks went away', async () => {
    markReturn('greetings-1', true);
    press();

    const tile = showTile('greetings-1');
    await observed();

    expect(tile.hasAttribute(FRESH_ATTRIBUTE)).toBe(false);
  });

  it('starts again for the next lesson: the marks of the lesson before go away', async () => {
    markReturn('greetings-1', true);
    const first = showTile('greetings-1');
    await observed();

    markReturn('greetings-2', false);

    expect(first.hasAttribute(FRESH_ATTRIBUTE)).toBe(false);
    expect(root.getAttribute(RETURN_ATTRIBUTE)).toBe('left');
    // One press ends the marks of the second lesson, and the listener of the first is gone.
    press();
    expect(root.hasAttribute(RETURN_ATTRIBUTE)).toBe(false);
  });
});
