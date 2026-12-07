import type { Dexie, EntityTable } from 'dexie';
import { loadDexie } from '../db/dexie';
import { settingDefs, type SettingKey, type SettingValue } from './definitions';

interface KvRow {
  key: string;
  value: unknown;
}
type SettingsDb = Dexie & { kv: EntityTable<KvRow, 'key'> };

/** After this many ms without a finished load, `ready` settles with the defaults. */
const LOAD_TIMEOUT_MS = 1500;

/** Stored keys carry this prefix so other kinds of rows can share the table later. */
const PREFIX = 'setting:';

/**
 * Opens the settings database. Dexie is loaded here, on demand, so it stays out of
 * the initial chunk. Also used by tests to seed rows.
 */
export async function openSettingsDb(name: string): Promise<SettingsDb> {
  const Dexie = await loadDexie();
  const db = new Dexie(name) as SettingsDb;
  db.version(1).stores({ kv: 'key' });
  return db;
}

/**
 * App settings kept in IndexedDB (Dexie). No network is used.
 *
 * - `get` is synchronous and reactive (Svelte 5 runes). It returns the default until
 *   the store has loaded. A consumer whose first visible decision depends on a setting
 *   (for example the keyboard panel) must wait for `ready` or for `loaded` to be true.
 * - `set` validates the value (TypeError if invalid), updates the reactive value first,
 *   then saves. `reset` removes the value, then the stored row.
 *   Both wait for the load to finish or time out (at most 1500 ms), so they never hang
 *   on a database that does not answer.
 * - After a failed open or load, or a load timeout, the store stays broken, even if the
 *   database starts to work later: writes skip the database, a late load result is
 *   ignored and `persistent` stays false. One warning per cause.
 * - A failed load or write never rejects. The in-memory value stays, `persistent`
 *   becomes false and a warning goes to the console.
 *
 * Which database: the default `ot-settings` is a device-scoped database. It survives
 * sign-out, so it may hold only device and keyboard preferences, never personal data.
 * Personal settings belong in `kv` of `ot-user-<userId>` (ADR-0002); that is a different
 * database with its own schema, not a rename of this one.
 */
export function createSettingsStore(dbName = 'ot-settings') {
  const stored = $state<Partial<Record<SettingKey, unknown>>>({});
  const status = $state({ loaded: false, persistent: true });
  // Keys written or reset before the load ended. The loader must not overwrite them.
  // Not reactive on purpose: nothing renders from it.
  // eslint-disable-next-line svelte/prefer-svelte-reactivity
  const touched = new Set<SettingKey>();

  // Set after a failed open or load, or a load timeout. Later writes skip the database,
  // so each toggle does not log another warning.
  let dbBroken = false;
  // Set when the load timed out. Anything the database reports after that is ignored.
  let timedOut = false;

  function fail(what: 'open' | 'load' | 'timeout' | 'write' | 'reset', error: unknown) {
    if (timedOut && what !== 'timeout') return; // already warned about this cause
    status.persistent = false;
    if (what === 'open' || what === 'load' || what === 'timeout') dbBroken = true;
    console.warn(`settings: ${what} failed; the value stays in memory only`, error);
  }

  const dbPromise: Promise<SettingsDb | null> = openSettingsDb(dbName).catch((e) => {
    fail('open', e);
    return null;
  });

  const load: Promise<void> = dbPromise
    .then(async (db) => {
      if (!db) return;
      const rows = await db.kv.toArray();
      if (timedOut) return; // the load timed out: keep the defaults
      for (const row of rows) {
        if (typeof row.key !== 'string' || !row.key.startsWith(PREFIX)) continue;
        const name = row.key.slice(PREFIX.length);
        if (Object.hasOwn(settingDefs, name) && !touched.has(name as SettingKey)) {
          stored[name as SettingKey] = row.value;
        }
      }
    })
    // A broken database must not break the app: keep the defaults.
    .catch((e) => fail('load', e));

  // `ready` must not hang: a database that never answers settles it with the defaults.
  const ready: Promise<void> = new Promise<void>((resolve) => {
    const timer = setTimeout(() => {
      fail('timeout', new Error(`no answer in ${LOAD_TIMEOUT_MS} ms`));
      timedOut = true;
      resolve();
    }, LOAD_TIMEOUT_MS);
    void load.then(() => {
      clearTimeout(timer);
      resolve();
    });
  }).finally(() => {
    status.loaded = true;
  });

  function get<K extends SettingKey>(key: K): SettingValue<K> {
    const def = settingDefs[key];
    const value = stored[key];
    // The union of validators cannot be narrowed per key by TypeScript; each key's
    // own validator has just proved the type, so the cast is safe.
    return (def.isValid(value) ? value : def.default) as SettingValue<K>;
  }

  async function set<K extends SettingKey>(key: K, value: SettingValue<K>): Promise<void> {
    if (!(settingDefs[key].isValid as (v: unknown) => boolean)(value)) {
      throw new TypeError(`Invalid value for setting "${key}"`);
    }
    touched.add(key);
    stored[key] = value;
    try {
      await ready; // waits at most LOAD_TIMEOUT_MS. A failed load warns once, in fail(), so this line does not warn again.
      if (dbBroken) return; // a stalled database chunk must not delay the write past the timeout
      const db = await dbPromise;
      if (!db || dbBroken) return;
      await db.kv.put({ key: PREFIX + key, value: $state.snapshot(value) });
    } catch (e) {
      fail('write', e);
    }
  }

  async function reset(key: SettingKey): Promise<void> {
    touched.add(key);
    delete stored[key];
    try {
      await ready;
      if (dbBroken) return;
      const db = await dbPromise;
      if (!db || dbBroken) return;
      await db.kv.delete(PREFIX + key);
    } catch (e) {
      fail('reset', e);
    }
  }

  async function close(): Promise<void> {
    (await dbPromise)?.close();
  }

  return {
    ready,
    get,
    set,
    reset,
    close,
    /** True once the load has finished, with success or failure. Reactive. */
    get loaded() {
      return status.loaded;
    },
    /** False after a failed open, load, write or reset. Reactive. */
    get persistent() {
      return status.persistent;
    },
  };
}

export type SettingsStore = ReturnType<typeof createSettingsStore>;

let shared: SettingsStore | undefined;
/** The app-wide store. Created on first use, so importing this module opens no database. */
export function getSettings(): SettingsStore {
  return (shared ??= createSettingsStore());
}
