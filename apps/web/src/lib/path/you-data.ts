/**
 * The progress that the page "You" shows. It comes from the device and needs no network. With no
 * content pack on the device, it waits for the first download.
 */
import { updatePack } from '../packs/startup';
import type { HomeData } from './load';

/** The reader and the scheduler load on demand. */
async function readDevice(): Promise<HomeData | null> {
  const { loadHome } = await import('./load');
  return loadHome();
}

/**
 * `again` is "Try again": it starts a new download of the pack. Rejects if no pack is installed
 * after the download, or if the device storage fails.
 */
export async function readProgress(
  again: boolean,
  read: () => Promise<HomeData | null> = readDevice,
  update: (options: { again: boolean }) => Promise<boolean> = updatePack,
): Promise<HomeData> {
  let found = await read();
  if (again || !found) {
    await update({ again });
    found = await read();
  }
  if (!found) throw new Error('No content pack is installed');
  return found;
}
