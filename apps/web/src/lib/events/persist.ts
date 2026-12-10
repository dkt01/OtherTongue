import type { UserDb } from './db';

/** `kv` key of the `persist()` result (ADR-0002, "Storage durability and eviction"). */
export const PERSIST_KEY = 'persist';

export interface PersistRecord {
  result: 'granted' | 'denied' | 'unsupported';
  /** True if the app ran as an installed app at the call. */
  installed: boolean;
  /** ISO 8601 UTC. */
  at: string;
}

/** True if the app runs as an installed app. The voice check page uses it too. */
export function isInstalled(): boolean {
  return (
    globalThis.matchMedia?.('(display-mode: standalone)').matches === true ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true // iOS
  );
}

/**
 * Asks the browser to keep the data of this origin. It does nothing if `kv` shows that
 * this is not useful: the answer was `granted`, or the installed app already asked, or
 * a browser tab already asked and this is still a tab. So a refusal in a tab does not
 * block the call from the installed app (ADR-0002, Q3).
 *
 * Firefox can show a permission prompt, so there the call waits until the app is
 * installed. If `persist()` throws, nothing is stored and the next call tries again.
 */
export async function requestPersistenceIfNeeded(db: UserDb): Promise<void> {
  const installed = isInstalled();
  const last = (await db.kv.get(PERSIST_KEY))?.value as PersistRecord | undefined;
  if (last && (last.result === 'granted' || last.installed || !installed)) return;
  if (!installed && /\bFirefox\//.test(navigator.userAgent)) return;
  const storage = navigator.storage;
  let result: PersistRecord['result'] = 'unsupported';
  if (typeof storage?.persist === 'function') {
    result = (await storage.persist()) ? 'granted' : 'denied';
  }
  const value: PersistRecord = { result, installed, at: new Date().toISOString() };
  await db.kv.put({ key: PERSIST_KEY, value });
}
