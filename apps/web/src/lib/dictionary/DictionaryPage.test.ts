/**
 * These tests press the place "Dictionary" on a dictionary page (spec dictionary.md section 11.3,
 * rule 7, decision H21). On the landing page, the search field takes the focus in the press. From
 * another dictionary page, the landing page opens with the focus on its title. The end-to-end tests
 * check the same rules in a real browser (e2e/dictionary.spec.ts). They also check a press on a
 * page of another place.
 */
import { flushSync, mount, unmount } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import DictionaryPage from './DictionaryPage.svelte';

const mocks = vi.hoisted(() => ({ load: vi.fn() }));
vi.mock('../sync/view', () => ({ syncView: () => null }));
vi.mock('../events/log', () => ({ onEventAppended: () => () => {} }));
vi.mock('../sync/store.svelte', () => ({ syncStore: { version: 0 } }));
// These tests do not use the 3 components below. An empty function is an empty component.
vi.mock('../report/ReportEntry.svelte', () => ({ default: () => {} }));
vi.mock('../culture/Culture.svelte', () => ({ default: () => {} }));
vi.mock('./DictionaryEntry.svelte', () => ({ default: () => {} }));
vi.mock('./data', () => ({
  hasFestival: () => false,
  hasLearnedWord: () => false,
  inMemory: () => false,
  loadDictionary: mocks.load,
}));
vi.mock('./learned', () => ({
  readLearnedIds: async () => new Set(),
  readOnlyLearned: async () => false,
  writeOnlyLearned: async () => {},
}));

const searcher = {
  search: () => ({ kind: 'empty' }),
  list: () => ({ groups: [], count: 0, learnedDigit: false }),
};
/** A pack with no word: the landing page has its field. */
const pack = { words: new Map(), rows: [], searcher: async () => searcher };

const place = () => document.querySelector<HTMLElement>('[data-focus="place-dictionary"]')!;
const field = () => document.getElementById('dictionary-search');
const title = () => document.getElementById('dictionary-title');
const status = () => document.querySelector('.status-line')!.textContent;

let app: ReturnType<typeof mount> | undefined;

/** `wide`: the list and the entry are in 2 columns. */
function layout(wide: boolean) {
  vi.stubGlobal('matchMedia', () => ({
    matches: wide,
    addEventListener() {},
    removeEventListener() {},
  }));
}

beforeEach(() => {
  layout(false);
  mocks.load.mockResolvedValue(pack);
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});

afterEach(() => {
  if (app) void unmount(app);
  app = undefined;
  document.body.innerHTML = '';
  history.replaceState(null, '', '/');
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  mocks.load.mockReset();
});

/** Opens the screens at `path`, as a first load does: it moves no focus. */
function show(path: string) {
  history.replaceState(null, '', path);
  const nav = { openPlace: vi.fn(), openHelp: vi.fn() };
  app = mount(DictionaryPage, {
    target: document.body,
    props: { arrived: false, nav, onnavigate: () => {} },
  });
  flushSync();
  return nav;
}

/** A press on the place. It returns what has the focus when the handler of the press returns. */
function press() {
  place().click();
  return document.activeElement;
}

describe('the place "Dictionary" on the landing page', () => {
  it('puts the focus in the search field in the press, with no new history entry', () => {
    show('/dictionary');
    const entries = history.length;
    expect(document.activeElement).not.toBe(field());

    expect(press()).toBe(field());
    expect(field()).not.toBeNull();
    expect(location.pathname).toBe('/dictionary');
    expect(history.length).toBe(entries);
  });

  it('puts the focus on the title when the page has no field: no pack is installed', async () => {
    mocks.load.mockResolvedValue(null);
    show('/dictionary');
    await vi.waitFor(() => expect(status()).toBe('The dictionary needs a first download.'));
    expect(field()).toBeNull();

    expect(press()).toBe(title());
    expect(title()).not.toBeNull();
  });

  it('moves the focus from the field to the title when the field goes away', async () => {
    const read = Promise.withResolvers<null>();
    mocks.load.mockReturnValue(read.promise);
    show('/dictionary');
    // The words load: the field is there, and the press gives it the focus.
    expect(press()).toBe(field());

    read.resolve(null);
    await vi.waitFor(() => expect(field()).toBeNull());
    await vi.waitFor(() => expect(document.activeElement).toBe(title()));
  });
});

for (const [name, wide] of [
  ['a phone', false],
  ['a wide screen, with the list and its field beside the entry', true],
] as const) {
  describe(`the place "Dictionary" on an entry page of ${name}`, () => {
    beforeEach(() => layout(wide));

    it('opens the landing page with the focus on its title, not in the field', () => {
      show('/dictionary/te-amma');
      const entries = history.length;
      // The landing page is not on the screen yet, so it has no title.
      expect(title()).toBeNull();

      const focused = press();
      expect(location.pathname).toBe('/dictionary');
      expect(history.length).toBe(entries + 1);
      expect(history.state).toBeNull();
      expect(focused).toBe(title());
      expect(title()).not.toBeNull();
      expect(field()).not.toBeNull();
      expect((field() as HTMLInputElement).value).toBe('');
    });

    it('gives the field at the second press, with no second history entry', () => {
      show('/dictionary/te-amma');
      press();
      const entries = history.length;

      expect(press()).toBe(field());
      expect(location.pathname).toBe('/dictionary');
      expect(history.length).toBe(entries);
    });
  });
}

describe('the place "Dictionary" in the view "Culture notes"', () => {
  it('opens the landing page with the focus on its title', () => {
    show('/dictionary/culture');
    const entries = history.length;

    expect(press()).toBe(title());
    expect(title()).not.toBeNull();
    expect(location.pathname).toBe('/dictionary');
    expect(history.length).toBe(entries + 1);
  });
});

describe('another place, pressed on a dictionary page', () => {
  it('goes to the app, which opens that place', () => {
    const nav = show('/dictionary');
    document.querySelector<HTMLElement>('[data-focus="place-you"]')!.click();
    expect(nav.openPlace).toHaveBeenCalledExactlyOnceWith('you');
  });
});
