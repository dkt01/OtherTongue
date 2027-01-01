// Forced colors (Windows contrast themes) with the token files: design standard, chapter 4
// "Forced colors" and chapter 13, test 3; ADR-0021, section 2.4. Each token file has a block for
// forced colors that must win against each theme block. Each fill and each current item must stay
// in view. The tests run in the light theme and in the dark theme. They get the dark theme in 2
// ways: from the device, and from the choice "Dark" in Settings (`data-theme="dark"`).
//
// A browser paints a plate of `Canvas` behind a text with forced colors. A computed color does
// not show the plate, so the tests count the pixels that the browser paints.
import { readFileSync } from 'node:fs';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { answer, SESSION } from './lib/account';
import { addEvents, DESKTOP, h1, openHome, PHONE, place, row, settleHome } from './lib/course';
import {
  goToStep,
  matchPairs,
  openLesson,
  press,
  resultHeading,
  resultWords,
  writeSettings,
} from './lib/lesson';
import { motionEnd } from './lib/motion';
import { inkArea, paintedColors, systemColors, type Box } from './lib/pixels';
import { items, reviewSet, setQueue } from './lib/review-set';
import { serveSync } from './lib/sync';

// The standard asks for the full Chromium, not the headless shell (chapter 13, test 3).
test.use({ channel: 'chromium', viewport: DESKTOP });

const THEMES = [
  { name: 'light theme', device: 'light', choice: null },
  { name: 'dark theme of the device', device: 'dark', choice: null },
  { name: 'choice "Dark" on a light device', device: 'light', choice: 'dark' },
] as const;
type Scenario = (typeof THEMES)[number];

/** The token data: the forced-colors value of each token that has one. */
const FORCED = (
  JSON.parse(
    readFileSync(
      new URL('../../../packages/design-tokens/tokens/tokens.json', import.meta.url),
      'utf8',
    ),
  ) as { tokens: { name: string; forcedColors?: string }[] }
).tokens.flatMap(({ name, forcedColors }) =>
  forcedColors && /^--[cs]-/.test(name) ? [[name, forcedColors] as const] : [],
);

async function start(page: Page, { device, choice }: Scenario) {
  await page.emulateMedia({ forcedColors: 'active', colorScheme: device });
  if (choice) await writeSettings(page, { theme: choice });
}

/** After the page loaded: the choice "Dark" applies only when the app has read the setting. */
async function expectTheme(page: Page, { choice }: Scenario) {
  if (choice) await expect(page.locator('html')).toHaveAttribute('data-theme', choice);
  else await expect(page.locator('html')).not.toHaveAttribute('data-theme');
}

/** A second set for the review portal. The first one is `SET_ID` of `lib/review-set.ts`. */
const OTHER_SET_ID = '6d1f0a52-3b7e-4c11-9a0e-1f2b3c4d5e70';

/** The count of pixels of one color in the picture of a part. */
const painted = async (page: Page, part: Locator | Box, color: string) =>
  (await paintedColors(page, part))[color] ?? 0;

/**
 * The area of the text of the color `ink` on the color `ground` in a part, in pixels. It is not
 * the count of the pixels of `ink`, because the edge of a glyph has colors between the 2
 * (`inkArea`). The tests use the count of one color only for a fill, a bar or an edge.
 */
const inked = async (page: Page, part: Locator | Box, ground: string, ink: string) =>
  inkArea(await paintedColors(page, part), ground, ink);

/**
 * The least area of the label of a main button, in pixels. A label has 200 or more (Windows and
 * Linux). A label that a plate hides has 30 or less: the fill at the edge of its box.
 */
const LABEL_AREA = 80;

/**
 * The least area of the lines of the sync icon in the place "You", in pixels. The icon of 15 px
 * has about 50. An icon that is not in view has 0.
 */
const ICON_AREA = 20;

/** The box of the text of a control, in the viewport. The edge of the control is not in it. */
const textBox = (control: Locator): Promise<Box> =>
  control.evaluate((element) => {
    const range = document.createRange();
    range.selectNodeContents(element);
    const { x, y, width, height } = range.getBoundingClientRect();
    return { x, y, width, height };
  });

