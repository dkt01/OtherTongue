// The word tile, the path of a unit and the unit header with its stamp, in a real browser layout
// (docs/design-standard/components/learning.md). No page of the app has these parts yet, so the
// tests show them with `window.otPathHarness` (src/lib/path/E2eHarness.svelte). The harness has 3
// units of test data. Unit 2 is open: its 6 tiles are done, done and draft, next and draft, a word
// that is too long, a phrase of a started lesson, and a lesson with no word.
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { DESKTOP, link, PHONE, serveCourse } from './lib/course';

const NARROW = { width: 320, height: 740 };
const LONG = 'నమస్కారంనమస్కారం';
// A test sets this token on the root element. The app sets it only in its token file.
const COLUMNS_TOKEN = ['--s', 'layout', 'path', 'columns'].join('-');

const harness = (page: Page) => page.getByTestId('path-harness');
const path = (page: Page) => harness(page).getByRole('list');
const stops = (page: Page) => path(page).getByRole('listitem');
const tile = (page: Page, name: string) => harness(page).getByRole('link', { name, exact: true });
const unit = (page: Page, number: number) =>
  harness(page).getByRole('button', { name: new RegExp(`^Unit ${number} `) });
const word = (page: Page, text: string) => path(page).locator('[lang="te"]', { hasText: text });

async function open(page: Page, viewport = PHONE, columnsOfSkin?: 1) {
  await page.setViewportSize(viewport);
  await serveCourse(page);
  await page.goto('/');
  // The home screen takes the focus when its lessons or its load error show: wait for one of
  // them, so that it does not take the focus from the harness later.
  await expect(
    link(page, 'Start lesson 1')
      .or(page.getByRole('heading', { name: 'The lessons could not load' }))
      .or(page.getByRole('heading', { name: 'No lessons yet' })),
  ).toBeVisible();
  if (columnsOfSkin) {
    await page.evaluate(
      ([name, value]) => document.documentElement.style.setProperty(name!, value!),
      [COLUMNS_TOKEN, String(columnsOfSkin)],
    );
  }
  await page.evaluate(() => window.otPathHarness!());
  await expect(path(page)).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
}

const setTextSize = (page: Page, size: '100%' | '200%') =>
  page.evaluate((value) => (document.documentElement.style.fontSize = value), size);

/** A system color as the browser computes it. */
const systemColor = (page: Page, name: string) =>
  page.evaluate((color) => {
    const probe = document.body.appendChild(document.createElement('div'));
    probe.style.color = color;
    const computed = getComputedStyle(probe).color;
    probe.remove();
    return computed;
  }, name);

/** The value of a token as a computed color. */
const tokenColor = (page: Page, token: string) => systemColor(page, `var(${token})`);

const box = async (locator: Locator) => (await locator.boundingBox())!;

/** The line after a stop of the path: the `::after` box of its list item. */
const line = (stop: Locator) =>
  stop.evaluate((element) => {
    const style = getComputedStyle(element, '::after');
    return {
      display: style.display,
      start: [style.borderInlineStartStyle, style.borderInlineStartColor],
      end: [style.borderInlineEndStyle, style.borderInlineEndColor],
      below: [style.borderBlockEndStyle, style.borderBlockEndColor],
      width: style.borderBlockEndWidth,
    };
  });

test('a tile is one link, and its name has the word, the helpers, the title and the state', async ({
  page,
}) => {
  await open(page);
  await expect(path(page).getByRole('link')).toHaveCount(6);
  await expect(tile(page, 'అమ్మ amma · mother 1. Mother Speech Done')).toBeVisible();
  await expect(tile(page, 'అ a · the letter a 2. First letters Script Done Draft')).toBeVisible();
  await expect(
    tile(page, 'అక్క akka · older sister 3. Older sister Speech Next Draft'),
  ).toBeVisible();
  await expect(
    tile(
      page,
      'మీరు ఎలా ఉన్నారు meeru elaa unnaaru · how are you 5. How are you? Speech Started, not finished',
    ),
  ).toBeVisible();
  // A lesson with no new word shows its title only.
  await expect(tile(page, '6. Review of the unit Speech Not started')).toBeVisible();
  // No tile is locked.
  await expect(path(page).locator('[aria-disabled], [disabled]')).toHaveCount(0);
  // The word has its language, and a plain click runs the action of the page.
  await expect(word(page, 'అక్క')).toHaveAttribute('lang', 'te');
  await tile(page, '6. Review of the unit Speech Not started').click();
  await expect(page.getByTestId('picked')).toHaveText('review');
});

