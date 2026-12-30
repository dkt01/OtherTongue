import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { contrast } from './lib/contrast';
import { link, serveCourse } from './lib/course';
import { atRest } from './lib/motion';

// KB-7 (keyboard spec sections 7.1 to 7.5, and the groups 6, 10, 12, 13, 14 and 16 of 12.3). Each
// test name starts with the spec item. The per-item table (test file and test name) is in the pull
// request. Items that e2e/keyboard.spec.ts already tests are not tested again here: 7.2 item 1
// ('12.3 group 8 (4.1.1 test 6): a press in a gap or on the padding keeps the focus') and 7.2 item 3 ('1: Alt+Down, then
// Enter on a key types into the field' and '12.3 group 7 (4.1.1 test 7): Tab to the toggle, Enter,
// then Enter on the first key'), 7.5 toggle size ('7.6: the toggle has the name, the panel id and a 44 x 44 px
// target') and the 200% and 400% zoom of 7.4 item 9 (the height-cap tests).

const panel = (page: Page) => page.getByRole('region', { name: 'Telugu keyboard' });
const key = (page: Page, id: string) => page.locator(`[data-key-id="te-${id}"]`);
const first = (page: Page) => page.getByLabel('First field');
const toggle = (page: Page) => page.getByRole('button', { name: 'Telugu keys' });
const signRow = (page: Page) => panel(page).getByRole('group', { name: 'Vowel signs' });
const liveRegions = (page: Page) => page.locator('[aria-live="polite"][aria-atomic="true"]');
const status = (page: Page) => panel(page).getByRole('status');

async function open(page: Page) {
  await serveCourse(page);
  await page.goto('/');
  // The home screen takes the focus when its lessons or its load error show: wait for one of
  // them. (WebKit does not take the test course, and the keyboard does not need it.)
  await expect(
    link(page, 'Open lesson 1')
      .or(page.getByRole('heading', { name: 'The lessons could not load' }))
      .or(page.getByRole('heading', { name: 'No lessons yet' })),
  ).toBeVisible();
  await page.evaluate(() => window.otKeyboardHarness!());
}

async function focusFirst(page: Page) {
  await open(page);
  await first(page).focus();
  await expect(panel(page)).toBeVisible();
}

/** Keyboard way in: Alt+Down, which puts focus on the first key of the page. */
async function intoPanel(page: Page) {
  await focusFirst(page);
  await page.keyboard.press('Alt+ArrowDown');
  await expect(key(page, 'ka')).toBeFocused();
}

/** The texts that the two live regions got, in order. Empty texts are not recorded. */
async function recordAnnouncements(page: Page) {
  await page.evaluate(() => {
    const log: string[] = [];
    (window as unknown as { otLog: string[] }).otLog = log;
    for (const region of document.querySelectorAll('[aria-live="polite"][aria-atomic="true"]')) {
      new MutationObserver(() => {
        const text = region.textContent?.trim();
        if (text) log.push(text);
      }).observe(region, { childList: true, characterData: true, subtree: true });
    }
  });
}
const announced = (page: Page) =>
  page.evaluate(() => [...(window as unknown as { otLog: string[] }).otLog]);

const styleOf = (el: Locator, ...props: string[]) =>
  el.evaluate((node, names) => {
    const style = getComputedStyle(node);
    return Object.fromEntries(names.map((name) => [name, style.getPropertyValue(name)])) as Record<
      string,
      string
    >;
  }, props);

/** The computed value of a CSS value (a system colour, for example) as the browser resolves it. */
const resolve = (page: Page, property: string, value: string) =>
  page.evaluate(
    ([name, css]) => {
      const probe = document.createElement('span');
      probe.style.setProperty(name!, css!);
      document.body.append(probe);
      const resolved = getComputedStyle(probe).getPropertyValue(name!);
      probe.remove();
      return resolved;
    },
    [property, value],
  );

// ---------------------------------------------------------------------------------------------
// 7.1 Structure

test('7.1 items 1, 2, 7, 8, 9, 10: landmark, buttons, sign group, page buttons, status, lang', async ({
  page,
}) => {
  await focusFirst(page);
  // Item 1: a named section with an id, not an application.
  expect(await panel(page).evaluate((el) => el.tagName)).toBe('SECTION');
  await expect(panel(page)).toHaveAttribute('id', /.+/);
  await expect(page.locator('[role="application"]')).toHaveCount(0);
  // Item 2: every key is a button of type button.
  const keys = await panel(page)
    .locator('[data-key-id]')
    .evaluateAll((els) => els.map((el) => [el.tagName, el.getAttribute('type')]));
  expect(keys.length).toBeGreaterThan(30);
  expect(keys.every(([tag, type]) => tag === 'BUTTON' && type === 'button')).toBe(true);
  // Item 8: page buttons have aria-pressed, no tablist.
  const pages = panel(page).locator('.page');
  await expect(pages).toHaveCount(2);
  await expect(pages.nth(0)).toHaveAttribute('aria-pressed', 'false');
  await expect(pages.nth(1)).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('[role="tablist"], [role="tab"]')).toHaveCount(0);
  // Item 9: the status span is in the DOM, empty, with the container that has no live role.
  await expect(status(page)).toHaveText('');
  const container = await status(page).evaluate((el) => ({
    live: el.parentElement!.getAttribute('aria-live'),
    role: el.parentElement!.getAttribute('role'),
    children: el.parentElement!.children.length,
  }));
  expect(container).toEqual({ live: null, role: null, children: 1 });
  // Item 7: the sign row is a labelled group, and shows after a consonant.
  await expect(signRow(page)).toHaveCount(0);
  await key(page, 'ka').click();
  await expect(signRow(page)).toBeVisible();
  // Item 10: the field is Telugu text.
  await expect(first(page)).toHaveAttribute('lang', 'te');
});

