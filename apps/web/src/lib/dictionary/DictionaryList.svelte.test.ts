/** A failed read of the learned words (spec dictionary.md section 16.4, rule 8). */
import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import DictionaryList from './DictionaryList.svelte';

const mocks = vi.hoisted(() => ({ read: vi.fn(), searcher: vi.fn() }));
vi.mock('../events/log', () => ({ onEventAppended: () => () => {} }));
vi.mock('../sync/store.svelte', () => ({ syncStore: { version: 0 } }));
vi.mock('./data', () => ({
  hasFestival: () => false,
  hasLearnedWord: () => false,
  inMemory: () => false,
  loadDictionary: async () => ({ words: new Map(), searcher: mocks.searcher }),
}));
vi.mock('./learned', () => ({
  readLearnedIds: mocks.read,
  readOnlyLearned: async () => true,
  writeOnlyLearned: async () => {},
}));

const searcher = {
  search: () => ({ kind: 'empty' }),
  list: () => ({ groups: [], count: 0, learnedDigit: false }),
};
const status = () => document.querySelector('[role="status"]')!.textContent;

let app: ReturnType<typeof mount> | undefined;
afterEach(() => {
  if (app) void unmount(app);
  app = undefined;
  document.body.innerHTML = '';
  history.replaceState(null, '');
  vi.restoreAllMocks();
});

function show() {
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  const props = $state({
    visit: { entryId: null, how: 'open' as const },
    retries: 0,
    onretry: () => {},
    onopen: () => {},
    onview: () => {},
    onsettled: () => {},
  });
  app = mount(DictionaryList, { target: document.body, props });
  flushSync();
  return props;
}

describe('a failed read of the learned words', () => {
  it('says so, offers all words, and does not say that there are none', async () => {
    mocks.read.mockRejectedValueOnce(new Error('test'));
    mocks.searcher.mockResolvedValueOnce(searcher);
    show();
    await vi.waitFor(() => expect(status()).toBe('Your learned words could not be read.'));
    await vi.waitFor(() => expect(document.body.textContent).toContain('Show all words'));
    expect(document.body.textContent).not.toContain('no learned words yet');
  });

  it('is forgotten at "Try again", when the next read succeeds', async () => {
    mocks.read.mockRejectedValueOnce(new Error('test')).mockResolvedValue(new Set());
    mocks.searcher.mockRejectedValueOnce(new Error('test')).mockResolvedValue(searcher);
    const props = show();
    await vi.waitFor(() => expect(document.body.textContent).toContain('Search did not start.'));
    props.retries = 1;
    await vi.waitFor(() => expect(status()).toContain('You have no learned words yet.'));
  });
});
