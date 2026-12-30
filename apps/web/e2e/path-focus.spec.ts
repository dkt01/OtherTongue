// The focus rules of the places Learn and Script, and keyboard-only use, on the phone and the wide
// layout (design/OtherTongue-6l7.32, "Focus order"; docs/design-standard/accessibility.md,
// "Focus"). These tests run in Chromium and in Firefox (build requirement 11).
import { expect, test, type Locator, type Page } from '@playwright/test';
import {
  addEvents,
  completed,
  DESKTOP,
  finishCourseLesson,
  h1,
  link,
  openHome,
  PHONE,
  place,
  row,
} from './lib/course';

const lessonHeading = (page: Page, level: 1 | 2, name: string) =>
  page.getByRole('heading', { level, name, exact: true });
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });

/** Presses Tab until `target` has the focus. Fails if the keyboard cannot reach it. */
async function tabTo(page: Page, target: Locator) {
  for (let i = 0; i < 40; i++) {
    await page.keyboard.press('Tab');
    if (await target.evaluate((el) => el === document.activeElement)) return;
  }
  await expect(target).toBeFocused();
}

const tabsAreFirst = (page: Page) =>
  page.evaluate(() => {
    const nav = document.querySelector('nav')!;
    const main = document.querySelector('main')!;
    return !!(nav.compareDocumentPosition(main) & Node.DOCUMENT_POSITION_FOLLOWING);
  });

test.describe('phone', () => {
  test.use({ viewport: PHONE });

  test('a lesson opens as its own page, and "Back to the path" returns to its tile', async ({
    page,
  }) => {
    await openHome(page);
    // The first load moves no focus.
    await expect(page.locator('body')).toBeFocused();

    await tabTo(page, row(page, 'Older sister'));
    await page.keyboard.press('Enter');
    await expect(lessonHeading(page, 1, 'Older sister')).toBeFocused();
    await expect(page).toHaveTitle('Older sister - Other Tongue');
    await expect(row(page, 'Older sister')).toHaveCount(0);
    await expect(button(page, 'English')).toBeVisible();

    await tabTo(page, button(page, 'Back to the path'));
    await page.keyboard.press('Tab');
    await page.keyboard.press('Shift+Tab');
    await page.keyboard.press('Enter');
    await expect(row(page, 'Older sister')).toBeFocused();
    await expect(page).toHaveURL('/');

    // The browser "Back" works like the button.
    await page.keyboard.press('Enter');
    await expect(lessonHeading(page, 1, 'Older sister')).toBeFocused();
    await page.goBack();
    await expect(row(page, 'Older sister')).toBeFocused();
  });

  test('the places are last, and the keyboard reaches them', async ({ page }) => {
    await openHome(page);
    expect(await tabsAreFirst(page)).toBe(false);
    await tabTo(page, place(page, 'Script'));
    await page.keyboard.press('Enter');
    await expect(h1(page)).toHaveText('Script');
    await expect(h1(page)).toBeFocused();
  });

  test('a lesson address opens the lesson page, and "Back to the path" works', async ({ page }) => {
    await openHome(page, '/lessons/te-lesson-3');
    await expect(lessonHeading(page, 1, 'Older sister')).toBeVisible();
    await button(page, 'Back to the path').click();
    await expect(row(page, 'Older sister')).toBeFocused();
    await expect(page).toHaveURL('/');
  });
});

