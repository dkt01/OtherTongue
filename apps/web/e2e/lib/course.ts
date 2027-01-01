/**
 * Helpers for the home screen tests. The pack goes through the real installer. It is the test
 * course of src/test/course-fixtures.ts, not course content.
 */
import { expect, type Page } from '@playwright/test';
import { PACK_ID } from '../../src/lib/packs/id';
import { courseRows } from '../../src/test/course-fixtures';
import { press, servePack } from './lesson';
import { buildPack, type Clips } from './pack';

export type { Clips };

export type Row = Record<string, unknown> & { id: string };

/** The fixture rows with changes: `change` gets a copy of each row. */
export function rows(change: (row: Row) => void = () => {}): Row[] {
  return structuredClone(courseRows as Row[]).map((row) => {
    change(row);
    return row;
  });
}

/**
 * Serves one pack version to the installer (pack.ts). In WebKit a route misses the requests of a
 * page that a service worker controls, so `fetch` of the page answers them there (servePack). That
 * answer stays after `page.unroute`. It stops while the page has no network.
 */
export async function serveCourse(page: Page, records: Row[] = rows(), files: Clips = {}) {
  const { manifest, pack } = buildPack(records, 1, files);
  await page.route(`**/packs/${PACK_ID}/**`, (route) => {
    const url = route.request().url();
    const path = Object.keys(files).find((name) => url.endsWith(`/1/${name}`));
    if (path) {
      const file = files[path]!;
      return route.fulfill({ body: 'body' in file ? file.body : file, contentType: 'audio/wav' });
    }
    return route.fulfill({ status: 200, body: url.endsWith('manifest.json') ? manifest : pack });
  });
  if (page.context().browser()?.browserType().name() !== 'webkit') return;
  const served = {
    version: 1,
    manifest,
    pack,
    files: Object.fromEntries(
      Object.entries(files).map(([path, file]) => [
        path,
        ('body' in file ? file.body : file).toString('base64'),
      ]),
    ),
  };
  await page.addInitScript(servePack, served);
  // A page that is open already gets no init script before its next load.
  await page.evaluate(servePack, served);
}

export const PHONE = { width: 360, height: 740 };
export const DESKTOP = { width: 1280, height: 800 };

export const h1 = (page: Page) => page.getByRole('heading', { level: 1 });
export const row = (page: Page, title: string) =>
  page.getByRole('link', { name: new RegExp(`\\d\\. ${title} `) });
/** A place of the bar or the rail. The name of "You" also says the sync state. */
export const place = (page: Page, name: 'Learn' | 'Script' | 'Dictionary' | 'You') =>
  page
    .getByRole('navigation', { name: 'Main' })
    .getByRole('link', { name: new RegExp(`^${name}`) });
export const link = (page: Page, name: string) => page.getByRole('link', { name, exact: true });

/**
 * Waits for the list on the home screen. A test that synced the account gets the first-run tour
 * (bead 6l7.76) when home loads. These tests are not about it, so this skips it.
 */
export async function settleHome(page: Page) {
  const romanization = page.getByRole('button', { name: 'Romanization' });
  const skip = page.getByRole('button', { name: 'Skip to lessons' });
  // Installing the course can take longer on a busy Firefox worker.
  await expect(romanization.or(skip)).toBeVisible({ timeout: 30_000 });
  if (await skip.isVisible()) await skip.click();
  await expect(romanization).toBeVisible({ timeout: 30_000 });
}

/** Opens the home screen with the test course and waits for the list. */
export async function openHome(page: Page, path = '/', items?: Row[], files?: Clips) {
  await serveCourse(page, items, files);
  await page.goto(path);
  await settleHome(page);
}

/** Appends events to the log of the app, then loads the page again. */
export async function addEvents(
  page: Page,
  events: { type: string; payload: Record<string, string>; occurredAt?: string }[],
) {
  await page.evaluate(async (list) => {
    for (const { type, payload, occurredAt } of list) {
      await window.otEventLog!.appendEvent({
        type,
        payload,
        occurredAt: occurredAt ? new Date(occurredAt) : undefined,
      } as Parameters<NonNullable<typeof window.otEventLog>['appendEvent']>[0]);
    }
  }, events);
  await page.reload();
  // The app has no event log until it read who is signed in. A page heading shows only after that.
  await expect(h1(page)).toBeVisible();
}

export const completed = (...ids: string[]) =>
  ids.map((lessonId) => ({ type: 'lesson.completed', payload: { lessonId } }));

/** The main button of a "New words" step: "Next word", or "Continue" on its last word. */
const wordsMain = (page: Page) => page.getByRole('button', { name: /^(Next word|Continue)$/ });

/** Answers the notice of "Quiz letters as names", which shows once on a device. */
export async function keepLetters(page: Page) {
  const keep = page.getByRole('button', { name: 'Keep letters' });
  await expect(keep.or(wordsMain(page))).toBeVisible();
  if (await keep.isVisible()) await press(page, 'Keep letters');
}

/**
 * One lesson of the test course, from its start screen to its end. A lesson is one "New words"
 * step, with one word on each screen.
 */
export async function toLessonEnd(page: Page) {
  await press(page, 'Start lesson');
  await keepLetters(page);
  await expect(wordsMain(page)).toBeVisible();
  // One dot for each word. A step with one word has no dots.
  const words = await page.locator('.wpager .dots i').count();
  for (let word = 1; word < words; word += 1) await press(page, 'Next word');
  await press(page, 'Continue');
  await expect(h1(page)).toHaveText('Lesson complete');
}

/**
 * One lesson of the test course, from its start screen back to the home screen. `atEnd` runs on
 * the lesson end, before "Back to the path".
 */
export async function finishCourseLesson(page: Page, atEnd?: () => Promise<unknown>) {
  await toLessonEnd(page);
  await atEnd?.();
  await press(page, 'Back to the path');
}
