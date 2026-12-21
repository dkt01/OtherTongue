// The overall style and navigation (design/OtherTongue-uei.42, option C): the masthead, the
// landmarks and the skip link, forced colors, and the large Telugu word at 320 px and 200% text.
import { expect, test, type Page } from '@playwright/test';
import type { LoadedLesson } from '../src/lib/player/types';
import { DESKTOP, h1, openHome, PHONE, row, rows, tab } from './lib/course';
import { fixture, goToStep, openLesson, press } from './lib/lesson';

const skip = (page: Page) => page.getByRole('link', { name: 'Skip to content' });

for (const [name, viewport] of [
  ['phone', PHONE],
  ['desktop', DESKTOP],
] as const) {
  test(`the page has a masthead, and shows no control for a missing feature: ${name}`, async ({
    page,
  }) => {
    await page.setViewportSize(viewport);
    await openHome(page);
    const masthead = page.getByRole('banner');
    // The Settings link also says the sync state.
    await expect(masthead).toHaveText(
      name === 'phone'
        ? /^\s*Other Tongue\s*Help\s*Settings\s*(Synced|Syncing|Sign in|Offline|Not synced|Update needed|\d+ waiting)?\s*Search the dictionary\s*$/
        : /^\s*Other Tongue\s*Search the dictionary\s*Help\s*Settings\s*(Synced|Syncing|Sign in|Offline|Not synced|Update needed|\d+ waiting)?\s*$/,
    );
    // "Progress" comes with its page. The links are in the order on the screen.
    await expect(masthead.getByRole('link')).toHaveText(
      name === 'phone'
        ? [/Help/, /Settings/, /Search the dictionary/]
        : [/Search the dictionary/, /Help/, /Settings/],
    );
    await expect(masthead.getByRole('button')).toHaveCount(0);
    await expect(page.getByRole('main')).toHaveCount(1);
    await expect(page.getByRole('navigation', { name: 'Main' }).getByRole('link')).toHaveText([
      'Lessons',
      'Script',
      'Progress',
    ]);
    await expect(h1(page)).toHaveCount(1);
  });

  test(`"Skip to content" is the first control and moves the focus: ${name}`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await openHome(page);
    await page.keyboard.press('Tab');
    await expect(skip(page)).toBeFocused();
    await expect(skip(page)).toBeInViewport();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('main')).toBeFocused();
    await expect(page).toHaveURL('/');
    // The next control is in the page, after the masthead and the tabs.
    await page.keyboard.press('Tab');
    expect(await page.evaluate(() => !!document.activeElement?.closest('main'))).toBe(true);
  });

  test(`in forced colors, only the current tab shows its bar: ${name}`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await page.emulateMedia({ forcedColors: 'active' });
    await openHome(page, '/script');
    const side = viewport === PHONE ? 'top' : 'bottom';
    const bar = (name: 'Lessons' | 'Script') =>
      tab(page, name).evaluate((element, side) => {
        const style = getComputedStyle(element);
        return {
          color: style.getPropertyValue(`border-${side}-color`),
          width: style.getPropertyValue(`border-${side}-width`),
          // Only focus has a full outline (builder requirement 8).
          sides: [style.borderLeftWidth, style.borderRightWidth],
        };
      }, side);
    const canvas = await page.evaluate(() => {
      const probe = document.body.appendChild(document.createElement('div'));
      probe.style.backgroundColor = 'Canvas';
      const color = getComputedStyle(probe).backgroundColor;
      probe.remove();
      return color;
    });
    expect((await bar('Lessons')).color).toBe(canvas);
    const current = await bar('Script');
    expect(current.color).not.toBe(canvas);
    expect(current.width).not.toBe('0px');
    expect(current.sides).toEqual(['0px', '0px']);
  });
}

test('in forced colors, the chosen lesson row has a bar on one side only', async ({ page }) => {
  await page.setViewportSize(DESKTOP);
  await page.emulateMedia({ forcedColors: 'active' });
  await openHome(page);
  await row(page, 'Older sister').click();
  await expect(row(page, 'Older sister')).toHaveAttribute('aria-current', 'true');
  const widths = await row(page, 'Older sister').evaluate((element) => {
    const style = getComputedStyle(element);
    return [style.borderTopWidth, style.borderRightWidth, style.borderLeftWidth];
  });
  expect(widths).toEqual(['0px', '0px', '8px']);
});

for (const [name, viewport, side] of [
  ['phone', PHONE, 'bottom'],
  ['desktop', DESKTOP, 'right'],
] as const) {
  test(`in forced colors, a line separates the lesson panes and the progress bar shows: ${name}`, async ({
    page,
  }) => {
    await page.setViewportSize(viewport);
    await page.emulateMedia({ forcedColors: 'active' });
    await openLesson(page);
    await press(page, 'Start lesson');
    const widths = await page.locator('.stim').evaluate((element) => {
      const style = getComputedStyle(element);
      return { right: style.borderRightWidth, bottom: style.borderBottomWidth };
    });
    expect(widths).toEqual({ right: '0px', bottom: '0px', [side]: '2px' });
    await expect(page.locator('progress')).toHaveCSS('border-top-width', '1px');
  });
}

// Words as wide as the widest words of the course, as test data.
for (const script of ['నమస్కారం', 'ధన్యవాదాలు']) {
  test(`at 320 px with 200% text, ${script} stays on one line in the word list`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 320, height: 640 });
    await openHome(
      page,
      '/',
      rows((record) => {
        if (record.id === 'te-amma') record.script = script;
      }),
    );
    await page.addStyleTag({ content: LARGE_TEXT });
    await page.evaluate(async () => void (await document.fonts.ready));
    const word = page.locator('.words .mid').first();
    await expect(word).toHaveText(script);
    expect(await word.evaluate(lineCount)).toBe(1);
  });
}

