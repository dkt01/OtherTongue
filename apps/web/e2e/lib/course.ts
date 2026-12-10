/**
 * Helpers for the home screen tests. The pack goes through the real installer. It is the test
 * course of src/test/course-fixtures.ts, not course content.
 */
import { createHash } from 'node:crypto';
import { expect, type Page } from '@playwright/test';
import type { LoadedLesson } from '../../src/lib/player/types';
import { courseRows } from '../../src/test/course-fixtures';

export type Row = Record<string, unknown> & { id: string };

/** The fixture rows with changes: `change` gets a copy of each row. */
export function rows(change: (row: Row) => void = () => {}): Row[] {
  return structuredClone(courseRows as Row[]).map((row) => {
    change(row);
    return row;
  });
}

/** Serves one pack version to the installer. */
export async function serveCourse(page: Page, items: Row[] = rows()) {
  const pack = JSON.stringify({ packId: 'te-core', version: 1, schemaVersion: 1, items });
  const manifest = JSON.stringify({
    packId: 'te-core',
    version: 1,
    schemaVersion: 1,
    minAppVersion: '0.1.0',
    byteLength: Buffer.byteLength(pack),
    sha256: createHash('sha256').update(pack).digest('hex'),
    itemCount: items.length,
    files: [],
  });
  await page.route('**/packs/te-core/**', (route) =>
    route.fulfill({
      status: 200,
      body: route.request().url().endsWith('manifest.json') ? manifest : pack,
    }),
  );
  await givePlayerLessons(page, items);
}

/**
 * The player does not read the pack yet (bead OtherTongue-4yh), so the test gives it the lessons.
 * Once it does, this has no effect.
 */
async function givePlayerLessons(page: Page, items: Row[]) {
  const records = items.filter((r) => r.type === 'lexeme');
  const lessons = Object.fromEntries(
    items
      .filter((r) => r.type === 'lesson')
      .map((lesson) => [
        lesson.id,
        { lesson: { ...lesson, language: 'te' }, records } as unknown as LoadedLesson,
      ]),
  );
  await page.addInitScript((data) => (window.otLessons = data), lessons);
}

export const PHONE = { width: 360, height: 740 };
export const DESKTOP = { width: 1280, height: 800 };

export const h1 = (page: Page) => page.getByRole('heading', { level: 1 });
export const row = (page: Page, title: string) =>
  page.getByRole('link', { name: new RegExp(`\\d\\. ${title} `) });
export const tab = (page: Page, name: 'Lessons' | 'Script') =>
  page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name });
export const link = (page: Page, name: string) => page.getByRole('link', { name, exact: true });

/** Opens the home screen with the test course and waits for the list. */
export async function openHome(page: Page, path = '/', items?: Row[]) {
  await serveCourse(page, items);
  await page.goto(path);
  await expect(page.getByRole('button', { name: 'Romanization' })).toBeVisible();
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
}

export const completed = (...ids: string[]) =>
  ids.map((lessonId) => ({ type: 'lesson.completed', payload: { lessonId } }));

/** One lesson of the test course, from its start screen back to the home screen. */
export async function finishCourseLesson(page: Page) {
  const press = async (name: string) => {
    // The player ignores a second press that comes too fast.
    await page.waitForTimeout(500);
    await page.getByRole('button', { name, exact: true }).click();
  };
  await press('Start lesson');
  await press('Continue');
  await expect(h1(page)).toHaveText('Lesson complete');
  await press('Back to the path');
}