test('a helper that is off is not in the tile and not in its name', async ({ page }) => {
  await open(page);
  await harness(page).getByRole('button', { name: 'Romanization' }).click();
  await expect(tile(page, 'అక్క older sister 3. Older sister Speech Next Draft')).toBeVisible();
  await harness(page).getByRole('button', { name: 'English' }).click();
  await expect(tile(page, 'అక్క 3. Older sister Speech Next Draft')).toBeVisible();
  await expect(path(page).locator('[lang="te-Latn"]')).toHaveCount(0);
});

test.describe('the count of columns', () => {
  /** The left edge and the top of the first 3 tiles. */
  const places = async (page: Page) =>
    Promise.all([0, 1, 2].map(async (index) => box(stops(page).nth(index).getByRole('link'))));

  test('a phone has the 2 columns of the skin, and tile 2 starts half a tile lower', async ({
    page,
  }) => {
    await open(page);
    await expect(path(page)).toHaveAttribute('data-columns', '2');
    const [one, two, three] = (await places(page)) as [
      Awaited<ReturnType<typeof box>>,
      Awaited<ReturnType<typeof box>>,
      Awaited<ReturnType<typeof box>>,
    ];
    // Left, right, left: the DOM order is the lesson order.
    expect(two.x).toBeGreaterThan(one.x + one.width);
    expect(three.x).toBe(one.x);
    expect(two.width).toBeCloseTo(one.width, 0);
    // Tile 2 starts below the top of tile 1 and above its end. Tile 3 is below tile 1.
    expect(two.y).toBeGreaterThan(one.y + one.height / 4);
    expect(two.y).toBeLessThan(one.y + one.height);
    expect(three.y).toBeGreaterThan(one.y + one.height);
    expect(three.y).toBeLessThan(two.y + two.height);
  });

  test('a path that is narrower than 20rem has 1 column', async ({ page }) => {
    await open(page, NARROW);
    await expect(path(page)).toHaveAttribute('data-columns', '1');
    const [one, two, three] = await places(page);
    expect(two!.x).toBe(one!.x);
    expect(two!.y).toBeGreaterThan(one!.y + one!.height);
    expect(three!.y).toBeGreaterThan(two!.y + two!.height);
  });

  test('the count follows the width of the path and the text size', async ({ page }) => {
    await open(page, NARROW);
    await expect(path(page)).toHaveAttribute('data-columns', '1');
    await page.setViewportSize(PHONE);
    await expect(path(page)).toHaveAttribute('data-columns', '2');
    // At 200% text, 20rem is 640 px.
    await setTextSize(page, '200%');
    await expect(path(page)).toHaveAttribute('data-columns', '1');
    await setTextSize(page, '100%');
    await expect(path(page)).toHaveAttribute('data-columns', '2');
  });

  test('a skin with 1 column has 1 column on a phone and 2 on desktop', async ({ page }) => {
    await open(page, PHONE, 1);
    await expect(path(page)).toHaveAttribute('data-columns', '1');
    await page.setViewportSize(DESKTOP);
    await expect(path(page)).toHaveAttribute('data-columns', '2');
  });
});

test.describe('the line of the path', () => {
  test('1 column: solid after a done tile, dashed after each other tile, none after the last', async ({
    page,
  }) => {
    await open(page, NARROW);
    const accent = await tokenColor(page, '--s-color-accent');
    const edge = await tokenColor(page, '--s-color-line');
    expect(accent).not.toBe(edge);
    expect((await line(stops(page).nth(0))).start).toEqual(['solid', accent]);
    expect((await line(stops(page).nth(1))).start).toEqual(['solid', accent]);
    expect((await line(stops(page).nth(2))).start).toEqual(['dashed', edge]);
    expect((await line(stops(page).nth(4))).start).toEqual(['dashed', edge]);
    expect((await line(stops(page).nth(5))).display).toBe('none');
  });

  test('2 columns: the line turns to the next tile and ends at its side', async ({ page }) => {
    await open(page);
    const accent = await tokenColor(page, '--s-color-accent');
    const edge = await tokenColor(page, '--s-color-line');
    // Tile 1 is left: its line goes down at its middle and then to the right.
    const first = await line(stops(page).nth(0));
    expect(first.start).toEqual(['solid', accent]);
    expect(first.below).toEqual(['solid', accent]);
    expect(first.end[0]).toBe('none');
    expect(first.width).toBe('3px');
    // Tile 4 is right: its line goes to the left.
    const fourth = await line(stops(page).nth(3));
    expect(fourth.end).toEqual(['dashed', edge]);
    expect(fourth.below).toEqual(['dashed', edge]);
    expect(fourth.start[0]).toBe('none');
    expect((await line(stops(page).nth(5))).display).toBe('none');
    // The turn of each line is at the end of its list item. The next tile starts above that
    // place and ends below it, also when its content is short (tile 6).
    for (let index = 0; index < 5; index += 1) {
      const stop = await box(stops(page).nth(index));
      const next = await box(
        stops(page)
          .nth(index + 1)
          .getByRole('link'),
      );
      const turn = stop.y + stop.height;
      expect(next.y, `tile ${index + 2} starts above the line`).toBeLessThan(turn);
      expect(next.y + next.height, `tile ${index + 2} ends below the line`).toBeGreaterThan(turn);
    }
  });
});

