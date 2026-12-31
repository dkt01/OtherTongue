// The page views of the top bar (docs/specs/practice-days.md, sections 3, 5 and 8): when a page
// view shows the chips, which motion it plays, and when the store reads. The store is a pretend
// one. TopChips.svelte.test.ts has the real store.
import { beforeEach, describe, expect, it } from 'vitest';
import {
  createBar,
  noteView,
  pageView,
  readSettings,
  settingsSync,
  viewStartsNow,
} from './bar.svelte';
import type { Streak } from './counts';
import type { PracticeStore } from './store.svelte';
import type { StreakChange } from './streak';

const STREAK: Streak = { count: 5, start: 100 };

/**
 * A store that counts its calls. `ready`: the counts are there, and they are those of today.
 * `counts`: the counts are there. They can be those of the day before. `loaded`: a read gave the
 * settings.
 */
function pretendStore({
  ready = true,
  note = false,
  counts,
  loaded,
}: { ready?: boolean; note?: boolean; counts?: boolean; loaded?: boolean } = {}) {
  const state = {
    ready,
    counts: counts ?? ready,
    loaded: loaded ?? ready,
    streak: STREAK as Streak | null,
    kind: { kind: 'rise', from: 4 } as StreakChange,
    note,
    reads: 0,
    shown: 0,
    /** Ends the reads that run. */
    done: () => {},
  };
  const store = {
    needsRead: () => !state.ready,
    read: () => {
      state.reads++;
      return new Promise<void>((resolve) => {
        const before = state.done;
        state.done = () => {
          before();
          state.ready = true;
          state.counts = true;
          state.loaded = true;
          resolve();
        };
      });
    },
    showStreak: () => {
      state.shown++;
      return state.kind;
    },
    get counts() {
      return state.counts ? {} : null;
    },
    get loaded() {
      return state.loaded;
    },
    get view() {
      return { streak: state.streak, note: state.note };
    },
  } as unknown as PracticeStore;
  /** The reads end, and the tasks that wait for them run. */
  const settle = async () => {
    state.done();
    state.done = () => {};
    await Promise.resolve();
    await Promise.resolve();
  };
  return { state, store, settle };
}

const motion = () => false;

describe('a page view', () => {
  it('shows the chips if the counts are ready when the content is ready', () => {
    const { state, store } = pretendStore();
    const bar = createBar({ store, reducedMotion: motion });
    expect(bar.live).toBe(false);
    bar.view('dictionary');
    expect(bar.live).toBe(true);
    expect(bar.change).toEqual({ kind: 'rise', from: 4 });
    // The streak is saved as seen one time, and the store did not read.
    expect(state.shown).toBe(1);
    expect(state.reads).toBe(0);
  });

  it('with reduced motion, saves the streak as seen and plays no motion', () => {
    const { state, store } = pretendStore();
    const bar = createBar({ store, reducedMotion: () => true });
    bar.view('you');
    expect(bar.live).toBe(true);
    expect(bar.change).toEqual({ kind: 'none' });
    expect(state.shown).toBe(1);
  });

  it('shows no chip if the counts are not ready then, also after the read ends', async () => {
    const { state, store, settle } = pretendStore({ ready: false });
    const bar = createBar({ store, reducedMotion: motion });
    // The read starts before the content is ready.
    expect(state.reads).toBe(1);
    bar.view('dictionary');
    expect(bar.live).toBe(false);
    await settle();
    // Row 91: the end of the read shows no chip. A sync and a return into view are late too.
    bar.sync(0, false);
    bar.back();
    bar.inView(STREAK);
    expect(bar.live).toBe(false);
    expect(state.shown).toBe(0);
    expect(state.reads).toBe(1);
  });

  it('shows the chips in the next page view', async () => {
    const { state, store, settle } = pretendStore({ ready: false });
    createBar({ store, reducedMotion: motion }).view('dictionary');
    await settle();
    const next = createBar({ store, reducedMotion: motion });
    next.view('you');
    expect(next.live).toBe(true);
    expect(state.reads).toBe(1);
  });

  it('shows the chips with the content if the read ends before the content is ready', async () => {
    const { store, settle } = pretendStore({ ready: false });
    const bar = createBar({ store, reducedMotion: motion });
    bar.view(null);
    await settle();
    bar.view('dictionary');
    expect(bar.live).toBe(true);
  });

  it('shows no chip if the chips code arrived after the content', () => {
    const { state, store } = pretendStore();
    const bar = createBar({ store, late: true, reducedMotion: motion });
    bar.view('settings');
    expect(bar.live).toBe(false);
    expect(state.shown).toBe(0);
  });

  it('takes the chips away while the page loads again, and decides again after it', () => {
    const { state, store } = pretendStore();
    const bar = createBar({ store, loads: true, reducedMotion: motion });
    bar.view('learn');
    bar.view(null);
    expect(bar.live).toBe(false);
    expect(bar.change).toEqual({ kind: 'none' });
    bar.view('learn');
    expect(bar.live).toBe(true);
    expect(state.shown).toBe(2);
  });

  it('starts again when the place changes with no load', () => {
    const { state, store } = pretendStore();
    const bar = createBar({ store, loads: true, reducedMotion: motion });
    bar.view('learn');
    state.kind = { kind: 'none' };
    bar.view('script');
    expect(bar.live).toBe(true);
    expect(bar.change).toEqual({ kind: 'none' });
    expect(state.shown).toBe(2);
    // The same place again is no new page view.
    bar.view('script');
    expect(state.shown).toBe(2);
  });
});

