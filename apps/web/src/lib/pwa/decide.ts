import { getAuth } from '../auth/auth.svelte';
import { getEventLog } from '../events/log';
import { installNow } from './install-now';
import { markPromptShown, promptDue, wasPromptShown, type InstallKind } from './install';
import { updateNeeded } from './update-needed.svelte';

export interface InstallFacts {
  kind: InstallKind;
  online: boolean;
  blocked: boolean;
}

/** What the app knows now. */
export function installFacts(): InstallFacts {
  return {
    kind: installNow(),
    online: navigator.onLine,
    blocked: getAuth().expired || updateNeeded.active,
  };
}

/**
 * Decides, once, whether the lesson end screen has the install box (design/OtherTongue-6l7.36,
 * "A message is decided once"). The player calls it before the end screen renders. It saves the
 * mark only when the answer is yes and `cancelled()` is false, so the box shows once on this
 * device and never for a player that is gone. A failure is no box.
 */
export async function decideInstallBox(
  cancelled: () => boolean = () => false,
  facts: () => InstallFacts = installFacts,
): Promise<boolean> {
  try {
    const db = await getEventLog().database();
    const due = promptDue({ ...facts(), alreadyShown: await wasPromptShown(db) });
    if (!due || cancelled()) return false;
    await markPromptShown(db);
    return !cancelled();
  } catch (error) {
    console.warn('install: cannot decide', error);
    return false;
  }
}
