/**
 * One visit to home for the "What's new" popup (docs/specs/whats-new.md section 4). It reads the
 * facts, listens for the use of a control, waits for the pull and loads the popup. The decision
 * is in decide.ts. It loads with the home data (section 6, rule 2).
 */
import type { Component } from 'svelte';
import { getAuth } from '../auth/auth.svelte';
import { getEventLog } from '../events/log';
import { rebuildProgress, rejectedRelease } from '../events/progress';
import { markReleaseSeen } from '../events/release-seen';
import { hasSynced } from '../onboarding/decide';
import { appUpdate } from '../pwa/update.svelte';
import { updateNeeded } from '../pwa/update-needed.svelte';
import { LAST_SUCCESS_KEY } from '../sync/engine';
import { syncStore } from '../sync/store.svelte';
import {
  askAfterWait,
  askBeforeWait,
  askOnOtherPlace,
  popupNotOpened,
  seenVersion,
  type AccountFacts,
  type Releases,
} from './decide';

/** The longest wait for the pull, after the content of home shows (rule 5). */
export const LONGEST_WAIT_MS = 3000;
/** The popup does not open later than this after the content of home shows (rule 7). */
export const LAST_MOMENT_MS = 4000;

/** What a load step of home read: the sync state first, then the event log (rule 1). */
export type LoadFacts = Omit<AccountFacts, 'signedUpHere' | 'dataReady'> & { synced: boolean };

export interface PopupProps {
  /** The seen version, or null. It decides which texts show. */
  seen: string | null;
  /** The learner closed the popup. */
  onclose: () => void;
}

export interface Popup {
  Sheet: Component<PopupProps>;
  seen: string | null;
  /** Stores that the learner saw the newest text. */
  store: () => void;
}

/** How often the wait looks for the end of the pull. */
const LOOK_MS = 100;

/** The events that count as the use of a control (rule 8). */
const USES = ['pointerdown', 'keydown', 'click', 'wheel'];

const loadSheet = () => import('./WhatsNewSheet.svelte');

function store(userId: string, newest: string) {
  if (getAuth().ownerId !== userId) return;
  void markReleaseSeen(getEventLog(), newest).catch((error: unknown) =>
    console.warn("what's new: cannot store the seen version", error),
  );
}

/** The log gives the facts. A failed read rejects: a fallback value could give "write". */
function accountFacts({ synced, ...log }: LoadFacts): AccountFacts {
  const { signedUpHere, dataHere } = getAuth();
  return { ...log, signedUpHere, dataReady: dataHere || synced };
}

async function readFacts(userId: string): Promise<AccountFacts> {
  const log = getEventLog();
  const synced = await hasSynced(await log.database());
  const events = await log.events();
  if (getAuth().ownerId !== userId) throw new Error('the user changed');
  const { lessons, onboardingDone, releaseSeen } = rebuildProgress(events);
  return accountFacts({
    synced,
    onboardingDone,
    releaseSeen,
    hasProgress: Object.keys(lessons).length > 0,
    rejectedRelease: rejectedRelease(events),
  });
}

/** A sync with a later time than this ran in this page load (rule 4). */
const pageStart = () => new Date(performance.timeOrigin).toISOString();

/** True when a sync of this page load ran to its end. */
async function pulledInThisLoad(): Promise<boolean> {
  const db = await getEventLog().database();
  const last = (await db.kv.get(LAST_SUCCESS_KEY))?.value;
  return typeof last === 'string' && last > pageStart();
}

export interface Visit {
  /** Checks 1 to 3. With no facts of a load step, it reads them. */
  check: (found?: LoadFacts) => Promise<void>;
  /** The content of home shows. After `check`, it waits for the pull and opens the popup. */
  show: () => void;
  /** The learner left home. */
  end: () => void;
}

/**
 * The visits of one page load. `newest` is the version of the newest release text, or null with
 * an empty file. A test gives its own version, and its own load of the popup chunk.
 */
