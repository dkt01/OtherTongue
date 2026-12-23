/**
 * The 4 places of the app (docs/design-standard/layout-navigation.md, "Places"). PageShell.svelte
 * draws them as a bar or a rail.
 */
import { DICTIONARY_PATH, YOU_PATH } from './routes';

export type Place = 'learn' | 'script' | 'dictionary' | 'you';

/** A place label is 1 word. Settings and the review queue are below "You". */
export const PLACES: readonly { place: Place; label: string; href: string }[] = [
  { place: 'learn', label: 'Learn', href: '/' },
  { place: 'script', label: 'Script', href: '/script' },
  { place: 'dictionary', label: 'Dictionary', href: DICTIONARY_PATH },
  { place: 'you', label: 'You', href: YOU_PATH },
];

export const placePath = (place: Place) => PLACES.find((p) => p.place === place)!.href;

/** What the places and the Help button of a page do. App.svelte gives it to each main page. */
export interface ShellNav {
  place: (to: Place) => void;
  help: () => void;
}

/**
 * The name of the place "You" for a screen reader: the label, the sync state, and the notice of a
 * change that could not sync. The words in view come first, in their order. The "!" mark of the
 * notice is not text.
 */
export const placeName = (label: string, syncState: string, newNotice: boolean) =>
  `${label}, ${syncState}${newNotice ? ', 1 new notice' : ''}`;
