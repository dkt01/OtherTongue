// No Telugu word is on 2 lines (design standard, chapter 13, test 4): at 320 px, at 360 px, and
// at 360 px with 200% text. The check reads each Telugu word of the screen, on the home pages, in
// the dictionary and on each step of a lesson. The words are test data: they are as wide as the
// widest words of the course.
import { expect, test, type Page } from '@playwright/test';
import { h1, openHome, rows } from './lib/course';
import { finishLesson, fixture, openLesson } from './lib/lesson';

const WIDE: Record<string, string> = { 'te-amma': 'ధన్యవాదాలు', 'te-akka': 'నమస్కారం' };

const SIZES = [
  { name: '320 px', width: 320, height: 640, large: false },
  { name: '360 px', width: 360, height: 740, large: false },
  { name: '360 px with 200% text', width: 360, height: 740, large: true },
] as const;

/**
 * The Telugu words of the page that are in view: how many, and the ones on 2 lines or more. A
 * word is text with no space in it that has a Telugu letter. It is on 2 lines if 2 of its boxes
 * do not share a line.
 */
async function teluguWords(page: Page): Promise<{ count: number; split: string[] }> {
  await page.evaluate(async () => void (await document.fonts.ready));
  return page.evaluate(() => {
    const telugu = /[\u0C00-\u0C7F]/;
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    const split: string[] = [];
    let count = 0;
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const text = node.nodeValue ?? '';
      if (!telugu.test(text)) continue;
      for (const match of text.matchAll(/\S+/g)) {
        if (!telugu.test(match[0])) continue;
        const range = document.createRange();
        range.setStart(node, match.index);
        range.setEnd(node, match.index + match[0].length);
        const boxes = [...range.getClientRects()].filter((box) => box.width > 0 && box.height > 0);
        // A word that is not drawn (a closed part, text for a screen reader) has no box.
        if (boxes.length === 0) continue;
        count += 1;
        const lines: DOMRect[] = [];
        for (const box of boxes) {
          const shares = (line: DOMRect) => box.top < line.bottom - 1 && box.bottom > line.top + 1;
          if (!lines.some(shares)) lines.push(box);
        }
        if (lines.length > 1) split.push(match[0]);
      }
    }
    return { count, split };
  });
}

/** It waits: a large word gets its size one frame after its box changes (fit-word.ts). */
async function expectWholeWords(page: Page, screen: string) {
  await expect
    .poll(async () => (await teluguWords(page)).split, {
      message: `${screen}: Telugu words on 2 lines`,
    })
    .toEqual([]);
  const { count } = await teluguWords(page);
  expect(count, `${screen}: Telugu words in view`).toBeGreaterThan(0);
}

const LARGE_TEXT = 'html { font-size: 200% }';

for (const { name, width, height, large } of SIZES) {
  test.describe(`at ${name}`, () => {
    test.use({ viewport: { width, height } });

    test('no Telugu word of the home pages and the dictionary is on 2 lines', async ({ page }) => {
      const course = rows((record) => {
        if (WIDE[record.id]) record.script = WIDE[record.id];
      });
      await openHome(page, '/', course);
      if (large) await page.addStyleTag({ content: LARGE_TEXT });
      await expectWholeWords(page, 'home');

      // A new page load drops the style tag.
      for (const [path, title] of [
        ['/lessons/te-lesson-1', /./],
        ['/script', /./],
        ['/dictionary/te-amma', WIDE['te-amma']!],
      ] as const) {
        await page.goto(path);
        await expect(h1(page)).toHaveText(title);
        await expect(page.locator(':lang(te):not(:lang(te-Latn))').first()).toBeVisible();
        if (large) await page.addStyleTag({ content: LARGE_TEXT });
        await expectWholeWords(page, path);
      }

      // The result list of the dictionary, with the words that the learner did not learn yet.
      await page.goto('/dictionary');
      await page.getByRole('checkbox', { name: 'Only learned words' }).uncheck();
      await page.getByRole('searchbox', { name: 'Search words' }).fill('amma');
      await expect(page.locator('.results :lang(te)').first()).toHaveText(WIDE['te-amma']!);
      if (large) await page.addStyleTag({ content: LARGE_TEXT });
      await expectWholeWords(page, 'the result list of the dictionary');
    });

    test('no Telugu word of a lesson is on 2 lines, on each step', async ({ page }) => {
      const data = {
        ...fixture,
        records: fixture.records.map((record) =>
          'script' in record && WIDE[record.id] ? { ...record, script: WIDE[record.id]! } : record,
        ),
      };
      await openLesson(page, { data });
      await expect(page.getByRole('button', { name: 'Start lesson' })).toBeVisible();
      if (large) await page.addStyleTag({ content: LARGE_TEXT });
      let screens = 0;
      let words = 0;
      await finishLesson(page, async () => {
        screens += 1;
        await expect
          .poll(async () => (await teluguWords(page)).split, {
            message: `screen ${screens}: Telugu words on 2 lines`,
          })
          .toEqual([]);
        words += (await teluguWords(page)).count;
      });
      // The 7 steps and the end screen. Not each screen has a Telugu word.
      expect(screens).toBe(8);
      expect(words).toBeGreaterThan(8);
    });
  });
}