test.describe('a long word', () => {
  /** The size, the box and the lines of each script word of the path. */
  const measure = (page: Page) =>
    path(page)
      .locator('[lang="te"]')
      .evaluateAll((elements) =>
        elements.map((element) => {
          const style = getComputedStyle(element);
          return {
            text: element.textContent,
            size: parseFloat(style.fontSize),
            fits: element.scrollWidth <= element.clientWidth,
            lines: Math.round(
              element.getBoundingClientRect().height / parseFloat(style.lineHeight),
            ),
          };
        }),
      );
  const sideways = (page: Page) =>
    page.evaluate(() => {
      const root = document.documentElement;
      return root.scrollWidth - root.clientWidth;
    });

  for (const viewport of [NARROW, PHONE, DESKTOP]) {
    test(`at ${viewport.width} px, each word fits its tile, and is not smaller at 200% text`, async ({
      page,
    }) => {
      await open(page, viewport);
      await expect.poll(async () => (await measure(page)).every((item) => item.fits)).toBe(true);
      const normal = await measure(page);
      // A word is on 1 line. The phrase has 3 words, so it can have up to 3 lines.
      for (const item of normal) {
        expect(item.lines, item.text!).toBeLessThanOrEqual(item.text!.includes(' ') ? 3 : 1);
      }
      expect(await sideways(page)).toBe(0);

      await setTextSize(page, '200%');
      await expect.poll(async () => (await measure(page)).every((item) => item.fits)).toBe(true);
      const large = await measure(page);
      for (const [index, item] of large.entries()) {
        expect(item.size, item.text!).toBeGreaterThanOrEqual(normal[index]!.size);
        expect(item.lines, item.text!).toBeLessThanOrEqual(item.text!.includes(' ') ? 3 : 1);
      }
      expect(await sideways(page)).toBe(0);
    });
  }

  test('at 320 px with 200% text, the long word goes below the smallest script size and does not scroll', async ({
    page,
  }) => {
    await open(page, NARROW);
    await setTextSize(page, '200%');
    const long = word(page, LONG);
    // --s-script-size-min is 1.375rem: 44 px at 200% text.
    await expect
      .poll(() => long.evaluate((el) => parseFloat(getComputedStyle(el).fontSize)))
      .toBeLessThan(44);
    const state = await long.evaluate((element) => ({
      fits: element.scrollWidth <= element.clientWidth,
      overflow: getComputedStyle(element).overflowX,
      focusable: element.tabIndex >= 0,
      wrap: getComputedStyle(element).overflowWrap,
    }));
    expect(state).toEqual({ fits: true, overflow: 'visible', focusable: false, wrap: 'normal' });
    // A short word keeps the smallest size or more.
    const short = await word(page, 'అక్క').evaluate((el) =>
      parseFloat(getComputedStyle(el).fontSize),
    );
    expect(short).toBeGreaterThanOrEqual(44);
  });

  test('the side paddings of a tile do not grow with the text', async ({ page }) => {
    await open(page, NARROW);
    const paddings = () =>
      tile(page, '6. Review of the unit Speech Not started').evaluate((element) => {
        const style = getComputedStyle(element);
        return [style.paddingLeft, style.paddingRight, style.paddingTop];
      });
    expect(await paddings()).toEqual(['12px', '12px', '8px']);
    await setTextSize(page, '200%');
    expect(await paddings()).toEqual(['12px', '12px', '16px']);
  });
});