test('7.1 item 3: ka and the sign i have the English name then the glyph, with lang te', async ({
  page,
}) => {
  await focusFirst(page);
  await key(page, 'ka').click();
  // Item 3: Label in Name. The visible glyph is in the accessible name.
  const ka = page.getByRole('button', { name: 'ka క', exact: true });
  await expect(ka).toHaveCount(1);
  await expect(ka.locator('[lang="te"]')).toHaveText('క');
  const sign = page.getByRole('button', { name: 'vowel sign i ి', exact: true });
  await expect(sign).toHaveCount(1);
  await expect(sign.locator('[lang="te"]')).toContainText('ి');
  // The dotted circle is outside the name.
  await expect(sign.locator('[aria-hidden="true"]')).toHaveText('◌');
});

test('7.1 item 3: every Telugu key of both pages and the sign row ends its name with its glyph', async ({
  page,
}) => {
  await focusFirst(page);
  await key(page, 'ka').click();
  await expect(signRow(page)).toBeVisible();
  const checked = new Set<string>();
  const checkPage = async () => {
    const keys = await panel(page)
      .locator('[data-key-id]')
      .evaluateAll((els) =>
        els.map((el) => {
          const lang = el.querySelector<HTMLElement>('[lang="te"]');
          const rest = el.cloneNode(true) as HTMLElement;
          rest
            .querySelectorAll('.visually-hidden, [lang="te"], [aria-hidden="true"]')
            .forEach((n) => n.remove());
          return {
            id: el.getAttribute('data-key-id')!,
            role: el.classList[1]!,
            glyph: (lang?.textContent ?? '').replace('\u25cc', '').trim(),
            hasLang: lang !== null,
            // Any visible text outside the lang="te" span.
            stray: (rest.textContent ?? '').trim(),
          };
        }),
      );
    for (const { id, role, glyph, hasLang, stray } of keys) {
      if (['space', 'backspace', 'enter', 'hide', 'joiner'].includes(role)) continue;
      checked.add(id);
      expect(hasLang, `${id} has a lang="te" glyph`).toBe(true);
      expect(glyph, `${id} glyph`).not.toBe('');
      expect(stray, `${id} text outside lang="te"`).toBe('');
      const button = panel(page).locator(`[data-key-id="${id}"]`);
      const escaped = glyph.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      await expect(button, id).toHaveAccessibleName(new RegExp(`^[^\\s\u25cc].* ${escaped}$`));
      await expect(button, id).not.toHaveAccessibleName(/\u25cc/);
    }
  };
  await checkPage(); // The consonants page, with the sign row.
  await panel(page).locator('.page').first().click();
  await expect(key(page, 'a')).toBeVisible();
  await checkPage(); // The vowels page, with the sign row.
  expect(checked.size).toBeGreaterThan(60);
  for (const id of ['te-ka', 'te-a', 'te-sign-i']) expect(checked.has(id), id).toBe(true);
});

test('7.1 item 4: function keys have a name and show an icon only', async ({ page }) => {
  await focusFirst(page);
  for (const [id, name] of [
    ['backspace', 'backspace'],
    ['enter', 'enter'],
    ['space', 'space'],
  ] as const) {
    const button = key(page, id);
    await expect(button).toHaveAccessibleName(new RegExp(`^${name}$`, 'i'));
    await expect(button.locator('[aria-hidden="true"]')).toHaveCount(1);
  }
});

test('7.1 item 6: an unavailable key is aria-disabled, stays focusable and in the DOM', async ({
  page,
}) => {
  await focusFirst(page);
  const virama = key(page, 'virama');
  await expect(virama).toHaveAttribute('aria-disabled', 'true');
  await virama.focus();
  await expect(virama).toBeFocused();
  // The sign row does not use the state: it is not there at the start.
  await expect(signRow(page)).toHaveCount(0);
  await key(page, 'ka').click();
  await expect(signRow(page).locator('[aria-disabled]')).toHaveCount(0);
});

// ---------------------------------------------------------------------------------------------
// 7.2 Focus and keyboard operation

test('7.2 item 2: one tab stop, the first key, then the last focused key', async ({ page }) => {
  await focusFirst(page);
  const stops = panel(page).locator('button[tabindex="0"]');
  await expect(stops).toHaveCount(1);
  await expect(stops).toHaveAttribute('data-key-id', 'te-ka');
  await page.keyboard.press('Alt+ArrowDown');
  await page.keyboard.press('ArrowRight');
  await expect(key(page, 'kha')).toBeFocused();
  await expect(panel(page).locator('button[tabindex="0"]')).toHaveAttribute(
    'data-key-id',
    'te-kha',
  );
  // The vowels page starts with its own first key.
  await panel(page).locator('.page').first().click();
  await expect(key(page, 'a')).toBeVisible();
  await expect(panel(page).locator('button[tabindex="0"]')).toHaveCount(1);
  await expect(panel(page).locator('button[tabindex="0"]')).toHaveAttribute('data-key-id', 'te-a');
});

