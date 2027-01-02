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
 *   files for `WAIT_MS` at most.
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
 * the time when the pack rows and the settings are ready. The number is the proposal of the spec.
 * No person measured the load on the reference phone yet.
 */
export const WAIT_MS = 300;

/**
 * - `plain`: a task page, the review portal, or a page with no logo tile. No festival part.
 * - `home`: Learn or Script. The card drawing, the notice, the last line and the badge.
 * - `badge`: each other page that shows the logo tile. The badge only.
 */
export type PageKind = 'plain' | 'home' | 'badge';

const LESSON = /^\/lesson\/[a-z0-9-]{1,64}\/?$/;
const isDictionaryPath = (path: string) =>
  path === DICTIONARY_PATH || path.startsWith('/dictionary/');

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
 * wait for them longer than the limit: that page view then has no festival part.
 */
async function decide(kind: 'home' | 'badge', reading?: Promise<Rows>): Promise<void> {
  const mine = ++decision;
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

/** Applies the rule again for the page that is in view. */
function apply() {
  const kind = pageKind(location.pathname, getAuth());
  if (kind === 'plain') {
    decision++;
    clear();
    return;
  }
  // The load step of a Home page gives the rows of its own read (`homeFestival`). Before the
  // first such read, the page has no content.
  if (kind === 'home' && !kept) return;
  void decide(kind);
}

/**
 * A new page view. App.svelte calls it after each change of route. `open` opens a page of the
 * app: the links of the notice and of the last line use it.
 */
export function pageView(open: (path: string) => void) {
  go = open;
  views++;
}

/**
 * The load step of a Home page: it resolves when the festival parts of this page view are
 * decided. `reading` is the read of the pack rows of that step.
 */
export function homeFestival(reading: Promise<Rows>): Promise<void> {
  if (pageKind(location.pathname, getAuth()) !== 'home') return Promise.resolve();
  // A failed read is the problem of the load step. Here it gives no festival.
  return decide('home', reading);
}

/** The place Learn or Script of a Home page, for the way back of a culture note. */
export const homePlace = () =>
  parseHomePath(location.pathname).tab === 'script' ? 'script' : 'learn';

// The sign-in state and the switch "Show festival decorations" also change what a page shows, with
// no change of route.
$effect.root(() => {
  $effect(() => {
    const auth = getAuth();
    void [auth.status, auth.newAccount, auth.expired, getSettings().get('festivalDecorations')];
    if (views > 0) untrack(apply);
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
  else apply();
}
document.addEventListener('visibilitychange', cameBack);
window.addEventListener('pageshow', (event) => {
  if (event.persisted) cameBack();
});
