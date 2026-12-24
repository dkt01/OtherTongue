// The scroll keys of a page whose bars are pinned. A real browser checks them in the frame of the
// main pages (e2e/places.spec.ts).
import { afterEach, describe, expect, it } from 'vitest';
import { scrollTarget, sendScrollKey } from './scroll-keys';

const NO_MODIFIER = { shiftKey: false, altKey: false, ctrlKey: false, metaKey: false };
/** A box of 400 px with a page of 2000 px, at 800 px. */
const BOX = { scrollTop: 800, clientHeight: 400, scrollHeight: 2000 };

describe('scrollTarget', () => {
  it.each([
    ['ArrowDown', 840],
    ['ArrowUp', 760],
    // A page key keeps one eighth of the box in view.
    ['PageDown', 1150],
    ['PageUp', 450],
    [' ', 1150],
    ['End', 1600],
    ['Home', 0],
  ])('scrolls for the key "%s"', (key, to) => {
    expect(scrollTarget({ key, ...NO_MODIFIER }, BOX)).toBe(to);
  });

  it('scrolls up for Shift and Space', () => {
    expect(scrollTarget({ key: ' ', ...NO_MODIFIER, shiftKey: true }, BOX)).toBe(450);
  });

  it('stops at the start and at the end of the page', () => {
    expect(scrollTarget({ key: 'PageUp', ...NO_MODIFIER }, { ...BOX, scrollTop: 100 })).toBe(0);
    expect(scrollTarget({ key: 'ArrowDown', ...NO_MODIFIER }, { ...BOX, scrollTop: 1590 })).toBe(
      1600,
    );
  });

  it.each(['a', 'Enter', 'Tab', 'ArrowLeft', 'ArrowRight', 'Escape'])(
    'does not scroll for the key "%s"',
    (key) => {
      expect(scrollTarget({ key, ...NO_MODIFIER }, BOX)).toBeNull();
    },
  );

  it.each([
    ['Alt', { altKey: true }, 'ArrowUp'],
    ['Control', { ctrlKey: true }, 'End'],
    ['Meta', { metaKey: true }, 'ArrowDown'],
    ['Shift', { shiftKey: true }, 'ArrowDown'],
  ])('leaves a key with %s to the browser', (_name, modifier, key) => {
    expect(scrollTarget({ key, ...NO_MODIFIER, ...modifier }, BOX)).toBeNull();
  });
});

describe('sendScrollKey', () => {
  let root: HTMLElement;
  let box: HTMLElement;

  /** The frame of a page: a bar with a link and a field, and the box that scrolls. */
  function frame() {
    root = document.body.appendChild(document.createElement('div'));
    root.innerHTML =
      '<nav><a href="/">Learn</a><input /><button>Help</button></nav>' +
      '<main><a href="/lesson">Lesson</a></main>';
    box = root.querySelector('main')!;
    size(box, 400, 2000);
  }

  function size(element: Element, clientHeight: number, scrollHeight: number) {
    Object.defineProperty(element, 'clientHeight', { value: clientHeight });
    Object.defineProperty(element, 'scrollHeight', { value: scrollHeight });
  }

  /** Sends the key from `target`, as the window gets it. True if the page took the key. */
  function press(target: Element, key: string, prevented = false): boolean {
    const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true });
    Object.defineProperty(event, 'target', { value: target });
    if (prevented) event.preventDefault();
    sendScrollKey(event, root, box);
    return !prevented && event.defaultPrevented;
  }

  afterEach(() => root.remove());

  it('scrolls the box for a key with the focus on no control', () => {
    frame();
    expect(press(document.body, 'PageDown')).toBe(true);
    expect(box.scrollTop).toBe(350);
    expect(press(document.documentElement, 'ArrowDown')).toBe(true);
    expect(box.scrollTop).toBe(390);
  });

  it('scrolls the box for a key on a link of a bar', () => {
    frame();
    expect(press(root.querySelector('nav a')!, ' ')).toBe(true);
    expect(box.scrollTop).toBe(350);
  });

  it('leaves a key in the box to the browser, which scrolls the box', () => {
    frame();
    expect(press(root.querySelector('main a')!, 'PageDown')).toBe(false);
    expect(press(box, 'PageDown')).toBe(false);
    expect(box.scrollTop).toBe(0);
  });

  it('leaves a key to a control that uses it', () => {
    frame();
    expect(press(root.querySelector('input')!, 'ArrowDown')).toBe(false);
    expect(press(root.querySelector('button')!, ' ')).toBe(false);
    expect(box.scrollTop).toBe(0);
  });

  it('leaves a key that another handler took', () => {
    frame();
    expect(press(document.body, 'PageDown', true)).toBe(false);
    expect(box.scrollTop).toBe(0);
  });

  it('leaves a key of a control outside the frame, for example of a dialog', () => {
    frame();
    const outside = document.body.appendChild(document.createElement('a'));
    expect(press(outside, 'PageDown')).toBe(false);
    expect(box.scrollTop).toBe(0);
    outside.remove();
  });

  it('leaves a key in a bar that scrolls by itself', () => {
    frame();
    const rail = root.querySelector('nav')!;
    rail.style.overflowY = 'auto';
    size(rail, 100, 300);
    expect(press(rail.querySelector('a')!, 'ArrowDown')).toBe(false);
    expect(box.scrollTop).toBe(0);
  });

  it('does not take a key that does not scroll', () => {
    frame();
    expect(press(document.body, 'Enter')).toBe(false);
    expect(box.scrollTop).toBe(0);
  });
});
