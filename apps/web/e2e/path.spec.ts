// The places Learn and Script (docs/design-standard/layout-navigation.md, "Home on a phone" and
// "Home on desktop"): the next-lesson card, the due card, the path of word tiles and the states of
// the page. The "Next" rule is the rule of design/OtherTongue-6l7.32, option B. The focus rules
// are in path-focus.spec.ts. The tiles and the unit headers are in word-path.spec.ts. The letter
// grid of Script and the page of a done lesson follow design/OtherTongue-cdta.1, option B, screens
// 3 and 4b.
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { box, tokenColors } from './lib/computed';
import { contrast } from './lib/contrast';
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
  rows,
  serveCourse,
} from './lib/course';
import { atRest } from './lib/motion';
import { systemColors } from './lib/pixels';
import { waitForServiceWorker } from './lib/service-worker';
import { expectWayBack } from './lib/way-back';

/** The title of the next-lesson card, of the lesson beside the path, or of a message. */
const paneHeading = (page: Page, name: string) =>
  page.getByRole('heading', { level: 2, name, exact: true });
/** The header of a unit. Its name is its text: the unit, its title and its count line. */
const unit = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const WELCOME = 'Welcome. Your first lesson starts with one word.';

/** The page does not scroll sideways. While the bars are pinned, `main` is the part that scrolls. */
const fits = (page: Page) =>
  page.evaluate(() => {
    const main = document.querySelector('main')!;
    return (
      document.documentElement.scrollWidth <= window.innerWidth &&
      main.scrollWidth <= main.clientWidth
    );
  });

for (const [layout, viewport] of [
  ['phone', PHONE],
  ['desktop', DESKTOP],
] as const) {
  test(`on a ${layout}, the next lesson follows the progress`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await openHome(page);
    await expect(h1(page)).toHaveText('Learn');
    await expect(page).toHaveTitle('Learn - Other Tongue');
    await expect(page.getByText(WELCOME)).toBeVisible();
    await expect(paneHeading(page, 'Mother')).toBeVisible();
    await expect(page.getByText('Start here · Unit 1 · Lesson 1 · Speech')).toBeVisible();
    await expect(unit(page, 'Unit 1 Family 3 lessons')).toBeVisible();

    await link(page, 'Open lesson 1').click();
    await expect(page).toHaveURL('/lesson/te-lesson-1');
    await finishCourseLesson(page);

    await expect(page).toHaveURL('/');
    await expect(h1(page)).toHaveText('Learn');
    await expect(h1(page)).toBeFocused();
    await expect(paneHeading(page, 'First letters')).toBeVisible();
    await expect(page.getByText('Next lesson · Unit 1 · Lesson 2 · Script')).toBeVisible();
    await expect(link(page, 'Open next lesson')).toBeVisible();
    await expect(page.getByText(WELCOME)).toHaveCount(0);
    await expect(row(page, 'Mother')).toContainText('Done');
    await expect(row(page, 'First letters')).toContainText('Next');
    await expect(unit(page, 'Unit 1 Family 1 of 3 done')).toBeVisible();
  });
}

// --- A new learner (screen 2n) ------------------------------------------------------------------

test('on a phone, a new learner sees "Open lesson 1" above the place bar', async ({ page }) => {
  // 360 by 740 px, with 100% text.
  await page.setViewportSize(PHONE);
  await openHome(page);
  const open = link(page, 'Open lesson 1');
  await expect(open).toBeVisible();
  await page.evaluate(async () => void (await document.fonts.ready));
  const button = (await open.boundingBox())!;
  const bar = (await page.getByRole('navigation', { name: 'Main' }).boundingBox())!;
  // The bar is pinned at the bottom edge, and the page did not scroll.
  expect(bar.y + bar.height).toBeCloseTo(PHONE.height, 0);
  expect(await page.locator('main').evaluate((main) => main.scrollTop)).toBe(0);
  expect(button.y + button.height).toBeLessThanOrEqual(bar.y);
  await expect(open).toBeInViewport({ ratio: 1 });
});

for (const [layout, viewport] of [
  ['phone', PHONE],
  ['desktop', DESKTOP],
] as const) {
  test(`on a ${layout}, a new learner sees no zero and no empty box`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await openHome(page);
    await expect(row(page, 'Mother')).toBeVisible();
    const main = page.getByRole('main');
    await expect(main).not.toContainText(/\b0\b/);
    await expect(main.getByText('due for review')).toHaveCount(0);
    await expect(main.locator('.uhead-bar')).toHaveCount(0);
    await expect(unit(page, 'Unit 2 More letters 1 lesson')).toBeVisible();
    // "Good to know" takes the place of the due card on desktop only.
    const know = page.getByRole('heading', { level: 2, name: 'Good to know' });
    await expect(know).toHaveCount(layout === 'desktop' ? 1 : 0);
    if (layout === 'desktop') {
      await expect(
        main.getByRole('listitem').filter({ hasText: 'The app works offline.' }),
      ).toBeVisible();
    }

    // The same in the place Script, which has its own first line.
    await place(page, 'Script').click();
    await expect(h1(page)).toHaveText('Script');
    await expect(row(page, 'First letters')).toBeVisible();
    await expect(main).not.toContainText(/\b0\b/);
    await expect(page.getByText(WELCOME)).toHaveCount(0);
    await expect(know).toHaveCount(0);
    await expect(unit(page, 'Unit 1 Family 1 lesson')).toBeVisible();
  });
}

test('a learner who started a lesson is not a new learner', async ({ page }) => {
  await page.setViewportSize(DESKTOP);
  await openHome(page);
  await addEvents(page, [{ type: 'lesson.started', payload: { lessonId: 'te-lesson-1' } }]);
  await expect(link(page, 'Open next lesson')).toBeVisible();
  await expect(page.getByText('Next lesson · Unit 1 · Lesson 1 · Speech')).toBeVisible();
  await expect(page.getByText(WELCOME)).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Good to know' })).toHaveCount(0);
  await expect(unit(page, 'Unit 1 Family 0 of 3 done')).toBeVisible();
});

