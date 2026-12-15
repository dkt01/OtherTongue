/**
 * The language modules of the keyboard. The controller gets one by injection, and loads it
 * with the engine when a field first needs the panel.
 */

import type { Composer, KeyboardLayout } from '@othertongue/lang-te/keyboard';

export interface KeyboardLanguage {
  composer: Composer;
  layout: KeyboardLayout;
  /** The English name of a key, from the names table. */
  keyName(nameId: string): string | undefined;
}

export type KeyboardLanguages = Partial<Record<'te', () => Promise<KeyboardLanguage>>>;

/** Bead 6l7.5 adds `te` here, with a dynamic import. */
export const keyboardLanguages: KeyboardLanguages = {};
