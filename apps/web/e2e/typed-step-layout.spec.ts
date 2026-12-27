// A typed answer step with the Telugu keyboard (docs/design-standard, chapter 6, "Pinned parts",
// rules 7 and 8). The keyboard panel is at the bottom edge and takes 56% of the viewport height or
// less. The header and the action bar stay pinned only while the content keeps 30%. The 3 runs are
// those of "Tests for pinned parts" in docs/design-standard/accessibility.md. This spec also runs
// in Firefox, which does not scroll a control that is partly in view when it gets the focus.
import { expect, test, type Page } from '@playwright/test';
import { button, heading, openLesson, PAUSE_MS, press, resultHeading, scan } from './lib/lesson';
import { motionEnd } from './lib/motion';
import {
  KEYS_CONTENT_SHARE,
  KEYS_SHARE,
  look,
  measured,
  typingOnly,
  walk,
} from './lib/task-layout';

// In Chromium, with motion on, as most learners have it (docs/building.md, "Motion in the
// tests"). Firefox runs the spec with reduced motion, so each form of the motion has a run.
test.use({
  reducedMotion: async ({ browserName }, use) => {
    await use(browserName === 'chromium' ? 'no-preference' : 'reduce');
  },
});

type Size = { width: number; height: number };

const main = (page: Page) => page.locator('main.lesson');
const bar = (page: Page) => page.locator('.abar');
const field = (page: Page) => page.getByRole('textbox', { name: 'Your answer in Telugu letters' });
const retype = (page: Page) => page.getByRole('textbox', { name: 'Now type the right answer' });
const panel = (page: Page) => page.getByRole('region', { name: 'Telugu keyboard' });
const toggle = (page: Page) => page.getByRole('button', { name: 'Telugu keys' });

/** Opens the lesson at its typed answer, at one window size and one text size. */
async function openTyping(page: Page, viewport: Size, textSize = '100%') {
  await page.setViewportSize(viewport);
  await openLesson(page, { data: typingOnly });
  await page.evaluate((size) => (document.documentElement.style.fontSize = size), textSize);
  await press(page, 'Start lesson');
  await expect(heading(page)).toHaveText('Type the word in Telugu');
}

/**
 * The answer field of the page (the first answer, or the retype) while another control has the
 * focus. `null` if all of the field shows: it is in the window, above the keyboard panel, inside
 * each box that clips it, and on top. Otherwise the problem.
 */
function fieldProblem(page: Page) {
  return page.evaluate(() => {
    const input = document.querySelector<HTMLElement>('main.lesson input[type="text"]');
    if (!input) return 'no field';
    const box = input.getBoundingClientRect();
    const keys = document.querySelector('#ot-keyboard-panel')?.getBoundingClientRect();
    const bottom = keys ? keys.top : window.innerHeight;
    if (box.top < -0.5) return 'the field is above the view';
    if (box.bottom > bottom + 0.5) return 'the field is under the keyboard panel';
    for (let around = input.parentElement; around; around = around.parentElement) {
      if (getComputedStyle(around).overflowY === 'visible') continue;
      const clip = around.getBoundingClientRect();
      if (box.top < clip.top - 0.5 || box.bottom > clip.bottom + 0.5) return 'the field is cut';
    }
    const hit = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
    return hit === input ? null : 'the field is not on top';
  });
}

/** The focus is on a key of the keyboard panel, and all of the answer field shows. */
async function expectFieldWithKey(page: Page, message: string) {
  await expect(panel(page).locator('button:focus'), message).toHaveCount(1);
  await expect.poll(() => fieldProblem(page), { message }).toBeNull();
  // The page stays so, after it measured again.
  await measured(page);
  expect(await fieldProblem(page), message).toBeNull();
}

/**
 * Moves the focus from the field into the keyboard panel and from key to key. The answer field
 * shows at each key. Then Escape gives the focus back to the field.
 */
