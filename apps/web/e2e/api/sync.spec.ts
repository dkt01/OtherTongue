// The sync against the real API (bead OtherTongue-uei.47). This file makes 1 sign-in request (see
// the limits in ../lib/real-api.ts).
import { expect, type BrowserContext, type Page } from '@playwright/test';
import { addEvents, h1, serveCourse } from '../lib/course';
import { apiFetch, makeUser, PASSWORD, signInDevice, test } from '../lib/real-api';
import { waitForServiceWorker } from '../lib/service-worker';

interface Row {
  id: string;
  type?: string;
  serverSeq?: number;
  payload?: Record<string, unknown>;
}

/**
 * True for the 2 events that the app writes by itself. Skipping the first-run tour writes
 * `onboarding.done`. The note "New: days practiced" on Learn writes `setting.changed` with
 * `dayNoteSeen` when it shows, after the first practice day (docs/specs/practice-days.md,
 * section 6). These tests count the other events, also each other `setting.changed` event.
 */
const byApp = (event: Row) =>
  event.type === 'onboarding.done' ||
  (event.type === 'setting.changed' && event.payload?.dayNoteSeen === true);

/** The events and the outbox of one user, read with plain IndexedDB, without those of `byApp`. */
async function stored(page: Page, userId: string) {
  const found = await page.evaluate(async (name) => {
    if (!(await indexedDB.databases()).some((db) => db.name === name)) return null;
    const wait = <T>(request: IDBRequest<T>) =>
      new Promise<T>((resolve, reject) => {
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
    const db = await wait(indexedDB.open(name));
    // One transaction for the 2 reads. The app can write an event of `byApp` at this time. With 2
    // transactions, its outbox row can be in the result while its event is not.
    const both = db.transaction(['events', 'outbox']);
    const all = (table: string) => wait(both.objectStore(table).getAll() as IDBRequest<Row[]>);
    const [events, outbox] = await Promise.all([all('events'), all('outbox')]);
    db.close();
    return { events, outbox };
  }, `ot-user-${userId}`);
  if (!found) return null;
  // An outbox row has the ID of its event.
  const left = new Set(found.events.filter(byApp).map((event) => event.id));
  return {
    events: found.events.filter((event) => !left.has(event.id)),
    outbox: found.outbox.filter((row) => !left.has(row.id)),
  };
}

/** The events that the server has for the user of the session, without those of `byApp`. */
async function onServer(page: Page) {
  const answer = await apiFetch(page, '/api/v1/sync/events?after=0');
  const events = (answer.body as { events: (Row & { userId: string })[] }).events;
  return events.filter((event) => !byApp(event));
}

/** The sequence numbers, from 1: the tour event of the account can come before them. */
const sequence = (events: Row[] | undefined) => {
  const numbers = (events ?? []).map((e) => e.serverSeq!).sort((a, b) => a - b);
  return numbers.map((n) => n - numbers[0]! + 1);
};

const you = (page: Page) =>
  page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: /^You/ });
const event = (type: string) => ({ type, payload: { lessonId: 'te-lesson-1' } });
const synced = (page: Page) =>
  expect(you(page)).toHaveAccessibleName('You, Synced', {
    timeout: 20_000,
  });

/** Opens the app signed in, with a session of the test setup and no sign-in request. */
async function start(
  context: BrowserContext,
  page: Page,
  user: { userId: string; username: string },
) {
  await signInDevice(context, user);
  await serveCourse(page);
  await page.goto('/');
  // A new account that synced gets the first-run tour (bead 6l7.76). These tests are not about it.
  const list = page.getByRole('button', { name: 'Romanization' });
  const skip = page.getByRole('button', { name: 'Skip to lessons' });
  // The heading is "Learn" also while the lessons load, so wait for the list or the tour.
  await expect(list.or(skip)).toBeVisible({ timeout: 20_000 });
  if (await skip.isVisible()) await skip.click();
  await expect(list).toBeVisible();
  await expect(h1(page)).toHaveText('Learn');
  await synced(page);
}

test('events made offline reach the server and come back with serverSeq', async ({
  page,
  context,
  browser,
  baseURL,
}) => {
  const user = await makeUser();
  await start(context, page, user);
  await waitForServiceWorker(page);

  await context.setOffline(true);
  await addEvents(page, [event('lesson.started'), event('lesson.completed')]);
  await expect(you(page)).toHaveAccessibleName('You, Offline');
  const offline = await stored(page, user.userId);
  expect(offline?.outbox).toHaveLength(2);
  expect(offline?.events.map((e) => e.serverSeq)).toEqual([undefined, undefined]);

  await context.setOffline(false);
  await synced(page);
  const after = await stored(page, user.userId);
  expect(after?.outbox).toEqual([]);
  expect(sequence(after?.events)).toEqual([1, 2]);
  expect((await onServer(page)).map((e) => e.id).sort()).toEqual(
    offline?.events.map((e) => e.id).sort(),
  );

  // Another device of the same user gets them.
  const device = await browser.newContext({ baseURL });
  const second = await device.newPage();
  await signInDevice(device, user);
  await serveCourse(second);
  await second.goto('/');
  await synced(second);
  // The home page reads the pulled progress: lesson 1 is done, so the card has lesson 2.
  await expect(h1(second)).toHaveText('Learn');
  await expect(second.getByRole('heading', { level: 2, name: 'First letters' })).toBeVisible();
  expect(sequence((await stored(second, user.userId))!.events)).toEqual([1, 2]);
  await device.close();
});

// ADR-0002 test 3.
test('a second user on the device never sees the events of the first one, whose outbox stays', async ({
  page,
  context,
}) => {
  const asha = await makeUser();
  const ravi = await makeUser();
  await start(context, page, asha);

  // The session of the first user ends with a change that did not go out.
  await context.setOffline(true);
  await page.evaluate(() =>
    window.otEventLog!.appendEvent({
      type: 'lesson.started',
      payload: { lessonId: 'te-lesson-1' },
    }),
  );
  const unsent = (await stored(page, asha.userId))!.outbox;
  expect(unsent).toHaveLength(1);
  await context.clearCookies();
  await context.setOffline(false);
  await expect(you(page)).toHaveAccessibleName('You, Sign in', { timeout: 20_000 });
  expect((await stored(page, asha.userId))!.outbox.map((r) => r.id)).toEqual(
    unsent.map((r) => r.id),
  );

  await you(page).click();
  await page.getByRole('link', { name: 'Settings', exact: true }).click();
  await page.getByRole('region', { name: 'Sync' }).getByRole('link', { name: 'Sign in' }).click();
  await page.getByLabel('Username').fill(ravi.username);
  await page.getByLabel('Password', { exact: true }).fill(PASSWORD);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await synced(page);

  expect((await stored(page, ravi.userId))!.events).toEqual([]);
  expect(await onServer(page)).toEqual([]);
  const left = (await stored(page, asha.userId))!;
  expect(left.outbox.map((r) => r.id)).toEqual(unsent.map((r) => r.id));
  expect(left.events.map((r) => r.id)).toEqual(unsent.map((r) => r.id));
});
