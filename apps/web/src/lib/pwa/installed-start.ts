import { getEventLog } from '../events/log';
import { isInstalled, requestPersistenceIfNeeded } from '../events/persist';

/**
 * The first start as an installed app asks the browser to keep the data (ADR-0002, Q3). The
 * result overwrites the record of an earlier refusal in a browser tab. It does nothing in a tab.
 * Needs a signed-in user or a guest: the record is in their database.
 */
export async function persistAtInstalledStart(): Promise<void> {
  if (!isInstalled()) return;
  try {
    await requestPersistenceIfNeeded(await getEventLog().database());
  } catch (error) {
    console.warn('install: persist() at the installed start failed', error);
  }
}
