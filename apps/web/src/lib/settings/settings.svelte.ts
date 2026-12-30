import type { Dexie, EntityTable } from 'dexie';
import { loadDexie } from '../db/dexie';
import type { KvRow } from '../db/kv';
import { SETTINGS_DB } from '../db/names';
import { settingDefs, type SettingKey, type SettingValue } from './definitions';

type SettingsDb = Dexie & { kv: EntityTable<KvRow, 'key'> };

/**
 * After this many ms without a finished load, `ready` settles with the defaults. It does not
 * give up on the database: a slow device can answer later.
 */
const LOAD_TIMEOUT_MS = 1500;

/** Stored keys carry this prefix so other kinds of rows can share the table later. */
const PREFIX = 'setting:';

/**
 * The lesson player reads these once, to build the lesson. A load that ends after the timeout
 * does not apply their stored rows, so they do not change under a lesson.
 */
const NOT_APPLIED_LATE: readonly SettingKey[] = ['soundSteps', 'voiceCheck'];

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
 *   then saves. `reset` removes the value, then the stored row. Writes reach the database
 *   in call order, after the load ends. Both wait for their write, but for at most
 *   1500 ms from the start of the store while the database does not answer, so they never
 *   hang on it.
 * - A load timeout only settles `ready`. Until the database answers, `persistent` is false
 *   and writes are queued. A late load that succeeds applies the stored rows of the keys
 *   not set or reset here, saves the queued writes and makes `persistent` true again.
 *   A page that closes before that loses the queued writes.
 * - So after a load timeout, a value can change once after `ready`, and consumers must cope
 *   with that. The exceptions are `soundSteps` and `voiceCheck`: a late load does not apply
 *   them, and their writes are queued and saved like the others.
 * - After a failed open or load (also a late one), the store stays broken: writes skip the
 *   database and `persistent` stays false.
 * - A failed open, load or write never rejects. The in-memory value stays, `persistent`
 *   becomes false and a warning goes to the console. A late failure of the open or the load
 *   warns too, after the warning of the timeout.
 *
 * Which database: the default `ot-settings` is a device-scoped database. It survives
 * sign-out, so it may hold only device and keyboard preferences, never personal data.
 * Personal settings belong in `kv` of `ot-user-<userId>` (ADR-0002); that is a different
 * database with its own schema, not a rename of this one.
 */
export function createSettingsStore(dbName = SETTINGS_DB) {
  const stored = $state<Partial<Record<SettingKey, unknown>>>({});
  const status = $state({ loaded: false, persistent: true });
  // Keys written or reset before the load ended. The loader must not overwrite them.
  // Not reactive on purpose: nothing renders from it.
  // eslint-disable-next-line svelte/prefer-svelte-reactivity
  const touched = new Set<SettingKey>();

  // Set after a failed open or load. Later writes skip the database, so each toggle does
  // not log another warning.
  let dbBroken = false;
  // Set when the load did not end within LOAD_TIMEOUT_MS. It stays set.
  let timedOut = false;
  // Set when the load ends, with success or failure. Until then, a write may have to stop waiting.
  let loadEnded = false;

  function fail(what: 'open' | 'load' | 'write' | 'reset', error: unknown) {
    status.persistent = false;
    if (what === 'open' || what === 'load') dbBroken = true;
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
      for (const row of rows) {
        if (typeof row.key !== 'string' || !row.key.startsWith(PREFIX)) continue;
        const name = row.key.slice(PREFIX.length);
        if (!Object.hasOwn(settingDefs, name)) continue;
        const key = name as SettingKey;
        if (touched.has(key) || (timedOut && NOT_APPLIED_LATE.includes(key))) continue;
        stored[key] = row.value;
      }
      if (timedOut) status.persistent = true; // the database answered after all
    })
    // A broken database must not break the app: keep the defaults.
    .catch((e) => fail('load', e))
    .then(() => {
      loadEnded = true;
    });

  // Resolves only if the load does not end in time. After that, no caller waits on the database.
  let timer: ReturnType<typeof setTimeout>;
  const gaveUp = new Promise<void>((resolve) => {
    timer = setTimeout(() => {
      timedOut = true;
      status.persistent = false;
      console.warn(
        `settings: no answer in ${LOAD_TIMEOUT_MS} ms; using the defaults, writes wait for the database`,
      );
      resolve();
    }, LOAD_TIMEOUT_MS);
  });
  void load.then(() => clearTimeout(timer));

  // `ready` must not hang: a database that never answers settles it with the defaults.
  const ready: Promise<void> = Promise.race([load, gaveUp]).finally(() => {
    status.loaded = true;
  });

  function get<K extends SettingKey>(key: K): SettingValue<K> {
    const def = settingDefs[key];
    const value = stored[key];
    // The union of validators cannot be narrowed per key by TypeScript; each key's
    // own validator has just proved the type, so the cast is safe.
    return (def.isValid(value) ? value : def.default) as SettingValue<K>;
  }

  /**
   * Queues one write behind the load. Callbacks of one promise run in the order of their
   * registration, so the writes keep the call order.
   */
  function save(what: 'write' | 'reset', run: (db: SettingsDb) => PromiseLike<unknown>) {
    const done = load
      .then(async () => {
        const db = await dbPromise;
        if (db && !dbBroken) await run(db);
      })
      .catch((e) => fail(what, e));
    // A database that has not answered in time must not hold the caller.
    return loadEnded ? done : Promise.race([done, gaveUp]);
  }

  async function set<K extends SettingKey>(key: K, value: SettingValue<K>): Promise<void> {
    if (!(settingDefs[key].isValid as (v: unknown) => boolean)(value)) {
      throw new TypeError(`Invalid value for setting "${key}"`);
    }
    touched.add(key);
    stored[key] = value;
    const row = { key: PREFIX + key, value: $state.snapshot(value) };
    await save('write', (db) => db.kv.put(row));
  }

  async function reset(key: SettingKey): Promise<void> {
    touched.add(key);
    delete stored[key];
    await save('reset', (db) => db.kv.delete(PREFIX + key));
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
    /**
     * False after a failed open, load, write or reset, and after a load timeout until the
     * database answers. Reactive.
     */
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
