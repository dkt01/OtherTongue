// The sync state on the pages (design/OtherTongue-uei.42, screen 12), with a pretend API. The sync
// against the real API is in api/sync.spec.ts.
import { expect, test, type Locator, type Page } from '@playwright/test';
import { answer, expectNoViolations, SESSION } from './lib/account';
import { addEvents, h1, openHome, place, settleHome } from './lib/course';
import { E2E_USER_DB } from './lib/signed-in';
import { serveSync, type Sent } from './lib/sync';

// So that `page.route` sees the requests to the API.
test.use({ serviceWorkers: 'block' });

const started = [{ type: 'lesson.started', payload: { lessonId: 'te-lesson-1' } }];
const you = (page: Page) =>
  page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: /^You/ });
const panel = (page: Page) => page.getByRole('region', { name: 'Sync' });
/** The icon of the sync state in the second line of the place "You". */
const stateIcon = (page: Page) => you(page).locator('small svg');
const colorOf = (part: Locator) => part.evaluate((element) => getComputedStyle(element).color);
const fillOf = (part: Locator) =>
  part.evaluate((element) => getComputedStyle(element).backgroundColor);

/**
 * The second line of "You" has one icon before the words `short`. The icon is a decoration of
 * 15 px (`--c-icon-size-text` beside the words of 12 px), in the color of the words.
 */
async function expectStateIcon(page: Page, short: string) {
  const line = you(page).locator('small');
  await expect(line).toHaveText(short);
  await expect(stateIcon(page)).toHaveCount(1);
  await expect(stateIcon(page)).toBeVisible();
  await expect(stateIcon(page)).toHaveAttribute('aria-hidden', 'true');
  await expect(stateIcon(page)).toHaveCSS('width', '15px');
  await expect(stateIcon(page)).toHaveCSS('height', '15px');
  await expect(stateIcon(page)).toHaveCSS('stroke', await colorOf(line));
  // The icon is at the left of the words, with a gap.
  const icon = (await stateIcon(page).boundingBox())!;
  const words = await line.evaluate((element) => {
    const text = [...element.childNodes].find((node) => node.nodeType === 3 && node.nodeValue);
    const range = document.createRange();
    range.selectNodeContents(text!);
    return range.getBoundingClientRect().left;
  });
  expect(words - (icon.x + icon.width)).toBeGreaterThan(1);
  // The icon is higher than the line of the words, and the line keeps its height (path.css).
  // Thus the bar keeps its height when the state changes.
  expect((await line.boundingBox())!.height).toBeLessThan(icon.height);
}

/**
 * Lesson 1, done on another device. `serverSeq` is after the `onboarding.done` that `openHome`
 * pushed.
 */
const doneOnOtherDevice = (serverSeq: number) =>
  ({
    id: '01890a5d-ac96-774b-bcce-b302099a8057',
    userId: SESSION.user_id,
    deviceId: '00000000-0000-4000-8000-0000000000dd',
    type: 'lesson.completed',
    v: 1,
    occurredAt: '2026-12-13T10:00:00.000Z',
    payload: { lessonId: 'te-lesson-1' },
    serverSeq,
  }) as Sent & { serverSeq: number };

async function openSettings(page: Page) {
  await you(page).click();
  await page.getByRole('link', { name: 'Settings', exact: true }).click();
  await expect(h1(page)).toHaveText('Settings');
}

test.beforeEach(async ({ page }) => {
  await answer(page, 'session', 200, SESSION);
});

test('says the state in the place "You", on its page and in Settings, also offline', async ({
  page,
  context,
}) => {
  const stored = await serveSync(page);
  await openHome(page);
  await expect(you(page)).toHaveAccessibleName('You, Synced');
  // Only a state that needs the learner has an icon before its words.
  await expect(stateIcon(page)).toHaveCount(0);
  await you(page).click();
  await expect(h1(page)).toHaveText('You');
  await expect(panel(page)).toContainText(/All synced at \d{1,2}:\d{2}/);
  await page.getByRole('link', { name: 'Settings', exact: true }).click();
  await expect(h1(page)).toHaveText('Settings');
  await expect(panel(page)).toContainText(/All synced at \d{1,2}:\d{2}/);
  await expectNoViolations(page);

  await context.setOffline(true);
  await expect(you(page)).toHaveAccessibleName('You, Offline');
  await expect(stateIcon(page)).toHaveCount(0);
  await expect(panel(page)).toContainText('Offline. Saved on this device');
  await page.evaluate(() =>
    window.otEventLog!.appendEvent({
      type: 'lesson.started',
      payload: { lessonId: 'te-lesson-1' },
    }),
  );
  await expect(panel(page)).toContainText('Offline. 1 change waiting');

  await context.setOffline(false);
  await expect(you(page)).toHaveAccessibleName('You, Synced');
  // `openHome` also skips the first-run tour, which writes `onboarding.done`.
  expect(stored.filter((event) => event.type === 'lesson.started')).toHaveLength(1);
});

