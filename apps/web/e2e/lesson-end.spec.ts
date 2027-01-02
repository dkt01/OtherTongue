// The lesson end (docs/design-standard, template "End"): the drawing and its motion, the list of
// gains, the table of words at 360 px and at 320 px, and axe in both themes.
import { expect, test, type Page } from '@playwright/test';
import {
  button,
  expectStep,
  finishLesson,
  PASS_RETYPE,
  fixture,
  heading,
  openLesson,
  press,
  scan,
  storedEvents,
} from './lib/lesson';
import { waitForServiceWorker } from './lib/service-worker';
import type { LoadedLesson } from '../src/lib/player/types';

const gains = (page: Page) => page.getByRole('listitem').filter({ hasText: 'in review' });
const words = (page: Page) => page.getByRole('table', { name: 'Words in this lesson' });
const drawing = (page: Page) => page.locator('main svg.marigold');
const lessonPage = (page: Page) => page.locator('main.lesson');
const bar = (page: Page) => page.locator('main .abar');

/**
 * Scrolls the end to its last content, and says how far that content goes below the top of the
 * action bar, in px. 0 or less: no content is under the bar.
 */
const underBar = (page: Page) =>
  page.evaluate(() => {
    const panes = document.querySelector('main > .panes')!;
    panes.scrollTop = panes.scrollHeight;
    window.scrollTo(0, document.documentElement.scrollHeight);
    const top = document.querySelector('main > .abar')!.getBoundingClientRect().top;
    const last = panes.lastElementChild!.getBoundingClientRect().bottom;
    return Math.ceil(Math.max(last, panes.getBoundingClientRect().bottom) - top - 0.5);
  });

/** The steps of the fixture lesson, and the buttons that leave each one with no answer given. */
const STEPS: [title: string, ...buttons: string[]][] = [
  // One word on each screen: 3 words.
  ['New words', 'Next word', 'Next word', 'Continue'],
  ['Note', 'Continue'],
  ['Choose the meaning', 'Show answer', 'Continue'],
  ['Listen, then choose the word', 'Skip this step'],
  ['Match the pairs', 'Show answer', 'Continue'],
  ['Type the word', 'Show answer', ...PASS_RETYPE],
  ['Trace the letter a', 'Done'],
];

/** From "Do the lesson again" to the end screen. */
async function finishAgain(page: Page) {
  await press(page, 'Do the lesson again');
  for (const [at, [title, ...buttons]] of STEPS.entries()) {
    await expectStep(page, at + 1, title);
    for (const name of buttons) await press(page, name);
  }
  await expect(heading(page)).toHaveText('Lesson complete');
}

/**
 * Notes, when the heading of the end first shows, if the list of gains is there too: the line is in
 * the first render of the screen, so no content moves.
 */
const watchFirstRender = (page: Page) =>
  page.evaluate(() => {
    const observer = new MutationObserver(() => {
      if (document.querySelector('main h1')?.textContent !== 'Lesson complete') return;
      observer.disconnect();
      document.body.dataset.firstGains = document.querySelector('main ul.gains')?.textContent ?? '';
    });
    observer.observe(document.body, { childList: true, subtree: true, characterData: true });
  });

/** The line was there when the heading of the end first showed (`watchFirstRender`). */
const expectFirstGains = (page: Page) =>
  expect(page.locator('body')).toHaveAttribute('data-first-gains', /3 new words are now in review/);

/** The fixture lesson with other fields for one record. It is test data, not course content. */
const fixtureWith = (id: string, fields: Record<string, unknown>): LoadedLesson => ({
  ...fixture,
  records: fixture.records.map((record) => (record.id === id ? { ...record, ...fields } : record)),
});

/** The count of lines of the text of the element. */
const linesOf = (element: Element) => {
  const range = document.createRange();
  range.selectNodeContents(element);
  return new Set([...range.getClientRects()].map((rect) => Math.round(rect.top))).size;
};

const sidewaysScroll = (page: Page) =>
  page.evaluate(() => {
    const { scrollWidth, clientWidth } = document.documentElement;
    return scrollWidth - clientWidth;
  });

