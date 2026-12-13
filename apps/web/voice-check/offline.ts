// Saves the page for offline use and says if that worked.

export const SAVE_TIMEOUT_MS = 60_000;

/**
 * Calls `report(false)` if the service worker cannot install, or after the time limit. A failed
 * install never settles `ready`, so without this the page would wait forever. A save that ends
 * after the time limit still calls `report(true)`.
 */
export function saveOffline(
  container: Pick<ServiceWorkerContainer, 'register' | 'ready'>,
  report: (saved: boolean) => void,
  timeoutMs = SAVE_TIMEOUT_MS,
): void {
  let saved = false;
  const fail = () => {
    clearTimeout(timer);
    if (!saved) report(false);
  };
  const timer = setTimeout(fail, timeoutMs);
  void container.ready.then(() => {
    saved = true;
    clearTimeout(timer);
    report(true);
  });
  container.register('./sw.js').then((registration) => {
    const worker = registration.installing;
    // With an active worker, the page is saved: only the update failed.
    const check = () => {
      if (worker?.state === 'redundant' && !registration.active) fail();
    };
    worker?.addEventListener('statechange', check);
    check();
  }, fail);
}
