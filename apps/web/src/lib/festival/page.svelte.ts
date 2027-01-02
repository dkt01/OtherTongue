/**
 * The festival of the day for each page view (docs/specs/festivals.md section 6, rules 5 to 8).
 * This module, the rule (`rule.ts`) and the skin list (`skins.ts`) are a small lazy chunk. It
 * loads with each page: the initial JS has no room for it (section 10, rule 7). The festival chunk
 * (`chunk.ts`: the store, the notice and the last line) and the drawing file of a skin load only
 * when the rule gives a festival of the day.
 *
 * - A task page and the review portal have no festival part: `data-festival` goes before the page
 *   paints.
 * - A Home page (Learn or Script) has all the festival parts or none: its load step waits for the
 *   files for `WAIT_MS` at most. Each new Home page has one load step, and that step decides one
 *   time. A Home page that comes after the first-run tour is a new page. While a Home page stays
 *   in view, its festival parts change only in the 3 cases of `apply`. A sync adds no part, and a
 *   lesson that the learner chooses adds none.
 * - A page with only the badge waits for nothing: the badge shows when the files are there.
 */
import { untrack, type Component } from 'svelte';
import { getAuth, type Status } from '../auth/auth.svelte';
import { accountScreen, needsSession } from '../auth/screens';
import type { Festival } from '../culture/data';
import { LANGUAGE, PACK_ID } from '../packs/id';
import { packsReady, readCourseRows } from '../packs/startup';
import {
  DICTIONARY_PATH,
  HELP_PATH,
  isPrivacyPath,
  isReviewPath,
  isYouPath,
  parseHomePath,
  SETTINGS_PATH,
  WELCOME_PATH,
} from '../path/routes';
import { getSettings } from '../settings/settings.svelte';
import { today } from './day';
import { closedKey, festivalOfDay, festivalsIn, liveClosedKeys } from './rule';
import { hasSkin, loadSkin } from './skins';

/**
 * The most time that the load step of a Home page waits for the files of a festival, in ms, from
 * the time when the pack rows and the settings are ready. The number is provisional
 * (`architect-frontend`, 2027-01-01): no person measured the load on the reference phone yet.
 * Bead OtherTongue-cdta.126 measures it before a real festival skin ships.
 *
 * The build of the end-to-end tests (`--mode e2e`) has a longer limit. A test that expects a
 * festival part must not depend on the speed of the machine. On a machine that runs many tests at
 * one time, a load in 300 ms is not sure: at a CPU that is 16 times slower, 1 of 5 loads was late.
 * The page then shows no festival part, as the rule says, and the test fails. A longer wait in the
 * test cannot help. The tests of a late file hold the file until the limit is over, so they prove
 * the rule with each limit. A release build has 300 ms: the build tool puts the mode in as fixed
 * text, and the other number goes away.
 */
const WAIT_MS = import.meta.env.MODE === 'e2e' ? 3000 : 300;

/**
 * Copies of `LESSON_PATH` and `isDictionaryPath` of ../path/routes.ts, which App.svelte uses.
 * An import of those 2 rules adds 2 names to the exports of the initial JS. That changes the short
 * name of each import in each lazy chunk, and the chunk of the dictionary screens has less than
 * 10 bytes of room in its budget (scripts/check-bundle-size.mjs). `page.test.ts` proves that the
 * copies give the answers of the rules.
 */
const LESSON = /^\/lesson\/[a-z0-9-]{1,64}\/?$/;
const isDictionaryPath = (path: string) =>
  path === DICTIONARY_PATH || path.startsWith('/dictionary/');

/**
 * - `plain`: a task page, the review portal, or a page with no logo tile. No festival part.
 * - `home`: Learn or Script. The card drawing, the notice, the last line and the badge.
 * - `badge`: each other page that shows the logo tile. The badge only.
 */
export type PageKind = 'plain' | 'home' | 'badge';

/**
 * The kind of the page that App.svelte shows for a path. The order of the checks is the order of
 * the branches of App.svelte. A form is a task page: the sign-in page and each other page of
 * ../auth/AuthLayout.svelte.
 */