export function createVisits(newest: string | null, load = loadSheet) {
  /** The users whose decision ended in this page load. */
  const ended: string[] = [];
  const entries: Releases = newest === null ? [] : [{ version: newest }];

  /** A load on Script or on a chosen lesson: checks 1 and 2 only (rule 3). */
  async function askOtherPlace(found: LoadFacts): Promise<void> {
    const userId = getAuth().ownerId;
    const result = await askOnOtherPlace({
      userId,
      entries,
      ended,
      facts: async () => accountFacts(found),
    });
    if (result === 'write' && userId) store(userId, newest!);
  }

  /**
   * Starts a visit to home, and listens for the use of a control from now. `open` gets the popup
   * when it is due. With no release text, this does nothing.
   */
  function startVisit(open: (popup: Popup) => void): Visit {
    const auth = getAuth();
    const userId = auth.ownerId;
    if (newest === null || !userId) {
      return { check: async () => {}, show: () => {}, end: () => {} };
    }

    let used = false;
    let left = false;
    /** "Update ready" showed at some time in this visit (spec section 5). */
    let sawUpdate = false;
    let wake = () => {};
    let chunk: Promise<Awaited<ReturnType<typeof loadSheet>> | null> | undefined;
    let checked: Promise<'nothing' | 'write' | 'later' | null> | undefined;
    /** The seen version of the last read. */
    let seen: string | null = null;

    const noteUpdate = () => (sawUpdate ||= appUpdate.visible);
    const listen = (add: boolean) => {
      for (const type of USES) {
        if (add) window.addEventListener(type, use, { capture: true, passive: true });
        else window.removeEventListener(type, use, { capture: true });
      }
    };
    function use() {
      // Before the handler of a press on "Later" hides the notice.
      noteUpdate();
      used = true;
      listen(false);
      wake();
    }
    listen(true);

    function pageFacts() {
      noteUpdate();
      return {
        messageFirst: updateNeeded.active || sawUpdate || auth.renewingCodes || !!auth.newAccount,
        tabHidden: document.visibilityState === 'hidden',
      };
    }

    function note<Facts extends AccountFacts>(facts: Facts): Facts {
      seen = seenVersion(facts);
      return facts;
    }

    /** Waits for the pull, but not past `until` (rules 4 and 5). The use of a control ends it. */
    async function waitForPull(until: number) {
      // A guest has no pull to wait for.
      if (used || left || !navigator.onLine || auth.expired || auth.status === 'guest') return;
      if (await pulledInThisLoad()) return;
      if (used || left) return;
      const start = pageStart();
      let timer: ReturnType<typeof setInterval> | undefined;
      await new Promise<void>((resolve) => {
        wake = resolve;
        // The sync store has the time of the last sync that ran to its end.
        timer = setInterval(() => {
          if ((syncStore.counts?.lastSuccessAt ?? '') > start || performance.now() >= until)
            resolve();
        }, LOOK_MS);
      });
      clearInterval(timer);
    }

    async function finish(shownAt: number) {
      await waitForPull(shownAt + LONGEST_WAIT_MS);
      const result = await askAfterWait({
        userId,
        entries,
        ended,
        facts: async () => {
          const account = note(await readFacts(userId!));
          return { ...account, ...pageFacts(), controlUsed: used, leftHome: left };
        },
      });
      if (result === 'write') store(userId!, newest!);
      if (result !== 'show') return;
      let timer: ReturnType<typeof setTimeout> | undefined;
      const module = await Promise.race([
        chunk!,
        new Promise<null>((resolve) => {
          const rest = shownAt + LAST_MOMENT_MS - performance.now();
          timer = setTimeout(resolve, Math.max(0, rest), null);
        }),
      ]);
      clearTimeout(timer);
      // "Next start": the decision stays ended.
      if (used || left) return;
      const page = pageFacts();
      const late = performance.now() > shownAt + LAST_MOMENT_MS;
      // Never two overlays at the same time (spec section 5).
      const overlay = document.querySelector('dialog[open]') !== null;
      if (!module || late || overlay || page.messageFirst || page.tabHidden) {
        popupNotOpened(userId!, ended);
        return;
      }
      listen(false);
      open({ Sheet: module.default, seen, store: () => store(userId!, newest!) });
    }

    return {
      check(found) {
        checked = askBeforeWait({
          userId,
          entries,
          ended,
          facts: async () => {
            const account = note(found ? accountFacts(found) : await readFacts(userId));
            return { ...account, ...pageFacts() };
          },
        }).then((result) => {
          if (result === 'write') store(userId, newest!);
          // Loaded during the wait, so that the popup can open at once.
          if (result === null) {
            chunk = load().catch((error: unknown) => {
              console.warn("what's new: cannot load the popup", error);
              return null;
            });
          }
          return result;
        });
        return checked.then(() => {});
      },
      show() {
        const shownAt = performance.now();
        void checked
          ?.then(async (result) => {
            if (result === null) await finish(shownAt);
            else listen(false);
          })
          .catch((error: unknown) => console.warn("what's new: cannot decide", error));
      },
      end() {
        left = true;
        listen(false);
        wake();
      },
    };
  }

  return { askOtherPlace, startVisit };
}

export const { askOtherPlace, startVisit } = createVisits(__NEWEST_RELEASE__);
