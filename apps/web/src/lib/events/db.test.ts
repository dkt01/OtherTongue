import 'fake-indexeddb/auto';
import { afterEach, describe, expect, it } from 'vitest';
import { removeUser } from '../auth/user-data';
import { openUserDb, userDbName } from './db';

const USER = '00000000-0000-4000-8000-000000000001';

afterEach(async () => {
  for (const { name } of await indexedDB.databases()) indexedDB.deleteDatabase(name!);
});

describe('openUserDb', () => {
  it('closes for good when the database is deleted, so no later call makes it again', async () => {
    const db = await openUserDb(USER);
    // As a sign-out in another tab does, on its own connection.
    await removeUser(USER);
    expect(db.isOpen()).toBe(false);
    await expect(db.events.count()).rejects.toThrow();
    expect((await indexedDB.databases()).map(({ name }) => name)).not.toContain(userDbName(USER));
  });
});
