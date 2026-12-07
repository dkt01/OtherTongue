import Dexie, { type EntityTable } from 'dexie';
import { settingDefs, type SettingKey, type SettingValue } from './definitions';

interface KvRow {
  key: string;
  value: unknown;
}

class SettingsDb extends Dexie {
  kv!: EntityTable<KvRow, 'key'>;
  constructor(name: string) {
    super(name);
    this.version(1).stores({ kv: 'key' });
  }
}

/**
 * App settings kept in IndexedDB (Dexie). No network is used.
 * Reads are synchronous and reactive (Svelte 5 runes). Until `ready` resolves,
 * `get` returns defaults. A write updates the reactive value first, then saves.
 *
 * The database name is a parameter so the store can later move into the
 * per-user database (`ot-user-<userId>`, ADR-0002).
 */
export function createSettingsStore(dbName = 'ot-settings') {
  const db = new SettingsDb(dbName);
  const stored = $state<Partial<Record<SettingKey, unknown>>>({});

  const ready: Promise<void> = db.kv
    .toArray()
    .then((rows) => {
      for (const row of rows) {
        if (row.key in settingDefs && !(row.key in stored)) {
          // A write made before load finished wins over the stored row.
          stored[row.key as SettingKey] = row.value;
        }
      }
    })
    // A broken database must not break the app: keep the defaults.
    .catch(() => undefined);

  function get<K extends SettingKey>(key: K): SettingValue<K> {
    const def = settingDefs[key];
    const value = stored[key];
    return (def.isValid(value) ? value : def.default) as SettingValue<K>;
  }

  async function set<K extends SettingKey>(key: K, value: SettingValue<K>): Promise<void> {
    stored[key] = value;
    await db.kv.put({ key, value });
  }

  async function reset(key: SettingKey): Promise<void> {
    delete stored[key];
    await db.kv.delete(key);
  }

  return { ready, get, set, reset, close: () => db.close() };
}

export type SettingsStore = ReturnType<typeof createSettingsStore>;

/** The app-wide store. */
export const settings = createSettingsStore();