describe('the reads', () => {
  it('does not read for a page with a load step', () => {
    const { state, store } = pretendStore({ ready: false });
    const bar = createBar({ store, loads: true, reducedMotion: motion });
    bar.view(null);
    bar.view('learn');
    expect(bar.live).toBe(false);
    expect(state.reads).toBe(0);
  });

  it('reads when the place changes with no load, after midnight (row 30)', async () => {
    const { state, store, settle } = pretendStore();
    const bar = createBar({ store, loads: true, reducedMotion: motion });
    bar.view('learn');
    // The local day changed: the counts in the store are those of the day before.
    state.ready = false;
    bar.view('script');
    expect(bar.live).toBe(false);
    expect(state.reads).toBe(1);
    await settle();
    bar.view('learn');
    expect(bar.live).toBe(true);
  });

  it('starts one read for the loading frame and the page that follows it', async () => {
    const { state, store, settle } = pretendStore({ ready: false });
    createBar({ store, reducedMotion: motion }).view(null);
    createBar({ store, reducedMotion: motion }).view('settings');
    expect(state.reads).toBe(1);
    await settle();
  });

  it('reads after a sync that changed the events, but not for a page with a load step', async () => {
    const one = pretendStore();
    const bar = createBar({ store: one.store, reducedMotion: motion });
    bar.sync(3, false);
    expect(one.state.reads).toBe(0);
    bar.sync(4, false);
    expect(one.state.reads).toBe(1);
    await one.settle();

    const other = pretendStore();
    const home = createBar({ store: other.store, loads: true, reducedMotion: motion });
    home.sync(3, false);
    home.sync(4, false);
    expect(other.state.reads).toBe(0);
  });

  it('reads for a sync that changed the events while no top bar was there', async () => {
    const { state, store, settle } = pretendStore();
    // Learn has a load step. Then a lesson: no page shell, and so no bar. A sync ends there.
    createBar({ store, loads: true, reducedMotion: motion }).sync(3, false);
    const bar = createBar({ store, reducedMotion: motion });
    bar.view('dictionary');
    bar.sync(4, false);
    expect(state.reads).toBe(1);
    await settle();
    // The next bar saw that version.
    createBar({ store, reducedMotion: motion }).sync(4, false);
    expect(state.reads).toBe(1);
  });

  it('does not read for a sync that a page with a load step saw', () => {
    const { state, store } = pretendStore();
    const home = createBar({ store, loads: true, reducedMotion: motion });
    home.sync(3, false);
    // The load step of that page reads the events of version 4.
    home.sync(4, false);
    createBar({ store, reducedMotion: motion }).sync(4, false);
    expect(state.reads).toBe(0);
  });

  it('reads at the end of a sync if the data of the account was not ready (row 98)', async () => {
    const { state, store, settle } = pretendStore({ ready: false });
    const bar = createBar({ store, loads: true, reducedMotion: motion });
    bar.view('learn');
    bar.sync(0, true);
    expect(state.reads).toBe(0);
    bar.sync(0, false);
    expect(state.reads).toBe(1);
    await settle();
    // Learn does not change. The next page view has the chips.
    expect(bar.live).toBe(false);
    bar.view('script');
    expect(bar.live).toBe(true);
  });

  it('does not read at the end of a sync for counts of the day before (row 31)', () => {
    const { state, store } = pretendStore();
    const bar = createBar({ store, loads: true, reducedMotion: motion });
    bar.view('learn');
    // Midnight: the store needs a read, and the page keeps its counts.
    state.ready = false;
    bar.sync(0, true);
    bar.sync(0, false);
    expect(state.reads).toBe(0);
    expect(bar.live).toBe(true);
  });

  it('does not read at the end of a sync if the counts are ready', () => {
    const { state, store } = pretendStore();
    const bar = createBar({ store, reducedMotion: motion });
    bar.sync(0, true);
    bar.sync(0, false);
    expect(state.reads).toBe(0);
  });

  it('reads when the page comes back into view, only if the store needs it', async () => {
    const { state, store, settle } = pretendStore();
    const bar = createBar({ store, loads: true, reducedMotion: motion });
    bar.view('learn');
    bar.back();
    expect(state.reads).toBe(0);
    state.ready = false;
    bar.back();
    bar.back();
    expect(state.reads).toBe(1);
    await settle();
    // The page view was live, so it shows the new counts.
    expect(bar.live).toBe(true);
  });
});

