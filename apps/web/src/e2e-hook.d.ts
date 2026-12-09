import type { EventLog } from './lib/events/log';
import type { UserEvent } from './lib/events/types';

declare global {
  interface Window {
    /** Set only in a `--mode e2e` build (see main.ts). */
    otEventLog?: EventLog;
    /** Set only in a `--mode e2e` build. Gives the full rebuild, `rebuildProgress` and `schedule`. */
    otFullRebuild?: () => Promise<(events: UserEvent[]) => void>;
  }
}
