import { expect, type Page } from '@playwright/test';

/** Waits until the service worker controls the page, so it can serve the app offline. */
export async function waitForServiceWorker(page: Page): Promise<void> {
  const controlled = await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
    return navigator.serviceWorker.controller !== null;
  });
  if (controlled) return;
  // A page that loads while the worker activates can miss `clients.claim()`. No
  // `controllerchange` event follows, so only a new load puts the page under the worker.
  await page.reload();
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null);
  // The caller had a screen of the app before the load. Wait for one again: the app has no event
  // log until it read who is signed in, and a page heading shows only after that.
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
}
