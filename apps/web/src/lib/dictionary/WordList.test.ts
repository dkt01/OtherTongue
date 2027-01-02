/** The DOM of the word list (spec dictionary.md sections 9 and 16.3). */
import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Word } from './data';
import type { Visit } from './view';
import { wordList } from './word-list';
import WordList, { listStatus } from './WordList.svelte';

/** A learned, agent-checked word has both tags: the row with the most elements. */
const words = (count: number) =>
  Array.from({ length: count }, (_, i): Word => ({
    id: `scale-${i}`,
    script: 'పదం',
    romanization_iso15919: 'padaṁ',
    romanization_casual: [`${String.fromCharCode(97 + (i % 26))}${i}`],
    gloss_en: ['word'],
    part_of_speech: 'noun',
    verification: 'agent-checked',
  }));

/** The landing page, from a place or a link. */
const LIST: Visit = { entryId: null, how: 'link' };

let app: ReturnType<typeof mount> | undefined;
const scrollIntoView = Element.prototype.scrollIntoView;
afterEach(() => {
  vi.restoreAllMocks();
  Element.prototype.scrollIntoView = scrollIntoView;
  if (app) void unmount(app);
  app = undefined;
  document.body.innerHTML = '';
  history.replaceState(null, '');
  vi.useRealTimers();
});

function show(count: number, onlyLearned: boolean, target: Element = document.body) {
  const all = words(count);
  const { groups } = wordList(all, new Set(all.map((word) => word.id)), onlyLearned);
  app = mount(WordList, {
    target,
    props: { groups, onlyLearned, visit: LIST, onopen: () => {}, onshowall: () => {} },
  });
  flushSync();
}
const rows = () => document.querySelectorAll('.letter-part li').length;
const elements = (element: Element) => 1 + element.querySelectorAll('*').length;
/** The heading button of a letter. */
const headButton = (letter: string) =>
  [...document.querySelectorAll<HTMLElement>('.letter-part h2 button')].find(
    (button) => button.querySelector('.letter')!.textContent === letter,
  )!;
/** The name of a letter control, then its letter and its count in view. */
const names = (control: Element) =>
  ['.visually-hidden', '.letter', '.count'].map((part) => control.querySelector(part)!.textContent);
const press = (control: HTMLElement) => {
  control.dispatchEvent(new MouseEvent('click', { bubbles: true }));
  flushSync();
};
/**
 * A press of a pointer that starts on one element and ends on a second one. The scrim is the
 * backdrop of the dialog, so a place on the scrim gives the dialog.
 */
function pressScrim(start: Element, end: Element, button = 0) {
  start.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, button }));
  end.dispatchEvent(new MouseEvent('mouseup', { bubbles: true, button }));
  // The `click` of such a press is on the element that holds the 2 elements. Only the main
  // button gives a `click`.
  if (button) return;
  (start.contains(end) ? start : end).dispatchEvent(new MouseEvent('click', { bubbles: true }));
}
/** The focus comes to a control. The test page has no layout, so the test says how it came. */
const focusIn = (control: Element) =>
  control.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
/** Says if a control that has the focus got it from the keyboard (`:focus-visible`). */
function focusFrom(source: 'keyboard' | 'pointer') {
  const matches = Element.prototype.matches;
  vi.spyOn(Element.prototype, 'matches').mockImplementation(function (this: Element, selector) {
    return selector === ':focus-visible' ? source === 'keyboard' : matches.call(this, selector);
  });
}