/** Each animation of the page that runs or holds its end state. */
const animations = (page: Page) =>
  page.evaluate(() =>
    document.getAnimations().map((animation) => {
      const effect = animation.effect as KeyframeEffect;
      const timing = effect.getComputedTiming();
      const changed = new Set(effect.getKeyframes().flatMap((frame) => Object.keys(frame)));
      for (const name of ['offset', 'computedOffset', 'easing', 'composite']) changed.delete(name);
      const target = effect.target;
      return {
        changed: [...changed].sort().join(' '),
        iterations: timing.iterations,
        end: Number(timing.endTime),
        state: animation.playState,
        part: target?.closest('svg.marigold') ? 'drawing' : target?.closest('.gain') ? 'gain' : '',
        onButton: !!target?.closest('button'),
      };
    }),
  );

test('the lesson end has the drawing, the counts, the gains, the words and the buttons', async ({
  page,
  baseURL,
}) => {
  const outside: string[] = [];
  page.on('request', (request) => {
    const url = new URL(request.url());
    if (url.protocol.startsWith('http') && url.origin !== new URL(baseURL!).origin) {
      outside.push(request.url());
    }
  });
  await openLesson(page);
  await watchFirstRender(page);
  await finishLesson(page);

  await expect(heading(page)).toBeFocused();
  await expectFirstGains(page);
  await expect(page.getByText('0 right, 5 to review, 1 step skipped.')).toBeVisible();
  // The 3 words of the fixture got their first review in this run.
  await expect(gains(page)).toHaveText(['3 new words are now in review']);
  await expect(words(page).getByRole('cell', { name: 'mother' })).toBeVisible();
  await expect(button(page, 'Back to the path')).toBeVisible();
  await expect(button(page, 'Do the lesson again')).toBeVisible();

  await expect(drawing(page)).toBeVisible();
  await expect(drawing(page)).toHaveAttribute('aria-hidden', 'true');
  // The content security policy of the server allows no `style` attribute.
  await expect(page.locator('main [style]')).toHaveCount(0);
  expect(outside).toEqual([]);
});

test('on a phone, the 2 buttons are in the action bar and stay in view while the end scrolls', async ({
  page,
}) => {
  const height = 553;
  await page.setViewportSize({ width: 360, height });
  await openLesson(page);
  await finishLesson(page);
  await expect(heading(page)).toBeFocused();
  await expect(lessonPage(page)).toHaveAttribute('data-pinned', 'true');
  for (const name of ['Back to the path', 'Do the lesson again']) {
    await expect(bar(page).getByRole('button', { name })).toBeInViewport({ ratio: 1 });
  }

  // The second action is quiet: it is one target high, and lower than the main button.
  const main = await button(page, 'Back to the path').boundingBox();
  const second = await button(page, 'Do the lesson again').boundingBox();
  expect(second!.height).toBe(44);
  expect(second!.height).toBeLessThan(main!.height);

  // The part that scrolls holds the table and "Report a problem". The document does not scroll.
  const panes = page.locator('main > .panes');
  expect(
    await page.evaluate(() => {
      const { scrollHeight, clientHeight } = document.documentElement;
      return scrollHeight - clientHeight;
    }),
  ).toBe(0);
  expect(await panes.evaluate((one) => one.scrollHeight - one.clientHeight)).toBeGreaterThan(0);
  expect(await underBar(page)).toBeLessThanOrEqual(0);
  expect(await panes.evaluate((one) => one.scrollTop)).toBeGreaterThan(0);
  await expect(button(page, 'Report a problem')).toBeInViewport({ ratio: 1 });
  const edge = await bar(page).evaluate((element) => element.getBoundingClientRect().bottom);
  expect(Math.abs(edge - height)).toBeLessThan(1);
  for (const name of ['Back to the path', 'Do the lesson again']) {
    await expect(button(page, name)).toBeInViewport({ ratio: 1 });
  }
});

