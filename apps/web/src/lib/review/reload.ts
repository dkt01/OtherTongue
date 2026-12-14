import type { AppUpdate } from '../pwa/update.svelte';

/**
 * Loads the page again. A plain load keeps the old service worker, so it shows the old app. So a
 * new version that waits takes over first.
 */
export async function reloadToNewVersion(
  update: Pick<AppUpdate, 'checkNow' | 'reload'>,
  reloadPage: () => void = () => location.reload(),
): Promise<void> {
  if ((await update.checkNow()) === 'ready') update.reload();
  else reloadPage();
}