// --- The next-lesson card -----------------------------------------------------------------------

const card = (page: Page) => page.locator('.ncard');

test('the next-lesson card has the first new word, and the button is its one control', async ({
  page,
}) => {
  await openHome(page);
  await expect(card(page).locator('.ncard-word')).toHaveText('అమ్మ');
  await expect(card(page).locator('.ncard-word')).toHaveAttribute('lang', 'te');
  await expect(card(page).locator('.ncard-help')).toHaveText('amma · mother');
  await expect(card(page).getByRole('link')).toHaveText(['Open lesson 1']);
  await expect(card(page).getByRole('button')).toHaveCount(0);
  // The large letter is a decoration.
  await expect(card(page).locator('.ncard-art')).toHaveAttribute('aria-hidden', 'true');

  await page.getByRole('button', { name: 'Romanization' }).click();
  await expect(card(page).locator('.ncard-help')).toHaveText('mother');
  await expect(row(page, 'Mother')).not.toContainText('amma');
  await page.getByRole('button', { name: 'English' }).click();
  await expect(card(page).locator('.ncard-help')).toHaveCount(0);
  await expect(card(page).locator('.ncard-word')).toHaveText('అమ్మ');
});

test('the card of a draft lesson has the banner of ADR-0012, also with no network', async ({
  page,
  context,
}) => {
  const banner = card(page).getByText('Draft lesson, not yet checked by a native speaker', {
    exact: true,
  });
  await openHome(page, '/script');
  await expect(paneHeading(page, 'First letters')).toBeVisible();
  await expect(banner).toBeVisible();
  await expect(row(page, 'First letters')).toContainText('Draft');

  await waitForServiceWorker(page);
  await page.unroute('**/packs/te-core/**');
  await context.setOffline(true);
  await page.reload();
  await expect(banner).toBeVisible();

  // "More letters" is not a draft.
  await addEvents(page, completed('te-lesson-2'));
  await expect(paneHeading(page, 'More letters')).toBeVisible();
  await expect(banner).toHaveCount(0);
  await expect(card(page).getByRole('link')).toHaveText(['Open script lesson']);
});

for (const width of [320, 360, 1280]) {
  test(`at ${width} px, the word of the card is not smaller with 200% text`, async ({ page }) => {
    await page.setViewportSize({ width, height: 740 });
    await openHome(
      page,
      '/',
      rows((record) => {
        if (record.id === 'te-amma') record.script = 'ధన్యవాదాలు';
      }),
    );
    const word = card(page).locator('.ncard-word');
    await expect(word).toHaveText('ధన్యవాదాలు');
    await page.evaluate(async () => void (await document.fonts.ready));
    const size = () => word.evaluate((element) => parseFloat(getComputedStyle(element).fontSize));
    const normal = await size();
    // At 100% text the word fits its card, and it is on one line.
    expect(await word.evaluate((element) => element.scrollWidth <= element.clientWidth + 1)).toBe(
      true,
    );
    expect(await word.evaluate((element) => element.hasAttribute('tabindex'))).toBe(false);

    await page.addStyleTag({ content: 'html { font-size: 200% }' });
    await expect.poll(size).toBeGreaterThanOrEqual(normal);
    // A word that is now wider than the card scrolls in its own box, and the keyboard can scroll
    // it. The page does not scroll sideways.
    await expect
      .poll(() =>
        word.evaluate(
          (element) =>
            element.scrollWidth <= element.clientWidth + 1 ||
            (element.tabIndex === 0 && getComputedStyle(element).overflowX === 'auto'),
        ),
      )
      .toBe(true);
    expect(await fits(page)).toBe(true);
    expect(await word.evaluate((element) => element.getClientRects().length)).toBe(1);
  });
}

test('with no network, the home screen shows the next lesson and the lesson runs', async ({
  page,
  context,
}) => {
  await openHome(page);
  await waitForServiceWorker(page);
  await page.unroute('**/packs/te-core/**');
  await context.setOffline(true);
  await page.reload();

  await expect(paneHeading(page, 'Mother')).toBeVisible();
  await expect(row(page, 'Mother')).toContainText('Next');
  await link(page, 'Open lesson 1').click();
  await finishCourseLesson(page);
  await expect(paneHeading(page, 'First letters')).toBeVisible();
  await expect(row(page, 'Mother')).toContainText('Done');

  await place(page, 'Script').click();
  await expect(h1(page)).toHaveText('Script');
  await expect(link(page, 'Open script lesson')).toBeVisible();

  await page.reload();
  await expect(h1(page)).toHaveText('Script');
  await expect(paneHeading(page, 'First letters')).toBeVisible();
});

test('the script path lists the script lessons only, and does not need the others', async ({
  page,
}) => {
  await openHome(page);
  await place(page, 'Script').click();
  await expect(page).toHaveURL('/script');
  await expect(page).toHaveTitle('Script - Other Tongue');
  await expect(row(page, 'First letters')).toContainText('Next');
  await expect(row(page, 'Mother')).toHaveCount(0);
  await expect(row(page, 'Older sister')).toHaveCount(0);
  await expect(unit(page, 'Unit 1 Family 1 lesson')).toBeVisible();
  await unit(page, 'Unit 2 More letters 1 lesson').click();
  await expect(row(page, 'More letters')).toBeVisible();

  // Nothing is locked.
  await link(page, 'Open script lesson').click();
  await expect(page).toHaveURL('/lesson/te-lesson-2');
});