test('after a 401, keeps the changes and asks for a sign-in', async ({ page }) => {
  await answer(page, 'session', 401, { error: 'unauthenticated' });
  await page.route('**/api/v1/sync/events*', (route) =>
    route.fulfill({ status: 401, json: { error: 'unauthenticated' } }),
  );
  await openHome(page);
  await addEvents(page, started);
  await expect(you(page)).toHaveAccessibleName('You, Sign in');
  await expect(page.getByRole('status').filter({ hasText: 'Sign in again' })).toHaveCount(1);
  // The place "You" marks the state with the alert icon of the sync panel before the words
  // (design standard, "Place bar and rail", rule 2). The icon is `--c-icon-size-text`: 15 px
  // beside the words of 12 px. The place has the text color of each other place.
  await expectStateIcon(page, 'Sign in');
  await expect(you(page)).toHaveCSS('color', await colorOf(place(page, 'Dictionary')));
  await expectNoViolations(page);
  // So its page also has the way to sign in. As the current place, it keeps the fill and the
  // text color of the current place, and the icon.
  const current = {
    fill: await fillOf(place(page, 'Learn')),
    color: await colorOf(place(page, 'Learn')),
  };
  await you(page).click();
  await expect(h1(page)).toHaveText('You');
  await expect(you(page)).toHaveAttribute('aria-current', 'page');
  await expect(you(page)).toHaveCSS('background-color', current.fill);
  await expect(you(page)).toHaveCSS('color', current.color);
  await expect(you(page)).toHaveCSS('box-shadow', 'none');
  await expectStateIcon(page, 'Sign in');
  await expect(panel(page)).toContainText('Your session ended. 1 change is saved on this device.');
  await expect(panel(page).getByRole('link', { name: 'Sign in' })).toBeVisible();
  await expectNoViolations(page);
  await page.getByRole('link', { name: 'Settings', exact: true }).click();
  await expect(h1(page)).toHaveText('Settings');
  await expect(panel(page)).toContainText('Your session ended. 1 change is saved on this device.');
  await expectNoViolations(page);
  await panel(page).getByRole('link', { name: 'Sign in' }).click();
  await expect(h1(page)).toHaveText('Sign in');
});

test('says which changes could not sync, until "Got it"', async ({ page }) => {
  await serveSync(page, 'invalid_payload');
  await openHome(page);
  await addEvents(page, started);
  // The rejected change leaves no progress, so the reload can bring the tour.
  await settleHome(page);
  await expect(you(page)).toHaveAccessibleName('You, Synced, 1 new notice');
  await openSettings(page);
  await expect(panel(page)).toContainText('1 change could not sync');
  await expect(panel(page).getByRole('button', { name: 'Got it' })).toHaveAccessibleDescription(
    /1 change could not sync/,
  );
  await expectNoViolations(page);

  await panel(page).getByRole('button', { name: 'Got it' }).click();
  const line = panel(page).getByText(
    '1 change could not sync. It does not count in your progress.',
  );
  await expect(line).toBeFocused();
  await expect(you(page)).toHaveAccessibleName('You, Synced');
  await page.reload();
  await expect(line).toBeVisible();
  await expect(panel(page).getByRole('button', { name: 'Got it' })).toHaveCount(0);
});

test('the page "You" has the notice that its place marks, until "Got it"', async ({ page }) => {
  await serveSync(page, 'invalid_payload');
  await openHome(page);
  await addEvents(page, started);
  // The rejected change leaves no progress, so the reload can bring the tour.
  await settleHome(page);
  await expect(you(page)).toHaveAccessibleName('You, Synced, 1 new notice');
  await you(page).click();
  await expect(h1(page)).toHaveText('You');
  await expect(panel(page)).toContainText('1 change could not sync');
  await expectNoViolations(page);

  await panel(page).getByRole('button', { name: 'Got it' }).click();
  const line = panel(page).getByText(
    '1 change could not sync. It does not count in your progress.',
  );
  await expect(line).toBeFocused();
  await expect(you(page)).toHaveAccessibleName('You, Synced');
  await expect(panel(page).getByRole('button', { name: 'Got it' })).toHaveCount(0);
  // The page has the session, so it does not ask for a sign-in.
  await expect(panel(page).getByRole('link', { name: 'Sign in' })).toHaveCount(0);
});

