/**
 * Helpers for the home screen tests. The pack goes through the real installer. It is the test
 * course of src/test/course-fixtures.ts, not course content.
 */
import { createHash } from 'node:crypto';
import { expect, type Page } from '@playwright/test';
import { PACK_ID } from '../../src/lib/packs/id';
import { courseRows } from '../../src/test/course-fixtures';
import { press } from './lesson';

export type Row = Record<string, unknown> & { id: string };

/** The fixture rows with changes: `change` gets a copy of each row. */
export function rows(change: (row: Row) => void = () => {}): Row[] {
  return structuredClone(courseRows as Row[]).map((row) => {
    change(row);
    return row;
  });
}

/** The lists that `pack.json` keeps next to `items`, by the row type that the installer adds. */
const LISTS = { track: 'tracks', unit: 'units', lesson: 'lessons', note: 'notes' } as const;

/** Clip files by path. A clip is synthetic unless it is given as `{ body, synthetic: false }`. */
export type Clips = Record<string, Buffer | { body: Buffer; synthetic: false }>;

/**
 * Serves one pack version to the installer, in the shape of a built `pack.json`: lexemes and
 * examples in `items`, and the course records in their own lists, with no `type`.
 */
export async function serveCourse(page: Page, records: Row[] = rows(), files: Clips = {}) {
  const items = records.filter((r) => !Object.hasOwn(LISTS, r.type as string));
  const lists = Object.entries(LISTS).map(([type, list]) => [
    list,
    records.filter((r) => r.type === type).map((record) => ({ ...record, type: undefined })),
  ]);
  const identity = { packId: PACK_ID, version: 1, schemaVersion: 1 };
  const pack = JSON.stringify({ ...identity, items, ...Object.fromEntries(lists) });
  const manifest = JSON.stringify({
    ...identity,
    minAppVersion: '0.1.0',
    byteLength: Buffer.byteLength(pack),
    sha256: createHash('sha256').update(pack).digest('hex'),
    itemCount: items.length,
    files: Object.entries(files).map(([path, file]) => {
      const { body, synthetic } = 'body' in file ? file : { body: file, synthetic: true };
      return {
        path,
        byteLength: body.length,
        sha256: createHash('sha256').update(body).digest('hex'),
        ...(synthetic ? {} : { synthetic }),
      };
    }),
  });
  await page.route(`**/packs/${PACK_ID}/**`, (route) => {
    const url = route.request().url();
    const path = Object.keys(files).find((name) => url.endsWith(`/1/${name}`));
    if (path) {
      const file = files[path]!;
      return route.fulfill({ body: 'body' in file ? file.body : file, contentType: 'audio/wav' });
    }
    return route.fulfill({ status: 200, body: url.endsWith('manifest.json') ? manifest : pack });
  });
}

export const PHONE = { width: 360, height: 740 };
export const DESKTOP = { width: 1280, height: 800 };

export const h1 = (page: Page) => page.getByRole('heading', { level: 1 });
export const row = (page: Page, title: string) =>
  page.getByRole('link', { name: new RegExp(`\\d\\. ${title} `) });
export const tab = (page: Page, name: 'Lessons' | 'Script' | 'Progress') =>
  page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name });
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

/** Answers the notice of "Quiz letters as names", which shows once on a device. */
export async function keepLetters(page: Page) {
  const keep = page.getByRole('button', { name: 'Keep letters' });
  await expect(keep.or(page.getByRole('button', { name: 'Continue' }))).toBeVisible();
  if (await keep.isVisible()) await press(page, 'Keep letters');
}

/** One lesson of the test course, from its start screen back to the home screen. */
export async function finishCourseLesson(page: Page) {
  await press(page, 'Start lesson');
  await keepLetters(page);
  await press(page, 'Continue');
  await expect(h1(page)).toHaveText('Lesson complete');
  await press(page, 'Back to the path');
}
