import type { UserDb } from './db';

/** `kv` key of the `persist()` result (ADR-0002, "Storage durability and eviction"). */
export const PERSIST_KEY = 'persist';

export interface PersistRecord {
  result: 'granted' | 'denied' | 'unsupported';
  /** ISO 8601 UTC. */
  at: string;
}

function isInstalled(): boolean {
  return (
    globalThis.matchMedia?.('(display-mode: standalone)').matches === true ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true // iOS
  );
}

/**
 * Asks the browser to keep the data of this origin, unless `kv` already has a result.
 * Firefox can show a permission prompt, so there the call waits until the app is
 * installed (ADR-0002, Q3). If `persist()` throws, nothing is stored and the next
 * call tries again.
 */
export async function requestPersistenceOnce(db: UserDb): Promise<void> {
  if (await db.kv.get(PERSIST_KEY)) return;
  if (/\bFirefox\//.test(navigator.userAgent) && !isInstalled()) return;
  const storage = navigator.storage;
  let result: PersistRecord['result'] = 'unsupported';
  if (typeof storage?.persist === 'function') {
    result = (await storage.persist()) ? 'granted' : 'denied';
  }
  const value: PersistRecord = { result, at: new Date().toISOString() };
  await db.kv.put({ key: PERSIST_KEY, value });
}
