import { isInstalled } from '../events/persist';
import { heldInstallEvent, spendInstallEvent } from './install-event';
import { installKind, type InstallKind } from './install';

export function installNow(): InstallKind {
  return installKind({
    userAgent: navigator.userAgent,
    platform: navigator.platform,
    maxTouchPoints: navigator.maxTouchPoints,
    installed: isInstalled(),
    hasEvent: heldInstallEvent() !== null,
  });
}

/** Opens the browser dialog. A cancel there counts as "Not now". */
export async function askBrowserToInstall(): Promise<'accepted' | 'dismissed' | 'unavailable'> {
  const event = heldInstallEvent();
  if (!event) return 'unavailable';
  spendInstallEvent();
  try {
    await event.prompt();
    return (await event.userChoice).outcome;
  } catch (error) {
    console.warn('install: the browser dialog failed', error);
    return 'unavailable';
  }
}
