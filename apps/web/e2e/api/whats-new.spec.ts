// "What's new" on 2 devices, against the real API (docs/specs/whats-new.md section 3). This file
// makes no sign-in request.
//
// The build that the web server serves has no release text. So each context takes the page and its assets from
// a second build with sample texts (../lib/releases.ts).
import { existsSync } from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, normalize } from 'node:path';
import { expect, type BrowserContext, type Page } from '@playwright/test';
import { serveCourse } from '../lib/course';
import { makeUser, signInDevice, test, waitForEmptyOutbox } from '../lib/real-api';
import { RELEASE_TEXTS } from '../lib/release-texts';
import { buildSecondRelease, pastLatePress } from '../lib/releases';
import { BUILD_TIMEOUT_MS } from '../lib/timeouts';

let folder: string;

test.beforeAll(async () => {
  test.setTimeout(BUILD_TIMEOUT_MS);
  folder = await mkdtemp(join(tmpdir(), 'ot-whats-new-api-'));
  await buildSecondRelease(folder, RELEASE_TEXTS);
});
test.afterAll(async () => {
  await rm(folder, { recursive: true, force: true });
});

// A request of a service worker does not go through `context.route`.
test.use({ serviceWorkers: 'block' });

/** From the next load, this context runs the build with the texts. */
async function update(context: BrowserContext) {
  await context.route('**/*', (route) => {
    const path = new URL(route.request().url()).pathname;
    if (route.request().resourceType() === 'document') {
      return route.fulfill({ path: join(folder, 'index.html') });
    }
    const file = join(folder, normalize(path));
    return path.startsWith('/assets/') && existsSync(file)
      ? route.fulfill({ path: file })
      : route.fallback();
  });
}

/** The log of the device has a `release.seen` event. */
const releaseSeen = (page: Page) =>
  page.evaluate(async () =>
    (await window.otEventLog!.events()).some((event) => event.type === 'release.seen'),
  );

/** A sync of this device ran to its end. */
const synced = (page: Page) =>
  page.evaluate(
    async () => !!(await (await window.otEventLog!.database()).kv.get('lastSuccessAt')),
  );

const popup = (page: Page) => page.getByRole('dialog', { name: "What's new" });
const learn = (page: Page) => page.getByRole('heading', { level: 1, name: 'Learn' });

test('a user closes it on one device, and a second online device does not show it', async ({
  browser,
}) => {
  const user = await makeUser();
  const open = async () => {
    const context = await browser.newContext({ serviceWorkers: 'block', reducedMotion: 'reduce' });
    await signInDevice(context, user);
    const page = await context.newPage();
    await serveCourse(page);
    return { context, page };
  };

  const first = await open();
  // An old account: the tour is done before the app has a release text.
  await first.page.goto('/');
  // This device did not make the account, so home shows the tour only if the first sync ended
  // before home read its data. Wait for that sync, then load home again.
  const skip = first.page.getByRole('button', { name: 'Skip to lessons' });
  await expect(learn(first.page).or(skip)).toBeVisible({ timeout: 30_000 });
  await expect.poll(() => synced(first.page), { timeout: 20_000 }).toBe(true);
  await first.page.reload();
  await skip.click();
  await expect(learn(first.page)).toBeVisible();
  await waitForEmptyOutbox(first.page);

  await update(first.context);
  await first.page.reload();
  await expect(popup(first.page)).toBeVisible({ timeout: 30_000 });
  await pastLatePress(first.page);
  await popup(first.page).getByRole('button', { name: 'Close' }).last().click();
  await expect(popup(first.page)).toHaveCount(0);
  // The app writes the event after the popup closes. Before that, the outbox is empty too.
  await expect.poll(() => releaseSeen(first.page)).toBe(true);
  await waitForEmptyOutbox(first.page);

  const second = await open();
  await update(second.context);
  await second.page.goto('/');
  await expect(learn(second.page)).toBeVisible({ timeout: 30_000 });
  // The pull brought the event of the first device.
  await expect.poll(() => releaseSeen(second.page)).toBe(true);
  // A fixed wait is deliberate: no event shows that a popup will not open.
  await second.page.waitForTimeout(4500);
  await expect(second.page.getByRole('dialog')).toHaveCount(0);
  await first.context.close();
  await second.context.close();
});