async function walkKeys(page: Page, input: ReturnType<typeof field>) {
  await input.focus();
  await expect(panel(page)).toBeVisible();
  await page.keyboard.press('Alt+ArrowDown');
  await expectFieldWithKey(page, 'Alt+ArrowDown');
  // Down through the rows to the bottom row, along a row, and to the 4 corners of the grid.
  const keys = ['ArrowDown', 'ArrowDown', 'ArrowDown', 'ArrowDown', 'ArrowDown', 'ArrowDown'];
  for (const key of [...keys, 'ArrowRight', 'End', 'Home', 'Control+Home', 'Control+End']) {
    await page.keyboard.press(key);
    await expectFieldWithKey(page, key);
  }
  await page.keyboard.press('Escape');
  await expect(input).toBeFocused();
  // The switch of the keys is the second way into the panel.
  await page.keyboard.press('Tab');
  await expect(toggle(page)).toBeFocused();
  await page.keyboard.press('Enter');
  await expectFieldWithKey(page, 'the switch "Telugu keys"');
  await page.keyboard.press('Escape');
  await expect(input).toBeFocused();
}

/**
 * Presses Alt+ArrowDown in the frame that adds the keyboard panel to the page, so the focus is on a
 * key before the page has the height of the panel. A fast learner does this, and so does this spec
 * on a slow computer.
 */
function focusKeyAsPanelOpens(input: ReturnType<typeof field>) {
  return input.evaluate((element) => {
    const observer = new MutationObserver(() => {
      if (!document.querySelector('#ot-keyboard-panel button')) return;
      observer.disconnect();
      element.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'ArrowDown', altKey: true, bubbles: true }),
      );
    });
    observer.observe(document.body, { childList: true, subtree: true });
    (element as HTMLInputElement).focus();
  });
}

/**
 * The focus ring of the answer field that has the focus. `null` if all of the ring shows: it is in
 * the window, above the keyboard panel, and inside each box that clips it. Otherwise the problem.
 */
function ringProblem(page: Page) {
  return page.evaluate(() => {
    const input = document.activeElement;
    if (!(input instanceof HTMLInputElement)) return 'the focus is not in a field';
    const style = getComputedStyle(input);
    const ring = parseFloat(style.outlineWidth) + parseFloat(style.outlineOffset);
    if (style.outlineStyle === 'none' || !(ring > 0)) return 'the field has no focus ring';
    const box = input.getBoundingClientRect();
    const keys = document.querySelector('#ot-keyboard-panel')?.getBoundingClientRect();
    const bottom = keys ? keys.top : window.innerHeight;
    if (box.top - ring < -0.5) return 'the ring is above the view';
    if (box.bottom + ring > bottom + 0.5) return 'the ring is under the keyboard panel';
    for (let around = input.parentElement; around; around = around.parentElement) {
      if (getComputedStyle(around).overflowY === 'visible') continue;
      const clip = around.getBoundingClientRect();
      if (box.top - ring < clip.top - 0.5 || box.bottom + ring > clip.bottom + 0.5) {
        return 'the ring is cut';
      }
    }
    return null;
  });
}

/**
 * The answer field has the focus and the keyboard panel is open: the content keeps its share of
 * the viewport height, and no part covers the field or its focus ring.
 */
async function expectRoom(page: Page) {
  await expect(panel(page)).toBeVisible();
  await expect.poll(async () => (await look(page)).problem).toBeNull();
  await expect.poll(() => ringProblem(page)).toBeNull();
  await measured(page);
  const { free, keys, problem } = await look(page);
  expect(problem).toBeNull();
  expect(await ringProblem(page)).toBeNull();
  expect(keys).toBeGreaterThan(0);
  expect(keys).toBeLessThanOrEqual(KEYS_SHARE);
  expect(free).toBeGreaterThanOrEqual(KEYS_CONTENT_SHARE);
}

/** A wrong answer: the result shows, with the field of the retype in the action bar. */
async function miss(page: Page) {
  await field(page).fill('క');
  await page.waitForTimeout(PAUSE_MS);
  await page.keyboard.press('Enter');
  await expect(resultHeading(page)).toHaveText('Not quite');
  await expect(resultHeading(page)).toBeFocused();
  await expect(panel(page)).toBeHidden();
}

const RUNS = [
  ['run 1', '100%', { width: 360, height: 553 }],
  ['run 2', '130%', { width: 360, height: 740 }],
  ['run 3', '200%', { width: 360, height: 740 }],
] as const;

