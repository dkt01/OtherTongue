/**
 * The focus after "Back" and "Forward" to the landing page (spec dictionary.md sections 11.3,
 * rule 10, and 16.5, rule 3). `focusOpened` of DictionaryList.svelte is the only code that gives
 * it. For the word list, it asks the list which control gets the focus.
 */
import { flushSync, mount, unmount } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Word } from './data';
import DictionaryList from './DictionaryList.svelte';
import { PLACE_KEY } from './place';
import { HISTORY_KEY, type Visit } from './view';
import { wordList } from './word-list';

const mocks = vi.hoisted(() => ({ pack: vi.fn() }));
vi.mock('../events/log', () => ({ onEventAppended: () => () => {} }));
vi.mock('../sync/store.svelte', () => ({ syncStore: { version: 0 } }));
vi.mock('./data', () => ({
  hasFestival: () => false,
  hasLearnedWord: () => false,
  inMemory: () => false,
  loadDictionary: mocks.pack,
}));
vi.mock('./learned', () => ({
  readLearnedIds: async () => new Set<string>(),
  readOnlyLearned: async () => false,
  writeOnlyLearned: async () => {},
}));

const all = ['amma', 'illu', 'kannu', 'nanna'].map((id): Word => ({
  id,
  script: 'పదం',
  romanization_iso15919: id,
  romanization_casual: [id],
  gloss_en: ['word'],
  part_of_speech: 'noun',
  verification: 'native-verified',
}));

/** Each query finds each word. With no query, the page shows the word list. */
const searcher = {
  search: (query: string) =>
    query
      ? {
          kind: 'hits',
          otherCount: 0,
          hits: all.map(({ id }) => ({
            lexemeId: id,
            rank: 0,
            learned: false,
            matched: { field: 'romanization_casual', text: id },
          })),
        }
      : { kind: 'empty' },
  list: () => wordList(all, new Set(), false),
  normalize: (text: string) => text,
  aksharas: (text: string) => [...text],
};
const dictionary = { words: new Map(all.map((word) => [word.id, word])), searcher: () => searcher };

/** The state of the history entry: what the screen saved, and the place of the word list. */
const entry = (saved: { query?: string; opened?: string }, place?: string) => ({
  [HISTORY_KEY]: { query: '', shown: 50, ...saved },
  ...(place ? { [PLACE_KEY]: { id: place, top: 50 } } : {}),
});
const back: Visit = { entryId: null, how: 'history' };

const row = (id: string) => document.querySelector<HTMLElement>(`[data-focus="row-${id}"]`);
const title = () => document.querySelector<HTMLElement>('h1')!;
const field = () => document.querySelector<HTMLInputElement>('#dictionary-search')!;
/** A place of the place bar: it is not in the page of the Dictionary. */
const you = () => document.querySelector<HTMLElement>('#you')!;
/** The load ended, and the focus had its time to move. */
const loaded = async () => {
  await vi.waitFor(() => expect(row('amma')).not.toBeNull());
  await new Promise((done) => setTimeout(done));
};

let app: ReturnType<typeof mount> | undefined;

function show(visit: Visit) {
  const props = $state({
    visit,
    retries: 0,
    onretry: () => {},
    onopen: () => {},
    onview: () => {},
    onsettled: () => {},
  });
  app = mount(DictionaryList, { target: document.getElementById('page')!, props });
  flushSync();
  return props;
}

beforeEach(() => {
  mocks.pack.mockResolvedValue(dictionary);
  document.body.innerHTML =
    '<a id="you" href="/you">You</a><a id="learn" href="/">Learn</a>' +
    '<main><h1 tabindex="-1">Dictionary</h1><div id="page"></div></main>';
});

afterEach(() => {
  if (app) void unmount(app);
  app = undefined;
  document.body.innerHTML = '';
  history.replaceState(null, '');
  vi.restoreAllMocks();
});

describe('after "Back" to the word list', () => {
  it('the row of the place gets the focus, not the row that opened the entry', async () => {
    history.replaceState(entry({ opened: 'amma' }, 'kannu'), '');
    show(back);
    await loaded();
    expect(document.activeElement).toBe(row('kannu'));
  });

  it('the title gets the focus when the list has no place: not the row that opened the entry', async () => {
    // The learner opened a word, came back, and scrolled to the start of the list.
    history.replaceState(entry({ opened: 'amma' }), '');
    show(back);
    await loaded();
    expect(document.activeElement).toBe(title());
  });

  it('the title gets the focus when the word of the place is not in the list any more', async () => {
    history.replaceState(entry({ opened: 'amma' }, 'gone'), '');
    show(back);
    await loaded();
    expect(document.activeElement).toBe(title());
  });

  it('the row takes the focus from the place that the learner left', async () => {
    history.replaceState(entry({}, 'kannu'), '');
    you().focus();
    show(back);
    await loaded();
    expect(document.activeElement).toBe(row('kannu'));
  });

  it.each([
    ['to another link', () => document.querySelector<HTMLElement>('#learn')!],
    ['to the field', field],
  ])('the focus stays where the learner moved it while the words loaded: %s', async (_name, to) => {
    history.replaceState(entry({ opened: 'amma' }, 'kannu'), '');
    you().focus();
    show(back);
    to().focus();
    await loaded();
    expect(document.activeElement).toBe(to());
  });

  it('the focus does not leave the field that had it at "Back"', async () => {
    // The list is beside an entry, and the learner goes to the field. Then "Back" of the browser.
    history.replaceState(entry({ opened: 'amma' }, 'kannu'), '');
    const props = show({ entryId: 'amma', how: 'open' });
    await loaded();
    field().focus();
    props.visit = { ...back };
    flushSync();
    await loaded();
    expect(document.activeElement).toBe(field());
  });

  it('the row takes the focus from a row of the list that stayed in the page', async () => {
    history.replaceState(entry({ opened: 'amma' }, 'kannu'), '');
    const props = show({ entryId: 'amma', how: 'open' });
    await loaded();
    row('nanna')!.focus();
    props.visit = { ...back };
    flushSync();
    await loaded();
    expect(document.activeElement).toBe(row('kannu'));
  });

  it('no focus moves after a reload, or beside an entry', async () => {
    history.replaceState(entry({ opened: 'amma' }, 'kannu'), '');
    show({ entryId: null, how: 'load' });
    await loaded();
    expect(document.activeElement).toBe(document.body);
    void unmount(app!);
    show({ entryId: 'illu', how: 'history' });
    await loaded();
    expect(document.activeElement).toBe(document.body);
  });
});

describe('after "Back" to the results', () => {
  it('the row that opened the entry gets the focus, also when the entry has a place', async () => {
    history.replaceState(entry({ query: 'a', opened: 'illu' }, 'kannu'), '');
    show(back);
    await loaded();
    expect(document.querySelector('.word-list')).toBeNull();
    expect(document.activeElement).toBe(row('illu'));
  });

  it('the title gets the focus when that row is not there', async () => {
    history.replaceState(entry({ query: 'a', opened: 'gone' }), '');
    show(back);
    await loaded();
    expect(document.activeElement).toBe(title());
  });
});
