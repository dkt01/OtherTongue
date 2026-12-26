// No Telugu word is on 2 lines (design standard, chapter 13, test 4): at 320 px, at 360 px, and
// at 360 px with 200% text. The check reads each Telugu word of the screen, on the home pages, in
// the dictionary and on each step of a lesson.
//
// The words come from the course (content/te/lexemes, e2e/lib/course-words.ts). The 2 words of
// the test course get the 2 widest words of the course: the browser measures each word, so the
// test has no list of its own. In the dictionary, each word of the course also takes the place of
// the headword and of the word of a result row.
//
// The headword of an entry is also not smaller with 200% text than with 100% text, at 320 px and
// at 360 px. The same is true for the word of the example on the welcome page.
import { expect, test, type Locator, type Page } from '@playwright/test';
import { h1, openHome, rows } from './lib/course';
import { courseWords, widestFirst } from './lib/course-words';
import { finishLesson, fixture, openLesson } from './lib/lesson';

const WORDS = courseWords();

const SIZES = [
  { name: '320 px', width: 320, height: 640, large: false },
  { name: '360 px', width: 360, height: 740, large: false },
  { name: '360 px with 200% text', width: 360, height: 740, large: true },
] as const;

/** The 2 widest words of the course, for the 2 words of the test course. */
async function widest(page: Page) {
  const [first, second] = await widestFirst(page, WORDS);
  return { 'te-amma': first!, 'te-akka': second! } as Record<string, string>;
}

/**
 * The Telugu words of the page that are in view: how many, and the ones on 2 lines or more. A
 * word is text with no space in it that has a Telugu letter. It is on 2 lines if 2 of its boxes
 * do not share a line. `part` is the selector of the part of the page to read.
 */
async function teluguWords(page: Page, part = 'body'): Promise<{ count: number; split: string[] }> {
  await page.evaluate(async () => void (await document.fonts.ready));
  return page.evaluate((selector) => {
    const telugu = /[\u0C00-\u0C7F]/;
    const walker = document.createTreeWalker(
      document.querySelector(selector)!,
      NodeFilter.SHOW_TEXT,
    );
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
  }, part);
}

/**
 * It waits: a large word gets its size one frame after its box changes (fit-word.ts). `least` is
 * the smallest count of Telugu words that `part` must show. The check for 2 lines reads the full
 * page. The count reads `main`: the frame of each main page has Telugu letters of its own (the
 * logo tile and the Script place), also before the page has its content.
 */
async function expectWholeWords(page: Page, screen: string, least = 1, part = 'main') {
  await expect
    .poll(async () => (await teluguWords(page)).split, {
      message: `${screen}: Telugu words on 2 lines`,
    })
    .toEqual([]);
  const { count } = await teluguWords(page, part);
  expect(count, `${screen}: Telugu words in view`).toBeGreaterThanOrEqual(least);
}

/**
 * Each word of the course in the place of the one word of `part`. The words have spaces between
 * them, so a line can end after each word, and a word is on 2 lines only if it is too wide.
 */
async function expectEachWordWhole(page: Page, part: Locator, screen: string) {
  await part.evaluate((element, text) => (element.textContent = text), WORDS.join(' '));
  await expectWholeWords(page, `${screen}, with each word of the course`, WORDS.length);
}

const LARGE_TEXT = 'html { font-size: 200% }';