test('after a 410, deletes the database of the user and signs out', async ({ page }) => {
  await answer(page, 'logout', 401, { error: 'unauthenticated' });
  await openHome(page);
  await page.route('**/api/v1/sync/events*', (route) =>
    route.fulfill({ status: 410, json: { error: 'account_deleted' } }),
  );
  await page.reload();
  await expect(h1(page)).toHaveText('Sign in');
  await expect
    .poll(() => page.evaluate(async () => (await indexedDB.databases()).map((db) => db.name)))
    .not.toContain(E2E_USER_DB);
});

test('the place "You" and the sync panel fit 320 px with 200% text', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await serveSync(page, 'invalid_payload');
  await openHome(page);
  await addEvents(page, started);
  // The rejected change leaves no progress, so the reload can bring the tour.
  await settleHome(page);
  await openSettings(page);
  await expect(panel(page)).toContainText('could not sync');
  await page.addStyleTag({ content: ':root { font-size: 200%; }' });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
});

test('asks for a sign-in in Settings also when the sync code does not load', async ({ page }) => {
  await page.route('**/assets/start.svelte-*.js', (route) => route.abort());
  await answer(page, 'session', 401, { error: 'unauthenticated' });
  await openHome(page);
  await openSettings(page);
  await expect(panel(page)).toContainText('Sign in again to sync');
  await expect(panel(page).getByRole('link', { name: 'Sign in' })).toBeVisible();
});

test('says that it cannot check the sync state when the sync code does not load', async ({
  page,
}) => {
  await page.route('**/assets/start.svelte-*.js', (route) => route.abort());
  await openHome(page);
  await openSettings(page);
  await expect(panel(page)).toContainText('We could not check the sync state.');
  await expectNoViolations(page);
});

test('keeps the focus on the page when a sync changes the focused control', async ({
  page,
  context,
}) => {
  const stored = await serveSync(page);
  await openHome(page);
  // A learner with no progress: the next-lesson card opens lesson 1.
  const nextLesson = page.getByRole('link', { name: 'Open lesson 1' });
  await expect(you(page)).toHaveAccessibleName('You, Synced');
  const card = (title: string) => page.getByRole('heading', { level: 2, name: title });
  await expect(card('Mother')).toBeVisible();
  await nextLesson.focus();
  // Progress of another device: the first lesson is done, so the card shows the next lesson.
  stored.push(doneOnOtherDevice(stored.length + 1));
  await context.setOffline(true);
  await context.setOffline(false);
  // The pulled event moved the card to lesson 2. The learner now has progress, so the button of
  // the card has its usual label. It is the same control, and it keeps the focus.
  await expect(card('First letters')).toBeVisible();
  await expect(nextLesson).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Open next lesson' })).toBeFocused();
  await expect(page.locator('body')).not.toBeFocused();
});

test('the page "You" shows the progress of another device after a sync', async ({
  page,
  context,
}) => {
  const stored = await serveSync(page);
  await openHome(page);
  await expect(you(page)).toHaveAccessibleName('You, Synced');
  await you(page).click();
  const main = page.getByRole('main');
  await expect(main).toContainText('0 lessons done of 4 in the app now');
  const settings = page.getByRole('link', { name: 'Settings', exact: true });
  await settings.focus();
  stored.push(doneOnOtherDevice(stored.length + 1));
  await context.setOffline(true);
  await context.setOffline(false);
  // The page reads the pulled event with no reload and no loading state.
  await expect(main).toContainText('1 lesson done of 4 in the app now');
  await expect(settings).toBeFocused();
});

// Progress spec section 10: the database of Alpha 0 goes away for a signed-in device.
test('deletes the Alpha 0 progress at the app start', async ({ page }) => {
  await openHome(page);
  await page.evaluate(
    () =>
      new Promise<void>((resolve, reject) => {
        const open = indexedDB.open('ot-user-local');
        open.onsuccess = () => {
          open.result.close();
          resolve();
        };
        open.onerror = () => reject(open.error);
      }),
  );
  await page.reload();
  await expect
    .poll(() => page.evaluate(async () => (await indexedDB.databases()).map((db) => db.name)))
    .not.toContain('ot-user-local');
});
