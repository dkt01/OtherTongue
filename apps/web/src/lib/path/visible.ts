import type { Helpers } from '../player/HelperSwitches.svelte';

/** The state of the two helper switches of the home screen, which has no "Sound" switch. */
export type Visible = Omit<Helpers, 'sound'>;