export function pageKind(
  path: string,
  auth: { status: Status; newAccount: unknown; expired: boolean },
): PageKind {
  if (auth.status === 'loading' || auth.status === 'error') return 'plain';
  if (auth.newAccount || accountScreen(path, auth.status, auth.expired)) return 'plain';
  if (isPrivacyPath(path)) return 'badge';
  if (needsSession(path)) return 'plain';
  if (
    path === SETTINGS_PATH ||
    isYouPath(path) ||
    path === HELP_PATH ||
    path === WELCOME_PATH ||
    isDictionaryPath(path)
  )
    return 'badge';
  if (isReviewPath(path) || LESSON.test(path)) return 'plain';
  return 'home';
}

/** What the notice and the last line show (spec section 7, rule 1). */
export interface Shown {
  /** `<festival id>:<start>` of the row that is on: the key of a closed notice. */
  key: string;
  id: string;
  skin: string;
  nameEn: string;
  /** The name in the script and its main romanization. Empty if the pack lacks the lexeme. */
  script: string;
  romanization: string;
  /** `notice_en`. */
  sentence: string;
  /** The row has the certainty `expected`: the texts say "about now". */
  expected: boolean;
}

/** The festival parts of a Home page. They read the store: they take no property. */
export interface Parts {
  Notice: Component;
  Last: Component;
}

interface Name {
  script: string;
  romanization_casual?: string[];
}
interface PackData {
  festivals: Festival[];
  /** The `name` lexeme of each festival, by its ID. */
  names: Record<string, Name>;
}

type Rows = readonly object[] | undefined;

/** The festival parts of the page view, while the root element has `data-festival`. */
let parts = $state.raw<Parts | null>(null);
/** Each call of `pageView` is a new page view. */
let views = $state(0);
/** Opens a page of the app. App.svelte gives it. */
let go: (path: string) => void = () => {};
/** The number of the last decision. An older decision that ends later changes nothing. */
let decision = 0;
/** The newest decision: it resolves when that decision is applied. It never rejects. */
let newest: Promise<void> = Promise.resolve();
/**
 * The Home page that is in view. Undefined on each other page: a Home page that comes next is a
 * new page, and its load step decides.
 */
let place: 'learn' | 'script' | undefined;
/** The load step of the Home page that is in view made its decision (`homeFestival`). */
let homeDecided = false;
/**
 * Each Home page that had its load step, by the mark that Home.svelte gives. A Home page with a
 * new mark is a new page, also with no other page between: the first-run tour takes the place of
 * a Home page at the same address, and a new Home page comes after it.
 */
const homes = new WeakSet<object>();
/** The switch "Show festival decorations" at the last call of `apply`. */
let decorations: boolean | undefined;
/** The key of the festival that shows, and the day of the last decision. */
let shownKey: string | undefined;
let decidedDay = '';
/** The festival chunk, after its first load. */
let chunk: typeof import('./chunk') | undefined;
/** The festivals of the installed rows, by the name of those rows. */
let kept: { revision: string | undefined; data: PackData } | undefined;

/**
 * The festival parts of a Home page for this page view, or null. Reactive. Home.svelte shows them.
 * They are there only with the card drawing and the badge: the root element has `data-festival`.
 */
export const festivalNow = () => parts;

/** Opens a page of the app from a festival part. */
export const navigate = (path: string) => go(path);

/** On the history entry of a Home page: the link of a festival part that opened the next page. */
export const OPENED = 'otOpened';

/**
 * The `data-focus` name of that link, as a list of 1 name. The list is empty if no festival part
 * opened the next page. After "Back", the Home page gives the focus to the link.
 */
export function openedLink(): string[] {
  const link: unknown = history.state?.[OPENED];
  return typeof link === 'string' ? [link] : [];
}

