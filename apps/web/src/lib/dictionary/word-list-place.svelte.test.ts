/** The word list returns to its place (spec dictionary.md section 16.5). */
import { flushSync, mount, tick, unmount } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Word } from './data';
import type { PlaceBox } from '../layout/scroll-memory';
import { PLACE_KEY, readPlace } from './place';
import type { Visit } from './view';
import { wordList } from './word-list';
import WordList from './WordList.svelte';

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
/** The focus of a return comes after the page shows its rows. */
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
    '<div id="below"></div></div><input id="other"></main>';
  main = document.querySelector<PlaceBox>('main')!;
  // `main` starts 100 px below the top of the window. Each row is 90 px high, in the order of the
  // rows that are in the page.
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
    let top = 0;
    if (this === main) top = 100;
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

  it('gives no position while an entry is in its place on a phone, and none after it goes away', () => {
    history.replaceState(place('m100', 50), '');
    show(5000, { entryId: null, how: 'load' });
    document.getElementById('pane')!.hidden = true;
    expect(main.otPlace!()).toBeUndefined();
    hide();
    expect(main.otPlace).toBeUndefined();
  });
});

describe('the focus after "Back" and "Forward"', () => {
  it('goes to the row of the place', async () => {
    history.replaceState(place('m100', 50), '');
    show(5000, back());
    await settle();
    expect(document.activeElement).toBe(row('m100'));
  });

  it('does not move after a reload', async () => {
    history.replaceState(place('m100', 50), '');
    show(5000, { entryId: null, how: 'load' });
    await settle();
    expect(document.activeElement).toBe(document.body);
  });

  it.each([
    ['with no place', null],
    ['for a word that is not in the list any more', place('gone', 50)],
  ])('goes to the title %s', async (_name, state) => {
    history.replaceState(state, '');
    show(5000, back());
    await settle();
    expect(document.activeElement).toBe(title());
  });

  it('stays in the field or on the check box', async () => {
    history.replaceState(place('m100', 50), '');
    field().focus();
    show(5000, back());
    await settle();
    expect(document.activeElement).toBe(field());
    hide();
    checkBox().focus();
    show(5000, back());
    await settle();
    expect(document.activeElement).toBe(checkBox());
  });

  it('comes one time for each visit: not when the list comes again after a change', async () => {
    const visit = back();
    show(5000, visit);
    await settle();
    expect(document.activeElement).toBe(title());
    title().blur();
    // A change of the check box or a cleared field gives a new list in the same visit.
    hide();
    show(5000, visit);
    await settle();
    expect(document.activeElement).toBe(document.body);
  });

  it('goes to the row when "Back" shows the list that stayed in the page', async () => {
    const props = show(60, { entryId: null, how: 'link' });
    while (vi.getTimerCount() > 0) {
      vi.advanceTimersToNextTimer();
      flushSync();
    }
    // An entry page, then "Back" to the list.
    props.visit = { entryId: 'm000', how: 'open' };
    flushSync();
    await settle();
    expect(document.activeElement).toBe(document.body);
    history.replaceState(place('m000', 50), '');
    props.visit = back();
    flushSync();
    await settle();
    expect(document.activeElement).toBe(row('m000'));
  });

  it('is not for the list beside an entry: the entry gives the focus to its title', async () => {
    history.replaceState(place('m100', 50), '');
    show(5000, { entryId: 'a000', how: 'history' });
    await settle();
    expect(document.activeElement).toBe(document.body);
    // The list still has the rows of the place.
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

  it('when a scroll stops, and only with the saved position of the page', () => {
    show(60, { entryId: null, how: 'link' });
    main.scrollTop = 500;
    main.dispatchEvent(new Event('scroll'));
    vi.advanceTimersByTime(200);
    // The scroll memory did not save this position: it goes to a goal.
    expect(saved()).toBeUndefined();

    history.replaceState({ otScroll: 500 }, '');
    main.dispatchEvent(new Event('scroll'));
    vi.advanceTimersByTime(199);
    expect(saved()).toBeUndefined();
    vi.advanceTimersByTime(1);
    // The first row that is fully in view: row 4 is 60 px below the top of the view.
    expect(saved()).toEqual({ id: 'b001', top: 60 });
    expect(history.state.otScroll).toBe(500);
  });

  it('not while the list is hidden, and a scroll back to the start removes the place', () => {
    show(60, { entryId: null, how: 'link' });
    main.scrollTop = 500;
    history.replaceState({ otScroll: 500 }, '');
    document.getElementById('pane')!.hidden = true;
    window.dispatchEvent(new Event('scroll'));
    vi.advanceTimersByTime(200);
    expect(saved()).toBeUndefined();

    document.getElementById('pane')!.hidden = false;
    window.dispatchEvent(new Event('scroll'));
    vi.advanceTimersByTime(200);
    expect(saved()).toEqual({ id: 'b001', top: 60 });

    main.scrollTop = 0;
    history.replaceState({ ...history.state, otScroll: 0 }, '');
    window.dispatchEvent(new Event('scroll'));
    vi.advanceTimersByTime(200);
    expect(saved()).toBeUndefined();
  });

  it('for the entry beside it after the learner opens a word in 2 columns', () => {
    show(60, { entryId: null, how: 'link' });
    main.scrollTop = 500;
    // The page adds the history entry of the word. The scroll memory gives it the position.
    onopen.mockImplementation(() => history.pushState({ otScroll: 500 }, ''));
    row('c000').addEventListener('click', (event) => event.preventDefault());
    row('c000').click();
    expect(saved()).toBeUndefined();
    vi.advanceTimersByTime(200);
    expect(saved()).toEqual({ id: 'b001', top: 60 });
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
