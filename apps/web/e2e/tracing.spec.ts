// The tracing step of the lesson player (docs/specs/lessons.md section 11).
import { expect, test, type Page } from '@playwright/test';
import type { LoadedLesson } from '../src/lib/player/types';
import { button, fixture, goToStep, heading, openLesson, press, scan } from './lib/lesson';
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

  await heading(page).focus();
  await page.keyboard.press('Tab');
  await expect(button(page, 'Done')).toBeFocused();
  await page.keyboard.press('Tab');
  await page.keyboard.press('Tab');
  await expect(button(page, 'Clear')).toBeFocused();
  await page.keyboard.press('Shift+Tab');
  await page.keyboard.press('Shift+Tab');
  await page.waitForTimeout(500);
  await page.keyboard.press('Enter');
  await expect(heading(page)).toHaveText('Lesson complete');
});

test('the pen and the guide follow the colors of the device', async ({ page }) => {
  await openLesson(page);
  await goToStep(page, 7);
  await draw(page);
  const ink = () =>
    canvas(page).evaluate((node: HTMLCanvasElement) => {
      // The middle of the stroke: the diagonal from the draw above.
      const x = Math.round(node.width / 2);
      const y = Math.round(node.height / 2);
      return [...node.getContext('2d')!.getImageData(x, y, 1, 1).data].join();
    });
  const light = await ink();
  await page.emulateMedia({ colorScheme: 'dark' });
  await expect.poll(ink).not.toBe(light);
  await page.emulateMedia({ forcedColors: 'active' });
  const colors = await page.locator('.trace').evaluate((node) => ({
    pen: getComputedStyle(node.querySelector('canvas')!).color,
    guide: getComputedStyle(node.querySelector('.guide')!).color,
  }));
  expect(colors.pen).not.toBe(colors.guide);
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
          }
        : record,
    ),
  };
  await openLesson(page, { data });
  await goToStep(page, 7);
  await expect(heading(page)).toHaveText('Trace the letter kaa');
  await expect(page.locator('.trace .guide')).toHaveText('కా');
});
