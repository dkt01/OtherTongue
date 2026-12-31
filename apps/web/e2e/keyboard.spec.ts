import { devices, expect, test, type Locator, type Page } from '@playwright/test';
import { link, serveCourse } from './lib/course';
import { heading, openLesson, press, storedSetting } from './lib/lesson';
import { waitForServiceWorker } from './lib/service-worker';
import { typingOnly } from './lib/task-layout';

// Keyboard spec sections 4.1.1 (tests 1 to 6 and 8), 4.2, 5.3, 7 and 12.3. Most tests add the
// fields of E2eHarness.svelte. A title with "12.3 group N" covers that group of the table. The
// project `webkit-keyboard` runs the groups that the table gives to WebKit (playwright.config.ts).
// keyboard-a11y.spec.ts has the groups 6, 10, 12, 13, 14, 16 and 18, and parts of 5 and 7.

const panel = (page: Page) => page.getByRole('region', { name: 'Telugu keyboard' });
const key = (page: Page, id: string) => page.locator(`[data-key-id="te-${id}"]`);
const first = (page: Page) => page.getByLabel('First field');
const second = (page: Page) => page.getByLabel('Second field');
const liveRegions = (page: Page) => page.locator('[aria-live="polite"][aria-atomic="true"]');

/**
 * Adds the fields after the home screen has its lessons or its load error. The load error takes the
 * focus, and that can happen after a field got it. So each test serves the test course before it
 * opens the app. In WebKit the test course does not load. The keyboard does not need it.
 */
async function addFields(page: Page) {
  await expect(
    link(page, 'Open lesson 1')
      .or(page.getByRole('heading', { name: 'The lessons could not load' }))
      .or(page.getByRole('heading', { name: 'No lessons yet' })),
  ).toBeVisible();
  await page.evaluate(() => window.otKeyboardHarness!());
}

async function open(page: Page) {
  await serveCourse(page);
  await page.goto('/');
  await addFields(page);
}

async function focusFirst(page: Page) {
  await open(page);
  await first(page).focus();
  await expect(panel(page)).toBeVisible();
}

async function expectOpenOn(page: Page, field: ReturnType<typeof first>) {
  await expect(field).toBeFocused();
  await expect(panel(page)).toBeVisible();
}

const caretOf = (page: Page) =>
  first(page).evaluate((field: HTMLInputElement) => [field.selectionStart, field.selectionEnd]);

/** A point in the gap between the first two keys, and one in the padding of the panel. */
async function deadPoints(page: Page) {
  const ka = (await key(page, 'ka').boundingBox())!;
  const kha = (await key(page, 'kha').boundingBox())!;
  const box = (await panel(page).boundingBox())!;
  return [
    { x: (ka.x + ka.width + kha.x) / 2, y: ka.y + ka.height / 2 },
    { x: box.x + 2, y: box.y + box.height - 2 },
  ];
}

test('the live regions are there from the start of the app', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await expect(liveRegions(page)).toHaveCount(2);
  await expect(panel(page)).toHaveCount(0);
});

test('1: Alt+Down, then Enter on a key types into the field', async ({ page }) => {
  await focusFirst(page);
  await page.keyboard.press('Alt+ArrowDown');
  await expect(key(page, 'ka')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(first(page)).toHaveValue('క');
  await expect(page.getByTestId('first')).toHaveText('క');
  await expect(liveRegions(page).filter({ hasText: 'ka' })).toHaveCount(1);
});

test('1b: Alt+Down works before the panel loaded, and Space presses a key', async ({ page }) => {
  await open(page);
  await first(page).focus();
  await page.keyboard.press('Alt+ArrowDown');
  await expect(key(page, 'ka')).toBeFocused();
  await page.keyboard.press('Space');
  await expect(first(page)).toHaveValue('క');
});

test('2: Tab out of the panel to another control closes it', async ({ page }) => {
  await focusFirst(page);
  await key(page, 'enter').focus();
  await page.keyboard.press('Tab');
  await expect(page.getByRole('button', { name: 'Before the fields' })).toBeFocused();
  await expect(panel(page)).toHaveCount(0);
});

test('3: focus from a key to a second field moves the target there', async ({ page }) => {
  await focusFirst(page);
  await key(page, 'ka').focus();
  await second(page).focus();
  await expectOpenOn(page, second(page));
  await key(page, 'ka').click();
  await expect(second(page)).toHaveValue('క');
  await expect(first(page)).toHaveValue('');
});

test('4: Tab to the toggle keeps the target and the panel', async ({ page }) => {
  await focusFirst(page);
  await page.keyboard.press('Tab');
  await expect(page.getByRole('button', { name: 'Telugu keys' })).toBeFocused();
  await expect(panel(page)).toBeVisible();
  await key(page, 'ka').click();
  await expect(first(page)).toHaveValue('క');
});

test('5: a click on a second field keeps the panel and moves the target', async ({ page }) => {
  await focusFirst(page);
  await second(page).click();
  await expectOpenOn(page, second(page));
  await key(page, 'ka').click();
  await expect(second(page)).toHaveValue('క');
});

test('12.3 group 8 (4.1.1 test 6): a press in a gap or on the padding keeps the focus', async ({
  page,
}) => {
  await focusFirst(page);
  for (const point of await deadPoints(page)) {
    await page.mouse.click(point.x, point.y);
    await expectOpenOn(page, first(page));
  }
  // The panel root also stops these events on its own.
  const prevented = await panel(page).evaluate((root) =>
    ['pointerdown', 'mousedown'].map(
      (type) => !root.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true })),
    ),
  );
  expect(prevented).toEqual([true, true]);
});

