/**
 * False only if the browser says that no database has this name. It opens nothing, makes nothing
 * and loads no Dexie, so the first visit of a device does not pay for Dexie before the first screen.
 * With a browser that cannot say, the answer is true, and the caller opens the database.
 */
export async function databaseExists(name: string): Promise<boolean> {
  try {
    return (await indexedDB.databases()).some((database) => database.name === name);
  } catch {
    return true;
  }
}
