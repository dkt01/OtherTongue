import 'fake-indexeddb/auto';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { databaseExists } from './exists';

const open = (name: string) =>
  new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(name);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });

afterEach(() => {
  vi.restoreAllMocks();
});

describe('databaseExists', () => {
  it('is false until the database is made, and makes none itself', async () => {
    expect(await databaseExists('ot-content')).toBe(false);
    expect(await databaseExists('ot-content')).toBe(false);
    (await open('ot-content')).close();
    expect(await databaseExists('ot-content')).toBe(true);
    expect(await databaseExists('ot-settings')).toBe(false);
  });

  it('is true when the browser cannot say', async () => {
    vi.spyOn(indexedDB, 'databases').mockRejectedValue(new Error('refused'));
    expect(await databaseExists('nothing')).toBe(true);
  });
});