for (const [name, textSize, viewport] of RUNS) {
  const at = `${name}: at ${textSize} text and ${viewport.width} by ${viewport.height} px`;

  test(`${at}, the content keeps 30%, and the keyboard covers no control that has the focus`, async ({
    page,
  }) => {
    test.setTimeout(120_000);
    await openTyping(page, viewport, textSize);

    // The first answer.
    await field(page).focus();
    await expectRoom(page);
    const names = await walk(page);
    expect(names).toEqual(expect.arrayContaining(['INPUT', 'BUTTON Telugu keys', 'BUTTON Check']));
    expect(names.at(-1)).toBe('BUTTON Check');

    // The retype after a miss: the field is in the action bar, with the result.
    await field(page).focus();
    await miss(page);
    await retype(page).focus();
    await expectRoom(page);
    expect(await walk(page)).toEqual(
      expect.arrayContaining(['INPUT', 'BUTTON Telugu keys', 'BUTTON Check']),
    );
  });

  test(`${at}, the answer field stays in view while a key has the focus`, async ({ page }) => {
    test.setTimeout(120_000);
    await openTyping(page, viewport, textSize);
    await walkKeys(page, field(page));
    await miss(page);
    await walkKeys(page, retype(page));
  });
}

const EARLY = [
  ['the bars stay pinned', { width: 390, height: 844 }, 'true'],
  ['the bars become not pinned', { width: 360, height: 553 }, 'false'],
] as const;

for (const [name, viewport, pinned] of EARLY) {
  test(`a key gets the focus as the panel opens, and ${name}: the answer field shows`, async ({
    page,
  }) => {
    await openTyping(page, viewport);
    await focusKeyAsPanelOpens(field(page));
    await expectFieldWithKey(page, 'Alt+ArrowDown as the panel opens');
    await expect(main(page)).toHaveAttribute('data-pinned', pinned);
  });

  test(`the switch opens the panel before the field had the focus, and ${name}: the answer field shows`, async ({
    page,
  }) => {
    await openTyping(page, viewport);
    await button(page, 'Show answer').focus();
    await page.keyboard.press('Shift+Tab');
    await expect(toggle(page)).toBeFocused();
    await page.keyboard.press('Enter');
    await expectFieldWithKey(page, 'the switch "Telugu keys" with no focus in the field before');
    await expect(main(page)).toHaveAttribute('data-pinned', pinned);
  });
}

// --- The bars stay pinned with the keyboard open -------------------------------------------

/** The edges of the action bar and of the keyboard panel, and the scroll range of the document. */
function edges(page: Page) {
  return page.evaluate(() => {
    const bar = document.querySelector('main.lesson > .abar')!.getBoundingClientRect();
    const keys = document.querySelector('#ot-keyboard-panel')?.getBoundingClientRect();
    const root = document.documentElement;
    return {
      barBottom: bar.bottom,
      keysTop: keys ? keys.top : null,
      window: window.innerHeight,
      range: root.scrollHeight - root.clientHeight,
    };
  });
}

/**
 * The largest distance between 2 edges that are at the same place, in px. The document can scroll
 * by 1 px, because the hidden status regions of the app shell are after the page and 1 px high.
 * The page ends at a whole px above the keyboard panel, and the panel can end at a half px.
 */
const EDGE_PX = 2;

/** With no keyboard panel, the pinned action bar is at the bottom edge of the window. */
async function expectBarAtBottom(page: Page) {
  await expect(panel(page)).toBeHidden();
  await expect(main(page)).toHaveAttribute('data-pinned', 'true');
  await expect
    .poll(async () => {
      const { barBottom, window } = await edges(page);
      return Math.abs(barBottom - window);
    })
    .toBeLessThan(EDGE_PX);
}

/** With the keyboard panel, the pinned action bar is directly above the panel. */
async function expectBarAboveKeys(page: Page) {
  await expect(panel(page)).toBeVisible();
  await expect(main(page)).toHaveAttribute('data-pinned', 'true');
  await expect
    .poll(async () => {
      const { barBottom, keysTop } = await edges(page);
      return Math.abs(barBottom - keysTop!);
    })
    .toBeLessThan(EDGE_PX);
  // The document does not scroll: only the task does. The hidden status regions of the app shell
  // are after the page, and they are 1 px high.
  expect((await edges(page)).range).toBeLessThanOrEqual(1);
}

