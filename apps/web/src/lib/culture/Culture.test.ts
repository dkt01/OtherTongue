// The load of the view "Culture notes" stops when the page is gone (bead OtherTongue-cdta.35).
// A learner can leave the page before the pack arrives. The load then changes no title, no
// history entry and no focus on the next page. A real browser checks the rest of the page
// (e2e/culture.spec.ts).
import { flushSync, mount, unmount } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Dictionary } from '../dictionary/data';
import Culture from './Culture.svelte';

const read = vi.hoisted(() => ({
  wait: Promise.resolve<unknown>(null),
  done: (() => {}) as (dictionary: unknown) => void,
}));
vi.mock('../dictionary/data', () => ({ loadDictionary: () => read.wait }));
vi.mock('../settings/settings.svelte', () => ({
  getSettings: () => ({ ready: Promise.resolve(), get: () => true }),
}));

const NEXT_PAGE = 'Settings - Other Tongue';
/** A pack with no festival: the list is empty. */
const empty = { words: new Map(), examples: new Map(), rows: [] } as unknown as Dictionary;

let target: HTMLElement;
beforeEach(() => {
  read.wait = new Promise((resolve) => (read.done = resolve));
  document.title = NEXT_PAGE;
  target = document.body.appendChild(document.createElement('div'));
});
afterEach(() => {
  document.body.replaceChildren();
  vi.restoreAllMocks();
});

/** The list of culture notes, opened from another page, while the app reads the pack. */
function render() {
  const app = mount(Culture, {
    target,
    props: {
      visit: { entryId: null, culture: '', how: 'open' },
      show: vi.fn(),
      onnavigate: vi.fn(),
    },
  });
  flushSync();
  return app;
}

/** The pack arrives, and each step of the load that follows ends. */
async function arrive(dictionary: Dictionary | null) {
  read.done(dictionary);
  await new Promise((resolve) => setTimeout(resolve));
  flushSync();
}

describe('the load of the culture notes', () => {
  it('gives the page its title and puts the focus on its heading', async () => {
    const app = render();
    await arrive(empty);
    expect(document.title).toBe('Culture notes - Other Tongue');
    expect(document.activeElement).toBe(target.querySelector('h1'));
    await unmount(app);
  });

  it('changes nothing after the page is gone', async () => {
    const app = render();
    expect(target.querySelector('h1')?.textContent).toBe('Dictionary');
    await unmount(app);
    // The next page has its title, and the learner is on one of its controls.
    const control = document.body.appendChild(document.createElement('button'));
    control.focus();
    const replaced = vi.spyOn(history, 'replaceState');
    const failed = vi.fn();
    process.once('unhandledRejection', failed);

    await arrive(empty);
    process.off('unhandledRejection', failed);
    expect(document.title).toBe(NEXT_PAGE);
    expect(document.activeElement).toBe(control);
    expect(replaced).not.toHaveBeenCalled();
    expect(failed).not.toHaveBeenCalled();
  });
});
