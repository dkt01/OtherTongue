/** The place of the word list in a history entry (spec dictionary.md section 16.5). */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  findWord,
  PLACE_KEY,
  placeNow,
  placeOf,
  positionOf,
  readPlace,
  rowOf,
  writePlace,
} from './place';

const html = document.documentElement;
/** The top of each element in the window, in px. An element that is not here is at 0. */
const tops = new Map<Element, number>();
let list: HTMLElement;

/**
 * A list in `main`, which starts 100 px below the top of the window. Each letter has a heading of
 * 40 px and rows of 90 px. `scrolled` px of the list are above the view.
 */
function show(letters: Record<string, string[]>, scrolled = 0) {
  document.body.innerHTML = '<main><div class="word-list"><a class="skip"></a></div></main>';
  const main = document.querySelector('main')!;
  list = main.querySelector<HTMLElement>('.word-list')!;
  main.scrollTop = scrolled;
  // `main` ends below the window. The window is 768 px high, so the visible part is 668 px high.
  main.dataset.bottom = '900';
  tops.clear();
  tops.set(main, 100);
  let top = 100 - scrolled;
  for (const [letter, ids] of Object.entries(letters)) {
    const part = list.appendChild(document.createElement('div'));
    part.className = 'letter-part';
    part.dataset.letter = letter;
    part.innerHTML =
      '<h2></h2><ul>' +
      ids.map((id) => `<li><a class="result" data-focus="row-${id}"></a></li>`).join('') +
      '</ul>';
    tops.set(part, top);
    top += 40;
    for (const row of part.querySelectorAll('a')) {
      tops.set(row, top);
      top += 90;
    }
    part.dataset.bottom = String(top);
  }
}

const row = (id: string) => rowOf(list, id)!;

beforeEach(() => {
  history.replaceState(null, '');
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
    const top = tops.get(this) ?? 0;
    const bottom = Number((this as HTMLElement).dataset.bottom ?? top + 90);
    return { top, bottom, height: bottom - top } as DOMRect;
  });
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  document.body.innerHTML = '';
  html.scrollTop = 0;
  history.replaceState(null, '');
});

describe('the place in the history entry', () => {
  it('is one row and its distance, beside the other fields', () => {
    history.replaceState({ otDictionary: { query: '', shown: 50 }, otScroll: 640 }, '');
    writePlace({ id: 'te-amma', top: 120 });
    expect(history.state).toEqual({
      otDictionary: { query: '', shown: 50 },
      otScroll: 640,
      [PLACE_KEY]: { id: 'te-amma', top: 120 },
    });
    expect(readPlace(history.state)).toEqual({ id: 'te-amma', top: 120 });
    // The address does not have it.
    expect(location.href).not.toContain('te-amma');
  });

  it('goes away with no place, and the other fields stay', () => {
    history.replaceState({ otListShown: true, [PLACE_KEY]: { id: 'te-amma', top: 120 } }, '');
    writePlace();
    expect(history.state).toEqual({ otListShown: true });
    expect(readPlace(history.state)).toBeUndefined();
  });

  it('writes nothing when the place is the same, or when there is none to remove', () => {
    const write = vi.spyOn(history, 'replaceState');
    writePlace();
    expect(write).not.toHaveBeenCalled();
    writePlace({ id: 'te-amma', top: 120 });
    writePlace({ id: 'te-amma', top: 120 });
    expect(write).toHaveBeenCalledTimes(1);
    writePlace({ id: 'te-amma', top: 121 });
    expect(write).toHaveBeenCalledTimes(2);
  });

  it('does not stop the page when the browser refuses the write', () => {
    vi.spyOn(history, 'replaceState').mockImplementation(() => {
      throw new DOMException('too many calls', 'SecurityError');
    });
    expect(() => writePlace({ id: 'te-amma', top: 120 })).not.toThrow();
  });

  it.each([
    ['no state', null],
    ['no place', { otScroll: 3 }],
    ['a place with no row', { [PLACE_KEY]: { top: 3 } }],
    ['a distance that is not a number', { [PLACE_KEY]: { id: 'te-amma', top: '3' } }],
    ['a distance that is not finite', { [PLACE_KEY]: { id: 'te-amma', top: NaN } }],
    ['a place that is not an object', { [PLACE_KEY]: 'te-amma' }],
  ])('reads %s as no place', (_name, state) => {
    expect(readPlace(state)).toBeUndefined();
  });
});

describe('the rows of a return', () => {
  const group = (letter: string, ids: string[]) => ({
    letter,
    words: ids.map((id) => ({ word: { id }, learned: false })),
  });
  const groups = [group('A', ['a1', 'a2']), group('M', ['m1', 'm2', 'm3']), group('N', ['n1'])];

  it('are the rows of the letter up to the word, and 20 rows after it', () => {
    expect(findWord(groups, 'm2', 20)).toEqual([1, 22]);
    expect(findWord(groups, 'a1', 20)).toEqual([0, 21]);
    expect(findWord(groups, 'n1', 20)).toEqual([2, 21]);
  });

  it('are none for a word that is not in the list', () => {
    expect(findWord(groups, 'z9', 20)).toBeUndefined();
    expect(findWord([], 'a1', 20)).toBeUndefined();
  });
});