/**
 * The text that asks again, in the pinned layout. `null` if the focus is in the answer field, all
 * of the field shows, and the start of the text is in the part that scrolls and on top.
 */
function askProblem(page: Page) {
  return page.evaluate(() => {
    const input = document.querySelector<HTMLElement>('main.lesson input[type="text"]');
    const text = document.querySelector('.ask')?.firstElementChild;
    const panes = document.querySelector('main.lesson > .panes');
    if (!input || !text || !panes) return 'no field or no text';
    if (document.activeElement !== input) return 'the focus is not in the field';
    const clip = panes.getBoundingClientRect();
    const box = text.getBoundingClientRect();
    if (box.top < clip.top - 0.5) return 'the text is above the part that scrolls';
    if (box.bottom > clip.bottom + 0.5) return 'the text is below the part that scrolls';
    const hit = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
    return hit && text.contains(hit) ? null : 'the text is not on top';
  });
}

const PINNED = [
  ['a tall phone', { width: 390, height: 844 }, true],
  ['a tall desktop window', { width: 1280, height: 1000 }, false],
] as const;

for (const [name, viewport, hasTouch] of PINNED) {
  const at = `${name}, ${viewport.width} by ${viewport.height} px`;

  test.describe(at, () => {
    test.use({ hasTouch });

    const pressCheck = async (page: Page) => {
      await page.waitForTimeout(PAUSE_MS);
      if (hasTouch) await button(page, 'Check').tap();
      else await button(page, 'Check').click();
    };

    test('the bars stay pinned with the keyboard open, and the action bar is above the panel', async ({
      page,
    }) => {
      test.setTimeout(120_000);
      await openTyping(page, viewport);
      await expectBarAtBottom(page);

      await field(page).focus();
      await expectBarAboveKeys(page);
      await expectRoom(page);
      expect(await fieldProblem(page)).toBeNull();
      expect((await walk(page)).at(-1)).toBe('BUTTON Check');
      // The focus left the field and its switch, so the panel closed.
      await expectBarAtBottom(page);

      await walkKeys(page, field(page));
      await expectBarAboveKeys(page);
    });

    test('"Check" in the pinned bar asks again by the field, and then gives the result', async ({
      page,
    }) => {
      await openTyping(page, viewport);
      await field(page).focus();
      await expectBarAboveKeys(page);

      // No answer: the focus goes back to the field, so the panel stays, and the text shows.
      await pressCheck(page);
      await expect(page.locator('.ask')).toContainText('Type an answer.');
      await expect(field(page)).toBeFocused();
      await expect.poll(() => askProblem(page)).toBeNull();
      await expectBarAboveKeys(page);
      expect(await fieldProblem(page)).toBeNull();

      // The same with the panel closed before the press: the focus opens it.
      await button(page, 'Show answer').focus();
      await expectBarAtBottom(page);
      await pressCheck(page);
      await expect(field(page)).toBeFocused();
      await expectBarAboveKeys(page);
      await expect.poll(() => askProblem(page)).toBeNull();
      expect(await fieldProblem(page)).toBeNull();

      // The right answer: one press gives the result. The panel closes, and the bar goes down.
      await field(page).fill('కన');
      await expectBarAboveKeys(page);
      await pressCheck(page);
      await expect(resultHeading(page)).toHaveText('Right');
      await expect(resultHeading(page)).toBeFocused();
      await expectBarAtBottom(page);
      await expect(resultHeading(page)).toBeInViewport({ ratio: 1 });
    });
  });
}

test('on a short phone, the bars are pinned only while the keyboard panel is closed', async ({
  page,
}) => {
  await openTyping(page, { width: 360, height: 553 });
  await expectBarAtBottom(page);

  // The panel and the bars together leave less than 30%: nothing is pinned, and the page scrolls.
  await field(page).focus();
  await expect(panel(page)).toBeVisible();
  await expect(main(page)).toHaveAttribute('data-pinned', 'false');
  await expect.poll(() => fieldProblem(page)).toBeNull();
  await expectRoom(page);

  // The focus leaves the field and its switch: the panel closes, and the bars are pinned again.
  await page.keyboard.press('Tab');
  await expect(toggle(page)).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(button(page, 'Show answer')).toBeFocused();
  await expectBarAtBottom(page);
  await measured(page);
  expect((await look(page)).problem).toBeNull();

  // The panel opens again from the pinned layout, with the page scrolled.
  await button(page, 'Report a problem').focus();
  await field(page).focus();
  await expect(panel(page)).toBeVisible();
  await expect(main(page)).toHaveAttribute('data-pinned', 'false');
  await expect.poll(() => fieldProblem(page)).toBeNull();
  await expect(bar(page)).toBeVisible();
});

