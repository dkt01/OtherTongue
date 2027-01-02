/** The word list returns to its place (spec dictionary.md section 16.5). */
import { flushSync, mount, tick, unmount } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Word } from './data';
import { keepScroll, type PlaceBox } from '../layout/scroll-memory';
import { PLACE_KEY, readPlace } from './place';
import type { Visit } from './view';
import { wordList } from './word-list';
import WordList, { focusPlace } from './WordList.svelte';

/** 26 letters, with the same number of words for each. The words of a letter are in ID order. */
const words = (count: number) =>
  Array.from({ length: count }, (_, i): Word => {
    const letter = String.fromCharCode(97 + (i % 26));
    const id = `${letter}${String(Math.floor(i / 26)).padStart(3, '0')}`;
    return {
      id,
      script: 'పదం',
      romanization_iso15919: id,
      romanization_casual: [id],
      gloss_en: ['word'],
      part_of_speech: 'noun',
      verification: 'native-verified',
    };
  });

/** "Back" or "Forward" to the landing page. Each call is a new visit. */
const back = (): Visit => ({ entryId: null, how: 'history' });
const place = (id: string, top: number) => ({ [PLACE_KEY]: { id, top } });

let app: ReturnType<typeof mount> | undefined;
let main: PlaceBox;
const onopen = vi.fn<(id: string) => void>();
const onshowall = vi.fn<() => void>();

/** The list in the landing page: the title, the field and the check box are above it. */
function show(count: number, visit: Visit, onlyLearned = false) {
  const all = words(count);
  // Not a deep state: the page gives the same object while the visit is the same.
  let now = $state.raw(visit);
  const props = {
    groups: wordList(all, new Set(all.map((word) => word.id)), onlyLearned).groups,
    onlyLearned,
    get visit() {
      return now;
    },
    set visit(next: Visit) {
      now = next;
    },
    onopen,
    onshowall,
  };
  app = mount(WordList, { target: document.getElementById('below')!, props });
  flushSync();
  return props;
}

function hide() {
  if (app) void unmount(app);
  app = undefined;
  flushSync();
}

const rows = () => document.querySelectorAll('.letter-part li').length;
const row = (id: string) => document.querySelector<HTMLElement>(`[data-focus="row-${id}"]`)!;
const partRows = (letter: string) =>
  [...document.querySelectorAll('.letter-part')]
    .find((part) => part.querySelector('.letter')!.textContent === letter)!
    .querySelectorAll('li').length;
const title = () => document.querySelector<HTMLElement>('h1')!;
const field = () => document.querySelector<HTMLInputElement>('#dictionary-search')!;
const checkBox = () => document.querySelector<HTMLInputElement>('[data-focus="only-learned"]')!;
const saved = () => readPlace(history.state);
const settle = async () => {
  await tick();
  await tick();
};

beforeEach(() => {
  vi.useFakeTimers();
  history.replaceState(null, '');
  document.body.innerHTML =
    '<main><div id="pane"><h1 id="dictionary-title" tabindex="-1">Dictionary</h1>' +
    '<input id="dictionary-search" type="search"><input type="checkbox" data-focus="only-learned">' +
    '<div id="below"></div></div><input id="other"><button id="you"></button></main>';
  main = document.querySelector<PlaceBox>('main')!;
  // `main` starts 100 px below the top of the window, and it is 800 px high. Each row is 90 px
  // high, in the order of the rows that are in the page.
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
    let top = 0;
    if (this === main) return { top: 100, bottom: 900, height: 800 } as DOMRect;
    else if (this.matches('a.result')) {
      top = 300 + [...document.querySelectorAll('a.result')].indexOf(this) * 90 - main.scrollTop;
    } else if (this.matches('.letter-part')) {
      // A letter part holds all the rows, for the test.
      return { top: 0, bottom: 1e6, height: 1e6 } as DOMRect;
    }
    return { top, bottom: top + 90, height: 90 } as DOMRect;
  });
  onopen.mockReset();
  onshowall.mockReset();
});

afterEach(() => {
  hide();
  vi.restoreAllMocks();
  vi.useRealTimers();
  document.body.innerHTML = '';
  history.replaceState(null, '');
});