test('12.3 group 5: 7.2 item 4: arrow keys, Home, End, Ctrl+Home and Ctrl+End move in the grid', async ({
  page,
}) => {
  await intoPanel(page);
  const rect = (el: Locator) => el.evaluate((n) => n.getBoundingClientRect().toJSON());
  const focused = () => page.evaluate(() => document.activeElement?.getAttribute('data-key-id'));
  // Left stops at the start of the row, Right moves along it.
  await page.keyboard.press('ArrowLeft');
  await expect(key(page, 'ka')).toBeFocused();
  await page.keyboard.press('ArrowRight');
  await expect(key(page, 'kha')).toBeFocused();
  await page.keyboard.press('End');
  const end = await focused();
  const row = await panel(page)
    .locator('[data-key-id]')
    .evaluateAll((els, id) => {
      const el = els.find((e) => e.getAttribute('data-key-id') === id)!;
      const top = el.getBoundingClientRect().top;
      return els
        .filter((e) => Math.abs(e.getBoundingClientRect().top - top) < 2)
        .map((e) => e.getAttribute('data-key-id'));
    }, end);
  expect(row.at(-1)).toBe(end);
  await page.keyboard.press('ArrowRight');
  expect(await focused()).toBe(end);
  await page.keyboard.press('Home');
  expect(await focused()).toBe(row[0]);
  // Down goes to the key below whose centre is nearest.
  await key(page, 'ka').focus();
  await page.keyboard.press('ArrowDown');
  const below = await focused();
  const a = await rect(key(page, 'ka'));
  const b = await rect(panel(page).locator(`[data-key-id="${below}"]`));
  expect(b.top).toBeGreaterThan(a.top);
  expect(Math.abs(b.x + b.width / 2 - (a.x + a.width / 2))).toBeLessThan(a.width);
  await page.keyboard.press('ArrowUp');
  await expect(key(page, 'ka')).toBeFocused();
  // Up from the first page row goes to the header (the page buttons), then stops at the top.
  await page.keyboard.press('ArrowUp');
  await expect(panel(page).locator('.page').first()).toBeFocused();
  await page.keyboard.press('ArrowUp');
  await expect(panel(page).locator('.page').first()).toBeFocused();
  // Ctrl+End is the last key of the panel, Ctrl+Home the first.
  await page.keyboard.press('Control+End');
  // The last key of the panel is the rightmost key of the bottom row that has a box.
  const rightmost = await panel(page)
    .locator('.bottom button')
    .evaluateAll((els) => {
      const boxes = els
        .map((el) => ({ id: el.getAttribute('data-key-id'), right: el.getBoundingClientRect() }))
        .filter(({ right }) => right.width > 0)
        .sort((x, y) => y.right.right - x.right.right);
      return boxes[0]!.id;
    });
  expect(rightmost).toBeTruthy();
  expect(await focused()).toBe(rightmost);
  await page.keyboard.press('Control+Home');
  await expect(panel(page).locator('.page').first()).toBeFocused();
});

