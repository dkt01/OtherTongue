/**
 * What the app shell knows of the keyboard. The dock is in the initial chunk, but the
 * controller is not: the first attached field puts it here. This keeps the shell small.
 */

import type { KeyboardController } from './controller.svelte';

class Dock {
  controller = $state.raw<KeyboardController | null>(null);
}

export const dock = new Dock();
