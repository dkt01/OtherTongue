// The focus of the places Learn and Script when the load phase ends (bead OtherTongue-dv73). The
// page has one title for the load phase and one for the list. A real browser checks the other
// focus rules (e2e/path-focus.spec.ts, e2e/places.spec.ts).
import { flushSync, mount, unmount } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import Home from './Home.svelte';
import type { HomeData } from './load';

/** A pack with no lessons: the page that follows the load phase is small. */
const found = {
  course: { lessons: [], units: [] },
  onboardingDone: true,
  progress: {},
  completed: new Set<string>(),
  inReview: new Set<string>(),
  due: Promise.resolve(0),
} as unknown as HomeData;

const read = vi.hoisted(() => ({ wait: Promise.resolve(), done: () => {} }));
vi.mock('./load', () => ({
  loadHome: () => read.wait.then(() => found),
  syncedNow: () => Promise.resolve(false),
  tourNow: () => Promise.resolve(false),
  startVisit: () => undefined,
  askOtherPlace: () => Promise.resolve(),
  dayNoteNow: () => null,
  todayCardNow: () => null,
  openedLink: () => [],
}));
vi.mock('./after-paint', () => ({ afterPaint: () => Promise.resolve() }));
vi.mock('../packs/startup', () => ({ updatePack: () => Promise.resolve(false) }));
vi.mock('../sync/view', () => ({ syncView: () => null }));
vi.mock('../settings/settings.svelte', () => ({
  getSettings: () => ({ ready: Promise.resolve(), get: () => true, set: () => Promise.resolve() }),
}));
// A sign-up on this device: the load reads no sync state.
vi.mock('../auth/auth.svelte', () => ({
  getAuth: () => ({ status: 'signedIn', user: { userId: 'u1' }, signedUpHere: true }),
}));

let cleanup = () => {};
beforeEach(() => {
  vi.stubGlobal('matchMedia', () => ({
    matches: false,
    addEventListener() {},
    removeEventListener() {},
  }));
  read.wait = new Promise<void>((resolve) => (read.done = resolve));
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

/** The page "Script" in its load phase. */
function render() {
  const target = document.body.appendChild(document.createElement('div'));
  const app = mount(Home, {
    target,
    props: {
      route: { tab: 'script', selected: null },
      onnavigate: vi.fn(),
      onback: vi.fn(),
      onopen: vi.fn(),
      nav: { openPlace: vi.fn(), openHelp: vi.fn() },
      onemail: vi.fn(),
      ontour: vi.fn(),
    },
  });
  flushSync();
  cleanup = () => {
    void unmount(app);
    target.remove();
  };
  const title = () => target.querySelector<HTMLElement>('h1')!;
  /** The pack arrives, and the page of the list replaces the load phase. */
  const arrive = async (loading: HTMLElement) => {
    read.done();
    await vi.waitFor(() => expect(target.querySelector('[data-focus="check"]')).not.toBeNull());
    expect(loading.isConnected).toBe(false);
  };
  return { title, arrive };
}

describe('Home, when the load phase ends', () => {
  it('gives the focus to the new title, if the title of the load phase has it', async () => {
    const { title, arrive } = render();
    const loading = title();
    // A press on the place of the page in view does this (App.svelte, focusTitle).
    loading.focus();
    expect(document.activeElement).toBe(loading);
    await arrive(loading);
    await vi.waitFor(() => expect(document.activeElement).toBe(title()));
    expect(title().textContent).toBe('Script');
  });

  it('moves no focus on the first load, if the title does not have it', async () => {
    const { title, arrive } = render();
    await arrive(title());
    // One more turn: a focus that moves, moves after the page shows.
    await new Promise((resolve) => setTimeout(resolve));
    expect(document.activeElement).not.toBe(title());
  });
});