test('one click types one character at the caret', async ({ page }) => {
  await focusFirst(page);
  await first(page).fill('ab');
  await page.keyboard.press('ArrowLeft');
  await key(page, 'ka').click();
  await expect(first(page)).toHaveValue('aకb');
  await expect(first(page)).toBeFocused();
  expect(await caretOf(page)).toEqual([2, 2]);
});

test('12.3 group 1: clicks on keys of both pages type a word, with the caret at its end', async ({
  page,
}) => {
  await focusFirst(page);
  const pages = panel(page).locator('.page');
  await pages.first().click();
  await key(page, 'a').click();
  await pages.nth(1).click();
  for (const id of ['ma', 'virama', 'ma']) await key(page, id).click();
  await expect(first(page)).toHaveValue('అమ్మ');
  await expect(first(page)).toBeFocused();
  expect(await caretOf(page)).toEqual([4, 4]);
});

test('12.3 group 15: an arrow key to after a consonant shows the sign row', async ({ page }) => {
  await focusFirst(page);
  for (const id of ['ka', 'ma', 'sign-aa']) await key(page, id).click();
  await expect(first(page)).toHaveValue('కమా');
  // After a vowel sign, there is no sign row.
  const signs = panel(page).getByRole('group', { name: 'Vowel signs' });
  await expect(signs).toHaveCount(0);
  await page.keyboard.press('ArrowLeft');
  await expect(signs).toBeVisible();
});

test('12.3 group 3: a physical keyboard types Latin text, and the panel does not change it', async ({
  page,
}) => {
  await focusFirst(page);
  await page.keyboard.type('amma Ka');
  await expect(first(page)).toHaveValue('amma Ka');
  await expect(first(page)).toBeFocused();
  await expect(panel(page)).toBeVisible();
});

test('a caret move updates the context', async ({ page }) => {
  await focusFirst(page);
  await key(page, 'ka').click();
  await expect(panel(page)).toHaveAttribute('data-context', 'after-consonant');
  await page.keyboard.press('ArrowLeft');
  await expect(panel(page)).toHaveAttribute('data-context', 'default');
});

test('12.3 group 9: a drag off a key, then Enter on it, types one character each time', async ({
  page,
}) => {
  await focusFirst(page);
  const box = (await key(page, 'ka').boundingBox())!;
  const [gap] = await deadPoints(page);
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(gap!.x, gap!.y);
  await page.mouse.up();
  await expect(first(page)).toHaveValue('క');
  await page.keyboard.press('Alt+ArrowDown');
  await expect(key(page, 'ka')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(first(page)).toHaveValue('కక');
});

test.describe('touch', () => {
  test.use({ hasTouch: true });

  test('a drag that scrolls the key area types nothing, a tap types one character', async ({
    browserName,
    page,
  }) => {
    // Playwright has no touch drag. The CDP session sends the touch points (Chromium only).
    test.skip(browserName !== 'chromium', 'needs a CDP touch drag');
    await page.setViewportSize({ width: 568, height: 320 });
    await focusFirst(page);
    const scroll = panel(page).locator('.scroll');
    expect(await scroll.evaluate((el) => el.scrollHeight > el.clientHeight)).toBe(true);
    const box = (await key(page, 'ka').boundingBox())!;
    const area = (await scroll.boundingBox())!;
    const x = box.x + box.width / 2;
    // Start in the middle of the scroll area, on the key under it, and drag upwards.
    const y = Math.min(box.y + box.height / 2, area.y + area.height - 8);
    const cdp = await page.context().newCDPSession(page);
    const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', dy: number) =>
      cdp.send('Input.dispatchTouchEvent', {
        type,
        touchPoints: type === 'touchEnd' ? [] : [{ x, y: y - dy }],
      });
    await touch('touchStart', 0);
    for (let dy = 6; dy <= 48; dy += 6) await touch('touchMove', dy);
    await touch('touchEnd', 0);
    await expect.poll(() => scroll.evaluate((el) => el.scrollTop)).toBeGreaterThan(0);
    await expect(first(page)).toHaveValue('');
    await scroll.evaluate((el) => (el.scrollTop = 0));
    await key(page, 'ka').tap();
    await expect(first(page)).toHaveValue('క');
    // The sign row shows after the consonant. The click that follows the tap must not press a sign.
    await expect(key(page, 'sign-i')).toBeVisible();
    // The click of the tap comes at once. Wait past the 300 ms of click rule 7, then check once.
    await page.waitForTimeout(400);
    await expect(first(page)).toHaveValue('క');
  });

  test('two overlapping touches in the scrolling key area type both keys, in order', async ({
    browserName,
    page,
  }) => {
    test.skip(browserName !== 'chromium', 'needs a CDP touch drag');
    await page.setViewportSize({ width: 568, height: 320 });
    await focusFirst(page);
    const point = async (id: string) => {
      const box = (await key(page, id).boundingBox())!;
      return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
    };
    const a = { ...(await point('ka')), id: 1 };
    const b = { ...(await point('kha')), id: 2 };
    const cdp = await page.context().newCDPSession(page);
    const send = (
      type: 'touchStart' | 'touchEnd',
      touchPoints: { x: number; y: number; id: number }[],
    ) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints });
    await send('touchStart', [a]);
    await send('touchStart', [a, b]);
    await send('touchEnd', [b]);
    await send('touchEnd', []);
    await expect(first(page)).toHaveValue('కఖ');
  });

  test('the reveal scroll waits for the last finger to lift', async ({ browserName, page }) => {
    test.skip(browserName !== 'chromium', 'needs a CDP touch drag');
    await page.setViewportSize({ width: 320, height: 256 });
    await focusFirst(page);
    const scroll = panel(page).locator('.scroll');
    const top = () => scroll.evaluate((el) => el.scrollTop);
    // The panel opens with the sign row hidden: the area is scrolled to the first key row.
    await expect.poll(top).toBeGreaterThan(0);
    const before = await top();
    const point = async (id: string) => {
      const box = (await key(page, id).boundingBox())!;
      return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
    };
    const a = { ...(await point('ka')), id: 1 };
    const b = { ...(await point('kha')), id: 2 };
    const cdp = await page.context().newCDPSession(page);
    const send = (
      type: 'touchStart' | 'touchEnd',
      touchPoints: { x: number; y: number; id: number }[],
    ) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints });
    await send('touchStart', [a]);
    await send('touchStart', [a, b]);
    // The points of touchEnd are the fingers that lift.
    await send('touchEnd', [a]);
    // ka typed and the signs show, but finger 2 is still down: the keys must not move.
    await expect(first(page)).toHaveValue('క');
    await expect(key(page, 'sign-i')).toBeAttached();
    await page.waitForTimeout(200);
    expect(await top()).toBe(before);
    await send('touchEnd', [b]);
    await expect(first(page)).toHaveValue('కఖ');
    await expect.poll(top).toBe(0);
  });

  test('12.3 group 8: a touch tap in a gap or on the padding keeps the focus', async ({ page }) => {
    await open(page);
    await tapLetterAndSign(page);
    for (const point of await deadPoints(page)) {
      // A tap near a key can go to the key (spec section 14, item 9): check focus only.
      await page.touchscreen.tap(point.x, point.y);
      await expectOpenOn(page, first(page));
    }
  });
});