test('7.2 item 4: Up and Down skip the sign slot while the row is hidden, and use it when shown', async ({
  page,
}) => {
  await intoPanel(page);
  await page.keyboard.press('ArrowUp');
  await expect(panel(page).locator('.page').first()).toBeFocused();
  await page.keyboard.press('ArrowDown');
  // The sign row is hidden: the next row is the page row.
  await expect(key(page, 'ka')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(signRow(page)).toBeVisible();
  await page.keyboard.press('ArrowUp');
  await expect(signRow(page).locator('button:focus')).toHaveCount(1);
  await page.keyboard.press('ArrowDown');
  await expect(panel(page).locator('button:focus')).toHaveCount(1);
});

test('7.2 item 4: unavailable keys are in the grid, Up, Down, Left and Right stop on them', async ({
  page,
}) => {
  await intoPanel(page);
  const virama = key(page, 'virama');
  await expect(virama).toHaveAttribute('aria-disabled', 'true');
  // From the row above: Down from the key above the virama reaches it.
  await virama.focus();
  await page.keyboard.press('ArrowUp');
  const above = await page.evaluate(() => document.activeElement!.getAttribute('data-key-id'));
  expect(above).not.toBe('te-virama');
  await page.keyboard.press('ArrowDown');
  await expect(virama).toBeFocused();
  // From its row: Right and Left.
  await page.keyboard.press('ArrowRight');
  await expect(key(page, 'anusvara')).toBeFocused();
  await page.keyboard.press('ArrowLeft');
  await expect(virama).toBeFocused();
});

test('7.2 item 5, 6: Enter and Space press a key, Enter on a page button selects it', async ({
  page,
}) => {
  await intoPanel(page);
  await page.keyboard.press('Enter');
  await page.keyboard.press('Space');
  await expect(first(page)).toHaveValue('కక');
  const vowels = panel(page).locator('.page').first();
  await vowels.focus();
  await page.keyboard.press('Enter');
  await expect(vowels).toHaveAttribute('aria-pressed', 'true');
  await expect(vowels).toBeFocused();
  await expect(key(page, 'a')).toBeVisible();
  const consonants = panel(page).locator('.page').nth(1);
  await consonants.focus();
  await page.keyboard.press('Space');
  await expect(consonants).toHaveAttribute('aria-pressed', 'true');
  await expect(consonants).toBeFocused();
});

test('7.2 item 7, 8: Escape returns focus to the field, the panel stays open', async ({ page }) => {
  await intoPanel(page);
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Enter');
  await expect(panel(page)).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(first(page)).toBeFocused();
  await expect(panel(page)).toBeVisible();
  // The target is still set.
  await key(page, 'ka').click();
  await expect(first(page)).toHaveValue('ఖక');
  // Escape from a page button does the same.
  await key(page, 'ka').focus();
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('Escape');
  await expect(first(page)).toBeFocused();
  await expect(panel(page)).toBeVisible();
});

test('7.2 item 9: focus shows a 2 px outline with a 2 px offset', async ({ page }) => {
  await intoPanel(page);
  const style = await styleOf(key(page, 'ka'), 'outline-width', 'outline-style', 'outline-offset');
  expect(style).toEqual({
    'outline-width': '2px',
    'outline-style': 'solid',
    'outline-offset': '2px',
  });
});

test('7.2 item 10: hide button from the keyboard moves focus to the toggle', async ({ page }) => {
  await intoPanel(page);
  await key(page, 'ka').focus();
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('End');
  const hide = panel(page).getByRole('button', { name: 'Hide keyboard' });
  await expect(hide).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(panel(page)).toHaveCount(0);
  await expect(toggle(page)).toBeFocused();
  await expect(toggle(page)).toHaveAttribute('aria-expanded', 'false');
});

test('7.2 item 10: hide button with the pointer, focus outside the panel, does not move focus', async ({
  page,
}) => {
  await focusFirst(page);
  await panel(page).getByRole('button', { name: 'Hide keyboard' }).click();
  await expect(panel(page)).toHaveCount(0);
  await expect(first(page)).toBeFocused();
});

test.describe('7.2 item 10 on a touch screen', () => {
  test.use({ hasTouch: true, isMobile: true });

  test('the hide key, pressed from the keyboard, moves focus to the toggle', async ({ page }) => {
    await open(page);
    await first(page).tap();
    await expect(panel(page)).toBeVisible();
    await key(page, 'hide').focus();
    await page.keyboard.press('Enter');
    await expect(panel(page)).toHaveCount(0);
    await expect(toggle(page)).toBeFocused();
  });
});

// Group 6 (12.3) and 7.2 item 11, 7.3 item 7.
test('12.3 group 6: the sign row hides under a focused sign key, and focus moves to the first key', async ({
  page,
}) => {
  await focusFirst(page);
  await page.keyboard.press('Alt+ArrowDown');
  await expect(key(page, 'ka')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(first(page)).toHaveValue('క');
  await expect(signRow(page)).toBeVisible();
  const slot = panel(page).locator('.slot');
  const slotBefore = (await slot.boundingBox())!;
  await key(page, 'sign-i').focus();
  await page.keyboard.press('Enter');
  await expect(first(page)).toHaveValue('కి');
  await expect(signRow(page)).toHaveCount(0);
  expect((await slot.boundingBox())!.height).toBe(slotBefore.height);
  await expect(key(page, 'ka')).toBeFocused();
  await expect(panel(page)).toBeVisible();
  await expect(
    liveRegions(page).filter({ hasText: 'vowel sign i, vowel signs hidden' }),
  ).toHaveCount(1);
  await page.keyboard.press('Enter');
  await expect(first(page)).toHaveValue('కిక');
  await expect(panel(page)).toBeVisible();
});

// ---------------------------------------------------------------------------------------------
// 7.3 Announcements. Group 10.

test('12.3 group 10: 7.3 items 1, 2: two live regions from the start, the same key twice is announced twice', async ({
  page,
}) => {
  await open(page);
  await expect(liveRegions(page)).toHaveCount(2);
  await first(page).focus();
  await expect(panel(page)).toBeVisible();
  await recordAnnouncements(page);
  // Focus in the field.
  await key(page, 'ka').click();
  await key(page, 'ka').click();
  await expect.poll(() => announced(page)).toEqual(['ka', 'ka']);
  // The region that was used is cleared, so only one region holds text.
  const filled = await liveRegions(page).evaluateAll(
    (els) => els.filter((el) => el.textContent?.trim()).length,
  );
  expect(filled).toBe(1);
  // Focus in the panel.
  await key(page, 'ka').focus();
  await page.keyboard.press('Enter');
  await expect.poll(() => announced(page)).toEqual(['ka', 'ka', 'ka']);
});

test('12.3 group 10: 7.3 items 3, 5, 6: backspace announces what it removed, and the messages show in the status', async ({
  page,
}) => {
  await focusFirst(page);
  await key(page, 'ka').click();
  await key(page, 'sign-i').click();
  await expect(first(page)).toHaveValue('కి');
  await recordAnnouncements(page);
  await key(page, 'backspace').click();
  await expect.poll(() => announced(page)).toEqual(['deleted vowel sign i']);
  await first(page).fill('a');
  await first(page).evaluate((el: HTMLInputElement) => el.setSelectionRange(0, 0));
  await key(page, 'backspace').click();
  await expect(status(page)).toHaveText('nothing to delete');
  // Messages go to the status, not to the hidden regions.
  expect(await announced(page)).toEqual(['deleted vowel sign i']);
  // The message stays until the next key press: three frames later it is still there.
  await page.evaluate(
    () =>
      new Promise<void>((done) =>
        requestAnimationFrame(() =>
          requestAnimationFrame(() => requestAnimationFrame(() => done())),
        ),
      ),
  );
  await expect(status(page)).toHaveText('nothing to delete');
  await key(page, 'ka').click();
  await expect(status(page)).toHaveText('');
  // A paste has no key name.
  await first(page).fill('z');
  await first(page).evaluate((el: HTMLInputElement) => el.setSelectionRange(1, 1));
  await key(page, 'backspace').click();
  await expect.poll(async () => (await announced(page)).at(-1)).toBe('deleted character');
});

test('7.3 item 6: the same message again is cleared and set again', async ({ page }) => {
  await focusFirst(page);
  await page.evaluate(() => {
    const log: string[] = [];
    (window as unknown as { otStatus: string[] }).otStatus = log;
    const el = document.querySelector('[aria-label="Telugu keyboard"] [role="status"]')!;
    new MutationObserver(() => log.push(el.textContent ?? '')).observe(el, {
      childList: true,
      characterData: true,
      subtree: true,
    });
  });
  const log = () =>
    page.evaluate(() => [...(window as unknown as { otStatus: string[] }).otStatus]);
  // The field is empty: backspace says "nothing to delete".
  await key(page, 'backspace').click();
  await expect(status(page)).toHaveText('nothing to delete');
  await key(page, 'backspace').click();
  // The text was cleared and then set again, so a screen reader reads it again.
  await expect
    .poll(async () => (await log()).join('|'))
    .toBe('nothing to delete||nothing to delete');
});

test('12.3 group 10: 7.3 item 4: hold on backspace announces the first deletion and then the total', async ({
  page,
}) => {
  await focusFirst(page);
  await first(page).fill('కకకకకకకకకక');
  await recordAnnouncements(page);
  const box = (await key(page, 'backspace').boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  const length = () => first(page).evaluate((field: HTMLInputElement) => field.value.length);
  await expect.poll(length).toBeLessThan(7);
  await page.mouse.up();
  const removed = 10 - (await length());
  const log = await announced(page);
  // One at the start, one at the end: not one for each step.
  expect(log).toEqual(['deleted ka', `deleted ${removed - 1} characters`]);
});

test('7.3 item 7: the sign row showing or hiding is not announced when focus is elsewhere', async ({
  page,
}) => {
  await focusFirst(page);
  await recordAnnouncements(page);
  await first(page).fill('క');
  await first(page).evaluate((el: HTMLInputElement) => el.setSelectionRange(1, 1));
  await first(page).press('ArrowLeft');
  await first(page).press('ArrowRight');
  await expect(signRow(page)).toBeVisible();
  await first(page).press('ArrowLeft');
  await expect(signRow(page)).toHaveCount(0);
  expect(await announced(page)).toEqual([]);
});

// ---------------------------------------------------------------------------------------------
// 7.4 Visual and motion

const PANEL_BG = { light: 'rgb(211, 214, 220)', dark: 'rgb(46, 46, 49)' };

// The dark colours come from the device setting, and from the choice "Dark" in Settings (the
// attribute data-theme on the root) with a light device.
const SCENARIOS = [
  { name: 'light theme', scheme: 'light', device: 'light', attribute: null },
  { name: 'dark theme', scheme: 'dark', device: 'dark', attribute: null },
  {
    name: 'dark theme from html[data-theme="dark"] with a light device',
    scheme: 'dark',
    device: 'light',
    attribute: 'dark',
  },
] as const;

for (const { name, scheme, device, attribute } of SCENARIOS) {
  test(`12.3 group 13: every colour pair of 7.4 item 2 passes, ${name}`, async ({
    browserName,
    page,
  }) => {
    test.skip(browserName !== 'chromium', 'reads :active, Chromium only');
    await page.emulateMedia({ colorScheme: device });
    await focusFirst(page);
    if (attribute)
      await page.evaluate((theme) => (document.documentElement.dataset.theme = theme), attribute);
    const panelBg = (await styleOf(panel(page), 'background-color'))['background-color']!;
    expect(panelBg).toBe(PANEL_BG[scheme]);
    const pair = async (el: Locator, fg = 'color', bg = 'background-color') => {
      const style = await styleOf(el, fg, bg);
      return contrast(style[fg]!, style[bg]!);
    };
    const checks: [string, number, number][] = [];
    const add = (name: string, ratio: number, minimum: number) =>
      checks.push([name, ratio, minimum]);

    add('key glyph on key', await pair(key(page, 'ka')), 4.5);
    // Function key: the bottom row, in the colour of the panel.
    add('function-key glyph', await pair(key(page, 'backspace')), 4.5);
    // Unavailable keys at the start: a plain key and a function key.
    add('unavailable key glyph', await pair(key(page, 'virama')), 3);
    expect(await key(page, 'virama').getAttribute('aria-disabled')).toBe('true');
    add('unavailable function-key glyph', await pair(key(page, 'zwnj')), 3);
    expect(await key(page, 'zwnj').getAttribute('aria-disabled')).toBe('true');
    // The border against the panel.
    const border = await styleOf(key(page, 'ka'), 'border-top-color');
    add('key border against panel', contrast(border['border-top-color']!, panelBg), 3);
    // The selected page button.
    add('selected page button', await pair(panel(page).locator('.page[aria-pressed="true"]')), 4.5);
    // Focus outline against the key and the panel.
    await key(page, 'ka').focus();
    const outline = (await styleOf(key(page, 'ka'), 'outline-color', 'background-color'))!;
    add(
      'focus outline against key',
      contrast(outline['outline-color']!, outline['background-color']!),
      3,
    );
    add('focus outline against panel', contrast(outline['outline-color']!, panelBg), 3);
    // Sign glyph on key.
    await key(page, 'ka').click();
    await expect(signRow(page)).toBeVisible();
    add('sign glyph on key', await pair(key(page, 'sign-i')), 4.5);
    // Pressed key: the colours while a pointer is down. The press types a letter.
    const box = (await key(page, 'kha').boundingBox())!;
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    add('pressed key', await pair(key(page, 'kha')), 4.5);
    await page.mouse.up();

    // The ratios of the table, to catch a change of the values and not only of the minimum.
    const expected: Record<string, number> =
      scheme === 'light'
        ? {
            'key glyph on key': 18.88,
            'function-key glyph': 12.97,
            'sign glyph on key': 4.56,
            'pressed key': 4.56,
            'selected page button': 4.56,
            'key border against panel': 3.46,
            'unavailable key glyph': 5.04,
            'unavailable function-key glyph': 4.33,
            'focus outline against key': 4.56,
            'focus outline against panel': 3.13,
          }
        : {
            'key glyph on key': 7.88,
            'function-key glyph': 12.09,
            'sign glyph on key': 4.75,
            'pressed key': 6.7,
            'selected page button': 6.7,
            'key border against panel': 3.94,
            'unavailable key glyph': 3.73,
            'unavailable function-key glyph': 4.84,
            'focus outline against key': 4.75,
            'focus outline against panel': 7.29,
          };
    expect(checks).toHaveLength(Object.keys(expected).length);
    for (const [name, ratio, minimum] of checks) {
      expect(ratio, name).toBeGreaterThanOrEqual(minimum);
      expect(ratio, name).toBeCloseTo(expected[name]!, 1);
    }
  });
}

test('7.4 items 1, 3: every key has a 1 px border, and the sign slot keeps its height', async ({
  page,
}) => {
  await focusFirst(page);
  const widths = await panel(page)
    .locator('[data-key-id]')
    .evaluateAll((els) => [...new Set(els.map((el) => getComputedStyle(el).borderTopWidth))]);
  expect(widths).toEqual(['1px']);
  const slot = panel(page).locator('.slot');
  const hidden = (await slot.boundingBox())!;
  await key(page, 'ka').click();
  await expect(signRow(page)).toBeVisible();
  expect((await slot.boundingBox())!.height).toBe(hidden.height);
  expect(hidden.height).toBeGreaterThan(30);
});

test('7.4 item 4: an unavailable key has a dashed border, no shadow and no opacity', async ({
  page,
}) => {
  await focusFirst(page);
  const off = await styleOf(key(page, 'virama'), 'border-top-style', 'box-shadow', 'opacity');
  expect(off).toEqual({ 'border-top-style': 'dashed', 'box-shadow': 'none', opacity: '1' });
  const on = await styleOf(key(page, 'ka'), 'border-top-style', 'box-shadow');
  expect(on['border-top-style']).toBe('solid');
  expect(on['box-shadow']).not.toBe('none');
});

test('7.4 item 5: prefers-contrast more gives 2 px borders', async ({ page }) => {
  await page.emulateMedia({ contrast: 'more' });
  await focusFirst(page);
  const widths = await panel(page)
    .locator('[data-key-id]')
    .evaluateAll((els) => [...new Set(els.map((el) => getComputedStyle(el).borderTopWidth))]);
  expect(widths).toEqual(['2px']);
});

test('7.4 item 6: the selected page button has a bold label and a 3 px bar, different from focus', async ({
  page,
}) => {
  await focusFirst(page);
  const selected = panel(page).locator('.page[aria-pressed="true"]');
  const other = panel(page).locator('.page[aria-pressed="false"]');
  const s = await styleOf(selected, 'font-weight', 'border-bottom-width', 'outline-style');
  expect(s).toEqual({
    'font-weight': '700',
    'border-bottom-width': '3px',
    'outline-style': 'none',
  });
  expect((await styleOf(other, 'border-bottom-width'))['border-bottom-width']).toBe('1px');
  await selected.focus();
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('ArrowRight');
  await expect(selected).toBeFocused();
  expect((await styleOf(selected, 'outline-style', 'outline-width'))['outline-width']).toBe('2px');
});

test('7.4 items 4, 7: forced colours use system colours, and GrayText for unavailable keys', async ({
  browserName,
  page,
}) => {
  test.skip(browserName !== 'chromium', 'forced colours emulation is Chromium only');
  await page.emulateMedia({ forcedColors: 'active' });
  await focusFirst(page);
  const [face, text, line, gray, highlight, highlightText] = await Promise.all([
    resolve(page, 'background-color', 'ButtonFace'),
    resolve(page, 'color', 'ButtonText'),
    resolve(page, 'border-top-color', 'ButtonBorder'),
    resolve(page, 'color', 'GrayText'),
    resolve(page, 'background-color', 'Highlight'),
    resolve(page, 'color', 'HighlightText'),
  ]);
  const ka = await styleOf(key(page, 'ka'), 'background-color', 'color', 'border-top-color');
  expect(ka).toEqual({ 'background-color': face, color: text, 'border-top-color': line });
  const off = await styleOf(key(page, 'virama'), 'color', 'border-top-color', 'border-top-style');
  expect(off).toEqual({ color: gray, 'border-top-color': gray, 'border-top-style': 'dashed' });
  const selected = await styleOf(
    panel(page).locator('.page[aria-pressed="true"]'),
    'background-color',
    'color',
  );
  expect(selected).toEqual({ 'background-color': highlight, color: highlightText });
});

test('7.4 item 7: a pressed key uses Highlight and HighlightText in forced colours', async ({
  browserName,
  page,
}) => {
  test.skip(browserName !== 'chromium', 'forced colours emulation is Chromium only');
  await page.emulateMedia({ forcedColors: 'active' });
  await focusFirst(page);
  const [highlight, highlightText] = await Promise.all([
    resolve(page, 'background-color', 'Highlight'),
    resolve(page, 'color', 'HighlightText'),
  ]);
  const box = (await key(page, 'kha').boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  expect(await styleOf(key(page, 'kha'), 'background-color', 'color')).toEqual({
    'background-color': highlight,
    color: highlightText,
  });
  await page.mouse.up();
});

test('7.4 item 7: the pressed style shows with data-pressed, for a browser that sets no :active', async ({
  page,
}) => {
  await focusFirst(page);
  const kha = key(page, 'kha');
  const normal = await styleOf(kha, 'background-color');
  const box = (await kha.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await expect(kha).toHaveAttribute('data-pressed', '');
  expect((await styleOf(kha, 'background-color'))['background-color']).not.toBe(
    normal['background-color'],
  );
  await page.mouse.up();
  await expect(kha).not.toHaveAttribute('data-pressed');
});

test('12.3 group 18: 7.4 item 8: with reduced motion, no transition or animation runs, and repeat still works', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await focusFirst(page);
  const motion = await panel(page)
    .locator('xpath=self::*|.//*')
    .evaluateAll(
      (els) =>
        els
          .map((el) => getComputedStyle(el))
          .filter(
            (s) =>
              (s.transitionDuration.split(',').some((d) => parseFloat(d) > 0) &&
                s.transitionProperty !== 'none') ||
              (s.animationName !== 'none' &&
                s.animationDuration.split(',').some((d) => parseFloat(d) > 0)),
          ).length,
    );
  expect(motion).toBe(0);
  await first(page).fill('కకకకకకక');
  const box = (await key(page, 'backspace').boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await expect
    .poll(() => first(page).evaluate((field: HTMLInputElement) => field.value.length))
    .toBeLessThan(5);
  await page.mouse.up();
});

test('7.4 item 10: every function works with single presses', async ({ page }) => {
  await focusFirst(page);
  await first(page).fill('కక');
  await key(page, 'backspace').click();
  await expect(first(page)).toHaveValue('క');
});

// Group 14.
test('12.3 group 14: the keys do not move when the sign row shows or hides', async ({ page }) => {
  await focusFirst(page);
  const boxes = () =>
    panel(page)
      .locator('[data-key-id]')
      .evaluateAll((els) => {
        const rows: Record<string, number[]> = {};
        for (const el of els) {
          if (el.closest('[role="group"]')) continue;
          const r = el.getBoundingClientRect();
          rows[el.getAttribute('data-key-id')!] = [r.x, r.y, r.width, r.height];
        }
        return rows;
      });
  const before = await boxes();
  expect(Object.keys(before).length).toBeGreaterThan(30);
  await key(page, 'ka').click();
  await expect(signRow(page)).toBeVisible();
  expect(await boxes()).toEqual(before);
  await key(page, 'sign-i').click();
  await expect(signRow(page)).toHaveCount(0);
  expect(await boxes()).toEqual(before);
});

// Group 16 and 7.5.
const SIZES = [
  [320, 568],
  [360, 640],
  [568, 320],
  [1280, 800],
] as const;

for (const [width, height] of SIZES) {
  test(`12.3 group 16: no key is smaller than 24 x 24 px at ${width}x${height}`, async ({
    browserName,
    page,
  }, info) => {
    test.skip(browserName !== 'chromium', 'Chromium only');
    await page.setViewportSize({ width, height });
    await focusFirst(page);
    // Show the sign row too: it has the narrowest keys.
    await key(page, 'ka').click();
    await expect(signRow(page)).toBeVisible();
    const sizes = await panel(page)
      .locator('button')
      .evaluateAll((els) =>
        els
          .map((el) => {
            const r = el.getBoundingClientRect();
            return { id: el.getAttribute('data-key-id') ?? el.className, w: r.width, h: r.height };
          })
          // The hide key or the hide button that does not show has no box.
          .filter((s) => s.w > 0 && s.h > 0),
      );
    expect(sizes.length).toBeGreaterThan(30);
    const tooSmall = sizes.filter((s) => s.w < 24 || s.h < 24);
    expect(tooSmall).toEqual([]);
    const short = sizes.filter((s) => s.w < 40 || s.h < 40);
    const report = short.map((s) => `${s.id} ${s.w.toFixed(1)}x${s.h.toFixed(1)}`);
    console.log(`${width}x${height}: ${report.length} keys under 40 px: ${report.join(', ')}`);
    info.annotations.push({ type: 'keys under 40 px', description: report.join(', ') });
    // Key height: 40 px minimum, and 32 px in short landscape (7.5).
    const minHeight = height < 500 ? 32 : 40;
    const keys = await panel(page)
      .locator('[data-key-id]')
      .evaluateAll((els) =>
        els.map((el) => el.getBoundingClientRect().height).filter((h) => h > 0),
      );
    for (const h of keys) expect(h).toBeGreaterThanOrEqual(minHeight - 0.5);
    // Gap between keys: 4 px at least, in a row, between the lines of the sign row and between the
    // page rows (7.5). Each block alone: the sign row slot lies over the page rows when they scroll.
    const gaps = await panel(page).evaluate((root) => {
      const lines = (block: Element) => {
        const boxes = [...block.querySelectorAll('button')]
          .map((el) => el.getBoundingClientRect())
          .filter((r) => r.width > 0 && r.height > 0);
        const byTop: DOMRect[][] = [];
        for (const r of boxes) {
          const line = byTop.find((l) => Math.abs(l[0]!.top - r.top) < 2);
          if (line) line.push(r);
          else byTop.push([r]);
        }
        return byTop.sort((a, b) => a[0]!.top - b[0]!.top);
      };
      const sameRow: number[] = [];
      const between: number[] = [];
      for (const block of root.querySelectorAll('.signs, .row')) {
        const found = lines(block);
        for (const line of found) {
          line.sort((a, b) => a.left - b.left);
          for (let i = 1; i < line.length; i++) sameRow.push(line[i]!.left - line[i - 1]!.right);
        }
        for (let i = 1; i < found.length; i++)
          between.push(found[i]![0]!.top - Math.max(...found[i - 1]!.map((r) => r.bottom)));
      }
      const rows = [...root.querySelectorAll('.scroll .row')].map((row) =>
        row.getBoundingClientRect(),
      );
      for (let i = 1; i < rows.length; i++) between.push(rows[i]!.top - rows[i - 1]!.bottom);
      return { sameRow, between };
    });
    expect(gaps.sameRow.length).toBeGreaterThan(20);
    expect(gaps.between.length).toBeGreaterThan(2);
    expect(Math.min(...gaps.sameRow)).toBeGreaterThanOrEqual(4 - 0.1);
    expect(Math.min(...gaps.between)).toBeGreaterThanOrEqual(4 - 0.1);
    // Toggle and desktop hide button: 44 x 44.
    const toggleBox = await toggle(page).boundingBox();
    if (toggleBox) {
      expect(toggleBox.width).toBeGreaterThanOrEqual(44);
      expect(toggleBox.height).toBeGreaterThanOrEqual(44);
    }
    if (width >= 1000) {
      const hide = (await panel(page)
        .getByRole('button', { name: 'Hide keyboard' })
        .boundingBox())!;
      expect(hide.width).toBeGreaterThanOrEqual(44);
      expect(hide.height).toBeGreaterThanOrEqual(44);
    }
  });
}

// ---------------------------------------------------------------------------------------------
// Group 12: axe on the playground with the panel open.

const AXE_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];
const MODES = [
  ['light', { colorScheme: 'light' }],
  ['dark', { colorScheme: 'dark' }],
  ['forced-colors', { forcedColors: 'active' }],
  ['prefers-contrast more', { contrast: 'more' }],
] as const;

for (const [name, media] of MODES) {
  test(`12.3 group 12: axe reports no violations on the playground with the panel open, ${name}`, async ({
    browserName,
    page,
  }) => {
    test.skip(browserName !== 'chromium', 'Chromium only');
    await page.emulateMedia(media);
    await serveCourse(page);
    await page.goto('/#/dev/keyboard');
    await expect(
      page.getByRole('heading', { level: 1, name: 'Keyboard playground' }),
    ).toBeVisible();
    await page.locator('#pg-first').focus();
    await expect(panel(page)).toBeVisible();
    // The sign row is open too.
    await key(page, 'ka').click();
    await expect(signRow(page)).toBeVisible();
    const results = await new AxeBuilder({ page: await atRest(page) }).withTags(AXE_TAGS).analyze();
    const violations = results.violations.flatMap((v) =>
      v.nodes.map((node) => `${v.id}: ${node.target.join(' ')} (${v.helpUrl})`),
    );
    expect(violations).toEqual([]);
    // The panel was part of the scan.
    expect(results.passes.some((p) => p.nodes.some((n) => n.html.includes('data-key-id')))).toBe(
      true,
    );
  });
}