// --- A result that is too high for the pinned bars ------------------------------------------

for (const how of ['"Show answer"', 'a wrong answer'] as const) {
  test(`at 200% text, the heading of the result is in view after ${how}`, async ({ page }) => {
    // The bars are pinned before the result. The bar of the result is too high for them, so it
    // becomes the last part of the page. The page measures this when the result comes
    // (LessonPlayer.svelte). So the bar does not come up from the bottom edge: that motion would
    // take the heading out of view, and the layout would not bring it back.
    await openTyping(page, { width: 360, height: 740 }, '200%');
    if (how === 'a wrong answer') {
      await field(page).fill('క');
      // The focus leaves the field, so the keyboard panel closes before the result comes.
      await button(page, 'Check').focus();
    }
    await expectBarAtBottom(page);
    await press(page, how === 'a wrong answer' ? 'Check' : 'Show answer');
    await expect(resultHeading(page)).toBeFocused();
    await expect(main(page)).toHaveAttribute('data-pinned', 'false');
    await expect(bar(page)).toHaveCSS('animation-name', 'none');
    await motionEnd(page);
    await measured(page);
    await expect(resultHeading(page)).toBeInViewport({ ratio: 1 });
    expect((await look(page)).problem).toBeNull();
  });
}

for (const colorScheme of ['light', 'dark'] as const) {
  test(`the pinned step with the keyboard has no axe violations in the ${colorScheme} theme`, async ({
    page,
    browserName,
  }) => {
    test.skip(browserName !== 'chromium', 'The axe checks run in Chromium.');
    await page.emulateMedia({ colorScheme });
    await openTyping(page, PINNED[0][1]);
    await field(page).focus();
    await expectBarAboveKeys(page);
    await scan(page, 'first answer');
    await miss(page);
    await retype(page).focus();
    await expect(panel(page)).toBeVisible();
    await scan(page, 'retype');
  });
}

// --- The keys at 200% text (design standard, input.md, "On-screen keys", rule 7) -------------

/**
 * Each button of the keyboard panel that shows: the font sizes of its glyph or label, the sizes
 * of a dotted circle and of its parent, how far a part of it is past the left or right side of
 * the button (`past`) and above or below it (`over`), and a problem if the button is outside
 * the panel or covers another button. The key area is at its top, so the sticky sign row covers
 * no key.
 */
function keyBoxes(page: Page) {
  return page.evaluate(() => {
    const panel = document.querySelector('#ot-keyboard-panel')!;
    panel.querySelector('.scroll')!.scrollTop = 0;
    const edge = panel.getBoundingClientRect();
    const buttons = [...panel.querySelectorAll('button')]
      .map((button) => ({ button, box: button.getBoundingClientRect() }))
      .filter(({ box }) => box.width > 0);
    return buttons.map(({ button, box }) => {
      const name = button.dataset.keyId ?? button.textContent!.trim();
      const parts = [...button.querySelectorAll('span:not(.visually-hidden)')];
      const inners = parts.map((part) => part.getBoundingClientRect());
      const over = Math.max(
        0,
        ...inners.map((inner) => Math.max(box.top - inner.top, inner.bottom - box.bottom)),
      );
      const past = Math.max(
        0,
        ...inners.map((inner) => Math.max(box.left - inner.left, inner.right - box.right)),
      );
      const covers = buttons.some(
        (other) =>
          other.button !== button &&
          // The key area scrolls: a key below its edge is clipped, not on the bottom row.
          other.button.closest('.scroll') === button.closest('.scroll') &&
          other.box.left < box.right - 0.5 &&
          other.box.right > box.left + 0.5 &&
          other.box.top < box.bottom - 0.5 &&
          other.box.bottom > box.top + 0.5,
      );
      let problem: string | null = null;
      if (box.left < edge.left - 0.5 || box.right > edge.right + 0.5) {
        problem = 'the key is outside the panel';
      } else if (covers) problem = 'the key covers another key';
      const size = (part: Element) => parseFloat(getComputedStyle(part).fontSize);
      const dot = button.querySelector('.glyph span');
      const circle = dot ? [size(dot), size(dot.parentElement!)] : null;
      return { name, sizes: parts.map(size), circle, past, over, problem };
    });
  });
}