describe('a list that comes into the page with a place', () => {
  it('renders the rows of the place in its first task, and the other rows in steps', () => {
    // The word m100 is row 101 of the letter M.
    history.replaceState(place('m100', 50), '');
    show(5000, { entryId: null, how: 'load' });
    expect(partRows('M')).toBe(101 + 20);
    expect(rows()).toBe(101 + 20);
    expect(partRows('A')).toBe(0);
    expect(row('m100')).not.toBeNull();
    // The steps start at the first word of the list.
    vi.advanceTimersToNextTimer();
    flushSync();
    expect(partRows('A')).toBe(20);
    while (vi.getTimerCount() > 0) {
      vi.advanceTimersToNextTimer();
      flushSync();
    }
    expect(rows()).toBe(5000);
  }, 60_000);

  it('gives the rows after the place also to the next letters', () => {
    // 2 words for each letter: 20 rows after m001 go to the letter W.
    history.replaceState(place('m001', 50), '');
    show(52, { entryId: null, how: 'load' });
    expect([partRows('L'), partRows('M'), partRows('N'), partRows('W'), partRows('X')]).toEqual([
      0, 2, 2, 2, 0,
    ]);
  });

  it('starts at its first letter for a word that is not in the list any more', () => {
    history.replaceState(place('gone', 50), '');
    show(5000, { entryId: null, how: 'load' });
    expect(partRows('A')).toBe(20);
    expect(rows()).toBe(20);
  });

  it('gives the position of the place to the scroll memory', () => {
    history.replaceState(place('m100', 50), '');
    show(5000, { entryId: null, how: 'load' });
    // The row m100 is 100 rows below the first row in the page.
    expect(main.otPlace!()).toBe(300 + 100 * 90 - 100 - 50);
    // A word that is not in the list any more: the top of the page.
    history.replaceState(place('gone', 50), '');
    expect(main.otPlace!()).toBe(0);
    // An entry with no place keeps its saved position.
    history.replaceState(null, '');
    expect(main.otPlace!()).toBeUndefined();
  });

  it('gives the position of the place after a new layout, with the room of a pinned heading', () => {
    history.replaceState(place('m100', 50), '');
    show(5000, { entryId: null, how: 'load' });
    expect(main.otPlace!(true)).toBe(300 + 100 * 90 - 100 - 50);
    row('m100').style.scrollMarginTop = '70px';
    expect(main.otPlace!(true)).toBe(300 + 100 * 90 - 100 - 70);
    // A place above the view stays above it.
    history.replaceState(place('m100', -20), '');
    expect(main.otPlace!(true)).toBe(300 + 100 * 90 - 100 + 20);
  });

  it('with no place, moves after a new layout only if the first row is below the view', () => {
    show(52, { entryId: null, how: 'load' });
    // The first row starts 200 px below the top of `main`: it is in view.
    expect(main.otPlace!(true)).toBe(0);
    main.scrollTop = 40;
    expect(main.otPlace!(true)).toBe(40);
    // A low window: the first row comes to the end of the part in view.
    main.scrollTop = 0;
    vi.stubGlobal('innerHeight', 250);
    expect(main.otPlace!(true)).toBe(300 + 90 - 250);
    vi.unstubAllGlobals();
  });

  it('gives no position while an entry is in its place on a phone, and none after it goes away', () => {
    history.replaceState(place('m100', 50), '');
    show(5000, { entryId: null, how: 'load' });
    document.getElementById('pane')!.hidden = true;
    expect(main.otPlace!()).toBeUndefined();
    hide();
    expect(main.otPlace).toBeUndefined();
    expect(main.otSaved).toBeUndefined();
  });
});