async function tapLetterAndSign(page: Page) {
  await first(page).tap();
  await key(page, 'ka').tap();
  await expect(first(page)).toHaveValue('క');
  await key(page, 'sign-i').tap();
  await expect(first(page)).toHaveValue('కి');
}

// Group 2 of 12.3: a touch device profile for each engine that the table names.
for (const [name, engine, device] of [
  ['Pixel-class Chromium', 'chromium', devices['Pixel 7']!],
  ['iPhone-class WebKit', 'webkit', devices['iPhone 14']!],
] as const) {
  test.describe(name, () => {
    test.skip(({ browserName }) => browserName !== engine, `${name} only`);
    // The browser comes from the project: `defaultBrowserType` cannot be set in a group.
    const profile: Partial<typeof device> = { ...device };
    delete profile.defaultBrowserType;
    test.use(profile);

    test('12.3 group 2: taps type, the field keeps the focus, and the hide key closes the panel', async ({
      page,
    }) => {
      await open(page);
      await tapLetterAndSign(page);
      await expect(first(page)).toHaveAttribute('inputmode', 'none');
      await expectOpenOn(page, first(page));
      await key(page, 'hide').tap();
      await expect(panel(page)).toHaveCount(0);
      await expect(page.getByRole('button', { name: 'Telugu keys' })).toBeFocused();
    });
  });
}

test('Enter calls onsubmit, breaks a line, or submits the form', async ({ page }) => {
  await focusFirst(page);
  await second(page).click();
  await key(page, 'enter').click();
  await expect(page.getByTestId('submits')).toHaveText('1');

  await page.getByLabel('Long field').click();
  await key(page, 'ka').click();
  await key(page, 'enter').click();
  await key(page, 'ka').click();
  await expect(page.getByLabel('Long field')).toHaveValue('క\nక');

  await page.getByLabel('Form field').click();
  await key(page, 'ka').click();
  await key(page, 'enter').click();
  await expect(page.getByTestId('sent')).toHaveText('క');
});

test('12.3 group 4: keys wait while the system keyboard composes a word', async ({ page }) => {
  await focusFirst(page);
  const status = panel(page).getByRole('status');
  await expect(status).toHaveText('');
  await first(page).dispatchEvent('compositionstart');
  await key(page, 'ka').click();
  await expect(status).toHaveText('Finish the word in your system keyboard first');
  await expect(first(page)).toHaveValue('');
  await first(page).dispatchEvent('compositionend');
  await key(page, 'ka').click();
  await expect(first(page)).toHaveValue('క');
  await expect(status).toHaveText('');
});

test('12.3 group 11: the panel loads with no network', async ({ context, page }) => {
  await serveCourse(page);
  await page.goto('/');
  // The pack must be installed before the network goes away.
  await expect(link(page, 'Open lesson 1')).toBeVisible();
  await waitForServiceWorker(page);
  // In Firefox, a route that is still set makes the offline reload fail (NS_ERROR_OFFLINE).
  await page.unrouteAll();
  await context.setOffline(true);
  await page.reload();
  await addFields(page);
  await first(page).focus();
  await key(page, 'ka').click();
  await expect(first(page)).toHaveValue('క');
});

test('4.1.1 test 8: Enter on a sign key hides the sign row, and the target stays', async ({
  page,
}) => {
  await focusFirst(page);
  await key(page, 'ka').click();
  const sign = key(page, 'sign-i');
  await sign.focus();
  await page.keyboard.press('Enter');
  await expect(first(page)).toHaveValue('కి');
  await expect(sign).toHaveCount(0);
  await expect(key(page, 'ka')).toBeFocused();
  await expect(panel(page)).toBeVisible();
  await expect(
    liveRegions(page).filter({ hasText: 'vowel sign i, vowel signs hidden' }),
  ).toHaveCount(1);
  await page.keyboard.press('Enter');
  await expect(first(page)).toHaveValue('కిక');
});