test('with "English" off, a letter keeps its name, also for a screen reader', async ({ page }) => {
  await openHome(page, '/script');
  const grid = page.locator('.letters');
  await page.getByRole('button', { name: 'English' }).click();
  await page.getByRole('button', { name: 'Romanization' }).click();

  // The card of the place Script has the letters of the lesson.
  await expect(card(page).locator('.ncard-word')).toHaveText('అ ఆ');
  await expect(card(page).locator('.ncard-help')).toHaveText('short a, long a');
  await expect(grid.getByRole('listitem').first()).toHaveText(/అ\s*short a\s*Not yet/);
  await expect(grid).toContainText('long a');

  // The page of a lesson has the same rule.
  await page.setViewportSize(PHONE);
  await row(page, 'First letters').click();
  await expect(page.locator('.words')).toMatchAriaSnapshot(`
    - list:
      - listitem: అ short a
      - listitem: ఆ long a
  `);

  // A word is not a letter: "English" hides its meaning.
  await place(page, 'Learn').click();
  await expect(card(page).locator('.ncard-word')).toHaveText('అమ్మ');
  await expect(card(page).locator('.ncard-help')).toHaveCount(0);
  await row(page, 'Mother').click();
  await expect(page.locator('.words')).toHaveText('అమ్మ');
  await page.goBack();

  // The switches are saved, and the lesson player shares them.
  await page.reload();
  await expect(page.getByRole('button', { name: 'English' })).toHaveAttribute(
    'aria-pressed',
    'false',
  );
  await link(page, 'Open lesson 1').click();
  await expect(page.getByRole('button', { name: 'English' })).toHaveAttribute(
    'aria-pressed',
    'false',
  );
});

/** A review of `itemRef` that was answered long ago, so its card is due. */
const reviewed = (itemRef: string, lessonId: string) => ({
  type: 'srs.reviewed',
  occurredAt: '2026-01-01T10:00:00.000Z',
  payload: {
    itemRef,
    quizType: 'recognition',
    promptFacet: 'script',
    answerFacet: 'gloss',
    grade: 'correct',
    lessonId,
  },
});

const quizCourse = () =>
  rows((row) => {
    if (row.id !== 'te-lesson-1') return;
    row.steps = [
      {
        kind: 'quiz',
        quiz: {
          type: 'recognition',
          target: 'te-amma',
          prompt: 'script',
          answer: 'gloss',
          choices: ['te-akka'],
        },
      },
    ];
  });

/** The whole text of the due card. */
const dueBox = (page: Page) => page.getByRole('paragraph').filter({ hasText: 'due for review' });

test('the home screen counts the due reviews, also with no network', async ({ page, context }) => {
  await openHome(page, '/', quizCourse());
  await expect(page.getByText('due for review')).toHaveCount(0);
  await addEvents(page, [...completed('te-lesson-1'), reviewed('te-amma', 'te-lesson-1')]);
  const text = '1 item is due for review. Your next lesson starts with up to 10 of them.';
  await expect(dueBox(page)).toHaveText(text);
  // The count is a fact: the card has no control. The short review is not in this version.
  await expect(dueBox(page).getByRole('button')).toHaveCount(0);
  await expect(dueBox(page).getByRole('link')).toHaveCount(0);

  await waitForServiceWorker(page);
  await page.unroute('**/packs/te-core/**');
  await context.setOffline(true);
  await page.reload();
  await expect(dueBox(page)).toHaveText(text);
});

test('with no "Next", the due box does not name a next lesson', async ({ page }) => {
  await openHome(page, '/', quizCourse());
  // The last lesson of each strand is done, so no strand offers a lesson.
  await addEvents(page, [
    ...completed('te-lesson-1', 'te-lesson-3', 'te-lesson-4'),
    reviewed('te-amma', 'te-lesson-1'),
  ]);
  await expect(paneHeading(page, 'No next lesson')).toBeVisible();
  await expect(dueBox(page)).toHaveText(
    '1 item is due for review. Reviews come inside lessons. Open or practice a lesson, and it starts with up to 10 of them.',
  );

  await addEvents(page, completed('te-lesson-2'));
  await expect(paneHeading(page, 'All lessons done')).toBeVisible();
  await expect(dueBox(page)).toHaveText(
    '1 item is due for review. Reviews come inside lessons. Practice a lesson again, and it starts with up to 10 of them.',
  );
});

test('the course does not wait for a voice list that never arrives', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'speechSynthesis', {
      configurable: true,
      value: { getVoices: () => [], addEventListener: () => {}, removeEventListener: () => {} },
    });
  });
  // With the clock stopped, the 2 second wait for the voice list ends only when the test says so.
  await page.clock.install();
  await openHome(page, '/', quizCourse());
  await page.clock.pauseAt(Date.now() + 60_000);
  await addEvents(page, [...completed('te-lesson-1'), reviewed('te-amma', 'te-lesson-1')]);

  await expect(paneHeading(page, 'First letters')).toBeVisible();
  await expect(page.getByText('due for review')).toHaveCount(0);
  await page.clock.runFor(2000);
  await expect(page.getByText('1 item is due for review.')).toBeVisible();
});

test('a letter tile says if the letter is in review', async ({ page }) => {
  await openHome(page, '/script');
  await addEvents(page, [reviewed('te-a', 'te-lesson-2')]);
  const tiles = page.locator('.letters').getByRole('listitem');
  await expect(tiles.nth(0)).toHaveText(/short a\s*a\s*In review/);
  await expect(tiles.nth(1)).toHaveText(/long a\s*aa\s*Not yet in review/);
});

const letterCells = (page: Page) => page.locator('.letters').getByRole('listitem');