function pack(rows: Rows): PackData {
  const festivals = festivalsIn<Festival>(rows);
  const wanted = new Set(festivals.map((festival) => festival.name));
  const names: Record<string, Name> = {};
  for (const row of (rows ?? []) as (Name & { id: string; type?: string })[])
    if (row.type === 'lexeme' && wanted.has(row.id)) names[row.id] = row;
  return { festivals, names };
}

/**
 * The festivals of the installed pack. They stay in memory until the pack changes. `reading` is
 * the read of the rows that the page already started: this module then starts no second read.
 */
async function packData(reading?: Promise<Rows>): Promise<PackData> {
  const revision = await (await packsReady()).readActiveRevision(PACK_ID);
  if (reading || !kept || kept.revision !== revision)
    kept = { revision, data: pack(await (reading ?? readCourseRows())) };
  return kept.data;
}

/** The page has no festival part. */
function clear() {
  shownKey = undefined;
  parts = null;
  chunk?.hide();
}

/** The settings store removes each closed key that has no more use (spec section 9). */
function prune(day: string) {
  const settings = getSettings();
  const keys = settings.get('festivalClosed');
  const live = liveClosedKeys(keys, day);
  if (live.length < keys.length) void settings.set('festivalClosed', live);
}

const files = (skin: string) =>
  Promise.all([import('./chunk'), loadSkin(LANGUAGE, skin)]).then(
    ([store, file]) => ({ store, file }),
    (error: unknown) => {
      console.warn('festival: cannot load the files of the festival skin', error);
      return null;
    },
  );

const limit = () => new Promise<null>((resolve) => setTimeout(resolve, WAIT_MS, null));

/**
 * Applies the rule for the day. If it gives the festival that shows, nothing changes. If not, the
 * old festival goes at once, and the new one shows when its files are there. A Home page does not
 * wait for them longer than the limit: that page view then has no festival part. `mine` is the
 * number of the decision.
 */
async function run(mine: number, kind: 'home' | 'badge', reading?: Promise<Rows>): Promise<void> {
  const settings = getSettings();
  let data: PackData | undefined;
  try {
    [data] = await Promise.all([packData(reading), settings.ready]);
  } catch (error) {
    console.warn('festival: cannot read the festivals of the pack', error);
  }
  if (mine !== decision) return;
  const day = today();
  decidedDay = day;
  if (kind === 'home') prune(day);
  const found = festivalOfDay(data?.festivals ?? [], day, {
    decorations: settings.get('festivalDecorations'),
    hasSkin: (skin) => hasSkin(LANGUAGE, skin),
  });
  const key = found ? closedKey(found.festival.id, found.row) : undefined;
  if (key === shownKey) return;
  clear();
  if (!found || !key) return;
  const { festival, row } = found;
  const load = files(festival.skin!);
  const loaded = await (kind === 'home' ? Promise.race([load, limit()]) : load);
  if (!loaded || mine !== decision) return;
  const name =
    data && Object.hasOwn(data.names, festival.name) ? data.names[festival.name] : undefined;
  const shown: Shown = {
    key,
    id: festival.id,
    skin: festival.skin!,
    nameEn: festival.name_en,
    script: name?.script ?? '',
    romanization: name?.romanization_casual?.[0] ?? '',
    sentence: festival.notice_en ?? '',
    expected: row.certainty === 'expected',
  };
  // A drawing file that lacks a symbol does not decorate.
  if (!loaded.store.show(shown, loaded.file)) return;
  chunk = loaded.store;
  shownKey = key;
  parts = loaded.store.PARTS;
}

/**
 * Starts a decision. It replaces a decision that still runs. The promise never rejects: a
 * decoration must not stop a page. After an error, the page has no festival part.
 */
function decide(kind: 'home' | 'badge', reading?: Promise<Rows>): Promise<void> {
  const mine = ++decision;
  newest = run(mine, kind, reading).catch((error: unknown) => {
    console.warn('festival: cannot apply the rule for the day', error);
    if (mine === decision) clear();
  });
  return newest;
}

/**
 * Resolves when the newest decision is applied. A caller that waits only for its own decision
 * can go on too early: a newer decision can replace it, and that one can still load its files.
 */