test.describe('the unit header', () => {
  test('opens and closes its path, and has the stamp of a complete unit', async ({ page }) => {
    await open(page);
    // The learner reset 1 lesson of unit 1: the count is lower, and the stamp stays.
    const first = harness(page).getByRole('button', {
      name: 'Unit 1 Greetings 1 of 2 done Unit complete',
      exact: true,
    });
    await expect(first).toHaveAttribute('aria-expanded', 'false');
    await expect(harness(page).getByRole('heading', { level: 2 })).toHaveCount(3);
    const stamp = first.locator('.ustamp');
    // 2.25rem in a closed unit, --c-size-target in an open unit.
    expect(await stamp.evaluate((el) => (el as HTMLElement).offsetWidth)).toBe(36);
    await first.click();
    await expect(first).toHaveAttribute('aria-expanded', 'true');
    expect(await stamp.evaluate((el) => (el as HTMLElement).offsetWidth)).toBe(44);
    await expect(harness(page).getByRole('list')).toHaveCount(2);
    // A unit that is not complete has no stamp.
    await expect(
      harness(page).getByRole('button', { name: 'Unit 3 More letters 0 of 1 done', exact: true }),
    ).toBeVisible();
    await expect(unit(page, 2).locator('.ustamp')).toHaveCount(0);
  });

  test('an open unit has the bar, and its fill has the share that is done', async ({ page }) => {
    await open(page);
    const bar = unit(page, 2).locator('.uhead-bar');
    const fill = bar.locator('.uhead-fill');
    await expect(unit(page, 1).locator('.uhead-bar')).toHaveCount(0);
    // 2 of 6 lessons are done. The fill moves with a transform, and the bar cuts it.
    await expect
      .poll(async () => {
        const [outer, inner] = [await box(bar), await box(fill)];
        return (inner.x + inner.width - outer.x) / outer.width;
      })
      .toBeCloseTo(2 / 6, 2);
    expect((await box(fill)).width).toBeCloseTo((await box(bar)).width, 0);
    expect((await box(bar)).height).toBe(8);
  });

  test('the 3 units have the 3 soft fills in turn', async ({ page }) => {
    await open(page);
    const fills = ['--s-color-accent-soft', '--s-color-second-soft', '--s-color-deco-soft'];
    for (const [index, token] of fills.entries()) {
      await expect(unit(page, index + 1)).toHaveCSS(
        'background-color',
        await tokenColor(page, token),
      );
    }
  });

  for (const viewport of [NARROW, PHONE]) {
    test(`at ${viewport.width} px with 200% text, no word of a title is split`, async ({
      page,
    }) => {
      await open(page, viewport);
      await setTextSize(page, '200%');
      for (const number of [1, 2, 3]) {
        const lines = await unit(page, number)
          .locator('.uhead-title')
          .evaluate((element) => {
            // Each word is in its own range: a word that is split has 2 boxes or more.
            const text = element.firstChild as Text;
            const split: string[] = [];
            for (const match of text.data.matchAll(/\S+/g)) {
              const range = document.createRange();
              range.setStart(text, match.index);
              range.setEnd(text, match.index + match[0].length);
              if (range.getClientRects().length > 1) split.push(match[0]);
            }
            return split;
          });
        expect(lines, `unit ${number}`).toEqual([]);
      }
      expect(
        await page.evaluate(() => {
          const root = document.documentElement;
          return root.scrollWidth - root.clientWidth;
        }),
      ).toBe(0);
    });
  }
});

test('keyboard only: each header and each tile takes the focus, with a ring in view', async ({
  page,
}) => {
  await open(page);
  const focus = await tokenColor(page, '--c-color-focus');
  await harness(page).getByRole('button', { name: 'English' }).focus();
  await page.keyboard.press('Tab');
  await expect(unit(page, 1)).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(unit(page, 2)).toBeFocused();
  await expect(unit(page, 2)).toHaveCSS('outline-color', focus);
  await expect(unit(page, 2)).toHaveCSS('outline-style', 'solid');
  await expect(unit(page, 2)).toHaveCSS('outline-width', '3px');
  await expect(unit(page, 2)).toHaveCSS('outline-offset', '2px');
  // The DOM order is the lesson order.
  for (const name of [/1\. Mother/, /2\. First letters/, /3\. Older sister/, /4\. A long word/]) {
    await page.keyboard.press('Tab');
    await expect(path(page).getByRole('link', { name })).toBeFocused();
  }
  const long = path(page).getByRole('link', { name: /4\. A long word/ });
  await expect(long).toHaveCSS('outline-color', focus);
  await expect(long).toHaveCSS('outline-style', 'solid');
  await expect(long).toHaveCSS('outline-width', '3px');
  await expect(long).toHaveCSS('outline-offset', '2px');
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('picked')).toHaveText('long-word');
  // Each control is 44 px high or more.
  for (const control of await harness(page).locator('a, h2 button').all()) {
    expect((await box(control)).height).toBeGreaterThanOrEqual(44);
  }
  // Enter closes the unit, and the focus stays on its header.
  await unit(page, 2).focus();
  await page.keyboard.press('Enter');
  await expect(unit(page, 2)).toHaveAttribute('aria-expanded', 'false');
  await expect(unit(page, 2)).toBeFocused();
  await expect(path(page)).toHaveCount(0);
});