describe('the reads of the group "Motivation" of Settings', () => {
  it('reads if the store has no settings, and one time for the group and the top bar', async () => {
    const { state, store, settle } = pretendStore({ ready: false });
    readSettings(store);
    expect(state.reads).toBe(1);
    // The top bar of Settings comes with the code of the chips, after the group.
    createBar({ store, reducedMotion: motion }).view('you');
    readSettings(store);
    expect(state.reads).toBe(1);
    await settle();
    readSettings(store);
    expect(state.reads).toBe(1);
  });

  it('does not read if the store has the settings, also before the first sync ends', () => {
    // The data of the account is not ready, so the store has no counts. It has the settings.
    const { state, store } = pretendStore({ ready: false, loaded: true });
    readSettings(store);
    expect(state.reads).toBe(0);
  });

  it('reads again after a sign-out that failed, also while an older read runs', async () => {
    const { state, store, settle } = pretendStore({ ready: false });
    readSettings(store);
    expect(state.reads).toBe(1);
    // The read that runs is one of the old log: the store drops it.
    readSettings(store, true);
    expect(state.reads).toBe(2);
    await settle();
  });

  it('reads one time at the start if the store has no settings, and after a sync that changed the events', async () => {
    const { state, store, settle } = pretendStore({ ready: false });
    // The group comes into the page: its 2 calls.
    readSettings(store);
    settingsSync(3, store);
    expect(state.reads).toBe(1);
    await settle();
    // The group comes into the page again, with the same version.
    readSettings(store);
    settingsSync(3, store);
    expect(state.reads).toBe(1);
    settingsSync(4, store);
    expect(state.reads).toBe(2);
    await settle();
  });

  it('reads at the start if no read of this module has the events of the version', async () => {
    // The load step of a page gave the settings to the store, at a version that is not known here.
    const { state, store, settle } = pretendStore();
    readSettings(store);
    expect(state.reads).toBe(0);
    settingsSync(3, store);
    expect(state.reads).toBe(1);
    await settle();
    settingsSync(3, store);
    expect(state.reads).toBe(1);
  });

  it('reads one time at a cold start on Settings, for the top bar and the group', async () => {
    const { state, store, settle } = pretendStore({ ready: false });
    // The top bar is first: it reads when it starts, and then it sees the version.
    const bar = createBar({ store, reducedMotion: motion });
    bar.sync(3, false);
    readSettings(store);
    settingsSync(3, store);
    expect(state.reads).toBe(1);
    await settle();
  });

  it('reads one time for a sync that the top bar and the group see', async () => {
    const { state, store, settle } = pretendStore();
    const bar = createBar({ store, reducedMotion: motion });
    bar.sync(3, false);
    // The read of the group at its start.
    settingsSync(3, store);
    expect(state.reads).toBe(1);
    await settle();
    // The top bar is first.
    bar.sync(4, false);
    settingsSync(4, store);
    expect(state.reads).toBe(2);
    await settle();
    // The group is first.
    settingsSync(5, store);
    bar.sync(5, false);
    expect(state.reads).toBe(3);
    await settle();
  });

  it('reads for a sync that changed the events while Settings was not there', async () => {
    const { state, store, settle } = pretendStore();
    // Learn has a load step, so its top bar saw version 3 and did not read. Then a lesson.
    createBar({ store, loads: true, reducedMotion: motion }).sync(3, false);
    settingsSync(4, store);
    expect(state.reads).toBe(1);
    await settle();
  });

  it('reads for a sync version that a top bar with a load step saw and did not read', async () => {
    const { state, store, settle } = pretendStore();
    // "You" has a load step. Its top bar and the group saw version 3, and the group read it.
    const you = createBar({ store, loads: true, reducedMotion: motion });
    you.sync(3, false);
    settingsSync(3, store);
    expect(state.reads).toBe(1);
    await settle();
    // A pull stores a new goal. The top bar of "You" sees version 4 and does not read: its page
    // reads later. The learner opens Settings before that read.
    you.sync(4, false);
    expect(state.reads).toBe(1);
    // The store has the settings of version 3, so only the version can start the read.
    readSettings(store);
    settingsSync(4, store);
    expect(state.reads).toBe(2);
    await settle();
    // The top bar of Settings saw the version too. One read is enough.
    createBar({ store, reducedMotion: motion }).sync(4, false);
    settingsSync(4, store);
    expect(state.reads).toBe(2);
  });
});

