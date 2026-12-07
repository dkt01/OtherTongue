import type { EventLog } from './lib/events/log';

declare global {
  interface Window {
    /** Set only in a `--mode e2e` build (see main.ts). */
    otEventLog?: EventLog;
  }
}