for (const colorScheme of ['light', 'dark'] as const) {
  test(`a letter cell shows its state with words, a mark and its edge (${colorScheme})`, async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme });
    await page.setViewportSize(PHONE);
    await openHome(page, '/script');
    await addEvents(page, [reviewed('te-a', 'te-lesson-2')]);
    await expect(letterCells(page)).toHaveCount(3);
    const [on, off] = [letterCells(page).nth(0), letterCells(page).nth(1)];
    const [accent, soft, card, line, text, muted] = await tokenColors(
      page,
      '--s-color-accent',
      '--s-color-accent-soft',
      '--s-color-card',
      '--s-color-line',
      '--s-color-text',
      '--s-color-text-muted',
    );

    // In review: the fill, the edge, the check mark and the words.
    await expect(on).toHaveCSS('background-color', soft!);
    await expect(on).toHaveCSS('border-top-color', accent!);
    await expect(on.locator('svg')).toHaveAttribute('aria-hidden', 'true');
    await expect(on.locator('.small')).toHaveCSS('color', text!);
    expect(contrast(text!, soft!)).toBeGreaterThanOrEqual(4.5);
    // Not yet: the plain cell, with no mark.
    await expect(off).toHaveCSS('background-color', card!);
    await expect(off).toHaveCSS('border-top-color', line!);
    await expect(off).toHaveCSS('border-top-style', 'solid');
    await expect(off.locator('svg')).toHaveCount(0);
    await expect(off.locator('.small')).toHaveCSS('color', muted!);
    // The state line has all its words in view, in the cell. No word is for a screen reader only.
    await expect(off.locator('.small')).toHaveText('Not yet in review');
    await expect(off.locator('.visually-hidden')).toHaveCount(0);
    const [cell, state] = [await box(off), await box(off.locator('.small'))];
    expect(state.x).toBeGreaterThanOrEqual(cell.x);
    expect(state.x + state.width).toBeLessThanOrEqual(cell.x + cell.width);
    expect(state.y + state.height).toBeLessThanOrEqual(cell.y + cell.height);
    expect(contrast(muted!, card!)).toBeGreaterThanOrEqual(4.5);

    // Each cell is a box of its own: the cells have a gap of 8 px, and each has the round shape.
    const [first, second] = [await box(on), await box(off)];
    expect(second.x - (first.x + first.width)).toBeCloseTo(8, 0);
    expect(first.y).toBe(second.y);
    await expect(on).toHaveCSS('border-top-left-radius', '22px');
    // A column is 6.25rem wide or more.
    expect(first.width).toBeGreaterThanOrEqual(100);
    // The letter has its language and the size of the grid.
    await expect(on.locator('[lang="te"]')).toHaveCSS('font-size', '40px');
  });
}

test('the letters are below the path on a phone, and the side column on desktop', async ({
  page,
}) => {
  await page.setViewportSize(PHONE);
  await openHome(page, '/script');
  const heading = page.getByRole('heading', { level: 2, name: 'Letters', exact: true });
  // The tile of the open unit, and the header of the last unit.
  const tile = row(page, 'First letters');
  const lastUnit = unit(page, 'Unit 2 More letters 1 lesson');
  const card = link(page, 'Open script lesson');
  await expect(heading).toBeVisible();
  // Phone: the card, the path, then the letters, in one column.
  expect((await box(heading)).y).toBeGreaterThan((await box(lastUnit)).y);
  expect((await box(lastUnit)).y).toBeGreaterThan((await box(tile)).y);
  expect((await box(tile)).y).toBeGreaterThan((await box(card)).y);
  expect((await box(letterCells(page).first())).x).toBeLessThan(40);
  // The page scrolls in `main` only: the letters do not make the document taller. The live
  // regions after the app add 1 px today (bead OtherTongue-b9ae).
  await expect(letterCells(page).last()).toContainText('Not yet in review');
  expect(await page.evaluate(() => document.documentElement.scrollHeight)).toBeLessThanOrEqual(
    PHONE.height + 1,
  );

  await page.setViewportSize(DESKTOP);
  // The change of layout makes each part again: measure the parts of the desktop layout.
  await expect(page.locator('.home.wide')).toBeVisible();
  await expect(heading).toBeVisible();
  // Desktop: the letters start beside the card, right of the path.
  const header = await box(lastUnit);
  expect((await box(heading)).x).toBeGreaterThan(header.x + header.width);
  expect((await box(heading)).y).toBeLessThan((await box(tile)).y);
  expect(await fits(page)).toBe(true);
});

test('with forced colors, a letter that is in review has an edge of its own', async ({ page }) => {
  await page.emulateMedia({ forcedColors: 'active' });
  await openHome(page, '/script');
  await addEvents(page, [reviewed('te-a', 'te-lesson-2')]);
  const { Highlight: highlight, CanvasText: canvasText } = await systemColors(page);
  await expect(letterCells(page).nth(0)).toHaveCSS('border-top-color', highlight);
  await expect(letterCells(page).nth(1)).toHaveCSS('border-top-color', canvasText);
  await expect(letterCells(page).nth(0)).toContainText('In review');
});

test('with no "Next", the screen says what is left', async ({ page }) => {
  await openHome(page);
  // The last lesson of each strand is done, so no strand offers a lesson.
  await addEvents(page, completed('te-lesson-3', 'te-lesson-4'));
  await expect(paneHeading(page, 'No next lesson')).toBeVisible();
  await expect(page.getByText('2 lessons are not done. Open them from the path.')).toBeVisible();
  await expect(unit(page, 'Unit 1 Family 1 of 3 done')).toBeVisible();

  // The place "Script" still offers the script lesson that was never done.
  await place(page, 'Script').click();
  await expect(paneHeading(page, 'First letters')).toBeVisible();

  await addEvents(page, completed('te-lesson-1', 'te-lesson-2'));
  await expect(paneHeading(page, 'All script lessons done')).toBeVisible();
  await expect(
    page.getByText('You did all 2 script lessons that are in the app now.'),
  ).toBeVisible();
  await place(page, 'Learn').click();
  await expect(paneHeading(page, 'All lessons done')).toBeVisible();
});

test('with no "Next" on the script path after a reset, it says how many are not done', async ({
  page,
}) => {
  await openHome(page, '/script');
  await addEvents(page, [
    ...completed('te-lesson-2', 'te-lesson-4'),
    { type: 'lesson.reset', payload: { lessonId: 'te-lesson-2' } },
  ]);
  await expect(paneHeading(page, 'No next script lesson')).toBeVisible();
  await expect(page.getByText('1 script lesson is not done. Open it from the path.')).toBeVisible();
  await expect(unit(page, 'Unit 1 Family 0 of 1 done')).toBeVisible();
});