describe('a change in view', () => {
  it('shows a new count with no motion, and saves it as seen (row 61)', () => {
    const { state, store } = pretendStore();
    const bar = createBar({ store, reducedMotion: motion });
    bar.view('learn');
    // The streak of the first paint.
    bar.inView(STREAK);
    expect(bar.change).toEqual({ kind: 'rise', from: 4 });
    expect(state.shown).toBe(1);

    state.streak = { count: 6, start: 100 };
    bar.inView(state.streak);
    expect(bar.change).toEqual({ kind: 'none' });
    expect(state.shown).toBe(2);
  });

  it('plays no motion when the streak goes away', () => {
    const { state, store } = pretendStore();
    const bar = createBar({ store, reducedMotion: motion });
    bar.view('learn');
    bar.inView(null);
    expect(bar.change).toEqual({ kind: 'none' });
    // `showStreak` saves nothing with no streak.
    expect(state.shown).toBe(2);
  });

  it('takes the old number away when the motion ends', () => {
    const { store } = pretendStore();
    const bar = createBar({ store, reducedMotion: motion });
    bar.view('learn');
    bar.rest();
    expect(bar.change).toEqual({ kind: 'none' });
  });
});

describe('the note "New: days practiced"', () => {
  const noteBar = (given: Parameters<typeof pretendStore>[0], late = false) => {
    const pretend = pretendStore(given);
    const bar = createBar({ store: pretend.store, loads: true, late, reducedMotion: motion });
    return { ...pretend, bar };
  };

  it('is due in a live page view of Learn or Script, if the learner did not see it', () => {
    for (const place of ['learn', 'script']) {
      const { bar } = noteBar({ note: true });
      expect(noteView.due).toBe(false);
      bar.view(place);
      expect(bar.live).toBe(true);
      expect(noteView.due).toBe(true);
      bar.leave();
    }
    const { bar } = noteBar({ note: false });
    bar.view('learn');
    expect(noteView.due).toBe(false);
  });

  it('is not due on another main page: the note waits for Learn (row 46)', () => {
    const { bar } = noteBar({ note: true });
    for (const place of ['dictionary', 'you', 'help']) {
      bar.view(place);
      expect(bar.live).toBe(true);
      expect(noteView.due).toBe(false);
    }
  });

  it('is not due if the counts are not ready: that page view has no chip', async () => {
    const { bar, settle } = noteBar({ ready: false, note: true });
    bar.view('learn');
    expect(noteView.due).toBe(false);
    // The end of a read does not bring the note into that page view.
    bar.back();
    await settle();
    expect(bar.live).toBe(false);
    expect(noteView.due).toBe(false);
    // The next page view has the chip and the note.
    bar.view('script');
    expect(noteView.due).toBe(true);
    bar.leave();
  });

  it('is not due if the chips code arrived after the content, until the next page view', () => {
    const { bar } = noteBar({ note: true }, true);
    bar.view('learn');
    expect(bar.live).toBe(false);
    expect(noteView.due).toBe(false);
    bar.view('script');
    expect(bar.live).toBe(true);
    expect(noteView.due).toBe(true);
    bar.leave();
  });

  it('stays until the page view ends, also after the store has it as seen', () => {
    const { state, bar } = noteBar({ note: true });
    bar.view('learn');
    // DayNote.svelte rendered: the store has the note as seen.
    noteView.entered = true;
    state.note = false;
    bar.inView(STREAK);
    bar.sync(0, false);
    bar.back();
    expect(noteView).toEqual({ due: true, entered: true });
    // The next page view has no note, and nothing came in there.
    bar.view('script');
    expect(noteView).toEqual({ due: false, entered: false });
  });

  it('goes away while the page loads again', () => {
    const { bar } = noteBar({ note: true });
    bar.view('learn');
    noteView.entered = true;
    bar.view(null);
    expect(noteView).toEqual({ due: false, entered: false });
  });

  it('goes away with its top bar, and the end of an older bar keeps the note of a newer one', () => {
    const older = noteBar({ note: true });
    older.bar.view('learn');
    older.bar.leave();
    expect(noteView.due).toBe(false);

    older.bar.view('script');
    const newer = noteBar({ note: true });
    newer.bar.view('learn');
    older.bar.leave();
    expect(noteView.due).toBe(true);
    newer.bar.leave();
    expect(noteView.due).toBe(false);
  });
});