// `focusOpened` of DictionaryList.svelte is the only code that gives the focus after a move in the
// history. It asks the list with `focusPlace` (DictionaryList.svelte.test.ts has the whole way).
describe('the focus after "Back" and "Forward"', () => {
  it('goes to the row of the place', () => {
    history.replaceState(place('m100', 50), '');
    show(5000, back());
    focusPlace();
    expect(document.activeElement).toBe(row('m100'));
  });

  it.each([
    ['with no place', null],
    ['for a word that is not in the list any more', place('gone', 50)],
  ])('goes to the title %s', (_name, state) => {
    history.replaceState(state, '');
    show(5000, back());
    focusPlace();
    expect(document.activeElement).toBe(title());
  });

  it('goes to the title of a list with no word', () => {
    show(0, back(), true);
    focusPlace();
    expect(document.activeElement).toBe(title());
  });

  it.each([
    ['in the field', field],
    ['on the check box', checkBox],
    ['on a button', () => document.getElementById('you')!],
  ])('stays %s', (_name, control) => {
    history.replaceState(place('m100', 50), '');
    show(5000, back());
    control().focus();
    focusPlace();
    expect(document.activeElement).toBe(control());
  });

  it.each([
    ['after "Back" and "Forward"', back()],
    ['after a reload', { entryId: null, how: 'load' } as Visit],
  ])('is not given by the list itself %s', async (_name, visit) => {
    history.replaceState(place('m100', 50), '');
    show(5000, visit);
    await settle();
    expect(document.activeElement).toBe(document.body);
    // A change of the check box or a cleared field gives a new list in the same visit.
    hide();
    show(5000, visit);
    await settle();
    expect(document.activeElement).toBe(document.body);
  });

  it('goes to the row when "Back" shows the list that stayed in the page', async () => {
    const props = show(5000, { entryId: null, how: 'link' });
    expect(partRows('M')).toBe(0);
    // An entry page, then "Back" to the list. The other rows of the list still come.
    props.visit = { entryId: 'm100', how: 'open' };
    flushSync();
    history.replaceState(place('m100', 50), '');
    props.visit = back();
    flushSync();
    await settle();
    // The list has the rows of the place, and it gave the focus to no control.
    expect(partRows('M')).toBe(101 + 20);
    expect(document.activeElement).toBe(document.body);
    focusPlace();
    expect(document.activeElement).toBe(row('m100'));
  });

  it('has its rows also in the list beside an entry', () => {
    history.replaceState(place('m100', 50), '');
    show(5000, { entryId: 'a000', how: 'history' });
    expect(partRows('M')).toBe(101 + 20);
  });
});