test.describe('pressed', () => {
  const next = (page: Page) => path(page).getByRole('link', { name: /3\. Older sister/ });
  const hold = async (page: Page, control: Locator) => {
    await control.scrollIntoViewIfNeeded();
    const { x, y, width, height } = await box(control);
    await page.mouse.move(x + width / 2, y + height / 2);
    await page.mouse.down();
  };

  test('a pressed tile gets 3% smaller, and a pressed header 6%', async ({ page }) => {
    await open(page);
    await hold(page, next(page));
    await expect(next(page)).toHaveCSS('transform', 'matrix(0.97, 0, 0, 0.97, 0, 0)');
    await page.mouse.up();
    await hold(page, unit(page, 3));
    await expect(unit(page, 3)).toHaveCSS('transform', 'matrix(0.94, 0, 0, 0.94, 0, 0)');
    await page.mouse.up();
  });

  test('with reduced motion, nothing changes size and nothing moves', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await open(page);
    const text = await tokenColor(page, '--s-color-text');
    await expect(next(page)).toHaveCSS('transition-duration', '0s');
    await hold(page, next(page));
    await expect(next(page)).toHaveCSS('transform', 'none');
    // The pressed control has the hover look: its edge has the text color.
    await expect(next(page)).toHaveCSS('border-top-color', text);
    await page.mouse.up();
    await expect(unit(page, 3)).toHaveCSS('transition-duration', '0s');
    await hold(page, unit(page, 3));
    await expect(unit(page, 3)).toHaveCSS('transform', 'none');
    await expect(unit(page, 3)).toHaveCSS('border-top-color', text);
    await page.mouse.up();
    await expect(unit(page, 2).locator('.uhead-fill')).toHaveCSS('transition-duration', '0s');
    // No part of the harness has an animation.
    expect(await page.evaluate(() => document.getAnimations().length)).toBe(0);
  });
});

for (const colorScheme of ['light', 'dark'] as const) {
  test(`with forced colors, each edge and each state shows (${colorScheme})`, async ({ page }) => {
    await page.emulateMedia({ forcedColors: 'active', colorScheme });
    await open(page);
    const highlight = await systemColor(page, 'Highlight');
    const canvasText = await systemColor(page, 'CanvasText');
    const canvas = await systemColor(page, 'Canvas');
    // The "next" tile has an edge of `Highlight`. It also has the tag "Next" in words.
    const next = path(page).getByRole('link', { name: /3\. Older sister/ });
    await expect(next).toHaveCSS('border-top-color', highlight);
    await expect(next).toHaveCSS('border-top-width', '3px');
    // A unit header has an edge of `CanvasText`.
    for (const number of [1, 2, 3]) {
      await expect(unit(page, number)).toHaveCSS('border-top-color', canvasText);
      await expect(unit(page, number)).toHaveCSS('border-top-width', '1px');
      await expect(unit(page, number)).toHaveCSS('border-top-style', 'solid');
    }
    // The track has an edge, and the fill is `Highlight`.
    const bar = unit(page, 2).locator('.uhead-bar');
    await expect(bar).toHaveCSS('border-top-color', canvasText);
    await expect(bar).toHaveCSS('background-color', canvas);
    await expect(bar.locator('.uhead-fill')).toHaveCSS('background-color', highlight);
    // The done mark keeps its edge, and the done line is `Highlight`.
    const mark = path(page).locator('.ptile-mark').first();
    await expect(mark).toHaveCSS('border-top-color', canvasText);
    await expect(mark).toHaveCSS('background-color', canvas);
    expect((await line(stops(page).nth(0))).below).toEqual(['solid', highlight]);
    expect((await line(stops(page).nth(2))).below[0]).toBe('dashed');
  });
}

// WCAG 2.0 to 2.2, levels A and AA. Contrast differs between the themes, so scan both.
for (const colorScheme of ['light', 'dark'] as const) {
  test(`the path has no axe violations in the ${colorScheme} theme`, async ({ page }) => {
    await page.emulateMedia({ colorScheme });
    await open(page);
    await unit(page, 1).click();
    const results = await new AxeBuilder({ page })
      .include('[data-testid="path-harness"]')
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
      .analyze();
    const violations = results.violations.flatMap((v) =>
      v.nodes.map((node) => `${v.id}: ${node.target.join(' ')} (${v.helpUrl})`),
    );
    expect(violations).toEqual([]);
    expect(results.passes.map((p) => p.id)).toContain('color-contrast');
  });
}