describe('the place that the list shows', () => {
  const letters = { A: ['a1', 'a2', 'a3'], B: ['b1', 'b2', 'b3'], C: ['c1', 'c2'] };

  it('is nothing at the start of the list: the first row is fully in view', () => {
    show(letters);
    expect(placeNow(list)).toBeUndefined();
  });

  it('is the first row that is fully in view, with its distance from the top of the view', () => {
    // The row a2 starts 50 px above the view, and a3 starts 40 px below its top.
    show(letters, 180);
    expect(placeNow(list)).toEqual({ id: 'a3', top: 40 });
    expect(placeOf(list, row('a3'))).toEqual({ id: 'a3', top: 40 });
  });

  it('is not a row under the pinned letter heading', () => {
    show(letters, 180);
    // The scroll margin of a row is the height of the pinned heading and of the focus ring.
    for (const link of list.querySelectorAll<HTMLElement>('a.result')) {
      link.style.scrollMarginTop = '48px';
    }
    expect(placeNow(list)).toEqual({ id: 'b1', top: 170 });
  });

  it('skips a letter part that is above the view', () => {
    // The letter A ends 310 px below the start of the list.
    show(letters, 320);
    expect(placeNow(list)).toEqual({ id: 'b1', top: 30 });
  });

  it('stays the old place while its row did not move', () => {
    show(letters, 180);
    // The learner opened b2, which is not the first row in view.
    const old = placeOf(list, row('b2'));
    expect(old).toEqual({ id: 'b2', top: 260 });
    expect(placeNow(list, old)).toBe(old);
    // One px is not a move: a browser scrolls by whole px.
    expect(placeNow(list, { id: 'b2', top: 261 })).toEqual({ id: 'b2', top: 261 });
    // After a scroll, the place is the first row in view again.
    expect(placeNow(list, { id: 'b2', top: 300 })).toEqual({ id: 'a3', top: 40 });
    // The row of the old place is not in the list any more.
    expect(placeNow(list, { id: 'z9', top: 260 })).toEqual({ id: 'a3', top: 40 });
  });

  it('is the last row, above the view, when the learner is below the list', () => {
    show(letters, 2000);
    // The row c2 starts 750 px below the start of the list.
    expect(placeNow(list)).toEqual({ id: 'c2', top: 750 - 2000 });
  });

  it('is nothing for a list with no row', () => {
    show({});
    expect(placeNow(list)).toBeUndefined();
  });

  it('counts from the top of the window while the document scrolls', () => {
    show(letters);
    // Not pinned: `main` starts above the window.
    tops.set(document.querySelector('main')!, -300);
    tops.set(row('b2'), 20);
    expect(placeOf(list, row('b2'))).toEqual({ id: 'b2', top: 20 });
  });
});

describe('the position of a place', () => {
  const letters = { A: ['a1', 'a2', 'a3'], B: ['b1', 'b2', 'b3'] };

  it('puts the row at its distance from the top of the view', () => {
    show(letters, 180);
    // The row b2 is 260 px below the top of the view now.
    expect(positionOf(list, { id: 'b2', top: 260 })).toBe(180);
    expect(positionOf(list, { id: 'b2', top: 60 })).toBe(380);
    // The sum of the 2 positions, as in the scroll memory.
    html.scrollTop = 25;
    expect(positionOf(list, { id: 'b2', top: 60 })).toBe(405);
  });

  it('is not above the top of the page', () => {
    show(letters);
    expect(positionOf(list, { id: 'a1', top: 500 })).toBe(0);
  });

  it('keeps the whole row in view when the view is lower than the distance', () => {
    show(letters, 180);
    const main = document.querySelector('main')!;
    // The learner turned the phone. The window is 400 px high now, so the visible part is 300 px
    // high. A row of 90 px starts 210 px below the top of the view, at most.
    vi.stubGlobal('innerHeight', 400);
    expect(positionOf(list, { id: 'b2', top: 260 })).toBe(180 + 260 - 210);
    // A distance that the view has room for stays.
    expect(positionOf(list, { id: 'b2', top: 60 })).toBe(380);
    // `main` ends above the end of the window, at the bar of a pinned page: 250 px are in view.
    main.dataset.bottom = '350';
    expect(positionOf(list, { id: 'b2', top: 260 })).toBe(180 + 260 - 160);
    // A distance above the view stays: the learner was below the list.
    expect(positionOf(list, { id: 'b2', top: -500 })).toBe(180 + 260 + 500);
    // A view that is lower than a row: the row starts at the top of the view.
    main.dataset.bottom = '150';
    expect(positionOf(list, { id: 'b2', top: 260 })).toBe(180 + 260);
  });

  it('is the top of the page for a word that is not in the list any more', () => {
    show(letters, 180);
    expect(positionOf(list, { id: 'z9', top: 60 })).toBe(0);
  });
});
