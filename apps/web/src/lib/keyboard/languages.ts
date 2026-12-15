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

/** The Telugu module loads on demand, with the engine, when a field first needs the panel. */
export const keyboardLanguages: KeyboardLanguages = {
  te: async () => {
    const m = await import('@othertongue/lang-te/keyboard');
    return {
      composer: m.teluguComposer,
      layout: m.teluguLayout,
      keyName: (id) => m.keyNames[id]?.en.text,
    };
  },
};