/** The keys of both pages of the panel, with the sign row. */
async function allKeys(page: Page) {
  const keys = new Map<string, Awaited<ReturnType<typeof keyBoxes>>[number]>();
  const tabs = panel(page).locator('button[aria-pressed]');
  for (const tab of await tabs.all()) {
    await tab.click();
    await expect(tab).toHaveAttribute('aria-pressed', 'true');
    await measured(page);
    for (const key of await keyBoxes(page)) keys.set(key.name, key);
  }
  return keys;
}

/** Opens the typing step with the keyboard. After a consonant, the sign row shows. */
async function openKeys(page: Page, viewport: Size) {
  await openTyping(page, viewport);
  await field(page).fill('క');
  await field(page).focus();
  await expect(panel(page).getByRole('group', { name: 'Vowel signs' })).toBeVisible();
}

/** The keys at 100% text and at 200% text, in the same order. */
async function atBothTextSizes(page: Page) {
  const before = await allKeys(page);
  await page.evaluate(() => (document.documentElement.style.fontSize = '200%'));
  const after = await allKeys(page);
  expect([...after.keys()]).toEqual([...before.keys()]);
  expect([...before.keys()]).toEqual(
    expect.arrayContaining(['te-sign-aa', 'te-ka', 'te-zwnj', 'te-space', 'te-enter']),
  );
  return { before, after };
}

/**
 * A key with a glyph (`te-` id) keeps its size. A word grows with the text while it fits: the
 * space key, the joiners and the buttons of the header, which have no id.
 */
const WORD_KEYS = ['te-space', 'te-zwnj', 'te-zwj'];

function expectSizes(name: string, after: number[], before: number[]) {
  if (!name.startsWith('te-') || WORD_KEYS.includes(name)) {
    after.forEach((size, at) => expect(size, name).toBeGreaterThanOrEqual(before[at]!));
  } else {
    expect(after, name).toEqual(before);
  }
}

for (const width of [360, 320]) {
  for (const hasTouch of [false, true]) {
    test.describe(`keys at ${width}px${hasTouch ? ', touch' : ''}`, () => {
      test.use({ hasTouch });

      test('at 200% text, each glyph and label is inside its key, and none gets smaller', async ({
        page,
      }) => {
        await openKeys(page, { width, height: 740 });
        const { before, after } = await atBothTextSizes(page);
        expect([...after.values()].filter((key) => key.problem)).toEqual([]);
        for (const [name, { sizes, past, over }] of after) {
          expect(over, name).toBeLessThanOrEqual(0.5);
          // At 320px, the glyph of ౠ is wider than its key at 100% text already, with some
          // fonts (OtherTongue-cdta.92): large text must not make that worse.
          const limit =
            width === 320 && name === 'te-rr' ? Math.max(0.5, before.get(name)!.past + 0.5) : 0.5;
          expect(past, name).toBeLessThanOrEqual(limit);
          expectSizes(name, sizes, before.get(name)!.sizes);
        }
      });
    });
  }
}

// Screens where a key is not 40px high. On the short one, a sign glyph is taller than its key at
// 100% text already, so large text is compared with 100% text.
for (const viewport of [
  { width: 412, height: 915 },
  { width: 740, height: 360 },
]) {
  test.describe(`keys at ${viewport.width}x${viewport.height}, touch`, () => {
    test.use({ hasTouch: true });

    test('a sign has one dotted circle, and 200% text makes no glyph box worse', async ({
      page,
    }) => {
      await openKeys(page, viewport);
      const { before, after } = await atBothTextSizes(page);
      for (const keys of [before, after]) {
        const circles = [...keys.values()].flatMap((key) => (key.circle ? [key.circle] : []));
        expect(circles.length).toBeGreaterThan(0);
        expect(circles.filter(([dot, sign]) => dot !== sign)).toEqual([]);
      }
      expect([...after.values()].filter((key) => key.problem)).toEqual([]);
      for (const [name, { sizes, past, over }] of after) {
        const was = before.get(name)!;
        expect(past, name).toBeLessThanOrEqual(Math.max(0.5, was.past + 0.5));
        expect(over, name).toBeLessThanOrEqual(Math.max(0.5, was.over + 0.5));
        expectSizes(name, sizes, was.sizes);
      }
    });
  });
}