// With no voice, a matching step with sounds shows all its words to read.
test('at 320 px with 200% text, the reading version with 3 words does not scroll sideways', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 640 });
  const matching = {
    type: 'matching' as const,
    pairs: ['te-amma', 'te-akka', 'te-anna'],
    left: 'audio' as const,
    right: 'script' as const,
  };
  const steps = [fixture.lesson.steps[1]!, { kind: 'quiz' as const, quiz: matching }];
  const data = withWord('ధన్యవాదాలు');
  await openLesson(page, { voice: false, data: { ...data, lesson: { ...data.lesson, steps } } });
  await press(page, 'Start lesson');
  await press(page, 'Continue');
  await page.addStyleTag({ content: LARGE_TEXT });
  const words = page.locator('ul.items.large .script');
  await expect(words).toHaveCount(3);
  await page.evaluate(async () => void (await document.fonts.ready));
  expect(await words.first().evaluate(lineCount)).toBe(1);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test('at 320 px, a word too long for 20 px scrolls inside its box, on one line', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await openLesson(page, { voice: false, data: withWord('నమస్కారం'.repeat(8), 'te-akka') });
  await goToStep(page, 4);
  await expect.poll(async () => (await measure(page)).size).toBe(20);
  expect(await measure(page)).toMatchObject({ lines: 1, pageFits: true });
  await expect(page.locator('.huge')).toHaveCSS('overflow-x', 'auto');
});

test('the viewport allows pinch zoom', async ({ page }) => {
  await page.goto('/');
  const content = await page.locator('meta[name="viewport"]').getAttribute('content');
  expect(content).not.toMatch(/user-scalable|maximum-scale/);
});

/**
 * The fixture lesson with other script for one word. "te-amma" is the large word of steps 1 and 3,
 * and "te-akka" is the word of step 4, the listening step.
 */
const withWord = (script: string, id = 'te-amma'): LoadedLesson => ({
  ...fixture,
  records: fixture.records.map((record) => (record.id === id ? { ...record, script } : record)),
});

/** The number of lines of the text of an element. */
function lineCount(element: Element) {
  const range = document.createRange();
  range.selectNodeContents(element);
  return new Set([...range.getClientRects()].map((rect) => Math.round(rect.top))).size;
}

/** The large word: its lines, and if it and the page stay inside their width. */
const measure = (page: Page) =>
  page.locator('.huge').evaluate((element) => {
    const range = document.createRange();
    range.selectNodeContents(element);
    const text = range.getBoundingClientRect();
    const box = element.getBoundingClientRect();
    const tops = new Set([...range.getClientRects()].map((rect) => Math.round(rect.top)));
    return {
      lines: tops.size,
      size: parseFloat(getComputedStyle(element).fontSize),
      inside: text.left >= box.left - 1 && text.right <= box.right + 1,
      pageFits: document.documentElement.scrollWidth <= window.innerWidth,
    };
  });

const LARGE_TEXT = 'html { font-size: 200% }';

// Test strings, not course content.
for (const [name, script, lines] of [
  ['a short word', 'అమ్మ', 1],
  ['a long word', 'నమస్కారంనమస్కారం', 1],
  ['a long phrase', 'మీరు ఎలా ఉన్నారు మీ పేరు ఏమిటి', 2],
] as const) {
  test(`at 320 px with 200% text, ${name} stays inside its box`, async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 640 });
    // No voice, so no play button with the word in its label.
    await openLesson(page, { voice: false, data: withWord(script) });
    await press(page, 'Start lesson');
    await page.addStyleTag({ content: LARGE_TEXT });
    // "New words", then the question of a quiz.
    for (const [screen, next] of [
      ['new words', ['Continue', 'Continue']],
      ['quiz', []],
    ] as const) {
      await expect(page.locator('.huge')).toHaveText(script);
      await expect.poll(async () => (await measure(page)).inside).toBe(true);
      const word = await measure(page);
      // The word picker of "New words" shows a very long word at the list size, which does not
      // fit (a separate bead). On the quiz screen, the large word is the only Telugu.
      if (screen === 'quiz') expect(word.pageFits).toBe(true);
      // Telugu is never smaller than 20 px, except for a word that is too long for one line.
      if (script === 'అమ్మ') expect(word.size).toBeGreaterThanOrEqual(20);
      if (lines === 1) expect(word.lines).toBe(1);
      else expect(word.lines).toBeGreaterThanOrEqual(lines);
      for (const label of next) await press(page, label);
    }
  });
}

// With no voice, the listening step shows its word to read.
test('at 320 px, a long word of the reading version stays inside its box', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await openLesson(page, { voice: false, data: withWord('నమస్కారంనమస్కారం', 'te-akka') });
  await goToStep(page, 4);
  await expect.poll(async () => (await measure(page)).inside).toBe(true);
  expect(await measure(page)).toMatchObject({ lines: 1, pageFits: true });
});

test('the large word grows again when the window gets wider', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await openLesson(page, { data: withWord('నమస్కారంనమస్కారం') });
  await press(page, 'Start lesson');
  await expect.poll(async () => (await measure(page)).inside).toBe(true);
  const narrow = (await measure(page)).size;
  await page.setViewportSize(DESKTOP);
  await expect.poll(async () => (await measure(page)).size).toBeGreaterThan(narrow);
  expect((await measure(page)).inside).toBe(true);
});