test('a lesson that is not "Next" shows its state and opens', async ({ page }) => {
  await openHome(page);
  await addEvents(page, completed('te-lesson-1'));
  await row(page, 'Mother').click();
  await expect(page).toHaveURL('/lessons/te-lesson-1');
  await expect(paneHeading(page, 'Mother')).toBeFocused();
  await expect(page.getByText(/^Done · 1 time · last activity /)).toBeVisible();
  await expect(row(page, 'Mother')).toContainText('Done');
  await expect(link(page, 'Open lesson')).toHaveCount(0);
  await link(page, 'Practice again').click();
  await expect(page).toHaveURL('/lesson/te-lesson-1');
});

/** The words of the links and the buttons of `part`, in the order of the page. */
const controls = (part: Locator) =>
  part
    .locator('a, button')
    .evaluateAll((list) => list.map((control) => control.textContent!.replace(/\s+/g, ' ').trim()));

for (const colorScheme of ['light', 'dark'] as const) {
  test(`on a phone, the page of a lesson has the way back, then one card with its state and its actions (${colorScheme})`, async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme });
    await page.setViewportSize(PHONE);
    await openHome(page);
    await addEvents(page, completed('te-lesson-1'));
    await row(page, 'Mother').click();
    // The title has the focus also while the file of the lesson page loads, so wait for the card.
    await expect(link(page, 'Practice again')).toBeVisible();
    const title = page.getByRole('heading', { level: 1, name: 'Mother', exact: true });
    await expect(title).toBeFocused();
    await expect(page).toHaveTitle('Mother - Other Tongue');

    // The way back is the first control. Then the card: the title, the switches and the actions.
    expect((await controls(page.getByRole('main'))).slice(0, 5)).toEqual([
      'Back to the path',
      'Romanization',
      'English',
      'Practice again',
      'Start again from scratch',
    ]);
    const back = page.getByRole('button', { name: 'Back to the path' });
    await expectWayBack(page, back);
    const card = page.locator('.plain-card');
    await expect(card.locator('.kicker')).toHaveText('Unit 1 · Lesson 1 · Speech');
    expect((await box(back)).y).toBeLessThan((await box(card)).y);
    // The lesson title has the size of a lesson title, also as the heading of the page.
    await expect(title).toHaveCSS('font-size', '22px');

    // The state is a tag with the check mark, then the facts, in one sentence.
    const tag = card.locator('.state-tag');
    await expect(tag).toHaveText('Done');
    await expect(tag.locator('svg')).toHaveAttribute('aria-hidden', 'true');
    const [ok, okFill] = await tokenColors(page, '--c-color-ok', '--c-color-ok-fill');
    await expect(tag).toHaveCSS('color', ok!);
    await expect(tag).toHaveCSS('background-color', okFill!);
    expect(contrast(ok!, okFill!)).toBeGreaterThanOrEqual(4.5);
    await expect(page.getByText(/^Done · 1 time · last activity /)).toBeVisible();

    // The word, then its helpers in the same row.
    const word = card.locator('.words [lang="te"]').first();
    const help = card.locator('.word-help');
    await expect(word).toHaveText('అమ్మ');
    await expect(help).toHaveText(/amma\s*mother/);
    expect((await box(help)).x).toBeGreaterThan((await box(word)).x + (await box(word)).width);

    // Each action has the width of its label, and it is a target of 48 px or more. The main
    // action is first, and each action has its note below it.
    const practice = link(page, 'Practice again');
    const again = page.getByRole('button', { name: 'Start again from scratch' });
    for (const action of [practice, again, back]) {
      expect((await box(action)).height).toBeGreaterThanOrEqual(48);
      expect((await box(action)).width).toBeLessThan((await box(card)).width - 40);
    }
    const [accent, onAccent] = await tokenColors(page, '--s-color-accent', '--s-color-on-accent');
    await expect(practice).toHaveCSS('background-color', accent!);
    await expect(practice).toHaveCSS('color', onAccent!);
    await expect(again).toHaveCSS('border-top-width', '2px');
    expect((await box(again)).y).toBeGreaterThan((await box(practice)).y);
    await expect(practice).toHaveAccessibleDescription(/^Runs it again\./);
    await expect(again).toHaveAccessibleDescription(/^Marks it not done\./);

    // The page of the next lesson has no state line.
    await back.click();
    await row(page, 'First letters').click();
    await expect(link(page, 'Open next lesson')).toBeVisible();
    await expect(card.locator('.state-tag')).toHaveCount(0);
    // A lesson that is not done has the plain tag and the one button, in the same card.
    await back.click();
    await row(page, 'Older sister').click();
    await expect(card.locator('.state-tag')).toHaveText('Not started');
    await expect(card.locator('.state-tag svg')).toHaveCount(0);
    const [text, plain] = await tokenColors(page, '--s-color-text', '--s-color-card');
    await expect(card.locator('.state-tag')).toHaveCSS('color', text!);
    await expect(card.locator('.state-tag')).toHaveCSS('background-color', plain!);
    await expect(link(page, 'Open lesson')).toHaveCSS('background-color', accent!);
  });
}

test('on desktop, a done lesson shows in a card beside the path, and its tile is the current tile', async ({
  page,
}) => {
  await page.setViewportSize(DESKTOP);
  await openHome(page);
  await addEvents(page, completed('te-lesson-1'));
  const tile = row(page, 'Mother');
  await tile.click();
  await page.mouse.move(0, 0);
  // The title has the focus also while the file of the lesson page loads, so wait for the card.
  await expect(link(page, 'Practice again')).toBeVisible();
  await expect(paneHeading(page, 'Mother')).toBeFocused();
  await expect(h1(page)).toHaveText('Learn');
  const card = page.locator('.plain-card').filter({ has: paneHeading(page, 'Mother') });
  // Beside the path: the card is right of the tile.
  expect((await box(card)).x).toBeGreaterThan((await box(tile)).x + (await box(tile)).width);
  // The helper switches of the page are above the path. The card has the actions, then the way
  // back.
  expect(await controls(card)).toEqual([
    'Practice again',
    'Start again from scratch',
    // The dialog of the reset, which is closed.
    'Cancel',
    'Start again from scratch',
    'Back to the path',
  ]);
  await expect(card.locator('.state-tag')).toHaveText('Done');
  // The tile of the lesson is the current tile: it has the fill of the state "Current".
  const [accent, onAccent] = await tokenColors(page, '--s-color-accent', '--s-color-on-accent');
  await expect(tile).toHaveAttribute('aria-current', 'true');
  await expect(tile).toHaveCSS('background-color', accent!);
  await expect(tile).toHaveCSS('color', onAccent!);
  // The tile of the next lesson is not the current tile: the next lesson has its card.
  await row(page, 'First letters').click();
  await page.mouse.move(0, 0);
  await expect(page.locator('main [aria-current]')).toHaveCount(0);
  await expect(tile).not.toHaveCSS('background-color', accent!);
});