describe('the page view, for the "Today" card', () => {
  /** The tasks that wait run. */
  const nextTask = () => Promise.resolve();

  // A test above can leave its page view live. A bar that goes away ends its page view.
  beforeEach(() => {
    const before = createBar({ store: pretendStore().store, reducedMotion: motion });
    before.view('help');
    before.leave();
  });

  it('is live when the top bar shows the chips, until the page view ends', () => {
    const { store } = pretendStore();
    const bar = createBar({ store, loads: true, reducedMotion: motion });
    expect(pageView.live).toBe(false);
    bar.view('learn');
    expect(pageView.live).toBe(true);
    // A change in view does not end the page view.
    bar.inView({ count: 6, start: 100 });
    bar.sync(0, false);
    bar.back();
    expect(pageView.live).toBe(true);
    bar.view(null);
    expect(pageView.live).toBe(false);
    bar.view('learn');
    expect(pageView.live).toBe(true);
    bar.leave();
    expect(pageView.live).toBe(false);
  });

  it('is not live if the counts are not ready, also after the read ends (row 98)', async () => {
    const { store, settle } = pretendStore({ ready: false });
    const bar = createBar({ store, loads: true, reducedMotion: motion });
    bar.view('learn');
    expect(pageView.live).toBe(false);
    bar.back();
    await settle();
    expect(pageView.live).toBe(false);
    // The next page view has the chips, so it has the card.
    bar.view('script');
    expect(pageView.live).toBe(true);
    bar.leave();
  });

  it('is not live if the chips code arrived after the content', () => {
    const { store } = pretendStore();
    const bar = createBar({ store, loads: true, late: true, reducedMotion: motion });
    bar.view('learn');
    expect(pageView.live).toBe(false);
    expect(viewStartsNow()).toBe(false);
    bar.leave();
  });

  it('starts in the task of its first paint, and not in a later task', async () => {
    const { store } = pretendStore();
    const bar = createBar({ store, loads: true, reducedMotion: motion });
    expect(viewStartsNow()).toBe(false);
    bar.view('learn');
    expect(viewStartsNow()).toBe(true);
    await nextTask();
    expect(viewStartsNow()).toBe(false);
    expect(pageView.live).toBe(true);

    // The next page view starts again.
    bar.view('script');
    expect(viewStartsNow()).toBe(true);
    await nextTask();
    expect(viewStartsNow()).toBe(false);
    bar.leave();
  });

  it('does not start while the page loads, and a page view that ends is no start', async () => {
    const { store } = pretendStore();
    const bar = createBar({ store, loads: true, reducedMotion: motion });
    bar.view(null);
    expect(viewStartsNow()).toBe(false);
    bar.view('learn');
    bar.leave();
    expect(viewStartsNow()).toBe(false);
    await nextTask();
  });

  it('stays live for a newer bar when an older bar goes away', () => {
    const older = createBar({ store: pretendStore().store, reducedMotion: motion });
    older.view('dictionary');
    const newer = createBar({ store: pretendStore().store, loads: true, reducedMotion: motion });
    newer.view('learn');
    older.leave();
    expect(pageView.live).toBe(true);
    newer.leave();
    expect(pageView.live).toBe(false);
  });
});
