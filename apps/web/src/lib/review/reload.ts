import type { AppUpdate } from '../pwa/update.svelte';

/**
 * Loads the page again. A plain load keeps the old service worker, which serves the old app: after
 * a release, the old file of /review is gone, or the old terms stay. So a new version that waits
 * takes over first, as for "Update needed" (UpdateNeededNotice.svelte).
 */
export async function reloadToNewVersion(
  update: Pick<AppUpdate, 'checkNow' | 'reload'>,
  reloadPage: () => void = () => location.reload(),
): Promise<void> {
  if ((await update.checkNow()) === 'ready') update.reload();
  else reloadPage();
}
