/**
 * Every app setting: its key, type, default and a validator.
 * A stored value that fails its validator is ignored and the default is used.
 * To add a setting, add one entry here.
 *
 * Rule: these settings live in the device-scoped database `ot-settings`, which
 * survives sign-out. Add only device and keyboard preferences here. A personal
 * setting must not go here; it belongs in `kv` of `ot-user-<userId>` (ADR-0002).
 * A setting that must sync later uses last-writer-wins events (ADR-0002, "Settings that
 * sync (future)") and never goes in `ot-settings`.
 */
export interface SettingDef<T> {
  readonly default: T;
  readonly isValid: (value: unknown) => value is T;
}

const isBoolean = (v: unknown): v is boolean => typeof v === 'boolean';

export const KEYBOARD_MODES = ['auto', 'system'] as const;
export type KeyboardMode = (typeof KEYBOARD_MODES)[number];

export const settingDefs = {
  /** Telugu keyboard: show the on-screen panel (auto) or leave it to the device (system). */
  keyboardMode: {
    default: 'auto',
    isValid: (v: unknown): v is KeyboardMode => KEYBOARD_MODES.includes(v as KeyboardMode),
  } satisfies SettingDef<KeyboardMode>,
  /** Telugu keyboard: the desktop user hid the panel. */
  keyboardHidden: { default: false, isValid: isBoolean } satisfies SettingDef<boolean>,
  /** Telugu keyboard: the one-time hint has been shown. */
  keyboardHintSeen: { default: false, isValid: isBoolean } satisfies SettingDef<boolean>,
};

export type SettingKey = keyof typeof settingDefs;
export type SettingValue<K extends SettingKey> =
  (typeof settingDefs)[K] extends SettingDef<infer T> ? T : never;
