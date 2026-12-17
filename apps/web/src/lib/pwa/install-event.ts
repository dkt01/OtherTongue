/**
 * The install event of the browser, caught at app start (design/OtherTongue-6l7.36, option C).
 * This file is in the first chunk, so it stays small: the logic is in install.ts.
 */
import type { InstallEvent } from './install';

let held: InstallEvent | null = null;

/** Keeps `beforeinstallprompt`: it can fire before the prompt is due. */
export function captureInstallEvent(): void {
  addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    held = event as InstallEvent;
  });
  // After an install the event is spent.
  addEventListener('appinstalled', () => (held = null));
}

export const heldInstallEvent = () => held;

/** The browser allows one use of the event. */
export function spendInstallEvent(): void {
  held = null;
}
