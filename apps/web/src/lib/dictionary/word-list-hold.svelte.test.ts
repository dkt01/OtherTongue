/** The word list holds its place when the learned words change (spec dictionary.md 16.4). */
import { flushSync, mount, tick, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Word } from './data';
import type { Visit } from './view';
import { wordList } from './word-list';
import WordList from './WordList.svelte';

const word = (letter: string): Word => ({
  id: letter,
  script: 'పదం',
  romanization_iso15919: letter,
  romanization_casual: [letter],
  gloss_en: ['word'],
  part_of_speech: 'noun',
  verification: 'native-verified',
});

/** The landing page, from a place or a link. */
const LIST: Visit = { entryId: null, how: 'link' };

const all = ['a', 'b', 'c'].map(word);
const groups = (ids: string[]) => wordList(all, new Set(ids), true).groups;

let app: ReturnType<typeof mount> | undefined;
afterEach(() => {
  if (app) void unmount(app);
  app = undefined;
  document.body.innerHTML = '';
  vi.restoreAllMocks();
});

/** The list in a `main` with a field above it. `tops` gives the place of an element. */
function show(ids: string[], tops: (element: Element) => number) {
  document.body.innerHTML = '<main><input /></main>';
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
    const top = tops(this);
    return { top, bottom: top + 10 } as DOMRect;
  });
  const props = $state({
    groups: groups(ids),
    onlyLearned: true,
    visit: LIST,
    onopen: () => {},
    onshowall: () => {},
  });
  app = mount(WordList, { target: document.querySelector('main')!, props });
  flushSync();
  return props;
}

const link = (id: string) => document.querySelector<HTMLElement>(`[data-focus="row-${id}"]`);
/** The place of a row follows the number of rows above it. */
const byPosition = (field: number) => (element: Element) => {
  if (element.matches('input')) return field;
  if (!element.matches('a.result')) return 0;
  return 100 + [...document.querySelectorAll('a.result')].indexOf(element) * 50;
};

describe('the hold of the word list', () => {
  it.each([
    ['the next row', ['a', 'c'], 'c'],
    ['the row before it, with no next row', ['a'], 'a'],
  ])('moves the focus of a row that goes away to %s', async (_name, after, focused) => {
    const props = show(['a', 'b', 'c'], byPosition(0));
    link('b')!.focus();
    props.groups = groups(after);
    flushSync();
    await tick();
    expect(document.activeElement).toBe(link(focused));
  });

  it.each([
    ['does not scroll while the field with the focus is in view', 0, 0],
    ['holds the row in view while the field with the focus is out of view', -100, 50],
  ])('%s', async (_name, field, scrolled) => {
    const props = show(['b', 'c'], byPosition(field));
    document.querySelector('input')!.focus();
    props.groups = groups(['a', 'b', 'c']);
    flushSync();
    await tick();
    expect(document.documentElement.scrollTop).toBe(scrolled);
  });
});

describe('the empty list', () => {
  it('gives the focus to the check box when a word takes the place of the button', async () => {
    document.body.innerHTML = '<main><input type="checkbox" data-focus="only-learned"></main>';
    const props = $state({
      groups: groups([]),
      onlyLearned: true,
      visit: LIST,
      onopen: () => {},
      onshowall: () => {},
    });
    app = mount(WordList, { target: document.querySelector('main')!, props });
    flushSync();
    document.querySelector<HTMLElement>('button')!.focus();
    props.groups = groups(['a']);
    await tick();
    await tick();
    expect(document.activeElement).toBe(document.querySelector('[data-focus="only-learned"]'));
    // The first word of a visit does not come with the entrance.
    expect(document.querySelectorAll('.enter')).toHaveLength(0);
  });
});

describe('the sheet "Go to a letter"', () => {
  it('goes away when the page shows another entry, and the heading button does not take the focus', () => {
    // 20 words, one for each letter: each letter heading is a button.
    const many = Array.from({ length: 20 }, (_, i) => word(String.fromCharCode(97 + i)));
    const props = $state({
      groups: wordList(many, new Set<string>(), false).groups,
      onlyLearned: false,
      visit: LIST,
      onopen: () => {},
      onshowall: () => {},
    });
    app = mount(WordList, { target: document.body, props });
    flushSync();
    const open = () => {
      document.querySelector<HTMLElement>('.letter-part h2 button')!.click();
      flushSync();
      expect(document.querySelector('dialog')!.open).toBe(true);
    };
    const focus = vi.spyOn(HTMLElement.prototype, 'focus');

    // A move in the history to an entry: on a phone, the entry page is there in place of the list.
    open();
    props.visit = { entryId: 'a', how: 'history' };
    flushSync();
    expect(document.querySelector('dialog')).toBeNull();
    // A move to the list with no entry.
    open();
    props.visit = { entryId: null, how: 'history' };
    flushSync();
    expect(document.querySelector('dialog')).toBeNull();
    // The page gives the focus to its heading or to a row. The list gives it to no control.
    expect(focus).not.toHaveBeenCalled();
  });
});