describe('the list writes its place', () => {
  it('when the learner opens a word: the row of that word, before the new history entry', () => {
    show(60, { entryId: null, how: 'link' });
    main.scrollTop = 40;
    let atOpen: unknown;
    onopen.mockImplementation(() => (atOpen = saved()));
    // 3 words for each of the letters A and B: c000 is row 6, at 300 + 6 * 90 - 40 px in the window.
    // The view starts at 100 px.
    row('c000').addEventListener('click', (event) => event.preventDefault());
    row('c000').click();
    expect(onopen).toHaveBeenCalledWith('c000');
    expect(atOpen).toEqual({ id: 'c000', top: 700 });
  });

  it('each time the scroll memory saved a position of the page, and at no other time', () => {
    show(60, { entryId: null, how: 'link' });
    main.scrollTop = 500;
    // The list has no timer and no scroll listener of its own.
    main.dispatchEvent(new Event('scroll'));
    window.dispatchEvent(new Event('scroll'));
    vi.advanceTimersByTime(1000);
    expect(saved()).toBeUndefined();
    main.otSaved!();
    // The first row that is fully in view: row 4 is 60 px below the top of the view.
    expect(saved()).toEqual({ id: 'b001', top: 60 });
  });

  it('not while the list is hidden, and a scroll back to the start removes the place', () => {
    show(60, { entryId: null, how: 'link' });
    main.scrollTop = 500;
    document.getElementById('pane')!.hidden = true;
    main.otSaved!();
    expect(saved()).toBeUndefined();

    document.getElementById('pane')!.hidden = false;
    main.otSaved!();
    expect(saved()).toEqual({ id: 'b001', top: 60 });

    main.scrollTop = 0;
    main.otSaved!();
    expect(saved()).toBeUndefined();
  });

  it('and the list of a change of the check box keeps its turn when the list before it goes away', () => {
    show(60, { entryId: null, how: 'link' });
    const first = app!;
    const old = main.otSaved;
    show(60, { entryId: null, how: 'link' });
    expect(main.otSaved).not.toBe(old);
    void unmount(first);
    flushSync();
    main.scrollTop = 500;
    main.otSaved!();
    expect(saved()).toEqual({ id: 'b001', top: 60 });
    expect(main.otPlace!()).toBe(500);
    hide();
    expect(main.otSaved).toBeUndefined();
  });

  // The real scroll memory of the page shell. The list writes its place in the task that saves
  // the position, so the 2 are of the same moment: a place is not older than its position.
  describe('in the task in which the scroll memory saves the position', () => {
    let stop = () => {};
    /** The learner scrolls the box. */
    const scroll = (top: number) => {
      main.scrollTop = top;
      main.dispatchEvent(new Event('scroll'));
    };
    const position = () => (history.state as { otScroll?: number } | null)?.otScroll;

    beforeEach(() => {
      stop = keepScroll(main, () => true);
      show(60, { entryId: null, how: 'link' });
    });

    afterEach(() => {
      stop();
      stop = () => {};
    });

    it('when a scroll rests', () => {
      scroll(500);
      vi.advanceTimersByTime(149);
      expect(position()).toBeUndefined();
      expect(saved()).toBeUndefined();
      vi.advanceTimersByTime(1);
      expect(position()).toBe(500);
      expect(saved()).toEqual({ id: 'b001', top: 60 });
    });

    describe('when the learner leaves before a second scroll rests', () => {
      beforeEach(() => {
        scroll(500);
        vi.advanceTimersByTime(150);
        scroll(1400);
        vi.advanceTimersByTime(100);
        expect(position()).toBe(500);
        expect(saved()).toEqual({ id: 'b001', top: 60 });
      });

      it.each([
        ['at a click', () => document.getElementById('you')!.click()],
        ['when the page goes away', () => window.dispatchEvent(new Event('pagehide'))],
      ])('%s', (_name, leave) => {
        leave();
        // Row 14 is the first row that is fully in view: 60 px below the top of the view.
        expect(position()).toBe(1400);
        expect(saved()).toEqual({ id: 'e002', top: 60 });
        // A return goes to this part of the list.
        expect(main.otPlace!()).toBe(1400);
        // No timer writes later.
        const state = { ...history.state };
        vi.advanceTimersByTime(1000);
        expect(history.state).toEqual(state);
      });

      it('and the click that opens a word then writes the row of that word', () => {
        row('f000').addEventListener('click', (event) => event.preventDefault());
        row('f000').click();
        // Row 15 is 150 px below the top of the view.
        expect(position()).toBe(1400);
        expect(saved()).toEqual({ id: 'f000', top: 150 });
      });

      it('not after the list went away', () => {
        hide();
        document.getElementById('you')!.click();
        // Only the scroll memory wrote: the position.
        expect(position()).toBe(1400);
        expect(saved()).toEqual({ id: 'b001', top: 60 });
      });
    });

    it('for the entry beside it after the learner opens a word in 2 columns', () => {
      scroll(500);
      vi.advanceTimersByTime(150);
      // The page adds the history entry of the word.
      onopen.mockImplementation(() => history.pushState(null, ''));
      row('c000').addEventListener('click', (event) => event.preventDefault());
      row('c000').click();
      expect(history.state).toBeNull();
      // The scroll memory gives the new entry its first position, and the list gives it its place.
      vi.advanceTimersByTime(149);
      expect(history.state).toBeNull();
      vi.advanceTimersByTime(1);
      expect(position()).toBe(500);
      expect(saved()).toEqual({ id: 'b001', top: 60 });
    });
  });
});

describe('the list removes its place', () => {
  const type = (control: HTMLElement) =>
    control.dispatchEvent(new Event('input', { bubbles: true }));

  it.each([
    ['a search', field],
    ['a change of the check box', checkBox],
  ])('at %s', (_name, control) => {
    history.replaceState({ otListShown: true, ...place('c000', 50) }, '');
    show(60, { entryId: null, how: 'load' });
    type(control());
    expect(history.state).toEqual({ otListShown: true });
  });

  it('not at a change of another field of the page', () => {
    history.replaceState(place('c000', 50), '');
    show(60, { entryId: null, how: 'load' });
    type(document.getElementById('other')!);
    expect(saved()).toEqual({ id: 'c000', top: 50 });
  });

  it('at "Show all words", before the new list comes', () => {
    history.replaceState(place('c000', 50), '');
    show(60, { entryId: null, how: 'load' }, true);
    let atPress: unknown = 'not pressed';
    onshowall.mockImplementation(() => (atPress = saved()));
    const button = [...document.querySelectorAll('button')].find(
      (control) => control.textContent.trim() === 'Show all words',
    )!;
    button.click();
    flushSync();
    expect(onshowall).toHaveBeenCalledTimes(1);
    expect(atPress).toBeUndefined();
  });

  it('and listens no more after it goes away', () => {
    show(60, { entryId: null, how: 'load' });
    hide();
    history.replaceState(place('c000', 50), '');
    type(field());
    expect(saved()).toEqual({ id: 'c000', top: 50 });
  });
});
