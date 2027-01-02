/**
 * The store of the festival of the day (docs/specs/festivals.md section 10, rule 3). It owns the
 * festival that shows in this page view, the symbols of its drawings in the page, and
 * `data-festival` on the root element. Nothing of it is saved. `page.svelte.ts` decides when a
 * festival shows and when it goes.
 */
import { tick } from 'svelte';
import { SETTINGS_PATH } from '../path/routes';
import { NOTE_FROM, notePath } from './note-link';
import { sprite } from './drawing';
import { homePlace, navigate, OPENED, openedLink, type Shown } from './page.svelte';
import { FESTIVALS_HASH } from './rule';

let shown = $state.raw<Shown | null>(null);
/** The symbols of the 3 drawings, in the page. */
let holder: SVGSVGElement | null = null;

export const festival = {
  /** The festival that shows, or null. Reactive. */
  get shown() {
    return shown;
  },
};

/**
 * Shows a festival: the symbols of its drawing file go into the page, and the root element gets
 * `data-festival`, so each slot draws its symbol. False if the file lacks a symbol: then nothing
 * changes.
 */
export function show(next: Shown, file: string): boolean {
  const symbols = sprite(file);
  if (!symbols) return false;
  holder?.remove();
  holder = document.body.appendChild(symbols);
  shown = next;
  document.documentElement.dataset.festival = next.skin;
  return true;
}

/**
 * The item after the notice takes the focus: the title of the next-lesson card. It is not a
 * control, so a second press of the key starts no lesson. A page with no such card gives the
 * focus to its `h1`.
 */
export const focusAfterNotice = (page: ParentNode) =>
  (
    page.querySelector<HTMLElement>('[data-focus="next-heading"]') ??
    page.querySelector<HTMLElement>('h1')
  )?.focus();

/**
 * No festival shows. The notice and the last line can go away while one of them has the focus:
 * the app comes back into view on a day with no festival. The focus then goes to the item after
 * the notice, also from the last line: the focus must not fall to `body`.
 */
export function hide() {
  const page = document.activeElement?.closest('.fnotice, .festline')?.closest('main');
  if (page) void tick().then(() => focusAfterNotice(page));
  delete document.documentElement.dataset.festival;
  holder?.remove();
  holder = null;
  shown = null;
}

/**
 * Opens a page from a link of the notice or of the last line. The history entry of the Home page
 * keeps the link, so that "Back" can put the focus on it. `note`: the page is the culture note,
 * and its way back names the place.
 */
function open(path: string, link: string, note = false) {
  const place = homePlace();
  history.replaceState({ ...history.state, [OPENED]: link }, '');
  navigate(path);
  if (note) history.replaceState({ ...history.state, [NOTE_FROM]: place }, '');
}

/** Opens the culture note of the festival that shows. */
export const openNote = (link: string) => shown && open(notePath(shown.id), link, true);

/** The address of the link "Festival settings": Settings, with the mark of the group "Festivals". */
export const FESTIVAL_SETTINGS = SETTINGS_PATH + FESTIVALS_HASH;

/**
 * Opens Settings from the link "Festival settings". The address gets the mark of the group
 * "Festivals", so that group takes the focus (../settings/FestivalsGroup.svelte).
 */
export function openSettings(link: string) {
  open(SETTINGS_PATH, link);
  history.replaceState(history.state, '', FESTIVAL_SETTINGS);
}

/**
 * After "Back" to a Home page: the link that opened the next page takes the focus, if the focus
 * is still where the page put it (the title of the page). The mark is for one return.
 */
export async function focusOpener(root: ParentNode) {
  const [link] = openedLink();
  if (!link) return;
  await tick();
  const active = document.activeElement;
  const item = root.querySelector<HTMLElement>(`[data-focus="${CSS.escape(link)}"]`);
  if (item && (!active || active === document.body || active.matches('h1'))) item.focus();
}

/** The mark of the link is for one return to the page. */
export function forgetOpener() {
  if (history.state?.[OPENED] === undefined) return;
  const state = { ...(history.state as Record<string, unknown>) };
  delete state[OPENED];
  history.replaceState(state, '');
}
