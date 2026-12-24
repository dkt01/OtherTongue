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
import { addEvents, DESKTOP, openHome, row, settleHome, tab } from './lib/course';
import { openLesson, press, writeSettings } from './lib/lesson';
import { inkArea, paintedColors, systemColors, type Box } from './lib/pixels';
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
      const main = page.getByRole('button', { name: 'Continue', exact: true });
      await expect(main).toHaveCSS('color', system.ButtonText);
      await expect(main).toHaveCSS('background-color', system.ButtonFace);
      await expect(main).toHaveCSS('border-top-color', system.ButtonBorder);
      const label = await textBox(main);
      // The box of the text only: the edge of the button is not in it.
      expect(await inked(page, label, system.ButtonFace, system.ButtonText)).toBeGreaterThan(
        LABEL_AREA,
      );

      // Step 3: only the chosen answer has an edge of `Highlight`.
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

    test('the current place, the chosen lesson and the chosen setting are in view', async ({
      page,
    }) => {
      await start(page, scenario);
      await openHome(page);
      await expectTheme(page, scenario);
      const system = await systemColors(page);

      // Only the current place has a bar of `Highlight`.
      expect(await painted(page, tab(page, 'Lessons'), system.Highlight)).toBeGreaterThan(100);
      expect(await painted(page, tab(page, 'Script'), system.Highlight)).toBe(0);

      // Only the chosen lesson has a bar of `Highlight`.
      await row(page, 'Older sister').click();
      await expect(row(page, 'Older sister')).toHaveAttribute('aria-current', 'true');
      expect(await painted(page, row(page, 'Older sister'), system.Highlight)).toBeGreaterThan(100);
      expect(await painted(page, row(page, 'First letters'), system.Highlight)).toBe(0);

      // The main button of the home page is a system button with a label.
      const startLesson = page.getByRole('link', { name: /^(Start|Open) lesson/ });
      await expect(startLesson).toHaveCSS('color', system.ButtonText);
      await expect(startLesson).toHaveCSS('background-color', system.ButtonFace);
      expect(
        await inked(page, await textBox(startLesson), system.ButtonFace, system.ButtonText),
      ).toBeGreaterThan(LABEL_AREA);

      // Settings: the chosen color setting has bold text and the mark of its radio button. The
      // browser draws the mark, in a color of its own. So the test counts the pixels of the
      // button that are not `Canvas`: the mark adds some to the ring.
      await page.goto('/settings');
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

    test('the label of the main button of the report form is in view', async ({ page }) => {
      await start(page, scenario);
      await openHome(page);
      await expectTheme(page, scenario);
      await page.goto('/settings');
      await page.getByRole('button', { name: 'Report a problem' }).click();
      const system = await systemColors(page);
      // A system button, as the main button of a page (ReportSheet.svelte has its own rule).
      const send = page
        .getByRole('dialog', { name: 'Report a problem' })
        .getByRole('button', { name: 'Send public report' });
      await send.scrollIntoViewIfNeeded();
      await expect(send).toHaveCSS('color', system.ButtonText);
      await expect(send).toHaveCSS('background-color', system.ButtonFace);
      await expect(send).toHaveCSS('border-top-color', system.ButtonBorder);
      // It waits: the form can move while the parts of Settings load.
      await expect
        .poll(async () => inked(page, await textBox(send), system.ButtonFace, system.ButtonText))
        .toBeGreaterThan(LABEL_AREA);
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

test.describe('with a change that could not sync', () => {
  // So that `page.route` sees the requests to the API.
  test.use({ serviceWorkers: 'block' });

  test('the "!" of the Settings link is in view', async ({ page }) => {
    await page.emulateMedia({ forcedColors: 'active' });
    await answer(page, 'session', 200, SESSION);
    await serveSync(page, 'invalid_payload');
    await openHome(page);
    await addEvents(page, [{ type: 'lesson.started', payload: { lessonId: 'te-lesson-1' } }]);
    // The rejected change leaves no progress, so the reload can bring the tour.
    await settleHome(page);
    const settings = page.getByRole('banner').getByRole('link', { name: /^Settings/ });
    await expect(settings).toHaveAccessibleName('Settings, Synced, 1 new notice');
    const system = await systemColors(page);
    const mark = settings.locator('.newmark');
    // Inside the edge of the mark, the "!" is `CanvasText` on `Canvas`. Without the rule of
    // app.css, the mark is a disc of `CanvasText` with an empty plate in it.
    const inside = await innerBox(mark, 2);
    const colors = await paintedColors(page, inside);
    // The "!" of 14 px is thin. On Linux, the browser smooths it, and no pixel of it is
    // `CanvasText`. Thus the test measures its area: about 20 of the 240 pixels on Linux, and
    // about 27 on Windows. The disc without the rule has about 155.
    const ink = inkArea(colors, system.Canvas, system.CanvasText);
    expect(ink).toBeGreaterThan(5);
    expect(ink).toBeLessThan((inside.width * inside.height) / 4);
    expect(colors[system.Canvas] ?? 0).toBeGreaterThan(ink);
    await expect(mark).toHaveCSS('color', system.CanvasText);
    await expect(mark).toHaveCSS('background-color', system.Canvas);
    await expect(mark).toHaveCSS('border-top-color', system.CanvasText);
  });
});