async function settled(): Promise<void> {
  let seen: Promise<void> | undefined;
  while (seen !== newest) {
    seen = newest;
    await seen;
  }
}

/**
 * Applies the rule for the page that is in view. `again`: the switch "Show festival decorations"
 * changed, or the app came back into view on another day.
 */
function apply(again = false) {
  const kind = pageKind(location.pathname, getAuth());
  const before = place;
  place = kind === 'home' ? homePlace() : undefined;
  if (kind !== 'home') homeDecided = false;
  if (kind === 'plain') {
    decision++;
    clear();
  } else if (kind === 'badge') void decide(kind);
  // A Home page. Its load step decides, one time for each page view (`homeFestival`). Until then,
  // the page has no content. After that, the page changes its festival parts only in 3 cases:
  // the 2 cases of `again`, and a change between Learn and Script, which has no load step. Each
  // other call changes nothing, because a new part moves the parts of a page that is in view.
  // Example: the learner chooses a lesson.
  else if (homeDecided && (again || (before && before !== place))) void decide(kind);
}

/**
 * A new page view. App.svelte calls it after each change of route. `open` opens a page of the
 * app: the links of the notice and of the last line use it.
 */
export function pageView(open: (path: string) => void) {
  go = open;
  // App.svelte calls this in an effect. That effect must not read the count.
  untrack(() => views++);
}

/**
 * The load step of a Home page, and each later read of its pack rows. `reading` is that read: a
 * failed read gives undefined. `home` is the mark of the Home page that reads: each new mount of
 * Home.svelte has a new mark. A read with no mark is the read of another page (the page "You"
 * reads the same data): it applies nothing.
 *
 * - The first read of a Home page applies the rule for the day.
 * - A later read applies nothing. The page is in view then: a sync, a new pack or a lesson reset
 *   started the read. The page keeps its decision, and this module keeps the new rows for the next
 *   decision.
 *
 * The promise resolves when the newest decision is applied: the page content paints after it,
 * with each festival part or with none. It never rejects: a decoration must not stop the lessons.
 */
export async function homeFestival(reading: Promise<Rows>, home?: object): Promise<void> {
  try {
    if (!home || pageKind(location.pathname, getAuth()) !== 'home') return;
    place = homePlace();
    const first = !homeDecided || !homes.has(home);
    homeDecided = true;
    homes.add(home);
    if (first) void decide('home', reading);
    else await packData(reading);
    // With no pack on the device, the load step reads again after the install. That read decides.
    if (!(await reading)) homeDecided = false;
    await settled();
  } catch (error) {
    console.warn('festival: cannot keep the festivals of the pack', error);
  }
}

/** The place Learn or Script of a Home page, for the way back of a culture note. */
export const homePlace = () =>
  parseHomePath(location.pathname).tab === 'script' ? 'script' : 'learn';

// The sign-in state and the switch "Show festival decorations" also change what a page shows, with
// no change of route.
$effect.root(() => {
  $effect(() => {
    const auth = getAuth();
    void [auth.status, auth.newAccount, auth.expired];
    const on = getSettings().get('festivalDecorations');
    if (views > 0)
      untrack(() => {
        apply(decorations !== undefined && on !== decorations);
        decorations = on;
      });
  });
});

/**
 * The app comes back into view on another day: the page must not show the festival of the old
 * day. The festival parts change in their places only if the rule gives another answer: the page
 * does not load again, so the focus and the scroll position stay. While a dialog is open, the
 * change waits, so that no part moves below the dialog. A page that stays in view does not change
 * at midnight: no timer runs.
 */
function cameBack() {
  if (document.visibilityState !== 'visible' || !decidedDay || today() === decidedDay) return;
  const dialog = document.querySelector('dialog[open]');
  if (dialog) dialog.addEventListener('close', cameBack, { once: true });
  else apply(true);
}
document.addEventListener('visibilitychange', cameBack);
window.addEventListener('pageshow', (event) => {
  if (event.persisted) cameBack();
});