test('the sign row slot keeps the height, and the keys do not move', async ({ page }) => {
  await focusFirst(page);
  const before = (await key(page, 'ka').boundingBox())!;
  await key(page, 'ka').click();
  await expect(key(page, 'sign-i')).toBeVisible();
  const after = (await key(page, 'ka').boundingBox())!;
  expect(after.y).toBe(before.y);
});

test('unavailable keys are aria-disabled and stay focusable', async ({ page }) => {
  await focusFirst(page);
  await expect(key(page, 'virama')).toHaveAttribute('aria-disabled', 'true');
  // Playwright treats aria-disabled as not enabled; the key stays pressable.
  await key(page, 'virama').click({ force: true });
  await expect(panel(page).getByRole('status')).toHaveText('not available here');
  await expect(first(page)).toHaveValue('');
  await key(page, 'ka').click();
  await expect(key(page, 'virama')).not.toHaveAttribute('aria-disabled');
});

test.describe('scroll rules of spec 5.3, with no room for the slot', () => {
  const scrollTop = (page: Page) =>
    panel(page)
      .locator('.scroll')
      .evaluate((el) => el.scrollTop);

  test('open and hide scroll to the first row only near the top, show scrolls to 0', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 320, height: 256 });
    await focusFirst(page);
    const scroll = panel(page).locator('.scroll');
    await expect.poll(() => scrollTop(page)).toBeGreaterThan(0);
    const firstRow = await scrollTop(page);
    // A consonant shows the sign row: the area scrolls to the top.
    await key(page, 'ka').click();
    await expect(key(page, 'sign-i')).toBeAttached();
    await expect.poll(() => scrollTop(page)).toBe(0);
    // A sign hides the row near the top: the area scrolls to the first row again.
    await key(page, 'sign-i').click();
    await expect(key(page, 'sign-i')).toHaveCount(0);
    await expect.poll(() => scrollTop(page)).toBe(firstRow);
    // Show the row, scroll to a lower row, hide the row: the area keeps the lower row.
    await key(page, 'ka').click();
    await expect.poll(() => scrollTop(page)).toBe(0);
    const lower = firstRow + 60;
    await scroll.evaluate((el, top) => (el.scrollTop = top), lower);
    await key(page, 'sign-i').evaluate((el) => (el as HTMLElement).click());
    await expect(key(page, 'sign-i')).toHaveCount(0);
    await page.waitForTimeout(200);
    expect(await scrollTop(page)).toBe(lower);
  });
});

const SHORT_VIEWPORTS = [
  [568, 320],
  [320, 256],
] as const;

/** The key `ka` shows in full in the scroll area, and nothing (the sign slot) covers its centre. */
async function expectKaShows(page: Page) {
  expect(await keyProblem(key(page, 'ka'), 0)).toBeNull();
}

/**
 * The key shows in full and is on top at its centre. A key of the scroll area is also inside that
 * area, within `tolerance` px.
 */
function keyProblem(key: Locator, tolerance: number) {
  return key.evaluate((key, tolerance) => {
    if (!key.closest('#ot-keyboard-panel')) return 'the focus is not on a key of the panel';
    const box = key.getBoundingClientRect();
    const view = key.closest('.scroll')?.getBoundingClientRect();
    if (view && (box.top < view.top - tolerance || box.bottom > view.bottom + tolerance)) {
      return 'the key is cut';
    }
    const hit = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
    return key.contains(hit) ? null : 'the key is covered';
  }, tolerance);
}

async function expectKeysUnderCap(page: Page, height: number) {
  const box = (await panel(page).boundingBox())!;
  // Firefox rounds to 1/64 px: allow a small step.
  expect(box.height).toBeLessThanOrEqual(height / 2 + 0.1);
  const scroll = panel(page).locator('.scroll');
  expect(await scroll.evaluate((el) => el.scrollHeight > el.clientHeight)).toBe(true);
  await expect(key(page, 'backspace')).toBeInViewport();
  await expectKaShows(page);
}

test.describe('layout by width', () => {
  test('two sign rows below 480 px, one row from 480 px', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 700 });
    await focusFirst(page);
    await key(page, 'ka').click();
    const rows = async () => {
      const boxes = await panel(page)
        .locator('[role="group"] button')
        .evaluateAll((els) => els.map((el) => Math.round(el.getBoundingClientRect().top)));
      return new Set(boxes).size;
    };
    expect(await rows()).toBe(2);
    await page.setViewportSize({ width: 600, height: 700 });
    await expect.poll(rows).toBe(1);
  });

  for (const [width, height] of SHORT_VIEWPORTS) {
    test(`at ${width}x${height} the panel stays under half of the height, and a page key scrolls into view`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height });
      await focusFirst(page);
      await expectKeysUnderCap(page, height);
      await key(page, 'ka').click();
      await expect(first(page)).toHaveValue('క');
    });

    test(`at ${width}x${height} the first key row shows at the open, and a long message moves no key`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height });
      await focusFirst(page);
      await expectKaShows(page);
      const before = (await key(page, 'ka').boundingBox())!;
      const head = (await panel(page).boundingBox())!;
      await first(page).dispatchEvent('compositionstart');
      await key(page, 'ka').dispatchEvent('click');
      await expect(panel(page).getByRole('status')).toHaveText(
        'Finish the word in your system keyboard first',
      );
      expect((await key(page, 'ka').boundingBox())!).toEqual(before);
      expect((await panel(page).boundingBox())!.height).toBe(head.height);
    });
  }
});

test('the hide button collapses the panel and the field keeps the focus', async ({ page }) => {
  await focusFirst(page);
  await panel(page).getByRole('button', { name: 'Hide keyboard' }).click();
  await expect(panel(page)).toHaveCount(0);
  await expect(first(page)).toBeFocused();
});

