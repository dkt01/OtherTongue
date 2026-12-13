import { expect, test, type Page } from '@playwright/test';
import { h1, openHome } from './lib/course';
import { waitForServiceWorker } from './lib/service-worker';
import { E2E_USER_DB } from './lib/signed-in';

/** Reads the stored rows with plain IndexedDB, so the app code is not its own witness. */
function stored(page: Page) {
  return page.evaluate(async (name) => {
    const wait = <T>(request: IDBRequest<T>) =>
      new Promise<T>((resolve, reject) => {
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
    const db = await wait(indexedDB.open(name));
    const all = (name: string) =>
      wait(db.transaction(name).objectStore(name).getAll() as IDBRequest<{ id: string }[]>);
    const out = {
      events: await all('events'),
      outbox: await all('outbox'),
      kv: await wait(db.transaction('kv').objectStore('kv').getAllKeys()),
    };
    db.close();
    return out;
  }, E2E_USER_DB);
}

test('events are still there after a reload with no network', async ({ page, context }) => {
  await openHome(page);
  await waitForServiceWorker(page);
  await context.setOffline(true);

  await page.evaluate(async () => {
    const log = window.otEventLog!;
    await log.appendEvent({ type: 'lesson.started', payload: { lessonId: 'te-lesson-1' } });
    await log.appendEvent({ type: 'lesson.completed', payload: { lessonId: 'te-lesson-1' } });
  });
  await expect.poll(async () => (await stored(page)).kv).toContain('persist');
  const before = await stored(page);
  expect(before.events).toHaveLength(2);

  await page.reload();
  await expect(h1(page)).toHaveText('Lessons');
  expect(await page.evaluate(() => navigator.onLine)).toBe(false);

  const progress = await page.evaluate(() => window.otEventLog!.ready);
  expect(progress?.lessons['te-lesson-1']).toMatchObject({ status: 'completed', completions: 1 });
  const after = await stored(page);
  expect(after).toEqual(before);
  expect(after.outbox.map((r) => r.id)).toEqual(after.events.map((r) => r.id));
});
