// Redo a lesson (bead 6l7.70, design/OtherTongue-6l7.32 option B, screens 6 to 8): "Practice again"
// and "Start again from scratch", also with no network.
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import {
  addEvents,
  completed,
  DESKTOP,
  finishCourseLesson,
  link,
  openHome,
  PHONE,
  row,
} from './lib/course';
import { atRest } from './lib/motion';
import { waitForServiceWorker } from './lib/service-worker';

const reset = (page: Page) => page.getByRole('button', { name: 'Start again from scratch' });
const dialog = (page: Page) => page.getByRole('dialog');
const paneHeading = (page: Page, name: string) =>
  page.getByRole('heading', { level: 2, name, exact: true });
const NOTE =
  '"Mother" now shows as not done. Your review schedule and your next lesson did not change.';
/** The state line of the page of the lesson after the reset. A tile says only "Not started". */
const STATE_AFTER = /^Not started · last activity /;

test('a done tile opens the redo actions, and each other tile opens no such action', async ({
  page,
}) => {
  await openHome(page);
  await addEvents(page, completed('te-lesson-1'));
  await expect(row(page, 'Mother')).toContainText('Done');
  await row(page, 'Mother').click();
  await expect(link(page, 'Practice again')).toBeVisible();
  await expect(reset(page)).toBeVisible();

  await row(page, 'Older sister').click();
  await expect(link(page, 'Open lesson')).toBeVisible();
  await expect(link(page, 'Practice again')).toHaveCount(0);
  await expect(reset(page)).toHaveCount(0);
});

test('Cancel and Escape write nothing and return the focus', async ({ page }) => {
  await page.setViewportSize(DESKTOP);
  await openHome(page);
  await addEvents(page, completed('te-lesson-1'));
  await row(page, 'Mother').click();
  await reset(page).click();
  await expect(dialog(page)).toBeVisible();
  await expect(dialog(page).getByRole('button', { name: 'Cancel' })).toBeFocused();
  await expect(dialog(page)).toContainText('will show as not done');
  await page.keyboard.press('Escape');
  await expect(dialog(page)).toBeHidden();
  await expect(reset(page)).toBeFocused();
  await reset(page).click();
  await dialog(page).getByRole('button', { name: 'Cancel' }).click();
  await expect(reset(page)).toBeFocused();
  await expect(page.getByText(/^Done · 1 time/)).toBeVisible();
  const events = await page.evaluate(async () => window.otEventLog!.events());
  expect(events.filter((e) => e.type === 'lesson.reset')).toEqual([]);
});

for (const [layout, viewport] of [
  ['phone', PHONE],
  ['desktop', DESKTOP],
] as const) {
  test(`on a ${layout}, a keyboard learner resets a lesson, with no network`, async ({
    page,
    context,
  }) => {
    await page.setViewportSize(viewport);
    await openHome(page);
    await waitForServiceWorker(page);
    await page.unroute('**/packs/te-core/**');
    await context.setOffline(true);
    await page.reload();
    await link(page, 'Open lesson 1').click();
    await finishCourseLesson(page);
    await row(page, 'Mother').click();
    await expect(page.getByText(/^Done · 1 time/)).toBeVisible();

    await reset(page).focus();
    await page.keyboard.press('Enter');
    await expect(dialog(page).getByRole('button', { name: 'Cancel' })).toBeFocused();
    const results = await new AxeBuilder({ page: await atRest(page) })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
      .analyze();
    expect(results.violations).toEqual([]);
    await page.keyboard.press('Tab');
    await expect(
      dialog(page).getByRole('button', { name: 'Start again from scratch' }),
    ).toBeFocused();
    // The result region is in the page before the reset, empty.
    const note = page.locator('p.reset-note');
    await expect(note).toBeAttached();
    await expect(note).toHaveText('');
    await page.keyboard.press('Enter');

    await expect(dialog(page)).toBeHidden();
    await expect(page.getByRole('status').filter({ hasText: NOTE })).toBeVisible();
    await expect(page.getByText(STATE_AFTER)).toBeVisible();
    await expect(link(page, 'Open lesson')).toBeVisible();
    await expect(link(page, 'Practice again')).toHaveCount(0);
    await expect(
      page.getByRole('heading', { level: layout === 'phone' ? 1 : 2, name: 'Mother' }),
    ).toBeFocused();

    // The log keeps every event, and the state survives a reload with no network.
    const events = await page.evaluate(async () => window.otEventLog!.events());
    expect(events.filter((e) => e.type === 'lesson.completed')).toHaveLength(1);
    expect(events.filter((e) => e.type === 'lesson.reset')).toHaveLength(1);
    await page.reload();
    await expect(page.getByText(STATE_AFTER)).toBeVisible();
    await expect(link(page, 'Practice again')).toHaveCount(0);
    await expect(link(page, 'Open lesson')).toBeVisible();
  });
}

test('"Practice again" runs the lesson and keeps it done, with no network', async ({
  page,
  context,
}) => {
  await openHome(page);
  await waitForServiceWorker(page);
  await page.unroute('**/packs/te-core/**');
  await context.setOffline(true);
  await page.reload();
  await link(page, 'Open lesson 1').click();
  await finishCourseLesson(page);
  await row(page, 'Mother').click();
  await link(page, 'Practice again').click();
  await expect(page).toHaveURL('/lesson/te-lesson-1');
  await finishCourseLesson(page);
  await row(page, 'Mother').click();
  await expect(page.getByText(/^Done · 2 times/)).toBeVisible();
  await expect(paneHeading(page, 'Mother')).toBeVisible();
});

test('a completion after a reset makes the lesson done again', async ({ page }) => {
  await openHome(page);
  await addEvents(page, [
    ...completed('te-lesson-1'),
    { type: 'lesson.reset', payload: { lessonId: 'te-lesson-1' } },
  ]);
  await expect(row(page, 'Mother')).toContainText('Not started');
  await addEvents(page, completed('te-lesson-1'));
  await expect(row(page, 'Mother')).toContainText('Done');
});

test('a failed save shows an alert, keeps the dialog open and writes nothing', async ({ page }) => {
  await page.setViewportSize(DESKTOP);
  await openHome(page);
  await addEvents(page, completed('te-lesson-1'));
  await row(page, 'Mother').click();
  await reset(page).click();
  await page.evaluate(() => {
    window.otEventLog!.appendEvent = () => Promise.reject(new Error('full'));
  });
  const confirm = dialog(page).getByRole('button', { name: 'Start again from scratch' });
  await confirm.click();
  await expect(dialog(page).getByRole('alert')).toContainText('Could not save this');
  await expect(dialog(page)).toBeVisible();
  await expect(page.getByRole('status').filter({ hasText: NOTE })).toHaveCount(0);
  await expect(confirm).toBeEnabled();
  await confirm.focus();
  await expect(confirm).toBeFocused();
  await dialog(page).getByRole('button', { name: 'Cancel' }).click();
  await expect(dialog(page)).toBeHidden();
  await expect(reset(page)).toBeFocused();
  const events = await page.evaluate(async () => window.otEventLog!.events());
  expect(events.filter((e) => e.type === 'lesson.reset')).toEqual([]);
});
