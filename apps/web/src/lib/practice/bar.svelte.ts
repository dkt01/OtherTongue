/**
 * The page views of the top bar (docs/specs/practice-days.md, sections 3, 5 and 8). TopChips.svelte
 * draws the chips, and this module decides when they show and when the store reads. It is in a
 * lazy chunk (section 8, rule 5).
 *
 * - **A page view** starts when the content of a main page is ready, and when the place changes
 *   with no load (Learn and Script are one page). It ends when the page goes away.
 * - **Live.** A page view shows the chips only if the counts are ready when its content is ready,
 *   and the chips code is there then (section 8, rule 7). A page view that is not live shows no
 *   chip until it ends, also after a sync, a return into view or a change of a setting. A live
 *   page view shows each later change at once, with no motion (section 5, rule 4).
 * - **Counts of another day are not ready.** After midnight or a change of time zone, the store
 *   must read first (`needsRead`). So no chip shows a count of the day before as "today".
 * - **Who reads.** A page with a load step (Learn, Script, "You") gives its events to the store
 *   (../path/load.ts), so this module does not read the log a second time for it. For each other
 *   main page, this module reads when the store needs it.
 * - **No timer.** A page that stays in view over midnight keeps its counts (section 3).
 * - **The note "New: days practiced"** needs the day chip (section 6, rule 1). So this module
 *   decides it, when a page view starts: only a live page view of Learn or Script can have it.
 * - **The "Today" card** of Learn shows what the chips show. So it reads `pageView` of this
 *   module: a page view that is not live has no card
 *   (docs/design-standard/components/learning.md, '"Today" card', rule 2). card.svelte.ts decides
 *   the motion of the card.
 * - **The group "Motivation" of Settings** needs the settings of the store, also when the code of
 *   the chips did not load. It reads with `readSettings` and `settingsSync`. They share the reads
 *   of this module, so the top bar and the group do not read the log 2 times for one cause.
 * - **Seen is not read.** A top bar with a load step sees a sync version and does not read: its
 *   page reads later. So the group does not trust a version that a bar saw. It reads, unless a
 *   read of this module started at that version (`readVersions`).
 */
import { getPractice, type PracticeStore } from './store.svelte';
import type { Streak } from './counts';
import type { StreakChange } from './streak';

const NONE: StreakChange = { kind: 'none' };

/** The places that show the note "New: days practiced" (section 6, rule 1). */
const NOTE_PLACES: readonly string[] = ['learn', 'script'];

/**
 * The note "New: days practiced" in the page view of the top bar (section 6). The bar of that page
 * view sets `due`, and DayNote.svelte sets `entered`. A page with no chips has no note: the code
 * of the chips did not load, or it arrived after the content.
 */
export const noteView = $state({
  /**
   * This page view shows the note. Its top bar has the day chip, and the learner did not see the
   * note when the page view started. It stays true until the page view ends.
   */
  due: false,
  /**
   * The note was in the page in this page view. Then the note and the day chip do not come in a
   * second time, for example after the page of a lesson on a phone.
   */
  entered: false,
});

/** The bar of the page view that has the note. */
let noteBar: object | undefined;

/**
 * The page view of the top bar, for the "Today" card of Learn (TodayCard.svelte). A row of the
 * card shows when its chip shows (docs/design-standard/components/learning.md, '"Today" card',
 * rule 2). So the card is in a page view that shows the chips, and in no other.
 */
export const pageView = $state({
  /** This page view shows the chips. It stays true until the page view ends. */
  live: false,
});

/** The bar of the page view that `pageView` describes. */
let liveBar: object | undefined;

/** A live page view started, and the microtask that `setLive` queued at that start did not run. */
let starting = false;

/**
 * True from the start of a live page view until the microtask that `setLive` queues at that start.
 * A part that comes into the page with the page view can play the motion of the streak (section 5,
 * rule 2). A part that comes later shows its count with no motion: after a sync that brings the
 * first practice day, and after the window got wide (section 5, rule 4). Not reactive: read it
 * when the part comes into the page.
 */
export const viewStartsNow = () => starting;

/** The reads that this module started and that run now. */
let running = 0;

/**
 * For each store, the sync version that a bar saw last. All the bars of a store share it: a sync
 * can change the events while no page shell is there, for example in a lesson.
 */
const seenVersions = new WeakMap<PracticeStore, number>();

/**
 * For each store, the sync version that the callers saw last when the last read of this module
 * started. That read has the events of that version, or newer ones. `undefined`: the read started
 * before the first call of `syncChanged` for the store.
 */
const readVersions = new WeakMap<PracticeStore, number | undefined>();

function read(store: PracticeStore) {
  readVersions.set(store, seenVersions.get(store));
  running++;
  // `read` never rejects.
  void store.read().then(() => running--);
}

/** A read, if the store needs one and none runs. */
function readIfNeeded(store: PracticeStore) {
  if (running === 0 && store.needsRead()) read(store);
}

/**
 * True if a sync changed the events since the last call for this store, by any caller. The first
 * call for a store gives false: its reader has the events of now. A read of this module that
 * started before that call is such a reader, so it gets the version of the call.
 */
function syncChanged(store: PracticeStore, version: number): boolean {
  const seenVersion = seenVersions.get(store);
  seenVersions.set(store, version);
  if (seenVersion !== undefined) return version !== seenVersion;
  if (readVersions.has(store)) readVersions.set(store, version);
  return false;
}

