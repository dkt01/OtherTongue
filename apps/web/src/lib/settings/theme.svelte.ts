/**
 * The color choice (design/OtherTongue-uei.42, "Color choice"). It is per device and not synced.
 *
 * The setting `theme` of `ot-settings` is the source of truth. public/theme.js applies a choice
 * to the page and keeps the `localStorage` copy for the first paint. That copy is a deviation
 * from ADR-0002, "Local databases": the comment in theme.js says why.
 */
import type { Theme } from './definitions';
import { getSettings, type SettingsStore } from './settings.svelte';

declare global {
  interface Window {
    /** public/theme.js. */
    otTheme?: { read(): Theme; apply(choice: Theme): void };
  }
}

export function createThemeChoice(settings: () => SettingsStore) {
  let choice = $state<Theme>(window.otTheme?.read() ?? 'system');

  function show(next: Theme) {
    choice = next;
    window.otTheme?.apply(next);
  }

  return {
    /** Reactive. */
    get choice() {
      return choice;
    },
    /** At app start: the stored setting wins over the copy. */
    async load() {
      const store = settings();
      await store.ready;
      // A database that did not answer gives the default: then the copy stays.
      if (store.persistent) show(store.get('theme'));
    },
    /** Changes the colors at once, then saves. */
    async choose(next: Theme) {
      show(next);
      await settings().set('theme', next);
    },
  };
}

let shared: ReturnType<typeof createThemeChoice> | undefined;
/** The app-wide choice. */
export function getThemeChoice() {
  return (shared ??= createThemeChoice(getSettings));
}
