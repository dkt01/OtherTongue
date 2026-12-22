// Real-world fonts in lesson examples (ADR-0003 rules 1, 3 and 4). The font files are those that
// the pack build ships. The lesson is test data.
import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import type { Lesson } from '../src/lib/lesson/types';
import type { LoadedLesson } from '../src/lib/player/types';
import { button, fixture, goToStep, heading, openLesson, press, scan } from './lib/lesson';
import { waitForServiceWorker } from './lib/service-worker';

const IDS = ['ntr', 'timmana', 'suravaram', 'lakki-reddy', 'chathura'];
const fontPath = (id: string) => `fonts/${id}/${id}.woff2`;
const files = Object.fromEntries(
  IDS.map((id) => [
    fontPath(id),
    readFileSync(
      new URL(
        `../../../packages/content-tools/assets/lesson-fonts/${id}/${id}.woff2`,
        import.meta.url,
      ),
    ),
  ]),
);

const [present, ...others] = fixture.lesson.steps;
const data: LoadedLesson = {
  ...fixture,
  lesson: {
    ...fixture.lesson,
    steps: [{ ...present!, fonts: IDS } as Lesson['steps'][number], ...others],
  },
};

const examples = (page: Page) =>
  page.getByRole('list', { name: 'The same word in other lettering' });
/** The lesson fonts that the page has loaded. */
const lessonFaces = (page: Page) =>
  page.evaluate(() =>
    [...document.fonts]
      .filter((face) => face.family.startsWith('ot-lesson-') && face.status === 'loaded')
      .map((face) => face.family.replace('ot-lesson-', ''))
      .sort(),
  );
const families = (page: Page) =>
  examples(page)
    .locator('.example')
    .evaluateAll((list) => list.map((element) => getComputedStyle(element).fontFamily));

/** Starts the lesson and checks that each example is in its own font. */
async function expectExamplesInTheirFonts(page: Page) {
  await press(page, 'Start lesson');

  await expect.poll(() => lessonFaces(page)).toEqual([...IDS].sort());
  await expect(examples(page).locator('.example')).toHaveText(IDS.map(() => 'అమ్మ'));
  await expect.poll(() => families(page)).toEqual(IDS.map((id) => expect.stringContaining(id)));
}

test('the examples of a lesson show in their fonts with no network', async ({
  page,
  context,
  browserName,
}) => {
  // In WebKit, the service worker can take the pack requests of the test install before the test
  // route gets them, so the install fails at random. The tests below cover the fonts in WebKit.
  test.skip(
    browserName === 'webkit',
    'the test pack install is not reliable with a service worker',
  );
  await openLesson(page, { data, files });
  await waitForServiceWorker(page);
  // The start screen shows no example, so no font is loaded yet.
  await expect(button(page, 'Start lesson')).toBeVisible();
  expect(await lessonFaces(page)).toEqual([]);
  await context.setOffline(true);
  await page.reload();
  await expectExamplesInTheirFonts(page);
});

test.describe('with no service worker', () => {
  test.use({ serviceWorkers: 'block' });

  // Playwright WebKit keeps Cache Storage in memory, and drops it when no page of the origin holds
  // it. The service worker holds it in the test above. Here a second tab holds it, or the fonts are
  // gone when the install tab closes.
  test.beforeEach(async ({ context }) => {
    const keeper = await context.newPage();
    await keeper.goto('/icon.svg');
    await keeper.evaluate(async () => {
      (window as unknown as { held: Cache }).held = await caches.open('ot-pack-fonts');
    });
  });

  test('the examples show in their fonts, and Chathura is large enough', async ({ page }) => {
    await openLesson(page, { data, files });
    await expectExamplesInTheirFonts(page);
    for (const example of await examples(page).locator('.example').all())
      await expect(example).toHaveAttribute('lang', 'te');
    await scan(page, 'new words with examples');

    // ADR-0003, "Chathura size": at most 15 % lower than the primary font.
    const heights = await page.evaluate(() => {
      const canvas = document.createElement('canvas').getContext('2d')!;
      return ["'Noto Sans Telugu'", "'ot-lesson-chathura'"].map((family) => {
        canvas.font = `100px ${family}`;
        const size = canvas.measureText('క');
        return size.actualBoundingBoxAscent + size.actualBoundingBoxDescent;
      });
    });
    expect(heights[1]! / heights[0]!).toBeGreaterThanOrEqual(0.85);

    // Quiz steps use the primary font only.
    await press(page, 'Continue');
    await press(page, 'Continue');
    await expect(heading(page)).toHaveText('Choose the meaning');
    await expect(examples(page)).toHaveCount(0);
  });

  test('an example whose font is missing shows in the primary font', async ({ page }) => {
    await openLesson(page, { data, files });
    await expect(button(page, 'Start lesson')).toBeVisible();
    expect(await page.evaluate(() => caches.delete('ot-pack-fonts'))).toBe(true);
    await goToStep(page, 1);

    // The label changes when the load of the font ends.
    await expect(examples(page).getByText('(font not available)')).toHaveCount(IDS.length);
    await expect(examples(page).locator('.example')).toHaveText(IDS.map(() => 'అమ్మ'));
    await expect
      .poll(() => families(page))
      .toEqual(IDS.map(() => expect.stringMatching(/^"?Noto Sans Telugu/)));
    expect(await lessonFaces(page)).toEqual([]);
  });
});
