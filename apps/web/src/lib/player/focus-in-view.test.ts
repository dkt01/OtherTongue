import { afterEach, describe, expect, it, vi } from 'vitest';
import { show, showFocused } from './focus-in-view';

const NEAREST = { block: 'nearest', inline: 'nearest' };

/** A lesson page with a button, and the handler on the page. */
function mount() {
  const lesson = document.createElement('main');
  const button = document.createElement('button');
  lesson.append(button);
  document.body.append(lesson);
  lesson.addEventListener('focusin', showFocused);
  const scroll = vi.spyOn(button, 'scrollIntoView').mockImplementation(() => {});
  const matches = vi.spyOn(button, 'matches');
  /** Says if the browser shows the focus ring: true after a key, false after a pointer press. */
  const ring = (on: boolean) =>
    matches.mockImplementation((selector) => on && selector === ':focus-visible');
  const focusIn = () => button.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
  return { lesson, button, scroll, ring, focusIn };
}

afterEach(() => {
  document.body.replaceChildren();
  vi.restoreAllMocks();
});

describe('show', () => {
  it('scrolls the control into view with the smallest scroll, in each direction', () => {
    const { button, scroll } = mount();
    show(button);
    expect(scroll).toHaveBeenCalledExactlyOnceWith(NEAREST);
  });
});

describe('showFocused', () => {
  it('shows a control that gets the focus from the keyboard', () => {
    const { scroll, ring, focusIn } = mount();
    ring(true);
    focusIn();
    expect(scroll).toHaveBeenCalledExactlyOnceWith(NEAREST);
  });

  it('does not scroll for a control that a pointer pressed', () => {
    const { scroll, ring, focusIn } = mount();
    ring(false);
    focusIn();
    expect(scroll).not.toHaveBeenCalled();
  });

  it('shows the control each time that it gets the focus', () => {
    const { scroll, ring, focusIn } = mount();
    ring(true);
    focusIn();
    focusIn();
    expect(scroll).toHaveBeenCalledTimes(2);
  });

  it('scrolls the control that got the focus, not the page that has the handler', () => {
    const { lesson, scroll, ring, focusIn } = mount();
    const page = vi.spyOn(lesson, 'scrollIntoView').mockImplementation(() => {});
    ring(true);
    focusIn();
    expect(scroll).toHaveBeenCalledTimes(1);
    expect(page).not.toHaveBeenCalled();
  });

  it('does nothing for a target that is not an element', () => {
    const event = new FocusEvent('focusin');
    Object.defineProperty(event, 'target', { value: document });
    expect(() => showFocused(event)).not.toThrow();
  });
});