// The page of a lesson is a file of its own. The service worker has it, so these tests block the
// service worker to make the file fail.
test.describe('the file of the lesson page', () => {
  test.use({ serviceWorkers: 'block' });

  for (const [layout, viewport, level] of [
    ['phone', PHONE, 1],
    ['desktop', DESKTOP, 2],
  ] as const) {
    test(`on a ${layout}, a lesson that cannot load says so, and "Try again" shows it`, async ({
      page,
    }) => {
      await page.setViewportSize(viewport);
      let fail = true;
      await page.route('**/assets/LessonPage-*.js', (route) =>
        fail ? route.abort() : route.continue(),
      );
      await openHome(page);
      await row(page, 'Older sister').click();
      const title = page.getByRole('heading', { level, name: 'Older sister', exact: true });
      const problem = page.getByRole('alert').filter({ hasText: 'This lesson could not load.' });
      await expect(problem).toBeVisible();
      await expect(title).toBeFocused();
      await expect(page.getByRole('button', { name: 'Back to the path' })).toBeVisible();

      fail = false;
      await page.getByRole('button', { name: 'Try again' }).click();
      await expect(link(page, 'Open lesson')).toBeVisible();
      await expect(problem).toHaveCount(0);
      await expect(title).toBeFocused();
    });
  }

  test('a file that arrives after "Back to the path" leaves the focus on the tile', async ({
    page,
  }) => {
    await page.setViewportSize(PHONE);
    let release = () => {};
    const held = new Promise<void>((resolve) => (release = resolve));
    await page.route('**/assets/LessonPage-*.js', async (route) => {
      await held;
      await route.continue();
    });
    await openHome(page);
    await row(page, 'Older sister').click();
    // The title of the lesson shows while the file loads, and it has the focus.
    await expect(
      page.getByRole('heading', { level: 1, name: 'Older sister', exact: true }),
    ).toBeFocused();
    await expect(link(page, 'Open lesson')).toHaveCount(0);
    await expect(page.getByRole('alert')).toHaveCount(0);

    await page.getByRole('button', { name: 'Back to the path' }).click();
    await expect(row(page, 'Older sister')).toBeFocused();
    const arrived = page.waitForResponse('**/assets/LessonPage-*.js');
    release();
    // The app has the file when the page can import it one more time.
    const address = (await arrived).url();
    await page.evaluate(`import(${JSON.stringify(address)}).then(() => undefined)`);
    await expect(row(page, 'Older sister')).toBeFocused();
    // The lesson then shows at once.
    await row(page, 'Older sister').click();
    await expect(link(page, 'Open lesson')).toBeVisible();
  });
});

test('loading, then an error that takes the focus, then "Try again"', async ({ page }) => {
  let release = () => {};
  const held = new Promise<void>((resolve) => (release = resolve));
  await page.route('**/packs/te-core/**', async (route) => {
    await held;
    await route.fulfill({ status: 503 });
  });
  await page.goto('/');
  await expect(page.getByRole('status').filter({ hasText: 'Loading' })).toHaveText(
    'Loading your lessons…',
  );
  release();

  const error = page.getByRole('heading', { name: 'The lessons could not load' });
  await expect(error).toBeFocused();
  await expect(page.getByRole('alert')).toHaveCount(0);
  await expect(page).toHaveTitle('Lessons could not load - Other Tongue');
  await page.keyboard.press('Tab');
  await expect(page.getByRole('button', { name: 'Try again' })).toBeFocused();

  await page.unroute('**/packs/te-core/**');
  let answer = () => {};
  const waiting = new Promise<void>((resolve) => (answer = resolve));
  await serveCourse(page);
  // The last route runs first: it holds the pack until the test has looked at the focus.
  await page.route('**/packs/te-core/**', async (route) => {
    await waiting;
    await route.fallback();
  });
  await page.keyboard.press('Enter');
  // The button is gone while the app loads, so the heading has the focus.
  await expect(page.getByRole('status').filter({ hasText: 'Loading' })).toHaveText(
    'Loading your lessons…',
  );
  await expect(h1(page)).toBeFocused();
  answer();
  await expect(link(page, 'Open lesson 1')).toBeVisible();
  await expect(h1(page)).toHaveText('Learn');
  await expect(h1(page)).toBeFocused();
});

test('a pack with no lessons shows an empty state', async ({ page }) => {
  await serveCourse(
    page,
    rows().filter((r) => r.type === 'lexeme'),
  );
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'No lessons yet' })).toBeVisible();
  await page.getByRole('button', { name: 'Check again' }).click();
  await expect(page.getByRole('heading', { name: 'No lessons yet' })).toBeVisible();
  await expect(h1(page)).toBeFocused();
  await place(page, 'Script').click();
  await expect(page.getByRole('heading', { name: 'No script lessons yet' })).toBeVisible();
});

// --- Accessibility ------------------------------------------------------------------------------

const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