// --- The hint of the key switch (OtherTongue-cdta.86) ----------------------------------------

/** The boxes of the answer field, the switch and its hint, and the width that the page is too wide. */
function hintRow(page: Page) {
  return page.evaluate(() => {
    const box = (selector: string) =>
      document.querySelector(`main.lesson ${selector}`)!.getBoundingClientRect();
    const root = document.documentElement;
    return {
      answer: box('input[type="text"]'),
      keySwitch: box('[data-keyboard-toggle]'),
      hint: box('[data-keyboard-hint]'),
      overflow: root.scrollWidth - root.clientWidth,
    };
  });
}

/** The field keeps its width, the switch stays beside it, and the hint is below the 2. */
async function expectHintBelow(page: Page, message: string) {
  const { answer, keySwitch, hint, overflow } = await hintRow(page);
  expect(answer.width, message).toBeGreaterThanOrEqual(160);
  expect(keySwitch.left, message).toBeGreaterThanOrEqual(answer.right);
  expect(keySwitch.top, message).toBeLessThan(answer.bottom);
  expect(hint.top, message).toBeGreaterThanOrEqual(answer.bottom);
  expect(overflow, message).toBeLessThanOrEqual(0);
}

const HINTS = [
  ['Alt+Down: Telugu keys', 'Win32'],
  ['Option+Down: Telugu keys', 'MacIntel'],
] as const;

for (const [text, platform] of HINTS) {
  for (const width of [360, 320]) {
    for (const textSize of ['100%', '200%']) {
      test(`at ${width}px and ${textSize} text, "${text}" is below the field, also on the retype`, async ({
        page,
      }) => {
        await page.addInitScript((name) => {
          Object.defineProperty(navigator, 'userAgentData', { get: () => ({ platform: name }) });
        }, platform);
        await openTyping(page, { width, height: 740 }, textSize);
        await expect(page.locator('[data-keyboard-hint]')).toHaveText(text);
        await expectHintBelow(page, 'first answer');

        await field(page).fill('క');
        await button(page, 'Check').focus();
        await page.waitForTimeout(PAUSE_MS);
        await press(page, 'Check');
        await expect(resultHeading(page)).toHaveText('Not quite');
        await motionEnd(page);
        await expect(retype(page)).toBeVisible();
        await expectHintBelow(page, 'retype');
      });
    }
  }
}

for (const [text, platform] of HINTS) {
  for (const width of [1280, 640]) {
    test(`at ${width}px, "${text}" stays beside the field, also when the text asks again`, async ({
      page,
    }) => {
      await page.addInitScript((name) => {
        Object.defineProperty(navigator, 'userAgentData', { get: () => ({ platform: name }) });
      }, platform);
      await openTyping(page, { width, height: 800 });
      await expect(page.locator('[data-keyboard-hint]')).toHaveText(text);
      const before = await hintRow(page);
      expect(before.hint.left).toBeGreaterThanOrEqual(before.answer.right);
      expect(before.hint.top).toBeLessThan(before.answer.bottom);

      await page.waitForTimeout(PAUSE_MS);
      await press(page, 'Check');
      await expect(page.locator('.ask')).toContainText('Type an answer.');
      const after = await hintRow(page);
      // Relative to the field: the page can scroll when the keyboard panel opens.
      // Whole pixels: a difference of 2 decimals differs in the last digits.
      const place = ({ answer, keySwitch, hint }: typeof before) =>
        [
          answer.width,
          keySwitch.left - answer.left,
          keySwitch.top - answer.top,
          hint.left - answer.left,
          hint.top - answer.top,
        ].map(Math.round);
      expect(place(after)).toEqual(place(before));
    });
  }
}
