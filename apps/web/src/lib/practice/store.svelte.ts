/**
 * The practice store (docs/specs/practice-days.md, sections 3, 5, 7 and 8). It holds the counts
 * and the synced settings of the last read, and the streak that each place showed last. It has no
 * UI and no timer. Import this module from a lazy chunk only (section 8, rule 5).
 *
 * - **A read has 2 steps.** `begin` reads the sync state and the seen streaks. `finish` takes the
 *   events that the caller read after `begin`. So a load step or the lesson player gives the
 *   events that it already read, and the order "sync state first, events after that" holds
 *   (section 7, rule 4). `read` does both steps with the event log, for a page with no events.
 * - **Not ready.** `counts` is null before the first read, after a failed read and while the data
 *   of the account is not ready. Then `view` shows nothing, and the store saves no seen streak and
 *   no seen note. The settings do not wait: they have the values of the events on this device.
 * - **Before the first read,** `settings` has the defaults, and `loaded` is false. The defaults are
 *   then not the choices of the learner. So no control of Settings is available then, and the goal
 *   shows no choice.
 * - **No step rejects.** A failed read gives the defaults (section 7, rule 7). A choice of this
 *   page load stays, if its write failed or the learner made it during that read. A failed write
 *   of a setting makes `persistent` false (section 7, rule 7). `dayNoteSeen` is a setting too:
 *   after a failed write of it, the note does not show again until the page reloads.
 * - **Synced settings** come from the fold of `setting.changed`, and only `saveSetting` writes
 *   them. `kv` of the user database keeps only the seen streaks, through the connection of the
 *   event log.
 * - **User change.** The memory is that of one sign-in: one user with one event log. The values
 *   of one sign-in never show for another user, or after the same user signs in again.
 * - **2 reads at the same time.** The read that started last wins. A `finish` of an older read
 *   does nothing after it.
 */
import { getAuth } from '../auth/auth.svelte';
import { learnerSettings, rejectedDayNote, saveSetting } from '../events/learner-settings';
import { getEventLog, type EventLog } from '../events/log';
import type { LearnerSettings, SettingChange, UserEvent } from '../events/types';
import { hasSynced } from '../onboarding/decide';
import {
  localDay,
  practiceCounts,
  welcomeBack,
  type DayOf,
  type PracticeCounts,
  type Streak,
} from './counts';
import {
  PLACES,
  readSeenStreak,
  seenKey,
  streakChange,
  type Place,
  type StreakChange,
} from './streak';
import { practiceView, type PracticeView } from './view';

/** The values with no `setting.changed` event: the fold has them (progress.md section 2.2). */
const DEFAULTS: LearnerSettings = learnerSettings([]);

const FIELDS = Object.keys(DEFAULTS) as (keyof LearnerSettings)[];

type Seen = Partial<Record<Place, Streak>>;

/**
 * One sign-in in this page load: the user, and the event log of that sign-in. Sign-out takes the
 * log away with no reload, so a later sign-in has a new log, also for the same user.
 */
interface SignIn {
  userId: string;
  log: EventLog;
}

const sameSignIn = (one: SignIn | undefined, other: SignIn | undefined): boolean =>
  one !== undefined && one.userId === other?.userId && one.log === other.log;

/** What the store reads from the page. A test gives its own. */
export interface PracticeDeps {
  /** The ID of the signed-in user or of the guest, or `undefined`. */
  userId: () => string | undefined;
  /** No sync is due: a guest, or an account made in this page load. */
  dataHere: () => boolean;
  /** The log of the signed-in user or of the guest. It throws with no user and no guest. */
  log: () => EventLog;
  /** The device clock. */
  now: () => number;
  dayOf: DayOf;
  /** `getTimezoneOffset` of a time, in the zone that the browser gives now. */
  offsetOf: (ms: number) => number;
}

const pageDeps: PracticeDeps = {
  userId: () => getAuth().ownerId,
  dataHere: () => getAuth().dataHere,
  log: getEventLog,
  now: () => Date.now(),
  dayOf: localDay,
  offsetOf: (ms) => new Date(ms).getTimezoneOffset(),
};

/** The first step of a read. Give it to `finish` with the events that were read after it. */
export interface ReadStart {
  /** The sign-in when the step started. `undefined`: no user, or the user has no log. */
  signIn: SignIn | undefined;
  /** The number of the step. A step that started later has a higher number. */
  read: number;
  /** The data of the account is ready (docs/specs/whats-new.md section 1). */
  ready: boolean;
  seen: Seen;
  failed: boolean;
  /** The local writes when the step started. A later write is newer than this read. */
  settingWrites: number;
  seenWrites: number;
}