test('with the focus on a button of the action bar, the scroll keys scroll the end', async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 553 });
  await openLesson(page);
  await finishLesson(page);
  await expect(lessonPage(page)).toHaveAttribute('data-pinned', 'true');
  const panes = page.locator('main > .panes');
  const top = () => panes.evaluate((one) => one.scrollTop);
  expect(await top()).toBe(0);
  for (const name of ['Back to the path', 'Do the lesson again']) {
    await button(page, name).focus();
    for (const key of ['ArrowDown', 'PageDown', 'End']) {
      await page.keyboard.press(key);
      await expect.poll(top, { message: `${key} on ${name}` }).toBeGreaterThan(0);
      await page.keyboard.press('Home');
      await expect.poll(top, { message: `Home on ${name}` }).toBe(0);
    }
    await expect(button(page, name)).toBeFocused();
  }
});

for (const [textSize, width] of [
  ['100%', 320],
  ['200%', 320],
  ['200%', 360],
] as const) {
  test(`at ${width} px and ${textSize} text, no content of the end is under the action bar`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 640 });
    await openLesson(page);
    await finishLesson(page);
    await page.evaluate((size) => (document.documentElement.style.fontSize = size), textSize);
    // The bar is pinned only while it takes 50% of the height or less.
    await expect
      .poll(async () => {
        const [pinned, share] = await Promise.all([
          lessonPage(page).getAttribute('data-pinned'),
          bar(page).evaluate((one) => one.getBoundingClientRect().height / window.innerHeight),
        ]);
        return pinned === String(share <= 0.5);
      })
      .toBe(true);
    expect(await underBar(page)).toBeLessThanOrEqual(0);
    await expect(button(page, 'Do the lesson again')).toBeInViewport({ ratio: 1 });
    expect(await sidewaysScroll(page)).toBe(0);
    expect(
      await page.locator('main > .panes').evaluate((one) => one.scrollWidth - one.clientWidth),
    ).toBe(0);
  });
}

test('with no network, the gains show, and a second run has no line', async ({ page, context }) => {
  test.setTimeout(90_000);
  await openLesson(page);
  await waitForServiceWorker(page);
  await context.setOffline(true);
  await page.reload();

  await watchFirstRender(page);
  await finishLesson(page);
  await expect(gains(page)).toHaveText(['3 new words are now in review']);
  await expectFirstGains(page);

  // Each word has a review now, so the second run puts no new word into review.
  await finishAgain(page);
  await expect.poll(async () => (await storedEvents(page)).length).toBe(14);
  await expect(page.getByText('0 right, 5 to review, 1 step skipped.')).toBeVisible();
  await expect(page.getByText('in review')).toHaveCount(0);
});

/** The fixture lesson with phrase records for `ids`. It is test data, not course content. */
const fixtureWithPhrases = (ids: string[]): LoadedLesson => ({
  ...fixture,
  records: fixture.records.map((record) =>
    ids.includes(record.id) ? { ...record, part_of_speech: 'phrase' } : record,
  ),
});

// The record of an item gives its kind: the ID of a phrase has no mark of its kind.
test('with no network, a lesson end of 3 phrases says "phrases" and not "words"', async ({
  page,
  context,
}) => {
  test.setTimeout(90_000);
  await openLesson(page, { data: fixtureWithPhrases(['te-amma', 'te-akka', 'te-anna']) });
  await waitForServiceWorker(page);
  await context.setOffline(true);
  await page.reload();

  await watchFirstRender(page);
  await finishLesson(page);
  await expect(gains(page)).toHaveText(['3 new phrases are now in review']);
  // The line has its noun in the first render of the end.
  await expect(page.locator('body')).toHaveAttribute('data-first-gains', /3 new phrases are now/);
});

test('a lesson end of 1 phrase and 2 words says "items"', async ({ page }) => {
  await openLesson(page, { data: fixtureWithPhrases(['te-amma']) });
  await finishLesson(page);
  await expect(gains(page)).toHaveText(['3 new items are now in review']);
});

