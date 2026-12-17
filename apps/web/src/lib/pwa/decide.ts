import { getEventLog } from '../events/log';
import { installNow } from './install-now';
import { markPromptShown, promptDue, wasPromptShown } from './install';

/**
 * Decides, once, whether the lesson end screen has the install box (design/OtherTongue-6l7.36,
 * "A message is decided once"). The player calls it before the end screen renders. It saves the
 * mark when the answer is yes, so the box shows once on this device. A failure is no box.
 */
export async function decideInstallBox(): Promise<boolean> {
  try {
    const db = await getEventLog().database();
    const due = promptDue({
      kind: installNow(),
      online: navigator.onLine,
      alreadyShown: await wasPromptShown(db),
    });
    if (due) await markPromptShown(db);
    return due;
  } catch (error) {
    console.warn('install: cannot decide', error);
    return false;
  }
}
