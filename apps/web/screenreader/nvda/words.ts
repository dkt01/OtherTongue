// The page steps of word-step.sr.ts: the first "New words" step of the fixture lesson, with the
// header and the action bar pinned or not pinned. No step here uses NVDA, so a plain Playwright
// run can do the same steps.
import { expect, type Locator, type Page } from '@playwright/test';
import { keepLetters, openHome } from '../../e2e/lib/course.ts';
import { button, heading, LESSON_ID, press } from '../../e2e/lib/lesson.ts';
import { course } from '../talkback/course.ts';

/** A phone: the bars stay in view. */
export const PINNED = { viewport: { width: 360, height: 740 }, textSize: '100%' } as const;
/**
 * A small window with large text: the bars are too high to stay in view, so they scroll with the
 * page (e2e/word-step.spec.ts, "when no bar is pinned, the focus moves to the new word").
 */
export const NOT_PINNED = { viewport: { width: 320, height: 480 }, textSize: '200%' } as const;

export const LESSON_PATH = `/lesson/${LESSON_ID}`;
export const LESSON_TITLE = 'Fixture lesson';

/** Word 2 of the fixture lesson (src/test/lesson-fixtures.ts). It is test data. */
export const SECOND = {
  place: 'Word 2 of 3',
  word: 'అక్క',
  status: 'Word 2 of 3: అక్క, akka, older sister',
} as const;

/** The lesson page. `data-pinned` says if its bars stay in view (src/lib/layout/pinned.ts). */
export const lessonPage = (page: Page) => page.locator('main.lesson');
/** The large Telugu word of the word card. */
export const word = (page: Page) => page.locator('.word [data-word]');
/** The line that a screen reader says after a move from word to word. */
export const wordStatus = (page: Page) => page.locator('[data-word-status]');
export const nextWord = (page: Page) => button(page, 'Next word');

/** Gives the app the course of the TalkBack sample tests, which has the fixture lesson. */
export const installCourse = (page: Page) => openHome(page, '/', course);

/** The size of the window and of the text of a test. */
export type Layout = typeof PINNED | typeof NOT_PINNED;

/**
 * From the start screen of the lesson to word 1 of its "New words" step, in `layout`. Call it after
 * the last load of the page: a load removes the text size.
 *
 * The window gets its size here, and not from the start of the test. `openWithNvda` can click the
 * middle of the tab bar of the browser (front.ts). In a window as narrow as these, the tab or the
 * button for a new tab can be there.
 */
export async function startWords(page: Page, { viewport, textSize }: Layout) {
  await page.setViewportSize(viewport);
  await page.evaluate((size) => (document.documentElement.style.fontSize = size), textSize);
  await press(page, 'Start lesson');
  await keepLetters(page);
  await expect(heading(page)).toHaveText('New words');
  await expect(heading(page)).toBeFocused();
  await expect(nextWord(page)).toBeVisible();
}

/**
 * Presses Tab with `tab` until `target` has the focus, `most` times at most. Gives the result of
 * the last `tab`.
 */
export async function tabTo<Said>(
  target: Locator,
  tab: () => Promise<Said>,
  most = 12,
): Promise<Said | undefined> {
  const focused = () => target.evaluate((element) => element === document.activeElement);
  let said: Said | undefined;
  for (let keys = 0; keys < most && !(await focused()); keys++) said = await tab();
  await expect(target).toBeFocused();
  return said;
}