test('the drawing opens one time, and only opacity and transform change', async ({ page }) => {
  // The tests run with reduced motion (docs/building.md, "Motion in the tests").
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await openLesson(page);
  await finishLesson(page);
  // The buttons work while the drawing opens.
  await expect(button(page, 'Back to the path')).toBeEnabled();
  await expect(gains(page)).toHaveCount(1);

  const all = await animations(page);
  expect([...new Set(all.map((a) => a.changed))]).toEqual(['opacity transform']);
  expect(all.some((a) => a.onButton)).toBe(false);
  // The center, 3 rings and 14 pieces of the drawing, and 1 line of the list of gains.
  expect(all.filter((a) => a.part === 'drawing')).toHaveLength(18);
  expect(all.filter((a) => a.part === 'gain')).toHaveLength(1);
  const motion = all.filter((a) => a.part !== '');
  expect(motion.every((a) => a.iterations === 1)).toBe(true);
  // The whole motion takes 1.6 s or less (docs/design-standard/motion.md, rule 3).
  expect(Math.max(...motion.map((a) => a.end))).toBeLessThanOrEqual(1600);

  await expect
    .poll(async () => (await animations(page)).every((a) => a.state === 'finished'))
    .toBe(true);
  await expect(drawing(page)).toBeVisible();
});

test('with reduced motion, the open drawing and the gains show at once', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openLesson(page);
  await finishLesson(page);
  await expect(gains(page)).toHaveCount(1);

  expect((await animations(page)).filter((a) => a.part !== '')).toEqual([]);
  const parts = await page.evaluate(() =>
    [...document.querySelectorAll('main svg.marigold :is(g, .center, .piece), main .gain')].map(
      (part) => {
        const style = getComputedStyle(part);
        return `${style.opacity} ${style.transform}`;
      },
    ),
  );
  // 3 rings, the center, 14 pieces and 1 line.
  expect(parts).toHaveLength(19);
  expect([...new Set(parts)]).toEqual(['1 none']);
});

test('in forced colors, the drawing is an outline', async ({ page }) => {
  await page.emulateMedia({ forcedColors: 'active' });
  await openLesson(page);
  await finishLesson(page);
  const colors = await page.evaluate(() => {
    const probe = document.body.appendChild(document.createElement('div'));
    probe.style.backgroundColor = 'Canvas';
    probe.style.borderTop = '1px solid CanvasText';
    const { backgroundColor: canvas, borderTopColor: text } = getComputedStyle(probe);
    probe.remove();
    const parts = [...document.querySelectorAll('main svg.marigold :is(ellipse, circle, path)')];
    const used = (name: 'fill' | 'stroke') => [
      ...new Set(parts.map((part) => getComputedStyle(part)[name])),
    ];
    return { count: parts.length, canvas, text, fills: used('fill'), strokes: used('stroke') };
  });
  // 36 petals, the center and 14 pieces.
  expect(colors.count).toBe(51);
  expect(colors.fills).toEqual([colors.canvas]);
  expect(colors.strokes).toEqual([colors.text]);
});

test('at 320 px, the table of words is a list of blocks, and the page does not scroll sideways', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await openLesson(page);
  await finishLesson(page);
  await expect(gains(page)).toHaveCount(1);

  expect(await sidewaysScroll(page)).toBe(0);
  const cell = words(page).getByRole('cell', { name: 'mother' });
  await expect(cell).toBeVisible();
  await expect(cell).toHaveCSS('display', 'block');
  // The list of blocks is still a table for a screen reader, with its column heads.
  await expect(words(page).getByRole('row')).toHaveCount(4);
  await expect(words(page).getByRole('columnheader')).toHaveText([
    'Word',
    'Romanization',
    'Meaning',
  ]);
  // A Telugu word is whole: its block is as high as one line. It does not scroll, so it is not
  // a tab stop.
  const word = words(page).getByRole('cell', { name: 'అమ్మ' });
  expect(await word.evaluate(linesOf)).toBe(1);
  await expect(word).not.toHaveAttribute('tabindex');

  // The 2 buttons are as wide as the column.
  const path = await button(page, 'Back to the path').boundingBox();
  const again = await button(page, 'Do the lesson again').boundingBox();
  expect(path!.width).toBeGreaterThan(280);
  expect(again!.width).toBe(path!.width);
});