/** The box of a control without its edge: `inset` px less on each side. */
async function innerBox(control: Locator, inset: number): Promise<Box> {
  const { x, y, width, height } = (await control.boundingBox())!;
  return { x: x + inset, y: y + inset, width: width - 2 * inset, height: height - 2 * inset };
}

/** The part of `box` that is in `outer`. */
function within(box: Box, outer: Box): Box {
  const x = Math.max(box.x, outer.x);
  const y = Math.max(box.y, outer.y);
  const right = Math.min(box.x + box.width, outer.x + outer.width);
  const bottom = Math.min(box.y + box.height, outer.y + outer.height);
  return { x, y, width: right - x, height: bottom - y };
}

/** The middle of a box: `part` of its width and of its height. */
function middle({ x, y, width, height }: Box, part: number): Box {
  const inset = (1 - part) / 2;
  return {
    x: x + width * inset,
    y: y + height * inset,
    width: width * part,
    height: height * part,
  };
}

/** A strip of 2 px at the left side of a control, 10 px high: the place of its edge. */
async function leftEdge(control: Locator): Promise<Box> {
  const { x, y, height } = (await control.boundingBox())!;
  return { x, y: y + height / 2 - 5, width: 2, height: 10 };
}

/** The label of a place: the box of its words, without the icon. */
const placeLabel = (page: Page, name: Parameters<typeof place>[1]) =>
  textBox(place(page, name).locator('> span').last());

const helpButton = (page: Page) => page.getByRole('banner').getByRole('link', { name: 'Help' });

/** The count of pixels that do not have the color of the fill: a mark or a glyph on the fill. */
function drawnOn(counts: Record<string, number>, fill: string): number {
  const all = Object.values(counts).reduce((sum, count) => sum + count, 0);
  return all - (counts[fill] ?? 0);
}

