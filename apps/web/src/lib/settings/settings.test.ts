import 'fake-indexeddb/auto';
import { afterEach, describe, expect, it } from 'vitest';
import { flushSync } from 'svelte';
import { observe } from './observe.svelte';
import { createSettingsStore, type SettingsStore } from './settings.svelte';

let n = 0;
const open: SettingsStore[] = [];
function fresh(name = `db-${n++}`) {
  const s = createSettingsStore(name);
  open.push(s);
  return { name, s };
}
afterEach(() => {
  while (open.length) open.pop()?.close();
});

describe('settings store', () => {
  it('returns the typed default when nothing is stored', async () => {
    const { s } = fresh();
    expect(s.get('keyboardMode')).toBe('auto');
    expect(s.get('keyboardHidden')).toBe(false);
    await s.ready;
    expect(s.get('keyboardHintSeen')).toBe(false);
  });

  it('reads back a written value', async () => {
    const { s } = fresh();
    await s.ready;
    await s.set('keyboardMode', 'system');
    expect(s.get('keyboardMode')).toBe('system');
  });

  it('keeps a value across a reload (new store, same database)', async () => {
    const { name, s } = fresh();
    await s.set('keyboardHidden', true);
    await s.set('keyboardMode', 'system');
    s.close();
    const { s: again } = fresh(name);
    await again.ready;
    expect(again.get('keyboardHidden')).toBe(true);
    expect(again.get('keyboardMode')).toBe('system');
    expect(again.get('keyboardHintSeen')).toBe(false);
  });

  it('reset returns to the default, also after reload', async () => {
    const { name, s } = fresh();
    await s.set('keyboardHidden', true);
    await s.reset('keyboardHidden');
    expect(s.get('keyboardHidden')).toBe(false);
    s.close();
    const { s: again } = fresh(name);
    await again.ready;
    expect(again.get('keyboardHidden')).toBe(false);
  });

  it('works with no network', async () => {
    const original = globalThis.fetch;
    let calls = 0;
    globalThis.fetch = (() => {
      calls++;
      return Promise.reject(new TypeError('offline'));
    }) as typeof fetch;
    try {
      const { s } = fresh();
      await s.ready;
      await s.set('keyboardHintSeen', true);
      expect(s.get('keyboardHintSeen')).toBe(true);
      expect(calls).toBe(0);
    } finally {
      globalThis.fetch = original;
    }
  });

  it('ignores a stored value of the wrong type', async () => {
    const { name, s } = fresh();
    await s.ready;
    s.close();
    const raw = new (await import('dexie')).default(name);
    raw.version(1).stores({ kv: 'key' });
    await raw.table('kv').put({ key: 'keyboardMode', value: 'bogus' });
    raw.close();
    const { s: again } = fresh(name);
    await again.ready;
    expect(again.get('keyboardMode')).toBe('auto');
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
});