test('at 360 px, short words stay in a table, and 200% text makes no sideways scroll', async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 740 });
  // A long meaning, so that its cell has 2 lines or more.
  const meaning = 'older brother, or a man who is some years older than you';
  await openLesson(page, { data: fixtureWith('te-anna', { gloss_en: [meaning] }) });
  await finishLesson(page);
  await expect(gains(page)).toHaveCount(1);
  const cell = words(page).getByRole('cell', { name: 'mother' });
  await expect(cell).toHaveCSS('display', 'table-cell');
  // Each cell of a row is a table cell, also the Telugu word and the romanization: the line
  // below the row is whole when the meaning has more lines.
  const row = words(page).getByRole('row').filter({ hasText: meaning });
  expect(await row.getByRole('cell', { name: meaning }).evaluate(linesOf)).toBeGreaterThan(1);
  for (const name of ['అన్న', 'anna', meaning]) {
    await expect(row.getByRole('cell', { name, exact: true })).toHaveCSS('display', 'table-cell');
  }
  const bottoms = await row
    .getByRole('cell')
    .evaluateAll((cells) => cells.map((one) => Math.round(one.getBoundingClientRect().bottom)));
  expect(new Set(bottoms).size).toBe(1);
  // The romanization has the same text size as the meaning. A column head does not break in a
  // word.
  const sizes = await row
    .getByRole('cell')
    .evaluateAll((cells) => cells.slice(1).map((one) => getComputedStyle(one).fontSize));
  expect(sizes[0]).toBe(sizes[1]);
  for (const head of await words(page).getByRole('columnheader').all()) {
    expect(await head.evaluate(linesOf)).toBe(1);
  }
  expect(await sidewaysScroll(page)).toBe(0);

  // With 200% text the page is 11.25 rem wide, so the table is a list of blocks.
  await page.addStyleTag({ content: 'html { font-size: 200% }' });
  await expect(cell).toHaveCSS('display', 'block');
  expect(await sidewaysScroll(page)).toBe(0);
  await expect(button(page, 'Do the lesson again')).toBeVisible();
});

test('a word that is wider than a narrow page scrolls in its block, and the keyboard reaches it', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  // Not a real word: one word again and again, with no space where it can break.
  const long = 'అమ్మ'.repeat(10);
  await openLesson(page, { data: fixtureWith('te-amma', { script: long }) });
  await finishLesson(page);
  await expect(gains(page)).toHaveCount(1);

  const cell = words(page).getByRole('cell', { name: long });
  expect(await cell.evaluate((one) => one.scrollWidth - one.clientWidth)).toBeGreaterThan(0);
  expect(await cell.evaluate(linesOf)).toBe(1);
  expect(await sidewaysScroll(page)).toBe(0);
  // Only the cell that scrolls is a tab stop.
  await expect(cell).toHaveAttribute('tabindex', '0');
  await expect(words(page).locator('[tabindex]')).toHaveCount(1);
  await cell.focus();
  await expect(cell).toBeFocused();
  await scan(page, 'end with a word that scrolls');

  // On a wide page the table has the whole word, and the cell is not a tab stop.
  await page.setViewportSize({ width: 1280, height: 800 });
  await expect(cell).toHaveCSS('display', 'table-cell');
  await expect(words(page).locator('[tabindex]')).toHaveCount(0);
});

test('after a step that was scrolled down, the end shows from its top', async ({ page }) => {
  // A low window, so that each screen is higher than the window.
  await page.setViewportSize({ width: 360, height: 420 });
  await openLesson(page);
  await finishLesson(page, async () => {
    if ((await heading(page).textContent()) === 'Lesson complete') return;
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  });
  // The player takes the step away before the end shows, so the browser can be at the top
  // already. When it is not, the end screen moves the page to its top (end-screen.test.ts).
  await expect(drawing(page)).toBeInViewport({ ratio: 1 });
  await expect(heading(page)).toBeInViewport({ ratio: 1 });
  await expect(heading(page)).toBeFocused();
});

for (const colorScheme of ['light', 'dark'] as const) {
  test(`the lesson end has no axe violations in the ${colorScheme} theme`, async ({ page }) => {
    // With reduced motion, no part is still on its way in when the scan runs.
    await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' });
    await openLesson(page);
    await finishLesson(page);
    await expect(gains(page)).toHaveCount(1);
    await scan(page, `end, ${colorScheme}`);
    // A phone: the table of words is a list of blocks.
    await page.setViewportSize({ width: 320, height: 640 });
    await expect(words(page).getByRole('cell', { name: 'mother' })).toHaveCSS('display', 'block');
    await scan(page, `end at 320 px, ${colorScheme}`);
  });
}