async function scan(page: Page, screen: string) {
  const results = await new AxeBuilder({ page: await atRest(page) }).withTags(TAGS).analyze();
  const violations = results.violations.flatMap((v) =>
    v.nodes.map((node) => `${screen}: ${v.id}: ${node.target.join(' ')} (${v.helpUrl})`),
  );
  expect(violations).toEqual([]);
  // Telugu text with no `lang="te"` on it or above it.
  const unmarked = await page.evaluate(() => {
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    const found: string[] = [];
    while (walker.nextNode()) {
      const node = walker.currentNode;
      if (!/[\u0C00-\u0C7F]/.test(node.textContent ?? '')) continue;
      if (node.parentElement?.closest('[lang]')?.getAttribute('lang') !== 'te') {
        found.push(node.textContent!);
      }
    }
    return found;
  });
  expect(unmarked, screen).toEqual([]);
}

for (const colorScheme of ['light', 'dark'] as const) {
  for (const [layout, viewport] of [
    ['phone', PHONE],
    ['desktop', DESKTOP],
  ] as const) {
    test(`no axe violations, ${layout}, ${colorScheme}`, async ({ page }) => {
      await page.emulateMedia({ colorScheme });
      await page.setViewportSize(viewport);
      await openHome(page);
      await scan(page, 'first run');
      await addEvents(page, completed('te-lesson-1'));
      await expect(h1(page)).toHaveText('Learn');
      await scan(page, 'lessons');
      await row(page, 'Mother').click();
      await expect(link(page, 'Practice again')).toBeVisible();
      await scan(page, 'one lesson');
      await page.getByRole('button', { name: 'Start again from scratch' }).first().click();
      await expect(page.getByRole('dialog')).toBeVisible();
      await scan(page, 'reset dialog');
      await page.getByRole('button', { name: 'Cancel' }).click();
      await place(page, 'Script').click();
      await expect(h1(page)).toHaveText('Script');
      await scan(page, 'script');
      await addEvents(page, completed('te-lesson-2', 'te-lesson-3', 'te-lesson-4'));
      await expect(page.getByRole('heading', { name: 'All script lessons done' })).toBeVisible();
      await scan(page, 'all done');
    });
  }
}

test('no axe violations on the load error', async ({ page }) => {
  await page.route('**/packs/te-core/**', (route) => route.fulfill({ status: 503 }));
  await page.goto('/');
  await expect(page.getByRole('button', { name: 'Try again' })).toBeVisible();
  await scan(page, 'load error');
});

for (const [name, viewport] of [
  ['320 px wide', { width: 320, height: 640 }],
  ['landscape phone', { width: 740, height: 360 }],
  ['desktop', DESKTOP],
] as const) {
  test(`with 200% text and wider text spacing, nothing goes off the side: ${name}`, async ({
    page,
  }) => {
    await page.setViewportSize(viewport);
    await openHome(page);
    await page.addStyleTag({
      content: `html { font-size: 200% }
        * { line-height: 1.5 !important; letter-spacing: 0.12em !important;
            word-spacing: 0.16em !important }`,
    });
    expect(await fits(page)).toBe(true);
    await row(page, 'Mother').click();
    // On a narrow screen this opens the page of the lesson: measure it with its card. On desktop
    // the next lesson already has its card.
    if (viewport !== DESKTOP) await expect(lessonCard(page)).toBeVisible();
    expect(await fits(page)).toBe(true);
    await place(page, 'Script').click();
    await expect(h1(page)).toHaveText('Script');
    expect(await fits(page)).toBe(true);
  });
}

/** The card of the lesson that shows: the card that has the word list. */
const lessonCard = (page: Page) =>
  page.locator('.plain-card').filter({ has: page.locator('.words') });
const listWord = (page: Page) => page.locator('.words [lang="te"]').first();
const fontSize = (part: Locator) =>
  part.evaluate((element) => parseFloat(getComputedStyle(element).fontSize));
/** `part` does not go out of the sides of `outer`. A part of a pixel is a rounding error. */
const inSides = async (part: Locator, outer: Locator) => {
  const [inner, around] = [await box(part), await box(outer)];
  return inner.x >= around.x - 0.5 && inner.x + inner.width <= around.x + around.width + 0.5;
};

for (const [name, viewport] of [
  ['320 px wide', { width: 320, height: 640 }],
  // The desktop layout near its smallest width: the side column is narrow there.
  ['1000 px wide', { width: 1000, height: 700 }],
  ['desktop', DESKTOP],
] as const) {
  test(`with 200% text and wider text spacing, a done lesson and the letters stay in the page: ${name}`, async ({
    page,
  }) => {
    await page.setViewportSize(viewport);
    await openHome(page);
    await addEvents(page, [
      ...completed('te-lesson-1'),
      { type: 'lesson.started', payload: { lessonId: 'te-lesson-3' } },
      reviewed('te-a', 'te-lesson-2'),
    ]);
    await row(page, 'Mother').click();
    await expect(link(page, 'Practice again')).toBeVisible();
    const word = listWord(page);
    // The size of a word of a list at 100% text: --c-script-size-list.
    expect(await fontSize(word)).toBe(30);

    await page.addStyleTag({
      content: `html { font-size: 200% }
        * { line-height: 1.5 !important; letter-spacing: 0.12em !important;
            word-spacing: 0.16em !important }`,
    });
    const card = lessonCard(page);
    const back = page.getByRole('button', { name: 'Back to the path' });
    expect(await fits(page)).toBe(true);
    for (const action of [
      link(page, 'Practice again'),
      page.getByRole('button', { name: 'Start again from scratch' }),
    ]) {
      expect(await inSides(action, card)).toBe(true);
    }
    expect(await inSides(back, page.getByRole('main'))).toBe(true);
    // The word of the list is not smaller than at 100% text. It is whole, on one line, in the
    // card.
    expect(await fontSize(word)).toBeGreaterThanOrEqual(30);
    expect(await inSides(word, card)).toBe(true);
    expect(
      await word.evaluate((element) => {
        const range = document.createRange();
        range.selectNodeContents(element);
        return range.getClientRects().length;
      }),
    ).toBe(1);
    await expect(card.locator('.state-tag')).toHaveText('Done');
    expect(await inSides(card.locator('.state-tag'), card)).toBe(true);

    // The longest state: its tag is wider than a narrow card, so it uses 2 lines.
    await back.click();
    await row(page, 'Older sister').click();
    await expect(card.locator('.state-tag')).toHaveText('Started, not finished');
    expect(await inSides(card.locator('.state-tag'), card)).toBe(true);
    expect(await fits(page)).toBe(true);

    await place(page, 'Script').click();
    await expect(h1(page)).toHaveText('Script');
    await expect(letterCells(page)).toHaveCount(3);
    expect(await fits(page)).toBe(true);
    for (const cell of await letterCells(page).all()) {
      expect(await inSides(cell, page.getByRole('main'))).toBe(true);
      // "In review" or "Not yet in review" is in its cell.
      expect(await inSides(cell.locator('.small'), cell)).toBe(true);
    }
  });
}