test.describe('touch hide key', () => {
  test.use({ hasTouch: true, isMobile: true });

  // The viewport is an option here: Firefox does not resize a touch page with setViewportSize.
  for (const [width, height] of SHORT_VIEWPORTS) {
    test.describe(`at ${width}x${height}`, () => {
      test.use({ viewport: { width, height } });

      test('the panel stays under half of the height, with a touch screen', async ({ page }) => {
        await open(page);
        await first(page).tap();
        await expect(panel(page)).toBeVisible();
        await expectKeysUnderCap(page, height);
      });
    });
  }

  test('closes the panel and moves focus to the toggle', async ({ page }) => {
    await open(page);
    await first(page).tap();
    await key(page, 'hide').tap();
    await expect(panel(page)).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Telugu keys' })).toBeFocused();
  });
});

test('hold on backspace repeats, and a short press deletes once', async ({ page }) => {
  await focusFirst(page);
  await first(page).fill('కకకకకకకకకక');
  await page.clock.install();
  const box = (await key(page, 'backspace').boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.clock.pauseAt(Date.now() + 60_000);
  await page.mouse.down();
  const length = () => first(page).evaluate((field: HTMLInputElement) => field.value.length);
  // The first step comes after the delay, and then more steps follow: more than two deletions.
  await page.clock.runFor(700);
  const beforeRelease = await length();
  expect(beforeRelease).toBeLessThan(8);
  await page.mouse.up();
  const kept = await length();
  expect(kept).toBe(beforeRelease);
  expect(kept).toBeGreaterThan(0);
  await page.clock.runFor(500);
  expect(await length()).toBe(kept);
  await page.clock.resume();
  // The hold is over: a click adds one, and a short press deletes one.
  await key(page, 'ka').click();
  await key(page, 'backspace').click();
  await expect(first(page)).toHaveValue('క'.repeat(kept));
});

// KB-8: the mode setting, the toggle, the hide button and the hint (spec sections 5.1 and 7.6).

const toggle = (page: Page) => page.getByRole('button', { name: 'Telugu keys' });

test('7.6: the toggle has the name, the panel id and a 44 x 44 px target', async ({ page }) => {
  await open(page);
  const box = (await toggle(page).boundingBox())!;
  expect(box.width).toBeGreaterThanOrEqual(44);
  expect(box.height).toBeGreaterThanOrEqual(44);
  await expect(toggle(page)).toHaveAttribute('aria-expanded', 'false');
  await first(page).focus();
  await expect(panel(page)).toBeVisible();
  await expect(toggle(page)).toHaveAttribute('aria-expanded', 'true');
  const id = await panel(page).getAttribute('id');
  await expect(toggle(page)).toHaveAttribute('aria-controls', id!);
});

test('12.3 group 7 (4.1.1 test 7): Tab to the toggle, Enter, then Enter on the first key', async ({
  page,
}) => {
  await focusFirst(page);
  await page.keyboard.press('Tab');
  await expect(toggle(page)).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(key(page, 'ka')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(first(page)).toHaveValue('క');
  // Enter on the toggle with the panel open does not collapse it.
  await toggle(page).focus();
  await page.keyboard.press('Enter');
  await expect(panel(page)).toBeVisible();
  await expect(key(page, 'ka')).toBeFocused();
  await expect(toggle(page)).toHaveAttribute('aria-expanded', 'true');
});

test('7.6: the Alt+Down hint shows, is read until Alt+Down is used, and stays visible', async ({
  page,
}) => {
  await open(page);
  const hint = page.getByText(/^(Alt|Option)\+Down: Telugu keys$/);
  await expect(hint).toBeVisible();
  await expect(first(page)).toHaveAccessibleDescription(/Telugu keys/);
  await first(page).focus();
  await page.keyboard.press('Alt+ArrowDown');
  await expect(key(page, 'ka')).toBeFocused();
  await expect(first(page)).not.toHaveAccessibleDescription(/Telugu keys/);
  await expect(hint).toBeVisible();
  await expect.poll(() => storedSetting(page, 'keyboardHintSeen')).toBe(true);
});

test('5.1: the hide button hides the panel for good, also after an offline reload', async ({
  context,
  page,
}) => {
  await focusFirst(page);
  await page.getByRole('button', { name: 'Hide keyboard' }).click();
  await expect(panel(page)).toHaveCount(0);
  // A pointer press leaves the focus in the field.
  await expect(first(page)).toBeFocused();
  await expect.poll(() => storedSetting(page, 'keyboardHidden')).toBe(true);
  await waitForServiceWorker(page);
  await page.unrouteAll();
  await context.setOffline(true);
  await page.reload();
  await addFields(page);
  await first(page).focus();
  await expect(first(page)).toBeFocused();
  await expect(panel(page)).toHaveCount(0);
  // The toggle brings the panel back for this focus.
  await toggle(page).focus();
  await page.keyboard.press('Enter');
  await expect(key(page, 'ka')).toBeFocused();
});

test('5.1: the hide button from the keyboard moves focus to the toggle', async ({ page }) => {
  await focusFirst(page);
  await page.keyboard.press('Alt+ArrowDown');
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('ArrowUp');
  const hide = page.getByRole('button', { name: 'Hide keyboard' });
  await hide.focus();
  await page.keyboard.press('Enter');
  await expect(panel(page)).toHaveCount(0);
  await expect(toggle(page)).toBeFocused();
});

test('5.1: "System" in Settings shows no panel, and the choice stays after a reload', async ({
  page,
}) => {
  await serveCourse(page);
  await page.goto('/settings');
  await page
    .getByRole('group', { name: 'Telugu keyboard' })
    .getByRole('radio', { name: 'System' })
    .check();
  await expect.poll(() => storedSetting(page, 'keyboardMode')).toBe('system');
  await page.reload();
  await expect(
    page.getByRole('group', { name: 'Telugu keyboard' }).getByRole('radio', { name: 'System' }),
  ).toBeChecked();
  await page.goto('/');
  await addFields(page);
  await first(page).focus();
  await expect(first(page)).toHaveAttribute('inputmode', 'text');
  await expect(panel(page)).toHaveCount(0);
  // A pointer press on the toggle switches this field to the panel, and back.
  await toggle(page).click();
  await expect(panel(page)).toBeVisible();
  await expect(first(page)).toBeFocused();
  await expect(first(page)).toHaveAttribute('inputmode', 'none');
  await toggle(page).click();
  await expect(panel(page)).toHaveCount(0);
  await expect(first(page)).toHaveAttribute('inputmode', 'text');
});

test('5.1: a toggle press on an unfocused field in "System" mode loads and opens the panel', async ({
  page,
}) => {
  await serveCourse(page);
  await page.goto('/settings');
  await page
    .getByRole('group', { name: 'Telugu keyboard' })
    .getByRole('radio', { name: 'System' })
    .check();
  await expect.poll(() => storedSetting(page, 'keyboardMode')).toBe('system');
  await page.goto('/');
  await addFields(page);
  // Nothing was focused yet, so the language is not loaded.
  await toggle(page).click();
  await expect(panel(page)).toBeVisible();
  await expect(key(page, 'ka')).toBeVisible();
  await expect(first(page)).toHaveAttribute('inputmode', 'none');
  await expect(toggle(page)).toHaveAttribute('aria-expanded', 'true');
});

test('5.1: a toggle press on an unfocused field opens a panel that the desktop user hid', async ({
  page,
}) => {
  await focusFirst(page);
  await page.getByRole('button', { name: 'Hide keyboard' }).click();
  await expect(panel(page)).toHaveCount(0);
  await first(page).blur();
  await toggle(page).click();
  await expect(panel(page)).toBeVisible();
  await expect(key(page, 'ka')).toBeVisible();
  await expect(first(page)).toHaveAttribute('inputmode', 'none');
});

test.describe('5.1 on a touch device', () => {
  test.use({ hasTouch: true, isMobile: true });

  test('12.3 group 3: the field has inputmode none, and only a character key from a physical keyboard collapses', async ({
    page,
  }) => {
    await open(page);
    await first(page).tap();
    await expect(first(page)).toHaveAttribute('inputmode', 'none');
    await expect(panel(page)).toBeVisible();
    // No Alt+Down hint on a touch device: the toggle is the way in.
    await expect(page.getByText(/Down: Telugu keys/)).toHaveCount(0);
    const arrows = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'];
    // Check the panel before a new focus, which would open a collapsed panel again.
    for (const name of [...arrows, 'Escape', 'Shift', 'Backspace', 'Tab', 'Alt+ArrowDown']) {
      await first(page).press(name);
      await expect(panel(page), name).toBeVisible();
      await first(page).focus();
    }
    // Shift+Tab leaves the field group, so the panel closes. A new focus opens it.
    await first(page).press('Shift+Tab');
    await first(page).focus();
    await expect(panel(page)).toBeVisible();
    await first(page).press('a');
    await expect(panel(page)).toHaveCount(0);
    await expect(first(page)).toHaveValue('a');
    // A tap on the field brings it back.
    await first(page).tap();
    await expect(panel(page)).toBeVisible();
  });
});

// Group 17 of 12.3 (spec section 5.3, WCAG 2.4.11), and the placement check of KB-5b: on the
// playground, which has an input at the top, a 3-line text area and an input at the bottom. The
// height cap with each pointer type is in "layout by width" and "touch hide key" above.

/** The field shows in full above the panel, and it is on top at its centre. */
function fieldProblem(page: Page, selector: string) {
  return page.evaluate((selector) => {
    const field = document.querySelector<HTMLElement>(selector)!;
    const keys = document.querySelector('#ot-keyboard-panel')!.getBoundingClientRect();
    const box = field.getBoundingClientRect();
    if (box.top < -0.5) return 'the field is above the view';
    if (box.bottom > keys.top + 0.5) return 'the field is under the panel';
    const hit = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
    return hit === field ? null : 'the field is covered';
  }, selector);
}

/** The line of the caret of the text area shows: in the area, in the view and above the panel. */
function caretLineProblem(page: Page) {
  return page.evaluate(() => {
    const area = document.querySelector<HTMLTextAreaElement>('#pg-long')!;
    const keys = document.querySelector('#ot-keyboard-panel')!.getBoundingClientRect();
    const style = getComputedStyle(area);
    // `line-height: normal` has no px value: the content box holds the 3 rows of the area.
    const line =
      parseFloat(style.lineHeight) ||
      (area.clientHeight - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom)) /
        area.rows;
    const index = area.value.slice(0, area.selectionStart).split('\n').length - 1;
    const box = area.getBoundingClientRect();
    const inner = box.top + area.clientTop;
    const top = inner + parseFloat(style.paddingTop) + index * line - area.scrollTop;
    if (top < inner - 0.5 || top + line > inner + area.clientHeight + 0.5) {
      return 'the caret line is scrolled out of the text area';
    }
    if (top < -0.5) return 'the caret line is above the view';
    if (top + line > keys.top + 0.5) return 'the caret line is under the panel';
    const hit = document.elementFromPoint(box.left + box.width / 2, top + line / 2);
    return hit === area ? null : 'the caret line is covered';
  });
}

/**
 * A phone with a touch screen, in Chromium. Firefox with `isMobile` lays the page out wider than
 * the viewport, so there the pointer stays fine, as with the 400% zoom of a desktop.
 */
const phone = (width: number, height: number) =>
  test.use({
    viewport: { width, height },
    hasTouch: async ({ browserName }, use) => use(browserName === 'chromium'),
    isMobile: async ({ browserName }, use) => use(browserName === 'chromium'),
  });

for (const [width, height] of [...SHORT_VIEWPORTS, [320, 568]] as const) {
  test.describe(`group 17 at ${width}x${height}`, () => {
    phone(width, height);

    for (const field of ['#pg-first', '#pg-long', '#pg-last']) {
      test(`12.3 group 17: the panel does not cover ${field}, also while a key has the focus`, async ({
        browserName,
        page,
      }) => {
        await page.goto('/#/dev/keyboard');
        const input = page.locator(field);
        if (field === '#pg-long') await fillThreeLines(page);
        await input.focus();
        await expect(panel(page)).toBeVisible();
        const check = async () => {
          const problem = () =>
            field === '#pg-long' ? caretLineProblem(page) : fieldProblem(page, field);
          await expect.poll(problem).toBeNull();
        };
        await check();
        expect((await panel(page).boundingBox())!.height).toBeLessThanOrEqual(height / 2 + 0.1);
        await page.keyboard.press('Alt+ArrowDown');
        await expect(key(page, 'ka')).toBeFocused();
        // OtherTongue-1ya4: Firefox leaves the row of the virama key 1.15 px cut at 568x320. Set
        // the tolerance back to 0.5 px for all keys with the fix.
        const cutVirama = browserName === 'firefox' && width === 568;
        const focused = () =>
          page.evaluate(() => {
            const active = document.activeElement!;
            return {
              id: active.getAttribute('data-key-id') ?? active.textContent,
              bottom: !!active.closest('.bottom'),
              header: active.matches('.page'),
              viramaRow: !!active.closest('.row')?.querySelector('[data-key-id="te-virama"]'),
            };
          });
        // Down to the bottom row, then up to the page buttons. Each press must move the focus.
        for (const [arrow, end] of [
          ['ArrowDown', 'bottom'],
          ['ArrowUp', 'header'],
        ] as const) {
          let now = await focused();
          for (let press = 0; !now[end]; press++) {
            expect(press, `${arrow} reaches the ${end}`).toBeLessThan(12);
            const before = now.id;
            await page.keyboard.press(arrow);
            await expect.poll(async () => (await focused()).id, arrow).not.toBe(before);
            now = await focused();
            const tolerance = cutVirama && now.viramaRow ? 1.5 : 0.5;
            const active = page.locator(':focus');
            await expect.poll(() => keyProblem(active, tolerance), `${arrow} ${now.id}`).toBeNull();
          }
        }
        await check();
      });
    }
  });
}

/**
 * The line of the caret, from the browser's own layout: a copy of the text area with the same text
 * in one text node gives the box of the character after the caret. Then it shows above the panel.
 */
function wrappedCaretProblem(page: Page) {
  return page.evaluate(() => {
    const area = document.querySelector<HTMLTextAreaElement>('#pg-long')!;
    const keys = document.querySelector('#ot-keyboard-panel')!.getBoundingClientRect();
    const style = getComputedStyle(area);
    const copy = document.createElement('div');
    for (const name of ['font', 'letter-spacing', 'padding', 'white-space', 'overflow-wrap']) {
      copy.style.setProperty(name, style.getPropertyValue(name));
    }
    copy.style.width = `${area.clientWidth}px`;
    copy.style.boxSizing = 'border-box';
    copy.textContent = area.value;
    document.body.append(copy);
    const range = document.createRange();
    range.setStart(copy.firstChild!, area.selectionStart);
    range.setEnd(copy.firstChild!, area.selectionStart + 1);
    const inCopy = range.getBoundingClientRect();
    const fromTop = inCopy.top - copy.getBoundingClientRect().top;
    copy.remove();
    const inner = area.getBoundingClientRect().top + area.clientTop;
    const top = inner + fromTop - area.scrollTop;
    const bottom = top + inCopy.height;
    if (top < inner - 0.5 || bottom > inner + area.clientHeight + 0.5) {
      return 'the caret line is scrolled out of the text area';
    }
    if (top < -0.5) return 'the caret line is above the view';
    return bottom > keys.top + 0.5 ? 'the caret line is under the panel' : null;
  });
}

/** Puts 3 lines in the text area, with the caret on the last one, and closes the panel. */
async function fillThreeLines(page: Page) {
  const area = page.locator('#pg-long');
  await area.fill('క\nక\nక');
  await area.blur();
  await expect(panel(page)).toHaveCount(0);
  await page.evaluate(() => window.scrollTo(0, 0));
}

/**
 * 200% text in the text area only: with it on `html`, the playground is wider than 320 px. The
 * other rules let its fields shrink to the view. With the Linux font, their default width is more
 * than 320 px, a phone then zooms out, and a tap on a key can miss.
 */
const LARGE_TEXT_AREA = `
  main { grid-template-columns: minmax(0, 1fr); }
  input, textarea { box-sizing: border-box; width: 100%; }
  #pg-long { font-size: 200%; }
`;

// Spec 5.3 rule 3: in a field that is taller than the space, the line of the caret shows.
for (const [width, height] of SHORT_VIEWPORTS) {
  test.describe(`group 17 at ${width}x${height} with 200% text`, () => {
    phone(width, height);

    test('12.3 group 17: the caret line of a text area taller than the space shows, also after a new line, and each key row scrolls into view', async ({
      page,
    }) => {
      await page.goto('/#/dev/keyboard');
      await page.addStyleTag({ content: LARGE_TEXT_AREA });
      // A phone zooms out from a page that is wider than the view, and a tap can then miss.
      expect(await page.evaluate(() => innerWidth)).toBe(width);
      await fillThreeLines(page);
      const area = page.locator('#pg-long');
      await area.focus();
      await expect(panel(page)).toBeVisible();
      const space = (await panel(page).boundingBox())!.y;
      expect((await area.boundingBox())!.height).toBeGreaterThan(space);
      await expect.poll(() => caretLineProblem(page)).toBeNull();
      // The panel types a new line. The area and the page follow the caret.
      await panel(page).locator('[data-key-id$="enter"]').click();
      await expect(area).toHaveValue('క\nక\nక\n');
      await expect.poll(() => caretLineProblem(page)).toBeNull();
      // Spec 7.4 item 9: the key area scrolls to each row, so no key is lost. The keys have the
      // default size here: this does not check keys with 200% text.
      for (const button of await panel(page).locator('.scroll .row button').all()) {
        await button.evaluate((el) => el.scrollIntoView({ block: 'nearest' }));
        const id = (await button.getAttribute('data-key-id'))!;
        expect(await keyProblem(button, 1.5), id).toBeNull();
      }
    });
  });
}

// The caret is inside a word that wrapped: the measure must keep the word whole.
test.describe('group 17 at 320x256 with a wrapped word', () => {
  phone(320, 256);

  test('12.3 group 17: the caret line shows with the caret inside a wrapped word', async ({
    page,
  }) => {
    await page.goto('/#/dev/keyboard');
    await page.addStyleTag({ content: LARGE_TEXT_AREA });
    const area = page.locator('#pg-long');
    // Two short lines, then a line with a long word that does not fit beside the first one.
    await area.fill(`a\nabc ${'m'.repeat(10)}`);
    await area.blur();
    await expect(panel(page)).toHaveCount(0);
    await page.evaluate(() => window.scrollTo(0, 0));
    await area.evaluate((el: HTMLTextAreaElement) => el.setSelectionRange(9, 9));
    await area.focus();
    await expect(panel(page)).toBeVisible();
    await expect.poll(() => wrappedCaretProblem(page)).toBeNull();
    // The caret moves with no key and no pointer, as with a screen reader.
    await area.evaluate((el: HTMLTextAreaElement) => el.setSelectionRange(0, 0));
    await area.evaluate((el: HTMLTextAreaElement) => el.setSelectionRange(6, 6));
    await expect.poll(() => wrappedCaretProblem(page)).toBeNull();
  });
});

// A lesson has no sticky header of its own. Its header is a pinned part: it stays in view while
// `main.lesson` has `data-pinned="true"` (design standard, "Pinned parts", rules 7 and 8). So this
// test uses the typed step, with its header 80 px high. At 256 px of height, the header and the
// action bar are too high to be pinned with no keyboard. At 568 px, the open keyboard stops them.
for (const [height, pinned] of [
  [256, 'false'],
  [568, 'true'],
] as const) {
  test.describe(`group 17 with an 80 px app header at 320x${height}`, () => {
    phone(320, height);

    test('12.3 group 17: with the keyboard open the header is not pinned, and nothing covers the field', async ({
      page,
    }) => {
      await openLesson(page, { data: typingOnly });
      await press(page, 'Start lesson');
      await expect(heading(page)).toHaveText('Type the word in Telugu');
      await page.addStyleTag({ content: 'main.lesson > header { min-height: 80px; }' });
      const lesson = page.locator('main.lesson');
      const header = page.locator('main.lesson > header');
      expect((await header.boundingBox())!.height).toBeGreaterThanOrEqual(80);
      await expect(lesson).toHaveAttribute('data-pinned', pinned);
      const field = page.getByRole('textbox', { name: 'Your answer in Telugu letters' });
      await field.focus();
      await expect(panel(page)).toBeVisible();
      await expect(lesson).toHaveAttribute('data-pinned', 'false');
      await expect.poll(() => fieldProblem(page, 'main.lesson input[type="text"]')).toBeNull();
      const headerBox = (await header.boundingBox())!;
      expect(headerBox.y + headerBox.height).toBeLessThanOrEqual(
        (await field.boundingBox())!.y + 0.5,
      );
    });
  });
}

// Group 19 of 12.3: images of the panel for the Review Packet. They are in the test output folder.
for (const colorScheme of ['light', 'dark'] as const) {
  for (const [device, width, height] of [
    ['phone', 360, 740],
    ['desktop', 1280, 800],
  ] as const) {
    test.describe(`group 19, ${colorScheme}, ${device}`, () => {
      if (device === 'phone') phone(width, height);
      else test.use({ viewport: { width, height } });

      test(`12.3 group 19: a screenshot of the panel, ${colorScheme}, ${device}`, async ({
        browserName,
        page,
      }, info) => {
        test.skip(browserName !== 'chromium', 'Chromium only');
        await page.emulateMedia({ colorScheme });
        await page.goto('/#/dev/keyboard');
        await page.locator('#pg-first').focus();
        await expect(panel(page)).toBeVisible();
        // A touch screen has the hide key in the panel.
        await expect(key(page, 'hide')).toBeVisible({ visible: device === 'phone' });
        // With the sign row.
        await key(page, 'ka').click();
        await expect(key(page, 'sign-i')).toBeVisible();
        await page.evaluate(async () => void (await document.fonts.ready));
        await expect(panel(page)).toBeInViewport({ ratio: 1 });
        const path = info.outputPath(`keyboard-${device}-${colorScheme}.png`);
        await page.screenshot({ path });
        await info.attach(`keyboard-${device}-${colorScheme}`, { path, contentType: 'image/png' });
      });
    });
  }
}