for (const { name, width, height, large } of SIZES) {
  test.describe(`at ${name}`, () => {
    test.use({ viewport: { width, height } });

    test('no Telugu word of the home pages and the dictionary is on 2 lines', async ({ page }) => {
      const wide = await widest(page);
      const course = rows((record) => {
        if (wide[record.id]) record.script = wide[record.id];
        // A form, so that a result row can show "Matched the plural".
        if (record.id === 'te-amma') {
          record.forms = [
            {
              id: 'te-amma-plural',
              kind: 'plural',
              script: wide['te-akka'],
              romanization_iso15919: 'ammalu',
              romanization_casual: ['ammalu'],
            },
          ];
        }
      });
      await openHome(page, '/', course);
      if (large) await page.addStyleTag({ content: LARGE_TEXT });
      await expectWholeWords(page, 'home');

      // A new page load drops the style tag.
      for (const [path, title] of [
        ['/lessons/te-lesson-1', /./],
        ['/script', /./],
        ['/dictionary/te-amma', wide['te-amma']!],
      ] as const) {
        await page.goto(path);
        await expect(h1(page)).toHaveText(title);
        // A word of the page, not a letter of its frame: the page has its content.
        await expect(page.locator('main :lang(te):not(:lang(te-Latn))').first()).toBeVisible();
        if (large) await page.addStyleTag({ content: LARGE_TEXT });
        await expectWholeWords(page, path);
      }
      await expectEachWordWhole(page, page.locator('h1.headword'), 'the headword of an entry');

      // The pages with no Telugu word of their own: the letters of the frame stay whole. The
      // frame has 2: the letter of the logo tile and the letter of the Script place.
      for (const [path, title] of [
        ['/you', 'You'],
        ['/settings', 'Settings'],
        ['/help', 'Help'],
      ] as const) {
        await page.goto(path);
        await expect(h1(page)).toHaveText(title);
        if (large) await page.addStyleTag({ content: LARGE_TEXT });
        await expectWholeWords(page, path, 2, 'body');
      }

      // The result list of the dictionary, with the words that the learner did not learn yet. The
      // search text finds the form, so the row has its word and the word of the form.
      await page.goto('/dictionary');
      await page.getByRole('checkbox', { name: 'Only learned words' }).uncheck();
      await page.getByRole('searchbox', { name: 'Search words' }).fill('ammalu');
      const result = page.locator('.results .result');
      await expect(result.locator('.mid:lang(te)')).toHaveText(wide['te-amma']!);
      await expect(result.locator('.small:lang(te)')).toHaveText(wide['te-akka']!);
      if (large) await page.addStyleTag({ content: LARGE_TEXT });
      await expectWholeWords(page, 'the result list of the dictionary');
      await expectEachWordWhole(page, result.locator('.small:lang(te)'), 'the form of a result');
      await expectEachWordWhole(page, result.locator('.mid:lang(te)'), 'the word of a result');
    });

    test('no Telugu word of a lesson is on 2 lines, on each step', async ({ page }) => {
      const wide = await widest(page);
      const data = {
        ...fixture,
        records: fixture.records.map((record) =>
          'script' in record && wide[record.id] ? { ...record, script: wide[record.id]! } : record,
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
      // The 3 words of step 1, the 6 other steps and the end screen. Not each screen has a
      // Telugu word.
      expect(screens).toBe(10);
      expect(words).toBeGreaterThan(8);
    });
  });
}

// The size of the headword follows the width of the entry (dictionary.css). With 200% text, the
// sides of the page must not take so much of a narrow screen that the headword gets smaller.
for (const width of [320, 360]) {
  test.describe(`at ${width} px`, () => {
    test.use({ viewport: { width, height: 740 } });

    test('the headword of an entry is not smaller with 200% text, and each word is whole', async ({
      page,
    }) => {
      const wide = await widest(page);
      const course = rows((record) => {
        if (wide[record.id]) record.script = wide[record.id];
      });
      await openHome(page, '/', course);
      await page.goto('/dictionary/te-amma');
      const headword = page.locator('h1.headword');
      await expect(headword).toHaveText(wide['te-amma']!);
      const size = () =>
        headword.evaluate((element) => parseFloat(getComputedStyle(element).fontSize));
      const normal = await size();
      // On a phone, the size follows the width of the entry: the screen minus the 2 sides of the
      // page, 16 px each (dictionary.css). The top size, 4rem, needs a wider entry.
      expect(normal).toBeCloseTo((width - 32) / 6.2, 1);

      await page.addStyleTag({ content: LARGE_TEXT });
      expect(await size()).toBeGreaterThanOrEqual(normal);
      await headword.evaluate((element, text) => (element.textContent = text), WORDS.join(' '));
      await expect
        .poll(async () => (await teluguWords(page, 'h1.headword')).split, {
          message: 'the headword with each word of the course: Telugu words on 2 lines',
        })
        .toEqual([]);
      expect((await teluguWords(page, 'h1.headword')).count).toBe(WORDS.length);
    });

    // The size of the word follows the width of its box (Welcome.svelte).
    test('the word of the example on the welcome page is whole, also with 200% text', async ({
      page,
    }) => {
      await openHome(page);
      await page.goto('/help');
      await page.getByRole('button', { name: 'Show the welcome page again' }).click();
      await expect(h1(page)).toHaveText('Before you start');
      await expectWholeWords(page, 'the welcome page');
      const word = page.locator('main :lang(te):not(:lang(te-Latn))');
      const size = () => word.evaluate((element) => parseFloat(getComputedStyle(element).fontSize));
      // The size of a word in a list: 1.875rem.
      expect(await size()).toBe(30);

      await page.addStyleTag({ content: LARGE_TEXT });
      await expectWholeWords(page, 'the welcome page with 200% text');
      expect(await size()).toBeGreaterThanOrEqual(30);
    });
  });
}
