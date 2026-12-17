/**
 * What the keyboard reads of the device and of the settings (keyboard spec section 5.1): the
 * mode (`auto` or `system`), the desktop hidden state, the "hint seen" flag and the pointer type.
 * Everything here is reactive. A change of pointer type needs no reload.
 */

import { settingDefs, type KeyboardMode } from '../settings/definitions';
import type { SettingKey, SettingValue } from '../settings/definitions';

/** The part of the settings store that the keyboard uses. */
export interface ModeSettings {
  get<K extends SettingKey>(key: K): SettingValue<K>;
  set<K extends SettingKey>(key: K, value: SettingValue<K>): Promise<void>;
  /** Settles when the stored values are read (or the load gave up). */
  readonly ready: Promise<void>;
  /** True after `ready`. */
  readonly loaded: boolean;
}

/** The part of a `MediaQueryList` that the keyboard uses. */
export interface PointerQuery {
  readonly matches: boolean;
  addEventListener(type: 'change', listener: () => void): void;
  removeEventListener(type: 'change', listener: () => void): void;
}

/** Settings that live in memory only. Used where no store is given (unit tests). */
export function memorySettings(): ModeSettings {
  const values = $state<Partial<Record<SettingKey, unknown>>>({});
  return {
    get: <K extends SettingKey>(key: K) =>
      (key in values ? values[key] : settingDefs[key].default) as SettingValue<K>,
    set: async (key, value) => {
      values[key] = value;
    },
    ready: Promise.resolve(),
    loaded: true,
  };
}

export function createKeyboardMode(
  settings: ModeSettings,
  query: PointerQuery | null = window.matchMedia?.('(pointer: coarse)') ?? null,
  /** Called after a change of the pointer type. */
  onpointer: () => void = () => {},
) {
  let coarse = $state(query?.matches ?? false);
  const change = () => {
    coarse = query?.matches ?? false;
    onpointer();
  };
  query?.addEventListener('change', change);

  return {
    /** The main pointer is coarse (a touch screen). Do not use the user agent for this. */
    get coarse() {
      return coarse;
    },
    /** The setting. It is the default until the store has loaded. */
    get mode(): KeyboardMode {
      return settings.get('keyboardMode');
    },
    /** The desktop user collapsed the panel. */
    get hidden(): boolean {
      return settings.get('keyboardHidden');
    },
    /** The one-time Alt+Down hint has been used. */
    get hintSeen(): boolean {
      return settings.get('keyboardHintSeen');
    },
    /** True once the settings are read. The first panel decision waits for it. */
    get loaded(): boolean {
      return settings.loaded;
    },
    ready: settings.ready,
    setHidden(hidden: boolean): void {
      void settings.set('keyboardHidden', hidden);
    },
    markHintSeen(): void {
      if (!settings.get('keyboardHintSeen')) void settings.set('keyboardHintSeen', true);
    },
    dispose(): void {
      query?.removeEventListener('change', change);
    },
  };
}

export type KeyboardModeState = ReturnType<typeof createKeyboardMode>;