for (const scenario of THEMES) {
  test.describe(scenario.name, () => {
    test('each token has its system color, and the page has no shadow', async ({ page }) => {
      await start(page, scenario);
      await openHome(page);
      await expectTheme(page, scenario);
      // 30 colors and the 2 shadows. The 3 shadow colors have no value for forced colors.
      expect(FORCED).toHaveLength(32);
      const values = await page.evaluate(
        (names) => {
          const style = getComputedStyle(document.documentElement);
          return names.map((name) => [name, style.getPropertyValue(name).trim()]);
        },
        FORCED.map(([name]) => name),
      );
      expect(values).toEqual(FORCED.map(([name, value]) => [name, value]));

      const system = await systemColors(page);
      await expect(page.locator('html')).toHaveCSS('background-color', system.Canvas);
      await expect(page.locator('html')).toHaveCSS('color', system.CanvasText);
    });

    test('the progress fill, the label of the main button and the chosen answer are in view', async ({
      page,
    }) => {
      await start(page, scenario);
      await openLesson(page);
      await expectTheme(page, scenario);
      await press(page, 'Start lesson');
      const system = await systemColors(page);
      // The fill has a color that the empty part of the bar and the page do not have.
      expect(system.Highlight).not.toBe(system.Canvas);

      // Step 1 of 7: a fill of `Highlight`, an empty part of `Canvas`, and an edge.
      const bar = page.locator('.lesson progress');
      const colors = await paintedColors(page, bar);
      expect(colors[system.Highlight] ?? 0).toBeGreaterThan(100);
      expect(colors[system.Canvas] ?? 0).toBeGreaterThan(100);
      await expect(bar).toHaveCSS('border-top-color', system.CanvasText);
      await expect(bar).toHaveCSS('border-top-width', '1px');

      // The main button is a system button. Its label is not a plate of one color.
      const main = page.getByRole('button', { name: 'Next word', exact: true });
      await expect(main).toHaveCSS('color', system.ButtonText);
      await expect(main).toHaveCSS('background-color', system.ButtonFace);
      await expect(main).toHaveCSS('border-top-color', system.ButtonBorder);
      const label = await textBox(main);
      // The box of the text only: the edge of the button is not in it.
      expect(await inked(page, label, system.ButtonFace, system.ButtonText)).toBeGreaterThan(
        LABEL_AREA,
      );

      // Word 2 of 3: the dot that is done and the current dot have a fill of `Highlight`. The dot
      // that is not done has only an edge. The current dot has an outline in addition.
      await press(page, 'Next word');
      const dots = page.locator('.lesson .wpager .dots i');
      await expect(dots).toHaveCount(3);
      expect(await painted(page, dots.nth(0), system.Highlight)).toBeGreaterThan(30);
      expect(await painted(page, dots.nth(1), system.Highlight)).toBeGreaterThan(100);
      expect(await painted(page, dots.nth(2), system.Highlight)).toBe(0);
      await expect(dots.nth(2)).toHaveCSS('border-top-color', system.CanvasText);
      await expect(dots.nth(1)).toHaveCSS('outline-style', 'solid');
      await expect(dots.nth(1)).toHaveCSS('outline-color', system.CanvasText);
      await expect(dots.nth(0)).toHaveCSS('outline-style', 'none');
      // The word card has an edge in the color of the text.
      await expect(page.locator('.lesson .word')).toHaveCSS('border-top-color', system.CanvasText);

      // Step 3: only the chosen answer has an edge of `Highlight`.
      await press(page, 'Next word');
      await press(page, 'Continue');
      await press(page, 'Continue');
      await page.getByRole('radio').first().check();
      const chosen = page.locator('.lesson label.opt:has(:checked)');
      const other = page.locator('.lesson label.opt:not(:has(:checked))').first();
      expect(await painted(page, chosen, system.Highlight)).toBeGreaterThan(100);
      expect(await painted(page, other, system.Highlight)).toBe(0);
      // An edge that is not chosen is in view also.
      expect(await painted(page, other, system.CanvasText)).toBeGreaterThan(100);
    });

    test('a right result shows its words and its mark, and the small flower does not show', async ({
      page,
    }) => {
      await start(page, scenario);
      await openLesson(page);
      await expectTheme(page, scenario);
      await goToStep(page, 3);
      const system = await systemColors(page);
      const title = resultHeading(page);
      const flower = title.locator('svg.fb-flower');

      /** The words and the mark say the result. The flower of the heading paints nothing. */
      const expectNoFlower = async (words: string) => {
        await expect(title).toHaveText(words);
        await expect(title).toHaveAccessibleName(words);
        await motionEnd(page);
        // The check mark and the words say the state, on `Canvas`.
        await expect(page.locator('.abar')).toHaveCSS('background-color', system.Canvas);
        await expect(title).toHaveCSS('color', system.CanvasText);
        const mark = title.locator('svg.icon');
        expect(await inked(page, mark, system.Canvas, system.CanvasText)).toBeGreaterThan(20);
        // Only the boxes of the text: the check mark is not in them.
        let text = 0;
        for (const line of await resultWords(page)) {
          text += await inked(page, line, system.Canvas, system.CanvasText);
        }
        expect(text).toBeGreaterThan(LABEL_AREA);
        // The flower keeps its box, so the words do not move. No pixel of its box has a color.
        await expect(flower).toHaveCount(1);
        await expect(flower).toHaveAttribute('aria-hidden', 'true');
        await expect(flower).toHaveCSS('visibility', 'hidden');
        const box = (await flower.boundingBox())!;
        expect([box.width, box.height]).toEqual([24, 24]);
        expect(drawnOn(await paintedColors(page, box), system.Canvas)).toBe(0);
      };

      await page.getByRole('radio', { name: 'mother', exact: true }).check();
      await press(page, 'Check');
      await expectNoFlower('Right');

      // A right matching result.
      await press(page, 'Continue');
      await press(page, 'Skip this step');
      await matchPairs(page);
      await press(page, 'Check');
      await expectNoFlower('3 of 3 pairs right on the first try');
    });

    test('the current place, the next-lesson card and the chosen setting are in view', async ({
      page,
    }) => {
      await start(page, scenario);
      await openHome(page);
      await expectTheme(page, scenario);
      const system = await systemColors(page);

      // Only the current place has a fill of `Highlight`. Its label is on the fill: the box of
      // the label has the fill and the words, so no plate of `Canvas` is behind the words.
      expect(await painted(page, place(page, 'Learn'), system.Highlight)).toBeGreaterThan(1000);
      const current = await paintedColors(page, await placeLabel(page, 'Learn'));
      expect(current[system.Highlight] ?? 0).toBeGreaterThan(100);
      expect(inkArea(current, system.Highlight, system.HighlightText)).toBeGreaterThan(LABEL_AREA);
      expect(await painted(page, place(page, 'Script'), system.Highlight)).toBe(0);
      expect(
        await inked(page, await placeLabel(page, 'Script'), system.Canvas, system.CanvasText),
      ).toBeGreaterThan(LABEL_AREA);

      // The logo tile is a box of `Canvas` with an edge. Its letter is in view: the middle of the
      // tile has the letter and no fill of `Highlight`. The letter has an area of 150 or more.
      // Without the rule of app.css, the middle has the fill around a plate, and no letter.
      const tile = page.locator('.path .tile');
      await expect(tile).toHaveCSS('background-color', system.Canvas);
      await expect(tile).toHaveCSS('border-top-color', system.CanvasText);
      const letter = await paintedColors(page, middle((await tile.boundingBox())!, 0.6));
      expect(letter[system.Highlight] ?? 0).toBe(0);
      expect(inkArea(letter, system.Canvas, system.CanvasText)).toBeGreaterThan(100);

      // The Help button is not the current page here, so it has no edge of `Highlight`.
      expect(await painted(page, helpButton(page), system.Highlight)).toBe(0);

      // The next-lesson card is a box of `Canvas` with an edge, and its text is `CanvasText`. Its
      // large letter does not show (design standard, "Next-lesson card", rule 6).
      const card = page.locator('.ncard');
      await expect(card).toHaveCSS('background-color', system.Canvas);
      await expect(card).toHaveCSS('border-top-color', system.CanvasText);
      await expect(card).toHaveCSS('color', system.CanvasText);
      await expect(card.locator('.ncard-art')).toBeHidden();
      expect(await painted(page, card, system.Highlight)).toBe(0);
      expect(
        await inked(
          page,
          await textBox(card.getByRole('heading')),
          system.Canvas,
          system.CanvasText,
        ),
      ).toBeGreaterThan(LABEL_AREA);

      // Only the tile of the next lesson has an edge of `Highlight`.
      expect(await painted(page, row(page, 'Mother'), system.Highlight)).toBeGreaterThan(100);
      expect(await painted(page, row(page, 'First letters'), system.Highlight)).toBe(0);

      // The main button of the home page is a system button with a label.
      const startLesson = page.getByRole('link', { name: 'Open lesson 1' });
      await expect(startLesson).toHaveCSS('color', system.ButtonText);
      await expect(startLesson).toHaveCSS('background-color', system.ButtonFace);
      expect(
        await inked(page, await textBox(startLesson), system.ButtonFace, system.ButtonText),
      ).toBeGreaterThan(LABEL_AREA);

      // Settings: the chosen color setting has bold text and the mark of its radio button. The
      // browser draws the mark, in a color of its own. So the test counts the pixels of the
      // button that are not `Canvas`: the mark adds some to the ring.
      await page.goto('/settings');
      // The way back has space at its sides: its edge does not go through its label.
      await expect(page.getByRole('link', { name: 'Back to You' })).toHaveCSS(
        'padding-left',
        '14px',
      );
      const colors = page.getByRole('group', { name: 'Colors' });
      const checked = scenario.choice === 'dark' ? 'Dark' : 'System';
      await expect(colors.getByRole('radio', { name: checked, exact: true })).toBeChecked();
      await expect(colors.locator('label:has(:checked)')).toHaveCSS('font-weight', '700');
      await expect(colors.locator('label:not(:has(:checked))').first()).toHaveCSS(
        'font-weight',
        '400',
      );
      const drawn = async (radio: Locator) =>
        drawnOn(await paintedColors(page, radio), system.Canvas);
      // A ring of 20 px has about 115 pixels. The mark has about 125 more. The parts of Settings
      // load one after the other, and each one moves the page. A picture that the test takes
      // while the page moves does not show the button, so the check waits for the mark.
      let off = 0;
      await expect
        .poll(async () => {
          const on = await drawn(colors.getByRole('radio', { checked: true }));
          off = await drawn(colors.getByRole('radio', { checked: false }).first());
          return on - off;
        })
        .toBeGreaterThan(30);
      expect(off).toBeGreaterThan(30);
    });

    test('the Help button, the place "You" and the parts of its page are in view', async ({
      page,
    }) => {
      await start(page, scenario);
      await openHome(page);
      await expectTheme(page, scenario);
      const system = await systemColors(page);

      // The Help page is in no place: no place has a fill. The Help button is the current page.
      // It has an edge of `Highlight`, and its icon and its word are in view.
      await helpButton(page).click();
      await expect(h1(page)).toHaveText('Help');
      await expect(helpButton(page)).toHaveAttribute('aria-current', 'page');
      // The title has the focus, so the edge is not the focus ring.
      await expect(h1(page)).toBeFocused();
      await expect(helpButton(page)).toHaveCSS('outline-color', system.Highlight);
      expect(await painted(page, helpButton(page), system.Highlight)).toBeGreaterThan(100);
      expect(
        await inked(page, await innerBox(helpButton(page), 4), system.Canvas, system.CanvasText),
      ).toBeGreaterThan(LABEL_AREA);
      const places = page.getByRole('navigation', { name: 'Main' });
      expect(await painted(page, places, system.Highlight)).toBe(0);

      // The page "You": its place has the fill, with the 2 lines of its label on the fill.
      await place(page, 'You').click();
      await expect(h1(page)).toHaveText('You');
      await expect(page.getByRole('main')).toContainText('lessons done of 4');
      expect(await painted(page, helpButton(page), system.Highlight)).toBe(0);
      const label = await paintedColors(page, await placeLabel(page, 'You'));
      expect(label[system.Highlight] ?? 0).toBeGreaterThan(100);
      expect(inkArea(label, system.Highlight, system.HighlightText)).toBeGreaterThan(LABEL_AREA);
      expect(await painted(page, place(page, 'Learn'), system.Highlight)).toBe(0);

      // The way to Settings is a button with an edge and a label. The box of the sync state has
      // an edge. The page has no progress bar and no current item of its own.
      const way = page.getByRole('main').getByRole('link', { name: 'Settings', exact: true });
      await expect(way).toHaveCSS('border-top-color', system.CanvasText);
      expect(
        await inked(page, await textBox(way), system.Canvas, system.CanvasText),
      ).toBeGreaterThan(LABEL_AREA);
      const state = page.getByRole('region', { name: 'Sync' }).locator('.syncpanel').first();
      expect(await painted(page, await leftEdge(state), system.CanvasText)).toBeGreaterThan(10);
    });

    test('the label of the main button of the report form is in view', async ({ page }) => {
      await start(page, scenario);
      await openHome(page);
      await expectTheme(page, scenario);
      await page.goto('/settings');
      await page.getByRole('button', { name: 'Report a problem' }).click();
      const system = await systemColors(page);
      // The fill of the sheet does not show: the sheet has an edge on each side. The scrim is
      // `Canvas` at 70%, so the page below stays in view (design standard, "Sheet and side
      // panel", rule 5).
      const sheet = page.getByRole('dialog', { name: 'Report a problem' });
      for (const side of ['top', 'right', 'bottom', 'left']) {
        await expect(sheet).toHaveCSS(`border-${side}-color`, system.CanvasText);
        await expect(sheet).toHaveCSS(`border-${side}-width`, '2px');
      }
      // The scrim fades in when the sheet opens.
      await motionEnd(page);
      expect(
        await sheet.evaluate((dialog) => {
          const { opacity, backgroundColor } = getComputedStyle(dialog, '::backdrop');
          return [opacity, backgroundColor];
        }),
      ).toEqual(['0.7', system.Canvas]);
      // A system button, as the main button of a page (ReportSheet.svelte has its own rule).
      const send = sheet.getByRole('button', { name: 'Send public report' });
      await send.scrollIntoViewIfNeeded();
      await expect(send).toHaveCSS('color', system.ButtonText);
      await expect(send).toHaveCSS('background-color', system.ButtonFace);
      await expect(send).toHaveCSS('border-top-color', system.ButtonBorder);
      // It waits: the form can move while the parts of Settings load.
      await expect
        .poll(async () => inked(page, await textBox(send), system.ButtonFace, system.ButtonText))
        .toBeGreaterThan(LABEL_AREA);
    });

    test('the current view, the open card and the progress bar of the review portal are in view', async ({
      page,
    }) => {
      await start(page, scenario);
      // 2 sets, so that the page has the row of the sets. Card 2 of 3 has an answer, so that the
      // bar has a fill and an empty part.
      const queue = setQueue();
      const first = queue.assignments[0]!;
      queue.assignments.push({ ...first, assignment_id: OTHER_SET_ID, batch_number: '901' });
      const rows = items();
      rows[2] = {
        ...rows[2]!,
        state: 'sent',
        answer: { client_answer_id: 'k3', kind: 'choice', choice: 'తాతయ్య', text: null },
      };
      await page.route('**/api/v1/review/queue', (route) => route.fulfill({ json: queue }));
      await page.route('**/api/v1/review/assignments/*/items', (route) =>
        route.fulfill({ json: reviewSet({ items: rows }) }),
      );
      await page.goto('/review');
      await expect(h1(page)).toHaveText('Review queue');
      await expectTheme(page, scenario);
      const system = await systemColors(page);
      // The current view has a fill and an underline. Only it has them (design standard,
      // "Segmented control", rule 5).
      const current = page.getByRole('button', { name: 'Queue', exact: true });
      await expect(current).toHaveAttribute('aria-current', 'page');
      await expect(current).toHaveCSS('background-color', system.Highlight);
      await expect(current).toHaveCSS('text-decoration-line', 'underline');
      expect(
        await inked(page, await textBox(current), system.Highlight, system.HighlightText),
      ).toBeGreaterThan(LABEL_AREA);
      const other = page.getByRole('button', { name: 'My answers', exact: true });
      await expect(other).toHaveCSS('text-decoration-line', 'none');
      expect(await painted(page, other, system.Highlight)).toBe(0);
      // The current set is not a view. It has a thick edge of `Highlight`, no fill and no
      // underline.
      const set = page.getByRole('button', { name: 'Set 900', exact: true });
      await expect(set).toHaveAttribute('aria-current', 'true');
      await expect(set).toHaveCSS('background-color', system.Canvas);
      await expect(set).toHaveCSS('border-top-color', system.Highlight);
      await expect(set).toHaveCSS('border-top-width', '3px');
      await expect(set).toHaveCSS('text-decoration-line', 'none');
      expect(
        await inked(page, await textBox(set), system.Canvas, system.CanvasText),
      ).toBeGreaterThan(LABEL_AREA);
      // The open card has an edge of `Highlight`. A closed card has an edge of `CanvasText`.
      await expect(page.locator('ul.cards > li.open')).toHaveCSS(
        'border-top-color',
        system.Highlight,
      );
      await expect(page.locator('ul.cards > li:not(.open)').first()).toHaveCSS(
        'border-top-color',
        system.CanvasText,
      );
      // 1 of 3 cards has an answer: the bar has a fill of `Highlight`, an empty part of `Canvas`
      // and an edge of `CanvasText`. Without the edge, the empty part is not in view.
      const bar = page.getByRole('progressbar', { name: 'Cards answered' });
      await expect(bar).toHaveAttribute('value', '1');
      const colors = await paintedColors(page, bar);
      expect(colors[system.Highlight] ?? 0).toBeGreaterThan(100);
      expect(colors[system.Canvas] ?? 0).toBeGreaterThan(100);
      expect(colors[system.CanvasText] ?? 0).toBeGreaterThan(100);
      await expect(bar).toHaveCSS('border-top-color', system.CanvasText);
      await expect(bar).toHaveCSS('border-top-width', '1px');
    });

    test('the current keyboard page and a pressed key show their label on the fill', async ({
      page,
    }) => {
      await start(page, scenario);
      await openHome(page);
      await expectTheme(page, scenario);
      await page.evaluate(() => window.otKeyboardHarness!());
      await page.getByLabel('First field').focus();
      const panel = page.getByRole('region', { name: 'Telugu keyboard' });
      await expect(panel).toBeVisible();
      await page.evaluate(async () => void (await document.fonts.ready));
      const system = await systemColors(page);

      // Only the current page has a fill of `Highlight`. The box of its glyph has the fill and
      // the glyph: no plate of `Canvas` is behind the glyph. The bar of 3 px is not in the box.
      const current = panel.locator('.page[aria-pressed="true"]');
      const other = panel.locator('.page[aria-pressed="false"]').first();
      const glyph = within(
        await textBox(current.locator('[lang="te"]')),
        await innerBox(current, 4),
      );
      const label = await paintedColors(page, glyph);
      expect(label[system.Highlight] ?? 0).toBeGreaterThan(100);
      // The glyph has an area of 240 pixels or more.
      expect(inkArea(label, system.Highlight, system.HighlightText)).toBeGreaterThan(80);
      expect(await painted(page, other, system.Highlight)).toBe(0);
      await expect(current).toHaveCSS('border-bottom-width', '3px');
      await expect(current).toHaveCSS('border-bottom-color', system.HighlightText);

      // A pressed key has the fill and the glyph that it has when it is not pressed, in other
      // colors. So no plate hides a part of the fill, and no part of the glyph is cut. The test
      // counts each pixel that is not the fill as a pixel of the glyph. The 2 counts can differ
      // by some pixels at the edge of the glyph. The glyph has an area of 90 pixels or more.
      const key = page.locator('[data-key-id="te-kha"]');
      const inner = await innerBox(key, 3);
      const before = await paintedColors(page, inner);
      await page.mouse.move(inner.x + inner.width / 2, inner.y + inner.height / 2);
      await page.mouse.down();
      await expect(key).toHaveAttribute('data-pressed', '');
      const pressed = await paintedColors(page, inner);
      await page.mouse.up();
      const glyphBefore = drawnOn(before, system.ButtonFace);
      const glyphPressed = drawnOn(pressed, system.Highlight);
      expect(glyphBefore).toBeGreaterThan(50);
      expect(Math.abs(glyphPressed - glyphBefore)).toBeLessThanOrEqual(glyphBefore * 0.05);
      expect(inkArea(before, system.ButtonFace, system.ButtonText)).toBeGreaterThan(40);
      expect(inkArea(pressed, system.Highlight, system.HighlightText)).toBeGreaterThan(40);
    });
  });
}

