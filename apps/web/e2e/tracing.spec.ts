// The tracing step of the lesson player (docs/specs/lessons.md section 11).
import { expect, test, type Page } from '@playwright/test';
import type { LoadedLesson } from '../src/lib/player/types';
import {
  button,
  fixture,
  goToStep,
  heading,
  openLesson,
  PAUSE_MS,
  press,
  scan,
} from './lib/lesson';
import { waitForServiceWorker } from './lib/service-worker';

const canvas = (page: Page) => page.locator('.trace canvas');

/** True if the canvas has a pixel that is not transparent. */
const inked = (page: Page) =>
  canvas(page).evaluate((node: HTMLCanvasElement) =>
    node
      .getContext('2d')!
      .getImageData(0, 0, node.width, node.height)
      .data.some((value, i) => i % 4 === 3 && value > 0),
  );

async function draw(page: Page) {
  const box = (await canvas(page).boundingBox())!;
  await page.mouse.move(box.x + box.width * 0.25, box.y + box.height * 0.3);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.75, box.y + box.height * 0.7, { steps: 8 });
  await page.mouse.up();
}

const done = async (page: Page) => {
  await press(page, 'Done');
  await expect(heading(page)).toHaveText('Lesson complete');
};

test('the learner traces over the guide, clears, traces again and taps "Done"', async ({
  page,
}) => {
  await openLesson(page);
  await goToStep(page, 7);
  await expect(heading(page)).toHaveText('Trace the letter a');
  await expect(page.locator('.trace .guide')).toHaveText('అ');
  await expect(page.locator('.trace .guide')).toHaveAttribute('lang', 'te');
  await expect(canvas(page)).toHaveAttribute('aria-hidden', 'true');
  await expect(button(page, 'Done')).toBeEnabled();
  await expect.poll(() => inked(page)).toBe(false);

  await draw(page);
  expect(await inked(page)).toBe(true);
  await press(page, 'Clear');
  await expect.poll(() => inked(page)).toBe(false);
  await draw(page);
  expect(await inked(page)).toBe(true);
  await scan(page, 'tracing');
  await done(page);
});

test('with no network, "Done" works with no tracing, and with the keyboard only', async ({
  page,
  context,
}) => {
  await openLesson(page);
  await waitForServiceWorker(page);
  await context.setOffline(true);
  await page.reload();
  await goToStep(page, 7);
  await expect.poll(() => inked(page)).toBe(false);
  await draw(page);
  expect(await inked(page)).toBe(true);

  // "Done" is the first control of the action bar, after the part that scrolls.
  await button(page, 'Report a problem').focus();
  await page.keyboard.press('Tab');
  await expect(button(page, 'Done')).toBeFocused();
  await page.keyboard.press('Tab');
  await page.keyboard.press('Tab');
  await expect(button(page, 'Clear')).toBeFocused();
  await page.keyboard.press('Shift+Tab');
  await page.keyboard.press('Shift+Tab');
  // So that the double-press guard of the player does not take this press.
  await page.waitForTimeout(PAUSE_MS);
  await page.keyboard.press('Enter');
  await expect(heading(page)).toHaveText('Lesson complete');
});

test('a click with no drag leaves a dot', async ({ page }) => {
  await openLesson(page);
  await goToStep(page, 7);
  await expect.poll(() => inked(page)).toBe(false);
  await canvas(page).click();
  expect(await inked(page)).toBe(true);
});

