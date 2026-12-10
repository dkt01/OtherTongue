import type { EventLog } from './lib/events/log';
import type { UserEvent } from './lib/events/types';
import type { LoadedLesson } from './lib/player/types';

declare global {
  interface Window {
    otPacks?: () => Promise<typeof import('./lib/packs/packs')>;
    /** Set only in a `--mode e2e` build (see main.ts). */
    otEventLog?: EventLog;
    /** Lessons by ID. A test sets it before the app starts; only an `e2e` build reads it. */
    otLessons?: Record<string, LoadedLesson>;
    /** Acts as the voice: true if the item played. Only an `e2e` build reads it. */
    otPlay?: (ref: string) => boolean;
    /** Set only in a `--mode e2e` build. Gives the full rebuild, `rebuildProgress` and `schedule`. */
    otFullRebuild?: () => Promise<(events: UserEvent[]) => void>;
  }
}
