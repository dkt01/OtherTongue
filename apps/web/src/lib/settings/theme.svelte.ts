/**
 * The color choice (design/OtherTongue-uei.42, "Color choice"). It is per device and not synced.
 *
 * The setting `theme` of `ot-settings` is the source of truth. public/theme.js applies a choice
 * to the page and keeps the `localStorage` copy for the first paint (ADR-0002,
 * "Local databases").
 */
import { databaseExists } from '../db/exists';
import { SETTINGS_DB } from '../db/names';
import type { Theme } from './definitions';
import { getSettings, type SettingsStore } from './settings.svelte';

declare global {
  interface Window {
    /** public/theme.js. */
    otTheme?: { read(): Theme; apply(choice: Theme): void };
  }
}

export function createThemeChoice(
  settings: () => SettingsStore,
  stored: () => Promise<boolean> = async () => true,
) {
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
      // No database, no stored setting. So a first visit does not load Dexie here.
      if (!(await stored())) return;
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
  return (shared ??= createThemeChoice(getSettings, () => databaseExists(SETTINGS_DB)));
}