// The privacy note is not in the page shell, so its way back does not get the sides of a quiet
// button from path.css. The rule for `.path .back` of app.css gives them.
test('the way back of the privacy note has space at its sides', async ({ page }) => {
  await page.goto('/privacy');
  await expect(h1(page)).toHaveText('Your data in Alpha 1');
  // "Back to the app" with a session, "Back to sign in" without one. The note has the link at
  // its start and at its end.
  const links = page.getByRole('link', { name: /^Back to (the app|sign in)$/ });
  await expect(links).toHaveCount(2);
  // Without forced colors, the link starts at the edge of the text.
  for (const back of await links.all()) await expect(back).toHaveCSS('padding-left', '0px');
  await page.emulateMedia({ forcedColors: 'active' });
  for (const back of await links.all()) {
    await expect(back).toHaveCSS('padding-left', '14px');
    await expect(back).toHaveCSS('padding-right', '14px');
  }
});

test.describe('the place "You" on a phone', () => {
  // So that `page.route` sees the requests to the API.
  test.use({ serviceWorkers: 'block', viewport: PHONE });

  const started = [{ type: 'lesson.started', payload: { lessonId: 'te-lesson-1' } }];

  test('the "!" of a change that could not sync is in view, also in the current place', async ({
    page,
  }) => {
    await page.emulateMedia({ forcedColors: 'active' });
    await answer(page, 'session', 200, SESSION);
    await serveSync(page, 'invalid_payload');
    await openHome(page);
    await addEvents(page, started);
    // The rejected change leaves no progress, so the reload can bring the tour.
    await settleHome(page);
    const you = place(page, 'You');
    await expect(you).toHaveAccessibleName('You, Synced, 1 new notice');
    const system = await systemColors(page);
    const mark = you.locator('.newmark');
    // Inside the edge of the mark, the "!" is `CanvasText` on `Canvas`. Without the rule of
    // app.css, the mark is a disc of `CanvasText` with an empty plate in it.
    const inside = await innerBox(mark, 2);
    const colors = await paintedColors(page, inside);
    // The "!" of 13 px is thin. On Linux, the browser smooths it, and no pixel of it is
    // `CanvasText`. Thus the test measures its area: about 25 of the 190 pixels on Linux, and
    // about 31 on Windows. The disc without the rule has about 120.
    const ink = inkArea(colors, system.Canvas, system.CanvasText);
    expect(ink).toBeGreaterThan(5);
    expect(ink).toBeLessThan((inside.width * inside.height) / 4);
    expect(colors[system.Canvas] ?? 0).toBeGreaterThan(ink);
    await expect(mark).toHaveCSS('color', system.CanvasText);
    await expect(mark).toHaveCSS('background-color', system.Canvas);
    await expect(mark).toHaveCSS('border-top-color', system.CanvasText);

    // In the current place, the mark is a disc of `Canvas` on the fill of `Highlight`, with the
    // "!" in it. The middle of the mark has the disc and the "!" only, not the fill. There, the
    // "!" has an area of about 15 on Linux and 22 on Windows, on about 70 pixels of `Canvas`.
    // Without the rule of app.css, the middle is a disc of `CanvasText`: an area of about 80.
    await you.click();
    await expect(h1(page)).toHaveText('You');
    await expect(you).toHaveAttribute('aria-current', 'page');
    expect(await painted(page, you, system.Highlight)).toBeGreaterThan(1000);
    const disc = await paintedColors(page, middle((await mark.boundingBox())!, 0.6));
    const onFill = inkArea(disc, system.Canvas, system.CanvasText);
    expect(disc[system.Highlight] ?? 0).toBe(0);
    expect(onFill).toBeGreaterThan(5);
    expect(disc[system.Canvas] ?? 0).toBeGreaterThan(onFill);
  });

  // Design standard, "Place bar and rail", rule 2: the place has no look of its own for a sync
  // state. The icon of the state is the sign, with the words.
  test('when the sync needs the learner, the icon of the state is in view and the place has no edge, also as the current place', async ({
    page,
  }) => {
    await page.emulateMedia({ forcedColors: 'active' });
    await answer(page, 'session', 401, { error: 'unauthenticated' });
    await page.route('**/api/v1/sync/events*', (route) =>
      route.fulfill({ status: 401, json: { error: 'unauthenticated' } }),
    );
    await openHome(page);
    await addEvents(page, started);
    const you = place(page, 'You');
    await expect(you).toHaveAccessibleName('You, Sign in');
    const system = await systemColors(page);
    const icon = you.locator('small .icon');

    // The place has no edge and no fill, as each other place. The alert icon of 15 px is before
    // the words, in the color of the words. Its lines have an area of about 50 pixels.
    for (const name of ['You', 'Dictionary'] as const)
      expect(await painted(page, await leftEdge(place(page, name)), system.CanvasText)).toBe(0);
    expect(await painted(page, you, system.Highlight)).toBe(0);
    expect(await inked(page, icon, system.Canvas, system.CanvasText)).toBeGreaterThan(ICON_AREA);
    expect(
      await inked(page, await placeLabel(page, 'You'), system.Canvas, system.CanvasText),
    ).toBeGreaterThan(LABEL_AREA);

    // As the current place, it has the fill and the underline of 3 px of the current item. The
    // label and the icon are on the fill.
    await you.click();
    await expect(h1(page)).toHaveText('You');
    await expect(you).toHaveAttribute('aria-current', 'page');
    const label = await paintedColors(page, await placeLabel(page, 'You'));
    expect(label[system.Highlight] ?? 0).toBeGreaterThan(100);
    expect(inkArea(label, system.Highlight, system.HighlightText)).toBeGreaterThan(LABEL_AREA);
    expect(await inked(page, icon, system.Highlight, system.HighlightText)).toBeGreaterThan(
      ICON_AREA,
    );
    expect(await painted(page, await leftEdge(you), system.CanvasText)).toBe(0);
    await expect(you).toHaveCSS('text-decoration-line', 'underline');
    await expect(you).toHaveCSS('text-decoration-thickness', '3px');
  });
});
