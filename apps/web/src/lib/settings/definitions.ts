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

/** The colors of the app. "system" follows the device. */
export const THEMES = ['system', 'light', 'dark'] as const;
export type Theme = (typeof THEMES)[number];

/** The learner's answer to "Did you hear Telugu?" for one voice (ADR-0006 D9, rule 3). */
export interface VoiceCheck {
  voiceURI: string;
  answer: 'yes' | 'no' | 'cannot-hear';
}

const isVoiceCheck = (v: unknown): v is VoiceCheck | null => {
  if (v === null) return true;
  const check = v as Partial<VoiceCheck> | undefined;
  return (
    typeof check?.voiceURI === 'string' &&
    ['yes', 'no', 'cannot-hear'].includes(check.answer as string)
  );
};

export const settingDefs = {
  /** "Colors" in Settings. public/theme.js keeps a copy for the first paint (theme.svelte.ts). */
  theme: {
    default: 'system',
    isValid: (v: unknown): v is Theme => THEMES.includes(v as Theme),
  } satisfies SettingDef<Theme>,
  /** Telugu keyboard: show the on-screen panel (auto) or leave it to the device (system). */
  keyboardMode: {
    default: 'auto',
    isValid: (v: unknown): v is KeyboardMode => KEYBOARD_MODES.includes(v as KeyboardMode),
  } satisfies SettingDef<KeyboardMode>,
  /** Telugu keyboard: the desktop user hid the panel. */
  keyboardHidden: { default: false, isValid: isBoolean } satisfies SettingDef<boolean>,
  /** Telugu keyboard: the one-time hint has been shown. */
  keyboardHintSeen: { default: false, isValid: isBoolean } satisfies SettingDef<boolean>,
  /** "Sound steps" (ADR-0012 section 6, rule 5). Off shows the reading version of a sound step. */
  soundSteps: { default: true, isValid: isBoolean } satisfies SettingDef<boolean>,
  /** The voice check. The lesson player asks it on the first press of a play button. */
  voiceCheck: {
    default: null,
    isValid: isVoiceCheck,
  } satisfies SettingDef<VoiceCheck | null>,
  /** "Quiz letters as names" (ADR-0010 section 5, rule 13). Device only; it does not sync. */
  quizLetterNames: { default: false, isValid: isBoolean } satisfies SettingDef<boolean>,
  /** The one-time notice of that setting has been answered. */
  letterNamesNoticeSeen: { default: false, isValid: isBoolean } satisfies SettingDef<boolean>,
  /** The "Romanization" switch. Home and the lesson player share it (design 6l7.32, decision 8). */
  showRomanization: { default: true, isValid: isBoolean } satisfies SettingDef<boolean>,
  /** The "English" switch, shared in the same way. */
  showEnglish: { default: true, isValid: isBoolean } satisfies SettingDef<boolean>,
  /** Lesson start screen: the learner closed the first-run tip. */
  lessonTipSeen: { default: false, isValid: isBoolean } satisfies SettingDef<boolean>,
  /**
   * "Show festival decorations" (docs/specs/festivals.md section 9; ADR-0002, amendment 2027-01-01).
   * The switch is in the group "Festivals" of Settings. Off: no page has a festival part.
   */
  festivalDecorations: { default: true, isValid: isBoolean } satisfies SettingDef<boolean>,
  /**
   * The festival notices that the learner closed: keys `<festival id>:<start>` of a date row
   * (the same section and amendment). ../festival/page.svelte.ts removes a key 7 days after its
   * `start`, and each value that is not a key. Thus the type of an item is `unknown`: the check
   * here reads only the list. Device only: it is no event, and it does not sync.
   */
  festivalClosed: {
    default: [],
    isValid: (v: unknown): v is unknown[] => Array.isArray(v),
  } satisfies SettingDef<unknown[]>,
};

export type SettingKey = keyof typeof settingDefs;
export type SettingValue<K extends SettingKey> =
  (typeof settingDefs)[K] extends SettingDef<infer T> ? T : never;
