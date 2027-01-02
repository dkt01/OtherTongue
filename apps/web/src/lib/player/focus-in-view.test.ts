import { afterEach, describe, expect, it, vi } from 'vitest';
import { show, showFocused, showMessage } from './focus-in-view';

const NEAREST = { block: 'nearest', inline: 'nearest' };
const START = { block: 'start', inline: 'nearest' };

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

/**
 * A part that scrolls, with an answer choice in it: a label (the card) around an input and a text.
 * `calls` has each scroll into view, in order. `heights` gives the height of the card, and the
 * inner height of the part, in px. Without them, each height is 0, as in a page with no layout.
 */
function mountChoice(type: string, heights?: { card: number; part: number; cuts?: boolean }) {
  const part = document.createElement('div');
  const card = document.createElement('label');
  const input = document.createElement('input');
  input.type = type;
  card.append(input, 'older sister');
  part.append(card);
  document.body.append(part);
  if (heights) {
    part.style.overflowY = heights.cuts === false ? 'visible' : 'auto';
    Object.defineProperty(part, 'clientHeight', { value: heights.part });
    vi.spyOn(card, 'getBoundingClientRect').mockReturnValue({ height: heights.card } as DOMRect);
  }
  const calls: [string, unknown][] = [];
  for (const [name, element] of [
    ['card', card],
    ['input', input],
  ] as const) {
    vi.spyOn(element, 'scrollIntoView').mockImplementation((how) => void calls.push([name, how]));
  }
  return { card, input, calls };
}

afterEach(() => {
  document.body.replaceChildren();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('show', () => {
  it('scrolls the control into view with the smallest scroll, in each direction', () => {
    const { button, scroll } = mount();
    show(button);
    expect(scroll).toHaveBeenCalledExactlyOnceWith(NEAREST);
  });

  it.each(['radio', 'checkbox'])(
    'shows the card of a %s: the label around it, which has the focus ring',
    (type) => {
      const { input, calls } = mountChoice(type);
      show(input);
      expect(calls).toEqual([['card', NEAREST]]);
    },
  );

  it('shows a radio button itself if no label is around it', () => {
    const { card, input, calls } = mountChoice('radio');
    card.replaceWith(input);
    show(input);
    expect(calls).toEqual([['input', NEAREST]]);
  });

  it('shows a text field itself, also in a label', () => {
    const { input, calls } = mountChoice('text');
    show(input);
    expect(calls).toEqual([['input', NEAREST]]);
  });

  it('shows only the card if the card is as high as the part that scrolls, or lower', () => {
    // The browser gives the height of the part as a whole number: 300.4 px shows as 300.
    const { input, calls } = mountChoice('radio', { card: 300.4, part: 300 });
    show(input);
    expect(calls).toEqual([['card', NEAREST]]);
  });

  it('shows the start of a card that is higher than the part that scrolls, then the radio button', () => {
    const { input, calls } = mountChoice('radio', { card: 302, part: 300 });
    show(input);
    expect(calls).toEqual([
      ['card', NEAREST],
      ['card', START],
      ['input', NEAREST],
    ]);
  });

  it('shows the start of a card that is higher than the window, then the radio button', () => {
    vi.stubGlobal('innerHeight', 568);
    const { input, calls } = mountChoice('radio', { card: 600, part: 900 });
    show(input);
    expect(calls).toEqual([
      ['card', NEAREST],
      ['card', START],
      ['input', NEAREST],
    ]);
  });

  it('does not count a lower part that does not cut its content', () => {
    const { input, calls } = mountChoice('radio', { card: 302, part: 300, cuts: false });
    show(input);
    expect(calls).toEqual([['card', NEAREST]]);
  });
});

describe('showMessage', () => {
  /** A text on a lesson page, which has the attribute of the pinned parts or does not. */
  function mountText(pinned?: 'true' | 'false') {
    const lesson = document.createElement('main');
    if (pinned) lesson.setAttribute('data-pinned', pinned);
    const part = document.createElement('div');
    const text = document.createElement('p');
    part.append(text);
    lesson.append(part);
    document.body.append(lesson);
    const scroll = vi.spyOn(text, 'scrollIntoView').mockImplementation(() => {});
    return { text, scroll };
  }

  it('brings the text into view with the smallest scroll while the bars are pinned', () => {
    const { text, scroll } = mountText('true');
    showMessage(text);
    expect(scroll).toHaveBeenCalledExactlyOnceWith(NEAREST);
  });

  it('puts the text at the start of the window while nothing is pinned, so that the button below it shows', () => {
    const { text, scroll } = mountText('false');
    showMessage(text);
    expect(scroll).toHaveBeenCalledExactlyOnceWith(START);
  });

  it('uses the smallest scroll on a page that has no pinned parts', () => {
    const { text, scroll } = mountText();
    showMessage(text);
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

  it('shows the card of an answer choice that gets the focus from the keyboard', () => {
    const { card, input, calls } = mountChoice('radio');
    const lesson = document.createElement('main');
    card.parentElement!.replaceWith(lesson);
    lesson.append(card);
    lesson.addEventListener('focusin', showFocused);
    const matches = input.matches.bind(input);
    vi.spyOn(input, 'matches').mockImplementation(
      (selector) => selector === ':focus-visible' || matches(selector),
    );
    input.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
    expect(calls).toEqual([['card', NEAREST]]);
  });

  it('does nothing for a target that is not an element', () => {
    const event = new FocusEvent('focusin');
    Object.defineProperty(event, 'target', { value: document });
    expect(() => showFocused(event)).not.toThrow();
  });
});