/**
 * For the group "Motivation" of Settings: a read, if the store has no settings of this sign-in and
 * no read runs. `again`: the event log of the user is a new one with no page load, after a
 * sign-out that failed. The store then lost its memory, and a read that runs now can be one of the
 * old log, which the store drops. So a new read starts in each case.
 */
export function readSettings(store: PracticeStore, again = false) {
  if (again || (running === 0 && !store.loaded)) read(store);
}

/**
 * For the group "Motivation" of Settings: the sync version, at the start and after each change. A
 * control must show a choice of another device (section 7, rule 5). So the group needs a read of
 * this version: one starts, unless the last read of this module started at this version. A version
 * that a bar only saw is not enough. A top bar with a load step does not read, and its page can go
 * away before it reads. The top bar of Settings and the group see each new version, and only the
 * first of the 2 reads.
 */
export function settingsSync(version: number, store: PracticeStore) {
  syncChanged(store, version);
  if (readVersions.get(store) !== version) read(store);
}

/** The device asks for reduced motion now. */
export const reduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** The 2 streaks are the same: the count and the start. */
export const same = (one: Streak | null, other: Streak | null) =>
  one?.count === other?.count && one?.start === other?.start;

export interface BarOptions {
  store?: PracticeStore;
  /** The page has a load step that gives its events to the store before its content shows. */
  loads?: boolean;
  /** The chips code arrived after the content of the page was in view. */
  late?: boolean;
  reducedMotion?: () => boolean;
}

export function createBar(options: BarOptions = {}) {
  const { store = getPractice(), loads = false, reducedMotion = reduced } = options;
  let late = options.late ?? false;

  /** This page view shows the chips. */
  let live = $state(false);
  /** The motion of the streak in this page view (motion 15). `none` after it ended. */
  let change = $state.raw<StreakChange>(NONE);
  /** The place of the page view. Null: the content is not ready. Undefined: before the first call. */
  let at: string | null | undefined;
  /** The streak that the bar showed last in this page view. */
  let shown: Streak | null = null;
  let wasSyncing = false;

  // The counts can be ready when the content is ready, also after a cold start (section 10, row 90).
  if (!loads) readIfNeeded(store);

  /** The note of the page view that starts or ends now. */
  function setNote(due: boolean) {
    noteView.due = due;
    noteView.entered = false;
    noteBar = due ? bar : undefined;
  }

  /** The page view that starts or ends now shows the chips, or not. The card of Learn reads it. */
  function setLive(now: boolean) {
    live = now;
    pageView.live = now;
    liveBar = now ? bar : undefined;
    starting = now;
    // The parts of the page view come into the page before this microtask runs. A part that comes
    // after it is not at the start of the page view.
    if (now) queueMicrotask(() => (starting = false));
  }

  /** `direct`: the place changed with no load step between. */
  function start(place: string, direct: boolean) {
    const tooLate = late;
    late = false;
    change = NONE;
    setNote(false);
    if (tooLate || store.needsRead()) {
      setLive(false);
      if (!loads || direct) readIfNeeded(store);
      return;
    }
    setLive(true);
    // `view.note` is true only with a day count, so this page view has the day chip.
    setNote(NOTE_PLACES.includes(place) && store.view.note);
    // It saves the streak as seen at once, also with reduced motion (section 5, rules 3 and 5).
    const kind = store.showStreak('bar');
    shown = store.view.streak;
    change = reducedMotion() ? NONE : kind;
  }

  const bar = {
    /** Reactive. */
    get live() {
      return live;
    },
    /** Reactive. Only `rise` has an old number, and only until `rest`. */
    get change() {
      return change;
    },
    /**
     * The page shows the content of `place` now, or its content is not ready (null). A new place,
     * or new content after a load, starts a page view.
     */
    view(place: string | null) {
      if (place === at) return;
      const before = at;
      at = place;
      if (place === null) {
        setLive(false);
        change = NONE;
        setNote(false);
      } else start(place, typeof before === 'string');
    },
    /**
     * The top bar goes away, so its page view ends. A newer bar can have the note then, and the
     * page view of a newer bar stays as it is.
     */
    leave() {
      if (noteBar === bar) setNote(false);
      if (liveBar === bar) setLive(false);
    },
    /** The motion ended: the old number goes out of the markup. */
    rest() {
      change = NONE;
    },
    /**
     * The streak in view, after each change. A new count in a live page view shows with no motion,
     * and the store saves it as seen (section 5, rule 4).
     */
    inView(streak: Streak | null) {
      if (!live || same(streak, shown)) return;
      shown = streak;
      change = NONE;
      store.showStreak('bar');
    },
    /**
     * The sync state, at the start and after each change. A sync that changed the events needs a
     * read (section 3). The end of a sync can make the data of the account ready (section 7,
     * rule 4): then the next page view has the counts.
     */
    sync(version: number, syncing: boolean) {
      const ended = wasSyncing && !syncing;
      wasSyncing = syncing;
      // A page with a load step reads the events itself, and gives them to the store.
      if (syncChanged(store, version) && !loads) return read(store);
      // Only for counts that are not there. Counts of the day before stay until a moment of
      // section 3: the end of a sync is not one. Not `readIfNeeded`: a read that runs now can be
      // older than the end of the sync.
      if (ended && store.counts === null) read(store);
    },
    /** The page came back into view. The local day or the time zone can be new (section 3). */
    back() {
      readIfNeeded(store);
    },
  };
  return bar;
}