describe('the word list', () => {
  it('says the count and the order', () => {
    const of = (count: number, onlyLearned: boolean) =>
      listStatus({ count, learnedDigit: false }, onlyLearned);
    expect(of(54, true)).toBe('54 learned words, A to Z.');
    expect(of(1, true)).toBe('1 learned word, A to Z.');
    expect(of(278, false)).toBe('278 words, A to Z.');
    expect(of(1, false)).toBe('1 word, A to Z.');
    // A pack with no word has no message and no list.
    expect(of(0, false)).toBe('');
  });

  it('says why a learned list has no word, with no zero', () => {
    expect(listStatus({ count: 0, learnedDigit: false }, true)).toBe(
      'You have no learned words yet. Words that you learn in a lesson come here.',
    );
    expect(listStatus({ count: 0, learnedDigit: true }, true)).toBe(
      'No learned words to show here yet. Words that you learn in a lesson come here.',
    );
  });

  it('has only "Show all words" for a learned list with no word', () => {
    show(0, true);
    expect(document.body.textContent!.trim()).toBe('Show all words');
    expect(document.querySelectorAll('button')).toHaveLength(1);
  });

  it('plays the entrance on the first 8 parts, one time for each history entry', () => {
    const entering = () =>
      [...document.querySelectorAll<HTMLElement>('.enter')].map(
        (part) => `${part.localName} ${part.style.getPropertyValue('--_i')}`,
      );
    show(20, false);
    expect(entering()).toEqual(['h2 0', 'li 1', 'h2 2', 'li 3', 'h2 4', 'li 5', 'h2 6', 'li 7']);
    // A press ends it, so a list that comes back into view does not move.
    document
      .querySelector('a.result')!
      .addEventListener('click', (event) => event.preventDefault());
    document.querySelector<HTMLElement>('a.result')!.click();
    expect(entering()).toEqual([]);

    void unmount(app!);
    document.body.innerHTML = '';
    show(20, false);
    expect(entering()).toEqual([]);
  });

  it('says that it could not read the learned words, and not that there are none', () => {
    const empty = { count: 0, learnedDigit: false };
    expect(listStatus(empty, true, true)).toBe('Your learned words could not be read.');
    expect(listStatus(empty, false, true)).toBe('');
  });

  it('plays no entrance after a change that the history entry saved', () => {
    history.replaceState({ otDictionary: { query: '', shown: 50 } }, '');
    show(20, false);
    expect(document.querySelectorAll('.enter')).toHaveLength(0);
  });

  it('renders 5,000 words in steps of 20, with all headings from the first step', () => {
    vi.useFakeTimers();
    show(5000, false);
    expect(rows()).toBe(20);
    expect(document.querySelectorAll('h2')).toHaveLength(26);
    // All 26 letter lists are there from the first step, and later steps only add words to them. So
    // the count at each step reads only these lists. rows() reads the whole page, so 250 calls of it
    // take most of the time of the test.
    const lists = [...document.querySelectorAll('.letter-part ul')];
    const inLists = () => lists.reduce((sum, list) => sum + list.childElementCount, 0);
    let before = inLists();
    expect(before).toBe(20);
    // One timer is one step: a task of its own.
    while (vi.getTimerCount() > 0) {
      vi.advanceTimersToNextTimer();
      flushSync();
      const now = inLists();
      expect(now - before).toBeLessThanOrEqual(20);
      before = now;
    }
    expect(before).toBe(5000);
    expect(rows()).toBe(5000);
    expect(document.querySelector('.word-list')!.classList).not.toContain('loading');
  }, 60_000);

  it('keeps each word within 16 elements and each letter part within 12', () => {
    show(20, false);
    const items = [...document.querySelectorAll('li')];
    for (const item of items) expect(elements(item)).toBeLessThanOrEqual(16);
    for (const part of document.querySelectorAll('.letter-part')) {
      const inRows = [...part.querySelectorAll('li')].reduce((sum, li) => sum + elements(li), 0);
      expect(elements(part) - inRows).toBeLessThanOrEqual(12);
    }
    expect(items[0]!.textContent).toContain('Learned');
  });

  it('makes each letter heading a button from 20 words, and plain text below that', () => {
    show(20, false);
    const headings = [...document.querySelectorAll('.letter-part h2')];
    expect(headings).toHaveLength(20);
    for (const heading of headings) {
      // One button fills the heading. Its name is the text that is not in view.
      expect(heading.children).toHaveLength(1);
      expect(heading.firstElementChild!.localName).toBe('button');
      expect(heading.querySelector('[aria-label]')).toBeNull();
    }
    expect(names(headings[0]!)).toEqual(['Letter A, 1 word. Go to a letter', 'A', '1 word']);
    expect(headings[0]!.querySelector('.go')!.textContent!.trim()).toBe('Go to a letter');
    expect(document.querySelector('dialog')).toBeNull();

    void unmount(app!);
    document.body.innerHTML = '';
    show(19, false);
    expect(document.querySelectorAll('button')).toHaveLength(0);
    expect(document.body.textContent).not.toContain('Go to a letter');
    expect(names(document.querySelector('.letter-part h2')!)).toEqual([
      'Letter A, 1 word',
      'A',
      '1 word',
    ]);
  });

  it('opens the sheet with each letter and its count, and marks the letter that opened it', () => {
    show(60, false);
    press(headButton('C'));
    const dialog = document.querySelector('dialog')!;
    expect(dialog.open).toBe(true);
    expect(dialog.getAttribute('aria-labelledby')).toBe(dialog.querySelector('h2')!.id);
    expect(dialog.querySelector('h2')!.textContent).toBe('Go to a letter');
    const buttons = [...dialog.querySelectorAll('button')];
    // "Close" is the first control. Then one button for each letter, from A to Z.
    expect(buttons[0]!.textContent).toBe('Close');
    expect(buttons.slice(1).map((button) => names(button))).toEqual(
      Array.from({ length: 26 }, (_, i) => {
        const letter = String.fromCharCode(65 + i);
        const count = i < 8 ? '3 words' : '2 words';
        return [`Letter ${letter}, ${count}`, letter, count];
      }),
    );
    expect(
      buttons.filter((button) => button.getAttribute('aria-current') === 'true').map(names),
    ).toEqual([['Letter C, 3 words', 'C', '3 words']]);
    expect(dialog.querySelector('[aria-label]')).toBeNull();
  });

  it('closes the sheet and gives the focus back to the heading, with no scroll', () => {
    show(60, false);
    const focus = vi.spyOn(HTMLElement.prototype, 'focus');
    for (const close of [
      () => press(document.querySelector<HTMLElement>('dialog .bar button')!),
      // The Escape key closes a modal dialog in a browser.
      () => document.querySelector('dialog')!.close(),
      () => pressScrim(document.querySelector('dialog')!, document.querySelector('dialog')!),
    ]) {
      press(headButton('C'));
      focus.mockClear();
      close();
      flushSync();
      expect(document.querySelector('dialog')).toBeNull();
      expect(focus.mock.contexts).toEqual([headButton('C')]);
      expect(focus.mock.calls).toEqual([[{ preventScroll: true }]]);
    }
  });

  it('keeps the sheet open after a press that does not start and end on the scrim', () => {
    show(60, false);
    press(headButton('C'));
    const dialog = document.querySelector('dialog')!;
    const title = dialog.querySelector('h2')!;
    // The target of a press on the scrim is the dialog. A press that starts in the sheet and ends
    // on the scrim has a `click` on the dialog also.
    pressScrim(title, dialog);
    pressScrim(dialog, title);
    // A press on the scrim with the second button or the middle button.
    pressScrim(dialog, dialog, 2);
    pressScrim(dialog, dialog, 1);
    flushSync();
    expect(dialog.open).toBe(true);
  });

  it('moves the list only for a focus that comes from the keyboard', () => {
    show(60, false);
    const scroll = vi.fn();
    Element.prototype.scrollIntoView = scroll;
    const row = document.querySelector<HTMLElement>('a.result')!;
    const part = row.closest<HTMLElement>('.letter-part')!;

    // A press of a pointer does not move the list under the pointer.
    focusFrom('pointer');
    focusIn(row);
    expect(scroll).not.toHaveBeenCalled();
    expect(part.style.getPropertyValue('--_head')).toBe('');

    // From the keyboard, the row asks for the nearest place, and its letter part gets the height of
    // its heading for the style sheet.
    vi.restoreAllMocks();
    focusFrom('keyboard');
    focusIn(row);
    expect(scroll.mock.contexts).toEqual([row]);
    expect(scroll.mock.calls).toEqual([[{ block: 'nearest' }]]);
    expect(part.style.getPropertyValue('--_head')).toBe('0px');
    // The number of the words of the letter stays in the style of the part.
    expect(part.style.getPropertyValue('--_words')).toBe('3');
  });

  it('does not move the list when the sheet closes with the Escape key', () => {
    show(60, false);
    press(headButton('C'));
    const scroll = vi.fn();
    Element.prototype.scrollIntoView = scroll;
    focusFrom('keyboard');
    // In a browser, a heading button that takes the focus gets the event.
    vi.spyOn(HTMLElement.prototype, 'focus').mockImplementation(function (this: HTMLElement) {
      focusIn(this);
    });
    const dialog = document.querySelector('dialog')!;
    // A control of the open sheet asks for the nearest place.
    focusIn(dialog.querySelector('li button')!);
    expect(scroll).toHaveBeenCalledTimes(1);
    scroll.mockClear();

    // The heading button takes the focus again, with `preventScroll`.
    dialog.close();
    flushSync();
    expect(document.querySelector('dialog')).toBeNull();
    expect(scroll).not.toHaveBeenCalled();
    // After the close, the heading button is a control as each other one.
    focusIn(headButton('C'));
    expect(scroll.mock.contexts).toEqual([headButton('C')]);
  });

  it('shows the rows of a far letter in the task of the jump, and gives its heading the focus', () => {
    vi.useFakeTimers();
    // In `main`, as in the page shell: after a jump, the list holds its place there when the last
    // rows come.
    document.body.innerHTML = '<main></main>';
    show(5000, false, document.querySelector('main')!);
    const scroll = vi.fn();
    Element.prototype.scrollIntoView = scroll;
    const focus = vi.spyOn(HTMLElement.prototype, 'focus');
    const part = (letter: string) => headButton(letter).closest('.letter-part')!;
    expect(part('X').querySelectorAll('li')).toHaveLength(0);

    press(headButton('A'));
    press(
      [...document.querySelectorAll<HTMLElement>('dialog li button')].find(
        (button) => button.querySelector('.letter')!.textContent === 'X',
      )!,
    );
    flushSync();
    // No step ran: the timer of the next step still waits.
    expect(vi.getTimerCount()).toBe(1);
    // The first word of the letter and the 20 rows after it. No part before the letter got rows.
    expect(part('X').querySelectorAll('li')).toHaveLength(21);
    expect(part('W').querySelectorAll('li')).toHaveLength(0);
    expect(rows()).toBe(41);
    // The part moves, not its heading. The focus does not move the list a second time.
    const toTop = scroll.mock.calls.flatMap((call, index) =>
      call.length ? [] : [scroll.mock.contexts[index]],
    );
    expect(toTop).toEqual([part('X')]);
    // A control that gets the focus from the keyboard asks only for the nearest place: a control
    // in view does not move the list.
    for (const call of scroll.mock.calls) {
      if (call.length) expect(call).toEqual([{ block: 'nearest' }]);
    }
    expect(document.querySelector('dialog')).toBeNull();
    expect(focus.mock.contexts.at(-1)).toBe(headButton('X'));
    expect(focus.mock.calls.at(-1)).toEqual([{ preventScroll: true }]);

    // The steps go on, and each row is in the page one time.
    while (vi.getTimerCount() > 0) {
      vi.advanceTimersToNextTimer();
      flushSync();
    }
    expect(rows()).toBe(5000);
  }, 60_000);

  it('gives a letter with few words the rows of the next letters also', () => {
    vi.useFakeTimers();
    show(60, false);
    Element.prototype.scrollIntoView = () => {};
    const count = (letter: string) =>
      headButton(letter).closest('.letter-part')!.querySelectorAll('li').length;
    // The first step has 20 rows: the letters A to F and 2 words of G.
    expect([count('G'), count('H'), count('X')]).toEqual([2, 0, 0]);
    press(headButton('A'));
    press(
      [...document.querySelectorAll<HTMLElement>('dialog li button')].find(
        (button) => button.querySelector('.letter')!.textContent === 'S',
      )!,
    );
    flushSync();
    // 21 rows from the first word of S: 2 words for each letter from S to Z, and no more words.
    expect([count('R'), count('S'), count('T'), count('Z')]).toEqual([0, 2, 2, 2]);
    expect(rows()).toBe(20 + 16);
  });

  it('ends a learned list with the text and "Show all words", with no tag "Learned"', () => {
    show(2, true);
    expect(document.body.textContent).toContain('Words that you learn in a lesson come here.');
    expect(document.querySelector('button')!.textContent!.trim()).toBe('Show all words');
    expect(document.querySelector('li')!.textContent).not.toContain('Learned');
  });
});