test.describe('wide', () => {
  test.use({ viewport: DESKTOP });

  test('the rail is first, and the skip link goes past the path to the lesson', async ({
    page,
  }) => {
    await openHome(page);
    expect(await tabsAreFirst(page)).toBe(true);
    // With no lesson beside the path, the page has no such link.
    await expect(link(page, 'Skip to lesson')).toHaveCount(0);

    await page.goto('/lessons/te-lesson-3');
    await expect(lessonHeading(page, 2, 'Older sister')).toBeVisible();
    const skip = link(page, 'Skip to lesson');
    await tabTo(page, skip);
    await expect(skip).toBeInViewport();
    await page.keyboard.press('Enter');
    await expect(lessonHeading(page, 2, 'Older sister')).toBeFocused();
    await expect(page).toHaveURL('/lessons/te-lesson-3');
  });

  test('a tile moves the focus to the lesson, and "Back to the path" returns', async ({ page }) => {
    await openHome(page);
    await tabTo(page, row(page, 'Older sister'));
    await page.keyboard.press('Enter');
    await expect(lessonHeading(page, 2, 'Older sister')).toBeFocused();
    await expect(h1(page)).toHaveText('Learn');
    // Only the tile of the lesson beside the path is the current item.
    await expect(row(page, 'Older sister')).toHaveAttribute('aria-current', 'true');
    await expect(page.locator('main [aria-current]')).toHaveCount(1);
    await tabTo(page, button(page, 'Back to the path'));
    await page.keyboard.press('Enter');
    await expect(row(page, 'Older sister')).toBeFocused();
    // The chosen tile again.
    await page.keyboard.press('Enter');
    await expect(lessonHeading(page, 2, 'Older sister')).toBeFocused();
  });

  test('the tile of the next lesson moves the focus to the next-lesson card', async ({ page }) => {
    await openHome(page);
    await tabTo(page, row(page, 'Mother'));
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL('/lessons/te-lesson-1');
    // The next-lesson card shows that lesson: no second card shows beside the path, and no tile
    // is the current item.
    await expect(lessonHeading(page, 2, 'Mother')).toHaveCount(1);
    await expect(page.locator('main [aria-current]')).toHaveCount(0);
    await expect(lessonHeading(page, 2, 'Mother')).toBeFocused();
    await expect(lessonHeading(page, 2, 'Mother')).toBeInViewport({ ratio: 1 });
    await expect(button(page, 'Back to the path')).toHaveCount(0);
    await page.keyboard.press('Tab');
    await expect(link(page, 'Open lesson 1')).toBeFocused();
  });

  test('after a lesson, the focus is on the title of the page', async ({ page }) => {
    await openHome(page);
    await link(page, 'Open lesson 1').click();
    await finishCourseLesson(page);
    await expect(h1(page)).toHaveText('Learn');
    await expect(h1(page)).toBeFocused();
    await expect(h1(page)).toBeInViewport({ ratio: 1 });
  });

  test('a unit header and a switch keep the focus', async ({ page }) => {
    await openHome(page);
    const unit = page.getByRole('button', { name: /^Unit 2 / });
    await tabTo(page, unit);
    await expect(unit).toHaveAttribute('aria-expanded', 'false');
    await page.keyboard.press('Enter');
    await expect(unit).toHaveAttribute('aria-expanded', 'true');
    await expect(unit).toBeFocused();

    const english = button(page, 'English');
    await english.focus();
    await page.keyboard.press('Space');
    await expect(english).toHaveAttribute('aria-pressed', 'false');
    await expect(english).toBeFocused();
  });

  test('the keyboard alone opens the next lesson', async ({ page }) => {
    await openHome(page);
    await addEvents(page, completed('te-lesson-1'));
    await expect(link(page, 'Open next lesson')).toBeVisible();
    await tabTo(page, link(page, 'Open next lesson'));
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL('/lesson/te-lesson-2');
  });
});

test('a change of layout keeps the focus on the same control or lesson', async ({ page }) => {
  await page.setViewportSize(DESKTOP);
  await openHome(page);
  await button(page, 'English').focus();
  await page.setViewportSize(PHONE);
  await expect(button(page, 'English')).toBeFocused();

  await place(page, 'Script').focus();
  await page.setViewportSize(DESKTOP);
  await expect(place(page, 'Script')).toBeFocused();

  await place(page, 'Learn').click();
  await row(page, 'Older sister').click();
  await expect(lessonHeading(page, 2, 'Older sister')).toBeFocused();
  await page.setViewportSize(PHONE);
  await expect(lessonHeading(page, 1, 'Older sister')).toBeFocused();
  await page.setViewportSize(DESKTOP);
  await expect(lessonHeading(page, 2, 'Older sister')).toBeFocused();

  // A row that the phone page does not have: the focus goes to the lesson.
  await row(page, 'Older sister').focus();
  await page.setViewportSize(PHONE);
  await expect(lessonHeading(page, 1, 'Older sister')).toBeFocused();
});

// On a wide screen, the next-lesson card and the lesson beside the path each have a button that
// opens a lesson. The 2 buttons can be of different lessons.
test('a change of layout keeps the focus on the button of the same lesson', async ({ page }) => {
  // A lesson that is not the next one. Its button is on its own card on each layout.
  await page.setViewportSize(PHONE);
  await openHome(page, '/lessons/te-lesson-3');
  await expect(lessonHeading(page, 1, 'Older sister')).toBeVisible();
  await link(page, 'Open lesson').focus();
  await page.setViewportSize(DESKTOP);
  await expect(lessonHeading(page, 2, 'Older sister')).toBeVisible();
  await expect(link(page, 'Open lesson')).toBeFocused();
  await page.setViewportSize(PHONE);
  await expect(link(page, 'Open lesson')).toBeFocused();
  await page.setViewportSize(DESKTOP);
  await expect(link(page, 'Open lesson')).toBeFocused();

  // The button of the next-lesson card is not on the phone page of another lesson: the focus goes
  // to the title of the lesson that shows.
  await link(page, 'Open lesson 1').focus();
  await page.setViewportSize(PHONE);
  await expect(lessonHeading(page, 1, 'Older sister')).toBeFocused();

  // The next lesson. On a phone its button is on its lesson page. On a wide screen it is on the
  // next-lesson card, and no lesson shows beside the path.
  await page.goto('/lessons/te-lesson-1');
  await expect(lessonHeading(page, 1, 'Mother')).toBeVisible();
  await link(page, 'Open lesson 1').focus();
  await page.setViewportSize(DESKTOP);
  await expect(lessonHeading(page, 2, 'Mother')).toHaveCount(1);
  await expect(link(page, 'Open lesson 1')).toBeFocused();
  await page.setViewportSize(PHONE);
  await expect(lessonHeading(page, 1, 'Mother')).toBeVisible();
  await expect(link(page, 'Open lesson 1')).toBeFocused();
});