export function createPracticeStore(given: Partial<PracticeDeps> = {}) {
  const deps = { ...pageDeps, ...given };

  /** Raw: a proxy of the log is not the log. */
  let owner = $state.raw<SignIn | undefined>(undefined);
  let counts = $state.raw<PracticeCounts | null>(null);
  let settings = $state.raw<LearnerSettings>(DEFAULTS);
  let rejectedNote = $state(false);
  let persistent = $state(true);
  /** A read of this sign-in ended: `settings` has the values of its events, or the defaults. */
  let loaded = $state(false);

  /** The clock, the local day and the zone offset of the last read. */
  let readAt = 0;
  let readDay = NaN;
  let readOffset = NaN;
  let seen: Seen = {};
  /** The settings that are in memory only: their write failed. They stay until a reload. */
  let unsaved: Partial<LearnerSettings> = {};
  /** They go up when a write of a setting starts or ends, and when a seen streak changes here. */
  let settingWrites = 0;
  let seenWrites = 0;
  /** For each setting, the value of `settingWrites` at its last write here. */
  let written: Partial<Record<keyof LearnerSettings, number>> = {};
  /** The writes that run now. None of them rejects. */
  let writing: Promise<void> = Promise.resolve();
  /** The number of the last `begin`, and that of the last read that `finish` applied. */
  let begun = 0;
  let applied = 0;

  /** The sign-in now. `undefined`: no user, or the user has no log during a sign-in or sign-out. */
  function signInNow(): SignIn | undefined {
    const userId = deps.userId();
    if (userId === undefined) return undefined;
    try {
      return { userId, log: deps.log() };
    } catch {
      return undefined;
    }
  }

  const mine = () => sameSignIn(owner, signInNow());

  /** Empties the memory when the sign-in changes. */
  function adopt(signIn: SignIn) {
    if (sameSignIn(owner, signIn)) return;
    owner = signIn;
    counts = null;
    settings = DEFAULTS;
    rejectedNote = false;
    persistent = true;
    loaded = false;
    readDay = readOffset = NaN;
    seen = {};
    unsaved = {};
    written = {};
  }

  function track(work: Promise<void>): Promise<void> {
    writing = Promise.all([writing, work]).then(() => {});
    return work;
  }

  /** Step 1: the sync state, then the seen streaks. It never rejects. */
  async function begin(): Promise<ReadStart> {
    const signIn = signInNow();
    const start: ReadStart = {
      signIn,
      read: ++begun,
      ready: false,
      seen: {},
      failed: signIn === undefined,
      settingWrites,
      seenWrites,
    };
    if (!signIn) {
      if (deps.userId() !== undefined) console.warn('practice: the user has no event log');
      return start;
    }
    adopt(signIn);
    try {
      const db = await signIn.log.database();
      start.ready = deps.dataHere() || (await hasSynced(db));
      const rows = await db.kv.bulkGet(PLACES.map(seenKey));
      PLACES.forEach((place, i) => {
        const streak = readSeenStreak(rows[i]?.value);
        if (streak) start.seen[place] = streak;
      });
    } catch (error) {
      console.warn('practice: cannot read the sync state', error);
      start.failed = true;
    }
    return start;
  }

  /** The settings of a read, with the choices of this page load that the read does not have. */
  function withChoices(read: LearnerSettings, start: ReadStart): LearnerSettings {
    const next = { ...read, ...unsaved };
    // A choice that was made during this read is newer than the events of the read.
    for (const field of FIELDS) {
      if ((written[field] ?? 0) > start.settingWrites) {
        Object.assign(next, { [field]: settings[field] });
      }
    }
    return next;
  }

  /** A failed read: no counts, and the defaults (section 7, rule 7). */
  function failRead(start: ReadStart) {
    counts = null;
    settings = withChoices(DEFAULTS, start);
    rejectedNote = false;
  }

  /**
   * Step 2: the events that the caller read after `begin`, or null if that read failed. It reads
   * the device clock one time. It never throws. It does nothing for a step of another sign-in
   * than the one now, and for a step that started before the last one that it applied.
   */
  function finish(start: ReadStart, events: readonly UserEvent[] | null): void {
    const signIn = start.signIn;
    if (!signIn || !sameSignIn(signIn, signInNow()) || start.read < applied) return;
    adopt(signIn);
    applied = start.read;
    // Also after a failed read: the defaults apply, and the page shows (section 7, rule 7).
    loaded = true;
    if (start.failed || !events) {
      failRead(start);
      return;
    }
    try {
      const now = deps.now();
      // Calculate each value before the store changes, so that a failure changes no part alone.
      const read = {
        settings: learnerSettings(events),
        rejectedNote: rejectedDayNote(events),
        day: deps.dayOf(now),
        offset: deps.offsetOf(now),
        counts: start.ready ? practiceCounts(events, now, deps.dayOf) : null,
      };
      settings = withChoices(read.settings, start);
      rejectedNote = read.rejectedNote;
      if (start.seenWrites === seenWrites) seen = start.seen;
      readAt = now;
      readDay = read.day;
      readOffset = read.offset;
      counts = read.counts;
    } catch (error) {
      console.warn('practice: cannot count', error);
      failRead(start);
    }
  }

  /** Both steps, with the events of the log. It never rejects. */
  async function read(): Promise<void> {
    const start = await begin();
    let events: UserEvent[] | null = null;
    if (start.signIn && !start.failed) {
      try {
        events = await start.signIn.log.events();
      } catch (error) {
        console.warn('practice: cannot read the events', error);
      }
    }
    finish(start, events);
  }

  /**
   * True if a main page must read: the store has no counts, the data of the account was not ready
   * at the last read, or the local day or the zone offset changed since then (section 8, rule 1,
   * and section 3). A change of `syncStore.version` also needs a read, and the page sees that.
   */
  function needsRead(now = deps.now()): boolean {
    if (!mine() || counts === null) return true;
    return deps.dayOf(now) !== readDay || deps.offsetOf(now) !== readOffset;
  }

  /** The choice applies at once, with no new read of the events. Then the writer stores it. */
  function choose(change: SettingChange): Promise<void> {
    const signIn = signInNow();
    if (!signIn) return Promise.resolve();
    adopt(signIn);
    settings = { ...settings, ...change };
    const fields = Object.keys(change) as (keyof LearnerSettings)[];
    const mark = () => fields.forEach((field) => (written[field] = ++settingWrites));
    mark();
    const save = async () => {
      let failed = false;
      try {
        await saveSetting(signIn.log, change, deps.dataHere());
      } catch (error) {
        failed = true;
        console.warn('practice: cannot save the setting; it stays in memory only', error);
      }
      if (!sameSignIn(owner, signIn)) return;
      if (failed) Object.assign(unsaved, change);
      else for (const field of fields) delete unsaved[field];
      mark();
      // Each setting counts, also `dayNoteSeen`, which the app writes (section 7, rule 7).
      persistent = Object.keys(unsaved).length === 0;
    };
    return track(save());
  }

  const view = (): PracticeView =>
    mine() ? practiceView(counts, settings, rejectedNote) : practiceView(null, DEFAULTS);

  /**
   * The note "New: days practiced" rendered. It writes `dayNoteSeen` one time. It writes nothing
   * if the note is not due: the day count does not show, the data of the account is not ready, or
   * the log has the event already, also as a rejected event.
   */
  function noteShown(): Promise<void> {
    return view().note ? choose({ dayNoteSeen: true }) : Promise.resolve();
  }

  /**
   * A place shows the streak now. It gives the kind of the change since that place showed a streak
   * last, and saves the streak as seen at once, also for the kind `none`. With no streak in view,
   * the kind is `none` and the last value stays. A failed save shows no error: the next read takes
   * the stored value again, so the motion can play again in the next page view. Call it one time
   * when a page view or an end starts. After a change in view, call it again and play no motion
   * (section 5, rule 4).
   */
  function showStreak(place: Place): StreakChange {
    const streak = view().streak;
    const before = seen[place] ?? null;
    const change = streakChange(before, streak);
    // A streak in view is that of the owner.
    const signIn = owner;
    if (!streak || !signIn) return change;
    if (before?.count === streak.count && before.start === streak.start) return change;
    seen = { ...seen, [place]: streak };
    seenWrites++;
    const row = { key: seenKey(place), value: { count: streak.count, start: streak.start } };
    const save = async () => {
      try {
        // The connection of the log: a second one could make a deleted database again.
        await (await signIn.log.database()).kv.put(row);
      } catch (error) {
        console.warn('practice: cannot save the seen streak', error);
      }
    };
    void track(save());
    return change;
  }

  return {
    begin,
    finish,
    read,
    needsRead,
    showStreak,
    noteShown,
    /** Null while the counts are not ready. Reactive. */
    get counts(): PracticeCounts | null {
      return mine() ? counts : null;
    },
    /** The synced settings of the last read, with the choices made here. Reactive. */
    get settings(): LearnerSettings {
      return mine() ? settings : DEFAULTS;
    },
    /**
     * True when a read of this sign-in ended, also a read that failed. Until then, `settings` has
     * the defaults. The group "Motivation" of Settings then has no control that is available, and
     * its goal shows no choice. Reactive.
     */
    get loaded(): boolean {
      return mine() && loaded;
    },
    /** What shows now. Reactive. */
    get view(): PracticeView {
      return view();
    },
    /** False while a setting is in memory only, because its write failed. Reactive. */
    get persistent(): boolean {
      return !mine() || persistent;
    },
    /** A choice of the daily goal: `0` is Off. Also for the value that shows now. */
    setDailyGoal: (dailyGoal: LearnerSettings['dailyGoal']) => choose({ dailyGoal }),
    setShowDayCount: (showDayCount: boolean) => choose({ showDayCount }),
    /**
     * "Welcome back." for the lesson end of a run, with the clock of the last read. `events` are
     * the events of that read. False while the counts are not ready.
     */
    welcomeBack: (events: readonly UserEvent[], completedId: string): boolean =>
      mine() && counts !== null && welcomeBack(events, completedId, readAt, deps.dayOf),
    /** Ends when each write that started before this call ended. It never rejects. */
    saved: (): Promise<void> => writing,
  };
}

export type PracticeStore = ReturnType<typeof createPracticeStore>;

let shared: PracticeStore | undefined;
/** The app-wide store. The top bar and the "Today" card read it, so they show the same numbers. */
export function getPractice(): PracticeStore {
  return (shared ??= createPracticeStore());
}
