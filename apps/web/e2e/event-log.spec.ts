import { expect, test, type Page } from '@playwright/test';

/** Reads the stored rows with plain IndexedDB, so the app code is not its own witness. */
function stored(page: Page) {
  return page.evaluate(async () => {
    const wait = <T>(request: IDBRequest<T>) =>
      new Promise<T>((resolve, reject) => {
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
    const db = await wait(indexedDB.open('ot-user-local'));
    const all = (name: string) =>
      wait(db.transaction(name).objectStore(name).getAll() as IDBRequest<{ id: string }[]>);
    const out = {
      events: await all('events'),
      outbox: await all('outbox'),
      kv: await wait(db.transaction('kv').objectStore('kv').getAllKeys()),
    };
    db.close();
    return out;
  });
}

test('events are still there after a reload with no network', async ({ page, context }) => {
  await page.goto('/');
  // Wait until the service worker controls the page, so it can serve the app offline.
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
    if (!navigator.serviceWorker.controller) {
      await new Promise((resolve) =>
        navigator.serviceWorker.addEventListener('controllerchange', resolve, { once: true }),
      );
    }
  });
  await context.setOffline(true);

  await page.evaluate(async () => {
    const log = window.otEventLog!;
    await log.appendEvent({ type: 'lesson.started', payload: { lessonId: 'l1' } });
    await log.appendEvent({ type: 'lesson.completed', payload: { lessonId: 'l1', score: 80 } });
  });
  await expect.poll(async () => (await stored(page)).kv).toContain('persist');
  const before = await stored(page);
  expect(before.events).toHaveLength(2);

  await page.reload();
  await expect(page.getByRole('heading', { name: 'Other Tongue' })).toBeVisible();
  expect(await page.evaluate(() => navigator.onLine)).toBe(false);

  const progress = await page.evaluate(() => window.otEventLog!.ready);
  expect(progress?.['l1']).toMatchObject({ status: 'completed', bestScore: 80, attempts: 1 });
  const after = await stored(page);
  expect(after).toEqual(before);
  expect(after.outbox.map((r) => r.id)).toEqual(after.events.map((r) => r.id));
});