// The widest word of the course today (e2e/lib/course-words.ts). In the narrow side column, the
// list has less room than the word needs at its smallest size.
const WIDEST = 'ఎనిమిదొందలు';

test('at 1000 px with 200% text, a word that is wider than the list keeps its size and scrolls in its box', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1000, height: 700 });
  await openHome(
    page,
    '/',
    rows((record) => {
      if (record.id === 'te-amma') record.script = WIDEST;
    }),
  );
  await addEvents(page, completed('te-lesson-1'));
  await row(page, 'Mother').click();
  await expect(link(page, 'Practice again')).toBeVisible();
  const word = listWord(page);
  await expect(word).toHaveText(WIDEST);
  await page.evaluate(async () => void (await document.fonts.ready));
  // At 100% text the word fits the list, and its box takes no focus.
  expect(await fontSize(word)).toBe(30);
  expect(await word.evaluate((element) => element.scrollWidth <= element.clientWidth + 1)).toBe(
    true,
  );
  expect(await word.evaluate((element) => element.hasAttribute('tabindex'))).toBe(false);

  await page.addStyleTag({ content: 'html { font-size: 200% }' });
  // The box of the word scrolls, and the keyboard can scroll it. The page does not scroll
  // sideways.
  await expect
    .poll(() =>
      word.evaluate(
        (element) =>
          element.scrollWidth > element.clientWidth + 1 &&
          element.tabIndex === 0 &&
          getComputedStyle(element).overflowX === 'auto',
      ),
    )
    .toBe(true);
  expect(await fontSize(word)).toBe(30);
  expect(await word.evaluate((element) => element.getClientRects().length)).toBe(1);
  expect(await inSides(word, lessonCard(page))).toBe(true);
  expect(await fits(page)).toBe(true);
  await word.focus();
  await page.keyboard.press('ArrowRight');
  await expect.poll(() => word.evaluate((element) => element.scrollLeft)).toBeGreaterThan(0);
});

test('the way back has a thicker underline on hover, and when pressed with reduced motion', async ({
  page,
}) => {
  await page.setViewportSize(PHONE);
  await openHome(page);
  await row(page, 'Mother').click();
  const back = page.getByRole('button', { name: 'Back to the path' });
  await page.mouse.move(0, 0);
  await expect(back).toHaveCSS('text-decoration-line', 'underline');
  await expect(back).toHaveCSS('text-decoration-thickness', 'auto');
  await back.hover();
  await expect(back).toHaveCSS('text-decoration-thickness', '2px');

  // With reduced motion, the pressed button does not change size. It has the hover look.
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.mouse.down();
  await expect(back).toHaveCSS('transform', 'none');
  await expect(back).toHaveCSS('text-decoration-thickness', '2px');
  // The pointer leaves the button before it goes up, so this is no click.
  await page.mouse.move(0, 0);
  await page.mouse.up();
  await expect(back).toBeVisible();
});

// A place bar that is not pinned and "Report a problem" follow the page. Where the page grows or shrinks at a
// change of state, they must not move on the first screen.
for (const [name, path, result] of [
  ['the list arrives', '/', 'list'],
  ['the progress arrives', '/progress', 'progress'],
  ['a lesson page arrives', '/lessons/te-lesson-1', 'lesson'],
  ['the pack has no lessons', '/', 'empty'],
  ['the first load fails', '/', 'error'],
  ['the first load of a lesson page fails', '/lessons/te-lesson-1', 'error'],
] as const) {
  test(`on a phone, the page does not shift when ${name}`, async ({ page }) => {
    await page.setViewportSize(PHONE);
    await page.addInitScript(() => {
      const marks = window as unknown as { otShift: number };
      marks.otShift = 0;
      new PerformanceObserver((list) => {
        for (const entry of list.getEntries() as (PerformanceEntry & { value: number })[])
          marks.otShift += entry.value;
      }).observe({ type: 'layout-shift', buffered: true });
    });
    const painted = () =>
      page.evaluate(
        () => new Promise((done) => requestAnimationFrame(() => setTimeout(done, 100))),
      );
    await serveCourse(
      page,
      rows().filter((r) => result !== 'empty' || r.type === 'lexeme'),
    );
    let release!: () => void;
    const held = new Promise<void>((done) => (release = done));
    await page.route('**/packs/*/manifest.json', async (route) => {
      await held;
      await (result === 'error' ? route.abort() : route.fallback());
    });

    await page.goto(path);
    await expect(
      page.getByText(result === 'progress' ? 'Loading your progress…' : 'Loading your lessons…'),
    ).toBeVisible();
    await painted();
    release();
    const arrived = {
      list: row(page, 'Mother'),
      progress: page.getByRole('heading', { name: 'Answers by skill' }),
      lesson: page.getByRole('heading', { level: 1, name: 'Mother' }),
      empty: page.getByRole('heading', { name: 'No lessons yet' }),
      error: page.getByRole('button', { name: 'Try again' }),
    }[result];
    await expect(arrived).toBeVisible();
    await painted();

    const shift = await page.evaluate(() => (window as unknown as { otShift: number }).otShift);
    expect(shift).toBeLessThan(0.1);
  });
}
