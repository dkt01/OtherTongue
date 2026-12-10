import type { EventLog } from './lib/events/log';
import type { UserEvent } from './lib/events/types';

declare global {
  interface Window {
    otPacks?: () => Promise<typeof import('./lib/packs/packs')>;
    /** Set only in a `--mode e2e` build (see main.ts). */
    otEventLog?: EventLog;
    /** Acts as the voice: true if the item played. Only an `e2e` build reads it. */
    otPlay?: (ref: string) => boolean;
    /** Set only in a `--mode e2e` build. Gives the full rebuild, `rebuildProgress` and `schedule`. */
    otFullRebuild?: () => Promise<(events: UserEvent[]) => void>;
  }
}
