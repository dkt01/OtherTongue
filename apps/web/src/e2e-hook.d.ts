import type { Auth } from './lib/auth/auth.svelte';
import type { EventLog } from './lib/events/log';
import type { UserEvent } from './lib/events/types';
import type { PracticeCounts } from './lib/practice/counts';
import type { Outbox } from './lib/review/outbox.svelte';

declare global {
  interface Window {
    /** Set only in a `--mode e2e` build. Adds fields with the on-screen keyboard to the page. */
    otKeyboardHarness?: () => Promise<void>;
    /** Set only in a `--mode e2e` build. Shows the path of word tiles in place of the app. */
    otPathHarness?: () => Promise<void>;
    otPacks?: () => Promise<typeof import('./lib/packs/packs')>;
    /** Set only in a `--mode e2e` build (see main.ts). */
    otEventLog?: EventLog;
    /** Set only in a `--mode e2e` build. The sign-in state of the app. */
    otAuth?: Auth;
    /** Set only in a `--mode e2e` build. Gives the full rebuild, `rebuildProgress` and `schedule`. */
    otFullRebuild?: () => Promise<(events: UserEvent[]) => void>;
    /** Set only in a `--mode e2e` build. Gives `practiceCounts`, with the zone of the browser. */
    otPracticeCounts?: () => Promise<(events: UserEvent[], now: number) => PracticeCounts>;
    /** Set only in a `--mode e2e` build, when /review loaded (ReviewPage.svelte). */
    otReviewOutbox?: Outbox;
  }
}