test('the pen and the guide follow the colors of the device', async ({ page }) => {
  await openLesson(page);
  await goToStep(page, 7);
  await draw(page);
  // A pixel at `off` CSS px from the middle of the stroke (the diagonal from the draw above),
  // at a right angle to it.
  const pixel = (off: number) =>
    canvas(page).evaluate((node: HTMLCanvasElement, off) => {
      const ratio = node.width / node.clientWidth;
      const x = Math.round(node.width / 2 - off * ratio * 0.62);
      const y = Math.round(node.height / 2 + off * ratio * 0.78);
      return [...node.getContext('2d')!.getImageData(x, y, 1, 1).data].join();
    }, off);
  const ink = () => pixel(0);
  /** The color of the page, as a canvas pixel. */
  const background = () =>
    page.evaluate(() => {
      const color = getComputedStyle(document.documentElement).backgroundColor;
      return [...color.match(/\d+/g)!.slice(0, 3), 255].join();
    });
  // The halo is beside the pen.
  const halo = () => pixel(5.5);
  expect(await halo()).toBe(await background());
  const light = await ink();
  await page.emulateMedia({ colorScheme: 'dark' });
  await expect.poll(ink).not.toBe(light);
  expect(await halo()).toBe(await background());
  await page.emulateMedia({ forcedColors: 'active' });
  await expect.poll(async () => (await halo()) === (await background())).toBe(true);
  expect(await ink()).not.toBe(await halo());
  const colors = await page.locator('.trace').evaluate((node) => ({
    pen: getComputedStyle(node.querySelector('canvas')!).color,
    guide: getComputedStyle(node.querySelector('.guide')!).color,
  }));
  expect(colors.pen).not.toBe(colors.guide);
  // axe reports a false color-contrast failure on "Done" in forced colors (bead OtherTongue-p1fc).
  await scan(page, 'tracing, forced colors', ['color-contrast']);
});

test('an earlier tracing step does not speak of a score', async ({ page }) => {
  // Test data: the fixture with one more step after the tracing step.
  const data: LoadedLesson = {
    ...fixture,
    lesson: {
      ...fixture.lesson,
      steps: [...fixture.lesson.steps, fixture.lesson.steps.find((step) => step.kind === 'note')!],
    },
  };
  await openLesson(page, { data });
  await goToStep(page, 7, 8);
  await press(page, 'Done');
  await expect(heading(page)).toHaveText('Note');
  await press(page, 'Back');
  await expect(heading(page)).toContainText('Trace the letter a');
  await expect(page.getByText('Earlier step. Read only.')).toBeVisible();
  await expect(page.getByText('Your answer stays as scored.')).toHaveCount(0);
});

test('for a vowel sign, the guide shows the whole carrier syllable', async ({ page }) => {
  // Test data: a copy of the fixture whose letter record holds a syllable.
  const data: LoadedLesson = {
    ...fixture,
    records: fixture.records.map((record) =>
      record.type === 'lexeme' && record.id === 'te-akshara-a'
        ? {
            ...record,
            script: 'కా',
            romanization_iso15919: 'kā',
            romanization_casual: ['kaa'],
            gloss_en: ['the vowel sign aa'],
          }
        : record,
    ),
  };
  await openLesson(page, { data });
  await goToStep(page, 7);
  await expect(heading(page)).toHaveText('Trace the vowel sign aa, kaa');
  await expect(page.locator('.trace .guide')).toHaveText('కా');
});

test('at 200% text size, a wide syllable stays in the square', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  const data: LoadedLesson = {
    ...fixture,
    records: fixture.records.map((record) =>
      record.type === 'lexeme' && record.id === 'te-akshara-a'
        ? { ...record, script: 'కై' }
        : record,
    ),
  };
  await openLesson(page, { data });
  await goToStep(page, 7);
  await page.addStyleTag({ content: 'html { font-size: 200%; }' });
  // The width of the text itself, not of its element, which is as wide as the square.
  const outside = () =>
    page.locator('.trace').evaluate((node) => {
      const range = document.createRange();
      range.selectNodeContents(node.querySelector('.guide')!);
      const square = node.getBoundingClientRect();
      const text = range.getBoundingClientRect();
      const guide = node.querySelector('.guide')!.getBoundingClientRect();
      return Math.max(
        square.left - text.left,
        text.right - square.right,
        square.top - guide.top,
        guide.bottom - square.bottom,
      );
    });
  await expect.poll(outside).toBeLessThanOrEqual(0);
});
