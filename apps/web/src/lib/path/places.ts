/**
 * The 4 places of the app (docs/design-standard/layout-navigation.md, "Places"). PageShell.svelte
 * draws them as a bar or a rail.
 */
import { DICTIONARY_PATH, isYouPath, YOU_PATH } from './routes';

export type Place = 'learn' | 'script' | 'dictionary' | 'you';

/** A place label is 1 word. Settings and the review queue are below "You". */
export const PLACES: readonly { place: Place; label: string; href: string }[] = [
  { place: 'learn', label: 'Learn', href: '/' },
  { place: 'script', label: 'Script', href: '/script' },
  { place: 'dictionary', label: 'Dictionary', href: DICTIONARY_PATH },
  { place: 'you', label: 'You', href: YOU_PATH },
];

export const placePath = (place: Place) => PLACES.find((p) => p.place === place)!.href;

/**
 * The place whose first page is at the address, also at another address of that page (`/lessons`,
 * `/progress`) or with a `/` at the end. Null for each other page: a page below a place (a lesson
 * of the list, a dictionary entry, Settings), and a page in no place.
 */
export function placeAt(pathname: string): Place | null {
  if (isYouPath(pathname)) return 'you';
  const at = pathname.replace(/\/$/, '');
  if (at === DICTIONARY_PATH) return 'dictionary';
  if (at === '/script') return 'script';
  return at === '' || at === '/lessons' ? 'learn' : null;
}

/**
 * From this width, the places are a rail (layout-navigation.md, "Navigation on a phone and on
 * desktop").
 */
export const RAIL_MEDIA = '(min-width: 48rem)';
/**
 * From this width, a page can have 2 panes side by side: the rail takes 14rem of the window
 * (layout-navigation.md, "Widths between a phone and a desktop").
 */
export const PANES_MEDIA = '(min-width: 60rem)';

/** What the places and the Help button of a page do. App.svelte gives it to each main page. */
export interface ShellNav {
  openPlace: (to: Place) => void;
  openHelp: () => void;
}

/**
 * The name of the place "You" for a screen reader: the label, the sync state, and the notice of a
 * change that could not sync. The words in view come first, in their order. The "!" mark of the
 * notice is not text.
 */
export const placeName = (label: string, syncState: string, newNotice: boolean) =>
  `${label}, ${syncState}${newNotice ? ', 1 new notice' : ''}`;
