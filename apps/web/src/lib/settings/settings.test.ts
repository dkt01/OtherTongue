import 'fake-indexeddb/auto';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, expectTypeOf, it, vi } from 'vitest';
import { flushSync } from 'svelte';
import { observe } from '../../test/observe.svelte';
import { settingDefs } from './definitions';
import * as dexieModule from '../db/dexie';
import { createSettingsStore, openSettingsDb, type SettingsStore } from './settings.svelte';

let dbCounter = 0;
const open: SettingsStore[] = [];
function fresh(name = `db-${dbCounter++}`) {
  const s = createSettingsStore(name);
  open.push(s);
  return { name, s };
}
async function seed(name: string, rows: { key: string; value: unknown }[]) {
  const db = await openSettingsDb(name);
  await db.kv.bulkPut(rows);
  db.close();
}
afterEach(async () => {
  vi.restoreAllMocks();
  while (open.length) await open.pop()?.close();
});

describe('settings store', () => {
  it('returns the typed default when nothing is stored', async () => {
    const { s } = fresh();
    expect(s.get('keyboardMode')).toBe('auto');
    expect(s.get('keyboardHidden')).toBe(false);
    await s.ready;
    expect(s.get('keyboardHintSeen')).toBe(false);
  });

  it('has typed defaults and typed values', async () => {
    const { s } = fresh();
    expectTypeOf(s.get('keyboardMode')).toEqualTypeOf<'auto' | 'system'>();
    expectTypeOf(s.get('keyboardHidden')).toEqualTypeOf<boolean>();
    await s.ready;
    // @ts-expect-error a bad value for the key does not compile
    await s.set('keyboardMode', 'loud').catch(() => undefined);
  });

  it('reads back a written value', async () => {
    const { s } = fresh();
    await s.ready;
    await s.set('keyboardMode', 'system');
    expect(s.get('keyboardMode')).toBe('system');
  });

  it('rejects an invalid value with a TypeError and keeps the old value', async () => {
    const { s } = fresh();
    await s.ready;
    // @ts-expect-error a bad value for the key does not compile
    await expect(s.set('keyboardHidden', 'yes')).rejects.toBeInstanceOf(TypeError);
    expect(s.get('keyboardHidden')).toBe(false);
  });

  it('keeps a value across a reload (new store, same database)', async () => {
    const { name, s } = fresh();
    await s.set('keyboardHidden', true);
    await s.set('keyboardMode', 'system');
    await s.close();
    const { s: again } = fresh(name);
    await again.ready;
    expect(again.get('keyboardHidden')).toBe(true);
    expect(again.get('keyboardMode')).toBe('system');
    expect(again.get('keyboardHintSeen')).toBe(false);
  });

  it('stores keys with the setting: prefix', async () => {
    const { name, s } = fresh();
    await s.set('keyboardHintSeen', true);
    await s.close();
    const db = await openSettingsDb(name);
    expect((await db.kv.toArray()).map((r) => r.key)).toEqual(['setting:keyboardHintSeen']);
    db.close();
  });

  it('reset returns to the default, also after reload', async () => {
    const { name, s } = fresh();
    await s.set('keyboardHidden', true);
    await s.reset('keyboardHidden');
    expect(s.get('keyboardHidden')).toBe(false);
    await s.close();
    const { s: again } = fresh(name);
    await again.ready;
    expect(again.get('keyboardHidden')).toBe(false);
  });

  it('a set before ready wins over the stored row', async () => {
    const name = `db-${dbCounter++}`;
    await seed(name, [{ key: 'setting:keyboardMode', value: 'system' }]);
    const { s } = fresh(name);
    const pending = s.set('keyboardMode', 'auto');
    await s.ready;
    await pending;
    expect(s.get('keyboardMode')).toBe('auto');
  });

  it('a reset before ready wins over the stored row', async () => {
    const name = `db-${dbCounter++}`;
    await seed(name, [{ key: 'setting:keyboardMode', value: 'system' }]);
    const { s } = fresh(name);
    const pending = s.reset('keyboardMode');
    await s.ready;
    await pending;
    expect(s.get('keyboardMode')).toBe('auto');
    await s.close();
    const { s: again } = fresh(name);
    await again.ready;
    expect(again.get('keyboardMode')).toBe('auto');
  });

  it('uses only IndexedDB: fetch is never called', async () => {
    const fetchSpy = vi.fn(() => {
      throw new Error('fetch must not be called');
    });
    vi.stubGlobal('fetch', fetchSpy);
    try {
      const { s } = fresh();
      await s.ready;
      await s.set('keyboardHintSeen', true);
      expect(s.get('keyboardHintSeen')).toBe(true);
      expect(fetchSpy).not.toHaveBeenCalled();
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('ignores a stored value of the wrong type, an unknown key and an inherited name', async () => {
    const name = `db-${dbCounter++}`;
    await seed(name, [
      { key: 'setting:keyboardMode', value: 'bogus' },
      { key: 'setting:toString', value: 'x' },
      { key: 'keyboardHidden', value: true }, // no prefix
    ]);
    const { s } = fresh(name);
    await s.ready;
    expect(s.get('keyboardMode')).toBe('auto');
    expect(s.get('keyboardHidden')).toBe(false);
  });

  it('keeps the value in memory and reports persistent=false when a write fails', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const { s } = fresh();
    await s.ready;
    expect(s.persistent).toBe(true);
    await s.close(); // later writes fail: the database is closed
    await expect(s.set('keyboardHidden', true)).resolves.toBeUndefined();
    expect(s.get('keyboardHidden')).toBe(true);
    expect(s.persistent).toBe(false);
    expect(warn).toHaveBeenCalled();
  });

  it('settles ready with the defaults when the database never answers', async () => {
    vi.useFakeTimers();
    try {
      const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
      // The request does not answer until 2000 ms, then reports an error (a late load error).
      const lateError = new Error('late open error');
      vi.spyOn(indexedDB, 'open').mockImplementation(() => {
        const fake: Record<string, unknown> = {};
        setTimeout(() => {
          fake.error = lateError;
          (fake.onerror as ((e: unknown) => void) | undefined)?.({
            target: fake,
            preventDefault() {},
            stopPropagation() {},
          });
        }, 2000);
        return fake as unknown as IDBOpenDBRequest;
      });
      const put = vi.spyOn(IDBObjectStore.prototype, 'put');
      const { s } = fresh();
      let settled = false;
      void s.ready.then(() => (settled = true));
      await vi.advanceTimersByTimeAsync(1400);
      expect(settled).toBe(false);
      await vi.advanceTimersByTimeAsync(200);
      expect(settled).toBe(true);
      expect(s.loaded).toBe(true);
      expect(s.persistent).toBe(false);
      expect(s.get('keyboardMode')).toBe('auto');
      // After the timeout, set resolves and changes memory. The database has not answered yet.
      await s.set('keyboardMode', 'system');
      await s.reset('keyboardHidden');
      expect(s.get('keyboardMode')).toBe('system');
      expect(put).not.toHaveBeenCalled();
      await vi.advanceTimersByTimeAsync(1000); // the late error arrives inside the test
      expect(warn).toHaveBeenCalledTimes(2); // the timeout, then the late error, once
      expect(warn.mock.calls[1]?.[0]).toContain('load failed');
    } finally {
      vi.useRealTimers();
    }
  });

  /** A slow database: open starts only after `ms`, then works. Needs fake timers. */
  function slowOpen(ms: number) {
    const realOpen = indexedDB.open.bind(indexedDB);
    const state = { openedAt: -1 };
    const spy = vi.spyOn(indexedDB, 'open').mockImplementation((n, v) => {
      const fake: Record<string, unknown> = {};
      setTimeout(() => {
        const real = realOpen(n, v);
        for (const ev of ['onsuccess', 'onerror', 'onblocked', 'onupgradeneeded'] as const) {
          real[ev] = (e: Event) => {
            if (ev === 'onsuccess') state.openedAt = Date.now();
            fake.result = real.result;
            fake.transaction = real.transaction;
            (fake[ev] as ((e: Event) => void) | undefined)?.(e);
          };
        }
      }, ms);
      return fake as unknown as IDBOpenDBRequest;
    });
    return { state, restore: () => spy.mockRestore() };
  }

  /** The stored rows as key and value, read with real timers. */
  async function rowsOf(name: string) {
    const db = await openSettingsDb(name);
    const rows = await db.kv.toArray();
    db.close();
    return Object.fromEntries(rows.map((r) => [r.key, r.value]));
  }

  it('a set after the timeout reaches the database when it answers late', async () => {
    const name = `db-${dbCounter++}`;
    await seed(name, [
      { key: 'setting:keyboardMode', value: 'system' },
      { key: 'setting:keyboardHintSeen', value: true },
      { key: 'setting:theme', value: 'dark' },
    ]);
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    vi.useFakeTimers();
    try {
      const slow = slowOpen(2000);
      const put = vi.spyOn(IDBObjectStore.prototype, 'put');
      const { s } = fresh(name);
      const start = Date.now();
      let early = false;
      // Made before the timeout: it resolves at the timeout, and is saved later.
      void s.set('keyboardMode', 'auto').then(() => (early = true));
      await vi.advanceTimersByTimeAsync(1600);
      expect(early).toBe(true);
      expect(s.loaded).toBe(true);
      expect(s.persistent).toBe(false);
      let done = 0;
      void s.set('keyboardHidden', false).then(() => done++);
      void s.set('keyboardHidden', true).then(() => done++);
      void s.reset('keyboardHintSeen').then(() => done++);
      await vi.advanceTimersByTimeAsync(0);
      expect(done).toBe(3); // no wait for the database
      expect(put).not.toHaveBeenCalled();
      await vi.advanceTimersByTimeAsync(1000); // the database now answers
      expect(slow.state.openedAt - start).toBeGreaterThanOrEqual(2000);
      expect(s.persistent).toBe(true);
      expect(s.get('theme')).toBe('dark'); // the late load applies the other keys
      expect(s.get('keyboardMode')).toBe('auto'); // the set wins over the stored row
      expect(s.get('keyboardHintSeen')).toBe(false); // so does the reset
      expect(s.get('keyboardHidden')).toBe(true);
      expect(warn).toHaveBeenCalledTimes(1);
      slow.restore();
    } finally {
      vi.useRealTimers();
    }
    expect(await rowsOf(name)).toEqual({
      'setting:keyboardMode': 'auto',
      'setting:keyboardHidden': true, // call order: the last set wins
      'setting:theme': 'dark',
    });
  });

  it('a failed write after a late load warns and reports persistent=false', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    vi.useFakeTimers();
    try {
      slowOpen(2000);
      vi.spyOn(IDBObjectStore.prototype, 'put').mockImplementation(() => {
        throw new Error('quota');
      });
      const { s } = fresh();
      await vi.advanceTimersByTimeAsync(1600);
      await s.set('keyboardHidden', true); // queued
      await vi.advanceTimersByTimeAsync(1000);
      expect(s.get('keyboardHidden')).toBe(true);
      expect(s.persistent).toBe(false);
      expect(warn).toHaveBeenCalledTimes(2); // the timeout, then the write
      expect(warn.mock.calls[1]?.[0]).toContain('write failed');
    } finally {
      vi.useRealTimers();
    }
  });

  const lateRows = [
    { key: 'setting:soundSteps', value: false },
    { key: 'setting:voiceCheck', value: { voiceURI: 'v', answer: 'no' } },
    { key: 'setting:theme', value: 'dark' },
  ];

  it('a load in time applies soundSteps and voiceCheck', async () => {
    const name = `db-${dbCounter++}`;
    await seed(name, lateRows);
    const { s } = fresh(name);
    await s.ready;
    expect(s.get('soundSteps')).toBe(false);
    expect(s.get('voiceCheck')).toEqual({ voiceURI: 'v', answer: 'no' });
    expect(s.get('theme')).toBe('dark');
  });

  it('a late load does not apply soundSteps or voiceCheck, but their writes are saved', async () => {
    const name = `db-${dbCounter++}`;
    await seed(name, lateRows);
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    vi.useFakeTimers();
    try {
      const slow = slowOpen(2000);
      const { s } = fresh(name);
      await vi.advanceTimersByTimeAsync(2600); // past the timeout, then the database answers
      expect(s.persistent).toBe(true);
      expect(s.get('theme')).toBe('dark');
      expect(s.get('soundSteps')).toBe(true);
      expect(s.get('voiceCheck')).toBeNull();
      slow.restore();
    } finally {
      vi.useRealTimers();
    }
    // The stored rows stay for the next start.
    expect(await rowsOf(name)).toMatchObject({ 'setting:soundSteps': false });

    vi.useFakeTimers();
    try {
      const slow = slowOpen(2000);
      const { s } = fresh(name);
      await vi.advanceTimersByTimeAsync(1600);
      void s.set('soundSteps', true);
      void s.reset('voiceCheck');
      await vi.advanceTimersByTimeAsync(1000);
      slow.restore();
    } finally {
      vi.useRealTimers();
    }
    expect(await rowsOf(name)).toEqual({
      'setting:soundSteps': true,
      'setting:theme': 'dark',
    });
  });

  it('stays broken after a load that fails late: no write, one warning for the failure', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    vi.useFakeTimers();
    try {
      slowOpen(2000);
      const refuse = () => {
        throw new Error('read refused');
      };
      const getAll = vi.spyOn(IDBObjectStore.prototype, 'getAll').mockImplementation(refuse);
      const cursor = vi.spyOn(IDBObjectStore.prototype, 'openCursor').mockImplementation(refuse);
      const put = vi.spyOn(IDBObjectStore.prototype, 'put');
      const { s } = fresh();
      await vi.advanceTimersByTimeAsync(1600);
      await expect(s.set('keyboardHidden', true)).resolves.toBeUndefined(); // queued
      await vi.advanceTimersByTimeAsync(1000);
      expect(getAll.mock.calls.length + cursor.mock.calls.length).toBeGreaterThan(0);
      await expect(s.set('keyboardMode', 'system')).resolves.toBeUndefined();
      expect(put).not.toHaveBeenCalled();
      expect(s.persistent).toBe(false);
      expect(warn).toHaveBeenCalledTimes(2); // the timeout, then the load
      expect(warn.mock.calls[1]?.[0]).toContain('load failed');
    } finally {
      vi.useRealTimers();
    }
  });

  it('set after a timeout resolves without waiting for a stalled database chunk', async () => {
    vi.useFakeTimers();
    try {
      vi.spyOn(console, 'warn').mockImplementation(() => undefined);
      vi.spyOn(dexieModule, 'loadDexie').mockReturnValue(new Promise(() => undefined)); // never loads
      const s = createSettingsStore(`db-${dbCounter++}`); // not in `open`: close() would wait forever
      await vi.advanceTimersByTimeAsync(1600);
      expect(s.loaded).toBe(true);
      let done = 0;
      void s.set('keyboardMode', 'system').then(() => done++);
      void s.reset('keyboardHidden').then(() => done++);
      await vi.advanceTimersByTimeAsync(0);
      expect(done).toBe(2);
      expect(s.get('keyboardMode')).toBe('system');
    } finally {
      vi.useRealTimers();
    }
  });

  it('set before a failing load gives exactly one warning', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    vi.spyOn(indexedDB, 'open').mockImplementation(() => {
      throw new Error('blocked');
    });
    const { s } = fresh();
    await s.set('keyboardHidden', true);
    await s.reset('keyboardHintSeen');
    await s.ready;
    expect(s.get('keyboardHidden')).toBe(true);
    expect(warn).toHaveBeenCalledTimes(1);
  });

  it('after a failed open: defaults, set updates memory, one warning only', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    vi.spyOn(indexedDB, 'open').mockImplementation(() => {
      throw new Error('blocked');
    });
    const { s } = fresh();
    await s.ready;
    expect(s.loaded).toBe(true);
    expect(s.persistent).toBe(false);
    expect(s.get('keyboardHidden')).toBe(false);
    await s.set('keyboardHidden', true);
    await s.set('keyboardMode', 'system');
    expect(s.get('keyboardHidden')).toBe(true);
    expect(s.get('keyboardMode')).toBe('system');
    expect(warn).toHaveBeenCalledTimes(1);
  });

  it('sets loaded when the load finishes', async () => {
    const { s } = fresh();
    expect(s.loaded).toBe(false);
    await s.ready;
    expect(s.loaded).toBe(true);
  });

  it('updates an effect that reads a setting, with no reload', async () => {
    const { s } = fresh();
    await s.ready;
    const { log, stop } = observe(() => s.get('keyboardMode'));
    flushSync();
    await s.set('keyboardMode', 'system');
    flushSync();
    stop();
    expect(log).toEqual(['auto', 'system']);
  });

  it('updates an effect when the stored value loads', async () => {
    const name = `db-${dbCounter++}`;
    await seed(name, [{ key: 'setting:keyboardMode', value: 'system' }]);
    const { s } = fresh(name);
    const { log, stop } = observe(() => s.get('keyboardMode'));
    flushSync();
    await s.ready;
    flushSync();
    stop();
    expect(log).toEqual(['auto', 'system']);
  });
});

describe('definitions', () => {
  it('has a default that passes its own validator', () => {
    for (const def of Object.values(settingDefs)) {
      expect((def.isValid as (v: unknown) => boolean)(def.default)).toBe(true);
    }
  });
});

describe('bundle hygiene', () => {
  it('only db/dexie.ts imports dexie (it must load on demand)', () => {
    const src = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
    const files: string[] = [];
    const walk = (dir: string) => {
      for (const f of readdirSync(dir)) {
        const p = join(dir, f);
        if (statSync(p).isDirectory()) walk(p);
        else if (/\.(ts|svelte)$/.test(f) && !/\.test\.ts$/.test(f)) files.push(p);
      }
    };
    walk(src);
    expect(files.length).toBeGreaterThan(0);
    const importers = files.filter((p) =>
      /(^|\n)\s*(import|export)\s+(?!type\b)[^;]*?from\s+['"]dexie['"]|import\(\s*['"]dexie['"]\s*\)/.test(
        readFileSync(p, 'utf8'),
      ),
    );
    expect(importers.map((p) => p.replace(/\\/g, '/').split('/src/')[1])).toEqual([
      'lib/db/dexie.ts',
    ]);
  });
});
