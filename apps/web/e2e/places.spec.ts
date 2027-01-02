// The 4 places and the frame of each main page (docs/design-standard/layout-navigation.md): the
// place bar of a phone and the rail of desktop, the pinned parts, "Skip to places", small windows
// and large text. Bead OtherTongue-cdta.12.
import { expect, test, type Locator, type Page } from '@playwright/test';
import { SCROLL_KEY } from '../src/lib/layout/scroll-memory';
import { DATE_ORDERS_SENTENCE } from '../src/lib/settings/about';
import { answer, expectNoViolations, SESSION } from './lib/account';
import {
  DESKTOP,
  h1,
  link,
  openHome,
  PHONE,
  place,
  rows,
  serveCourse,
  settleHome,
} from './lib/course';
import { waitForServiceWorker } from './lib/service-worker';
import { expectWayBack } from './lib/way-back';

type Name = Parameters<typeof place>[1];

/** The places in the order of the test, with the address and the title of each. */
const PLACES: readonly (readonly [Name, string, string])[] = [
  ['Script', '/script', 'Script'],
  ['Dictionary', '/dictionary', 'Dictionary'],
  ['You', '/you', 'You'],
  ['Learn', '/', 'Learn'],
];

/** Each main page: a place, or a page below one. */
const PAGES = PLACES.map(([, path, title]) => [path, title] as const).concat([
  ['/settings', 'Settings'],
  ['/help', 'Help'],
]);

const nav = (page: Page) => page.getByRole('navigation', { name: 'Main' });
const current = (page: Page) => nav(page).locator('[aria-current="page"]');
const field = (page: Page) => page.getByRole('searchbox', { name: 'Search words' });
const shell = (page: Page) => page.locator('.shell');

/** The place is on the screen, and it alone is the current page. */
async function expectPlace(page: Page, [name, path, title]: (typeof PLACES)[number]) {
  await expect(page).toHaveURL(path);
  await expect(h1(page)).toHaveText(title);
  await expect(page).toHaveTitle(`${title} - Other Tongue`);
  await expect(current(page)).toHaveCount(1);
  await expect(place(page, name)).toHaveAttribute('aria-current', 'page');
}

for (const [layout, viewport] of [
  ['phone', PHONE],
  ['desktop', DESKTOP],
] as const) {
  test.describe(layout, () => {
    test.use({ viewport, hasTouch: true });

    for (const how of ['a click', 'a tap', 'the Enter key'] as const) {
      test(`each place opens with ${how}, and takes the focus`, async ({ page }) => {
        await openHome(page);
        // The dictionary screens load at idle time: then the place can show its page in its tap.
        await page.waitForLoadState('networkidle');
        const open = async (name: Name) => {
          const target = place(page, name);
          if (how === 'a click') await target.click();
          else if (how === 'a tap') await target.tap();
          else {
            await target.focus();
            await page.keyboard.press('Enter');
          }
        };
        for (const entry of PLACES) {
          await open(entry[0]);
          await expectPlace(page, entry);
          // Each place gives the focus to its title. The Dictionary too: its search field does not
          // have it, so no keyboard covers the word list (spec dictionary.md 11.3, rule 7, H21).
          await expect(h1(page)).toBeFocused();
          if (entry[0] !== 'Dictionary') continue;
          await expect(field(page)).toBeVisible();
          // On its own page, the place "Dictionary" gives the search field, with no new address.
          const entries = await page.evaluate(() => history.length);
          await open(entry[0]);
          await expect(field(page)).toBeFocused();
          await expectPlace(page, entry);
          expect(await page.evaluate(() => history.length)).toBe(entries);
        }
      });
    }

    test('the browser "Back" and "Forward" go through the places', async ({ page }) => {
      await openHome(page);
      for (const [name] of PLACES) await place(page, name).click();
      await expectPlace(page, PLACES[3]!);
      for (const entry of [PLACES[2]!, PLACES[1]!, PLACES[0]!]) {
        await page.goBack();
        await expectPlace(page, entry);
      }
      await page.goForward();
      await expectPlace(page, PLACES[1]!);
    });

    test('a reload keeps the place of each address', async ({ page }) => {
      await openHome(page);
      for (const entry of PLACES) {
        await page.goto(entry[1]);
        await expectPlace(page, entry);
        await page.reload();
        await expectPlace(page, entry);
      }
    });

    test('the place of the page in view moves only the focus, to the title', async ({ page }) => {
      await openHome(page);
      await place(page, 'You').click();
      await expect(h1(page)).toHaveText('You');
      const entries = await page.evaluate(() => history.length);
      await page.getByRole('link', { name: 'Settings', exact: true }).focus();
      await place(page, 'You').click();
      await expect(h1(page)).toBeFocused();
      expect(await page.evaluate(() => history.length)).toBe(entries);

      // Also at another address of the same page.
      for (const [name, path] of [
        ['You', '/progress'],
        ['Script', '/script/'],
      ] as const) {
        await page.goto(path);
        await expect(h1(page)).toHaveText(name);
        const before = await page.evaluate(() => history.length);
        await place(page, name).click();
        await expect(h1(page)).toBeFocused();
        await expect(page).toHaveURL(path);
        expect(await page.evaluate(() => history.length)).toBe(before);
      }
    });

    test('Settings is below "You", and Help is in no place', async ({ page }) => {
      await openHome(page);
      await place(page, 'You').click();
      await page.getByRole('link', { name: 'Settings', exact: true }).click();
      await expect(page).toHaveURL('/settings');
      await expect(h1(page)).toBeFocused();
      await expect(place(page, 'You')).toHaveAttribute('aria-current', 'page');
      await expect(page.getByRole('region', { name: 'About' })).toContainText(DATE_ORDERS_SENTENCE);
      // The way back is the first item of the page: a quiet button with the back icon.
      const back = link(page, 'Back to You');
      await expectWayBack(page, back);
      await expect(back).toHaveAttribute('href', '/you');
      await back.click();
      await expect(page).toHaveURL('/you');
      await expect(h1(page)).toBeFocused();

      await page.getByRole('main').getByRole('link', { name: 'Help', exact: true }).click();
      await expect(page).toHaveURL('/help');
      await expect(h1(page)).toBeFocused();
      await expect(current(page)).toHaveCount(0);
      await expect(page.getByRole('banner').getByRole('link', { name: 'Help' })).toHaveAttribute(
        'aria-current',
        'page',
      );
    });

    for (const colorScheme of ['light', 'dark'] as const) {
      test(`no axe violations on each main page in the ${colorScheme} theme`, async ({ page }) => {
        await page.emulateMedia({ colorScheme });
        await openHome(page);
        for (const [path, title] of PAGES) {
          await page.goto(path);
          await expect(h1(page)).toHaveText(title);
          if (path === '/settings')
            await expect(page.getByRole('button', { name: 'Sign out' })).toBeVisible();
          // The page that follows the loading page has the title too, and it fades in. A scan that
          // starts before it comes reads it while it fades.
          if (path === '/' || path === '/script') await settleHome(page);
          if (path === '/dictionary') await expect(field(page)).toBeVisible();
          await expectNoViolations(page);
        }
      });
    }
  });
}

test('the places are in the page one time, in the order of the layout', async ({ page }) => {
  /** The top bar, `main` and the places, in the DOM order. */
  const order = () =>
    page.evaluate(() =>
      [...document.querySelectorAll('header, main, nav')].map((part) => part.localName),
    );
  await page.setViewportSize(PHONE);
  await openHome(page);
  expect(await order()).toEqual(['header', 'main', 'nav']);
  // A screen reader reads the app name. It is not in view on a phone.
  await expect(page.getByRole('banner')).toContainText('Other Tongue');
  await page.setViewportSize(DESKTOP);
  await expect.poll(order).toEqual(['nav', 'header', 'main']);
  await expect(nav(page).getByRole('link')).toHaveCount(4);
  // The logo tile and the app name are in the rail, so they are in a landmark.
  await expect(nav(page)).toContainText('Other Tongue');
  await expect(page.getByRole('banner')).not.toContainText('Other Tongue');
  // The rail is at the left edge, and the page is beside it.
  const rail = (await nav(page).boundingBox())!;
  const main = (await page.getByRole('main').boundingBox())!;
  expect(rail.x + rail.width).toBeLessThanOrEqual(main.x);
});

test('with no network, each address opens, also after a reload and with "Back"', async ({
  page,
  context,
  browserName,
}) => {
  await serveCourse(page);
  await page.goto('/');
  await waitForServiceWorker(page);
  await settleHome(page);
  // With a route of the test in place, Firefox does not give a request to the service worker.
  await page.unroute('**/packs/te-core/**');
  await context.setOffline(true);
  for (const [path, title] of PAGES) {
    // Offline in Firefox, Playwright stops `goto` itself. A reload at the address goes to the
    // service worker, as a new visit does.
    if (browserName === 'firefox') {
      await page.evaluate((to) => history.pushState(null, '', to), path);
      await page.reload();
    } else await page.goto(path);
    await expect(h1(page)).toHaveText(title);
    await page.reload();
    await expect(h1(page)).toHaveText(title);
    await expect(nav(page).getByRole('link')).toHaveCount(4);
  }
  // The last 2 addresses were Settings and Help.
  await page.goBack();
  await expect(h1(page)).toHaveText('Settings');
  await expect(place(page, 'You')).toHaveAccessibleName('You, Offline');
  // The places also work with no network.
  await place(page, 'Dictionary').click();
  await expect(h1(page)).toHaveText('Dictionary');
  await expect(h1(page)).toBeFocused();
  await expect(field(page)).toBeVisible();
  await place(page, 'Script').click();
  await expect(h1(page)).toHaveText('Script');
  await place(page, 'You').click();
  await expect(h1(page)).toHaveText('You');
  await page.getByRole('link', { name: 'Settings', exact: true }).click();
  await expect(h1(page)).toHaveText('Settings');
  await page.goBack();
  await expect(h1(page)).toHaveText('You');
  await expect(place(page, 'You')).toHaveAttribute('aria-current', 'page');
});

// --- Pinned parts ---------------------------------------------------------------------------

const textSize = (page: Page, percent: number) =>
  page.addStyleTag({ content: `html { font-size: ${percent}% }` });

/** What the frame does now. All lengths are in CSS px. */
const measure = (page: Page) =>
  page.evaluate(() => {
    const box = (selector: string) => document.querySelector(selector)!.getBoundingClientRect();
    const [top, main, bar] = [box('.shell header'), box('main'), box('nav')];
    const scroller = document.querySelector('main')!;
    return {
      pinned: document.querySelector('.shell')!.getAttribute('data-pinned'),
      viewport: window.innerHeight,
      bars: top.height + bar.height,
      /** The height of the part that scrolls, between the bars. */
      between: Math.min(bar.top, window.innerHeight) - Math.max(top.bottom, 0),
      barBottom: bar.bottom,
      /** `main` is under the top bar and above the place bar: no bar is on top of it. */
      inOrder: top.bottom <= main.top + 1 && main.bottom <= bar.top + 1,
      mainScrolls: scroller.scrollHeight > scroller.clientHeight + 1,
      documentScrolls: document.documentElement.scrollHeight > window.innerHeight + 1,
      fixed: [...document.querySelectorAll('.shell, .shell *')].filter((element) =>
        ['fixed', 'sticky'].includes(getComputedStyle(element).position),
      ).length,
    };
  });

// The 3 runs of docs/design-standard/accessibility.md, "Tests for pinned parts", for the pages of
// this bead. The lesson pages come with their beads.
for (const [percent, viewport] of [
  [100, { width: 360, height: 553 }],
  [130, { width: 360, height: 740 }],
  [200, { width: 360, height: 740 }],
] as const) {
  test(`at ${percent}% text and ${viewport.width} by ${viewport.height} px, the page keeps half of the height`, async ({
    page,
  }) => {
    await page.setViewportSize(viewport);
    await openHome(page);
    for (const [path, title] of PAGES) {
      await page.goto(path);
      await textSize(page, percent);
      await expect(h1(page)).toHaveText(title);
      // The helper measures again after the text size changes. Wait for a state that agrees
      // with the heights.
      let state = await measure(page);
      await expect
        .poll(async () => {
          state = await measure(page);
          return state.pinned === String(state.bars <= state.viewport / 2);
        })
        .toBe(true);
      // Pinned parts take half of the visible height or less, on each page.
      if (state.pinned === 'true') {
        expect(state.bars, path).toBeLessThanOrEqual(state.viewport / 2);
        expect(state.between, path).toBeGreaterThanOrEqual(state.viewport / 2 - 1);
      } else expect(state.bars, path).toBeGreaterThan(state.viewport / 2);
      expect(state.inOrder, path).toBe(true);
      expect(state.fixed, path).toBe(0);
    }
  });
}

test('at 360 by 553 px and 100% text, the place bar is pinned', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 553 });
  await openHome(page);
  await expect(shell(page)).toHaveAttribute('data-pinned', 'true');
  const before = await measure(page);
  expect(before.barBottom).toBeCloseTo(553, 0);
  // The page is longer than the screen. It scrolls between the bars, and the document does not.
  expect(before.mainScrolls).toBe(true);
  expect(before.documentScrolls).toBe(false);
  await page.getByRole('main').evaluate((main) => main.scrollTo(0, main.scrollHeight));
  await expect(nav(page)).toBeInViewport({ ratio: 1 });
  await expect(page.getByRole('banner')).toBeInViewport({ ratio: 1 });
  expect((await measure(page)).barBottom).toBeCloseTo(553, 0);
  await expect(page.getByRole('link', { name: 'Skip to places' })).toHaveCount(0);
});

test('at 360 by 553 px, no bar covers the control that has the focus', async ({
  page,
  browserName,
}) => {
  // WebKit has no links in the Tab order, as Safari with its default settings: the buttons only.
  const links = browserName !== 'webkit';
  await page.setViewportSize({ width: 360, height: 553 });
  await openHome(page);
  await expect(shell(page)).toHaveAttribute('data-pinned', 'true');
  const seen: string[] = [];
  // Tab through each control of the page, to the last one.
  for (let i = 0; i < 60; i++) {
    await page.keyboard.press('Tab');
    const control = await page.evaluate((toPlaces) => {
      const element = document.activeElement!;
      const { left, right, top, bottom } = element.getBoundingClientRect();
      const hit = document.elementFromPoint((left + right) / 2, (top + bottom) / 2);
      return {
        name: element.textContent!.trim().replace(/\s+/g, ' ').slice(0, 40),
        inView: top >= 0 && bottom <= window.innerHeight,
        onTop: !!hit && (element.contains(hit) || hit.contains(element)),
        last: toPlaces
          ? element.matches('nav a:last-child')
          : element.textContent!.trim() === 'Report a problem',
      };
    }, links);
    expect(control, control.name).toMatchObject({ inView: true, onTop: true });
    seen.push(control.name);
    if (control.last) break;
  }
  expect(seen).toContain('Report a problem');
  // The unit buttons are below the first screen: `main` scrolls to show each of them.
  expect(seen.some((name) => name.startsWith('Unit 2'))).toBe(true);
  if (links) {
    expect(seen[0]).toBe('Skip to content');
    expect(seen.at(-1)).toMatch(/^You/);
  }
});

test('at 360 by 553 px, the scroll keys move the page with the focus on no control', async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 553 });
  await openHome(page);
  await expect(shell(page)).toHaveAttribute('data-pinned', 'true');
  const main = page.getByRole('main');
  const at = () => main.evaluate((box) => Math.round(box.scrollTop));
  const end = await main.evaluate((box) => box.scrollHeight - box.clientHeight);
  /** Presses the key, and gives the new place of the page when the page moved. */
  const press = async (key: string) => {
    const before = await at();
    await page.keyboard.press(key);
    await expect.poll(at, key).not.toBe(before);
    return { before, now: await at() };
  };
  /** The page is at this place. A browser can round a part of a pixel. */
  const expectAt = (now: number, place: number) => expect(Math.abs(now - place)).toBeLessThan(2);
  // A page that opens has the focus on no control. Only `main` scrolls.
  expect(await page.evaluate(() => document.activeElement === document.body)).toBe(true);
  expect(end).toBeGreaterThan(300);

  const pageDown = (await press('PageDown')).now;
  // A page key keeps a part of the page before in view.
  expect(pageDown).toBeGreaterThan(100);
  expect(pageDown).toBeLessThan(await main.evaluate((box) => box.clientHeight));
  const up = await press('ArrowUp');
  expect(up.before - up.now).toBeLessThan(100);
  expectAt((await press('ArrowDown')).now, pageDown);
  expect((await press('Home')).now).toBe(0);
  expectAt((await press('Space')).now, pageDown);
  expect((await press('Shift+Space')).now).toBe(0);
  expectAt((await press('End')).now, end);
  expect((await press('PageUp')).now).toBeLessThan(end - 100);
  expect((await press('Home')).now).toBe(0);

  // The focus on a place, which is not in `main`.
  await place(page, 'Script').focus();
  expectAt((await press('PageDown')).now, pageDown);
  await expect(place(page, 'Script')).toBeFocused();
  await expect(page).toHaveURL('/');
  // The keys do not move the document, so the bars stay where they are.
  expect(await page.evaluate(() => window.scrollY)).toBe(0);
  expect((await measure(page)).barBottom).toBeCloseTo(553, 0);
});

test.describe('with no service worker', () => {
  // So that `page.route` sees the requests to the API and for the files of the app.
  test.use({ serviceWorkers: 'block' });

  test('when the file of a main page does not load, the page says so and the places stay', async ({
    page,
  }) => {
    await openHome(page);
    for (const [file, path, name] of [
      ['YouPage', '/you', 'You'],
      ['SettingsScreen', '/settings', 'You'],
      ['Help', '/help', null],
    ] as const) {
      await page.route(`**/assets/${file}-*.js`, (route) => route.abort());
      await page.goto(path);
      await expect(h1(page)).toHaveText('We could not load this page.');
      await expect(h1(page)).toBeFocused();
      await expect(page).toHaveTitle('We could not load this page - Other Tongue');
      await expect(page.getByRole('alert')).toContainText('Connect to the internet');
      await expect(page.getByRole('button', { name: 'Try again' })).toBeVisible();
      // The places are the way out, and the page is still in its place.
      await expect(nav(page).getByRole('link')).toHaveCount(4);
      await expect(current(page)).toHaveCount(name ? 1 : 0);
      if (name) await expect(place(page, name)).toHaveAttribute('aria-current', 'page');
      await expectNoViolations(page);
    }
    await place(page, 'Script').click();
    await expect(h1(page)).toHaveText('Script');
  });

  test('while the file of a main page loads, the page has a title, blocks and the places', async ({
    page,
  }) => {
    await openHome(page);
    for (const [file, path, title, name] of [
      ['YouPage', '/you', 'You', 'You'],
      ['SettingsScreen', '/settings', 'Settings', 'You'],
      ['Help', '/help', 'Help', null],
    ] as const) {
      let release = () => {};
      const held = new Promise<void>((resolve) => (release = resolve));
      await page.route(`**/assets/${file}-*.js`, async (route) => {
        await held;
        await route.continue();
      });
      await page.goto(path);
      // The text is the one `h1`, and it is in the status region. The blocks are a decoration.
      await expect(h1(page)).toHaveText('Loading…');
      await expect(page.getByRole('status').filter({ hasText: 'Loading…' })).toHaveCount(1);
      await expect(page.locator('main [aria-hidden="true"] > .skeleton')).toHaveCount(3);
      await expect(nav(page).getByRole('link')).toHaveCount(4);
      await expect(current(page)).toHaveCount(name ? 1 : 0);
      await expectNoViolations(page);
      release();
      await expect(h1(page)).toHaveText(title);
      await expect(page.locator('main .skeleton')).toHaveCount(0);
    }
  });

  test('at 360 by 553 px, "Update needed" scrolls with the page, and the place bar stays pinned', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 360, height: 553 });
    await answer(page, 'session', 200, SESSION);
    // The server refuses this build as too old.
    await page.route('**/api/v1/sync/events*', (route) =>
      route.fulfill({ status: 400, json: { error: 'update_required' } }),
    );
    await openHome(page);
    const notice = page.getByRole('status').filter({ hasText: 'Update needed.' });
    await expect(notice).toBeVisible();
    await expect(place(page, 'You')).toHaveAccessibleName('You, Update needed');
    // The update icon of the sync panel is before the words of the place (design standard,
    // "Place bar and rail", rule 2). PageShell.test.ts checks its drawing.
    const stateIcon = place(page, 'You').locator('small svg');
    await expect(stateIcon).toHaveCount(1);
    await expect(stateIcon).toBeVisible();
    await expect(stateIcon).toHaveCSS('width', '15px');
    // The notice is the first item of `main`, so it is not a part of a pinned bar.
    expect(
      await notice.evaluate((text) =>
        document.querySelector('main')!.firstElementChild!.contains(text),
      ),
    ).toBe(true);
    await expect(page.getByRole('banner').getByRole('status')).toHaveCount(0);
    await expect(shell(page)).toHaveAttribute('data-pinned', 'true');
    const state = await measure(page);
    expect(state.barBottom).toBeCloseTo(553, 0);
    expect(state.bars).toBeLessThanOrEqual(553 / 2);
    expect(state).toMatchObject({ inOrder: true, mainScrolls: true, documentScrolls: false });
    // Its button is a control of the page: no bar covers it.
    await expect(page.getByRole('main').getByRole('button').first()).toBeInViewport({ ratio: 1 });

    await page.getByRole('main').evaluate((main) => main.scrollTo(0, main.scrollHeight));
    await expect(notice).not.toBeInViewport();
    await expect(nav(page)).toBeInViewport({ ratio: 1 });
    await expect(page.getByRole('banner')).toBeInViewport({ ratio: 1 });
    await expect(shell(page)).toHaveAttribute('data-pinned', 'true');
  });
});

test('at 200% text at 360 px, nothing is pinned and "Skip to places" is the first link', async ({
  page,
  browserName,
}) => {
  await page.setViewportSize({ width: 360, height: 553 });
  await openHome(page);
  await textSize(page, 200);
  await expect(shell(page)).toHaveAttribute('data-pinned', 'false');
  const state = await measure(page);
  // Each part scrolls with the page, in the DOM order. The place bar is the last part.
  expect(state).toMatchObject({ fixed: 0, inOrder: true, mainScrolls: false });
  expect(state.documentScrolls).toBe(true);
  expect(state.barBottom).toBeGreaterThan(state.viewport);
  const last = await page.evaluate(() => {
    const bar = document.querySelector('nav')!.getBoundingClientRect();
    // The bar ends at a part of a pixel, and the height of the document is a whole number.
    return Math.abs(bar.bottom + window.scrollY - document.documentElement.scrollHeight) < 2;
  });
  expect(last).toBe(true);
  // The bar has 2 rows of 2, and it does not scroll sideways.
  const rows = await nav(page)
    .getByRole('link')
    .evaluateAll(
      (links) => new Set(links.map((a) => Math.round(a.getBoundingClientRect().top))).size,
    );
  expect(rows).toBe(2);

  const skip = link(page, 'Skip to places');
  // The 2 skip links are the first links of the page: "Skip to places", then "Skip to content".
  await expect(page.getByRole('link').nth(0)).toHaveText('Skip to places');
  await expect(page.getByRole('link').nth(1)).toHaveText('Skip to content');
  // WebKit has no links in the Tab order, as Safari with its default settings.
  if (browserName === 'webkit') await skip.focus();
  else {
    await page.keyboard.press('Tab');
    await expect(skip).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(link(page, 'Skip to content')).toBeFocused();
    await page.keyboard.press('Shift+Tab');
  }
  await expect(skip).toBeFocused();
  await expect(skip).toBeInViewport({ ratio: 1 });
  await page.keyboard.press('Enter');
  await expect(place(page, 'Learn')).toBeFocused();
  await expect(place(page, 'Learn')).toBeInViewport({ ratio: 1 });
  await expect(page).toHaveURL('/');

  // Back at 100% text, the bar is pinned again, and the link goes away.
  await textSize(page, 100);
  await expect(shell(page)).toHaveAttribute('data-pinned', 'true');
  await expect(skip).toHaveCount(0);
});

// --- The scroll position of a long page after "Back" and a reload ----------------------------
// Bead OtherTongue-cdta.64 (src/lib/layout/scroll-memory.ts; design standard, accessibility.md,
// "Focus", rule 12).

/** How far the page is from its top: `main` scrolls while the bars are pinned, else the document. */
const scrolled = (page: Page) =>
  page.evaluate(() => Math.round(document.querySelector('main')!.scrollTop + window.scrollY));

/**
 * Scrolls the part that scrolls now, and gives the new position. It stops 30 px before the end of
 * a short page, so that a small change of a height does not move the page.
 */
async function scrollPage(page: Page, to: number) {
  await page.evaluate((top) => {
    const main = document.querySelector('main')!;
    const part = main.scrollHeight > main.clientHeight + 1 ? main : document.documentElement;
    part.scrollTop = Math.min(top, part.scrollHeight - part.clientHeight - 30);
  }, to);
  return scrolled(page);
}

/**
 * The page has each of its parts: its content is there, no request is open, and its height stays
 * the same. The path of Learn comes after the card. A part that comes above the part in view
 * moves the page in some browsers (their scroll anchor).
 */
async function settlePage(page: Page) {
  const path = new URL(page.url()).pathname;
  if (path === '/' || path === '/script') await settleHome(page);
  if (path === '/you') await expect(page.getByText('Loading your progress…')).toHaveCount(0);
  await page.waitForLoadState('networkidle');
  let before = -1;
  await expect
    .poll(
      async () => {
        const was = before;
        before = await page.evaluate(() => document.querySelector('main')!.scrollHeight);
        return before === was;
      },
      { intervals: [400] },
    )
    .toBe(true);
}

/**
 * Opens the page of a link, with no scroll before it. While nothing is pinned, the bars are at the
 * 2 ends of the page: a real click first scrolls to the link, and the app then saves that
 * position. So the click is an event there.
 */
const leaveBy = (target: Locator, pinned: boolean) =>
  pinned ? target.click() : target.dispatchEvent('click');

/** The page is at this position. A browser can round a part of a pixel. */
const expectScrolled = (page: Page, to: number, where = 'the page') =>
  expect
    .poll(async () => Math.abs((await scrolled(page)) - to), `${where} is at ${to} px`)
    .toBeLessThan(2);

/** The position that the app saved for the history entry that shows. */
const savedPosition = (page: Page) =>
  page.evaluate((key) => (history.state as Record<string, unknown> | null)?.[key], SCROLL_KEY);

/** A word with a dictionary entry that is longer than the window. */
const LONG_WORD = 'te-long';
/** The query that finds more results than the window can show. */
const MANY_QUERY = 'akka';

/**
 * A dictionary row of the tests. It is test data, and the app does not ship it. No native speaker
 * reviewed its Telugu text, so the row does not say `native-verified`.
 */
const testWord = (id: string, script: unknown, roman: string, gloss: string[]) => ({
  id,
  type: 'lexeme',
  script,
  romanization_iso15919: roman,
  romanization_casual: [roman],
  gloss_en: gloss,
  part_of_speech: 'noun',
  verification: 'agent-checked',
});

/** The test course with the long word, and with 30 more rows for one word of the course. */
function dictionaryRows() {
  const course = rows();
  const { script } = course.find((row) => row.id === 'te-akka')!;
  const meanings = Array.from({ length: 25 }, (_, line) => `sample meaning ${line} of the word`);
  return [
    ...course,
    testWord(LONG_WORD, 'పదం', 'padam', meanings),
    ...Array.from({ length: 30 }, (_, row) =>
      testWord(`te-many-${row}`, script, MANY_QUERY, [`test row ${row}`]),
    ),
  ];
}

/**
 * Where the focus is: on no control, or on a control that shows fully in the window and in the
 * part of `main` between the bars, or on a control that does not.
 */
const focusPlace = (page: Page) =>
  page.evaluate(() => {
    const active = document.activeElement!;
    if (active === document.body) return 'no control';
    const view = document.querySelector('main')!.getBoundingClientRect();
    const { top, bottom } = active.getBoundingClientRect();
    const shows =
      top >= Math.max(view.top, 0) - 1 && bottom <= Math.min(view.bottom, innerHeight) + 1;
    return shows ? 'in view' : 'out of view';
  });

for (const [layout, viewport] of [
  ['pinned', { width: 360, height: 553 }],
  // The bars take more than half of this height, so nothing is pinned, also after a reload.
  ['not pinned', { width: 360, height: 200 }],
] as const) {
  test.describe(`on a phone, ${layout}`, () => {
    // In WebKit, the route of the test pack can lose its request to the service worker, and then
    // the lessons do not load (bead OtherTongue-3o2q). So these tests have no worker there, as
    // smoke.spec.ts. The test with no network needs the worker.
    test.use({
      viewport,
      serviceWorkers: async ({ browserName }, use) =>
        use(browserName === 'webkit' ? 'block' : 'allow'),
    });
    const pinned = String(layout === 'pinned');
    const leave = (target: Locator) => leaveBy(target, layout === 'pinned');

    test.beforeEach(async ({ page }) => {
      await openHome(page, '/', dictionaryRows());
      await expect(shell(page)).toHaveAttribute('data-pinned', pinned);
      await settlePage(page);
    });

    test('each main page shows the same part after "Back", "Forward" and a reload', async ({
      page,
    }) => {
      for (const [path, title] of [
        ['/', 'Learn'],
        ['/script', 'Script'],
        ['/you', 'You'],
        ['/settings', 'Settings'],
      ] as const) {
        await page.goto(path);
        await expect(h1(page)).toHaveText(title);
        await expect(shell(page)).toHaveAttribute('data-pinned', pinned);
        await settlePage(page);
        const to = await scrollPage(page, 260);
        expect(to, path).toBeGreaterThan(40);
        await expect.poll(() => savedPosition(page), path).toBe(to);
        // No part of the title shows at this position.
        await expect(h1(page), path).not.toBeInViewport();

        // To another page and back.
        await leave(page.getByRole('banner').getByRole('link', { name: 'Help' }));
        await expect(h1(page)).toHaveText('Help');
        await expect(h1(page)).toBeFocused();
        await expect(h1(page)).toBeInViewport({ ratio: 1 });
        await page.goBack();
        await expect(h1(page)).toHaveText(title);
        await expectScrolled(page, to, path);
        // The title is above the part in view, so `main` has the focus: the focus is in view.
        // `main` has the name of the page, so a screen reader says which page shows again.
        await expect(page.getByRole('main'), path).toBeFocused();
        await expect(page.getByRole('main'), path).toHaveAccessibleName(title);
        await expect(h1(page), path).not.toBeInViewport();

        await page.goForward();
        await expect(h1(page)).toHaveText('Help');
        await expect(h1(page)).toBeInViewport({ ratio: 1 });
        expect(await focusPlace(page), 'Help').toBe('in view');
        await page.goBack();
        await expect(h1(page)).toHaveText(title);
        await expectScrolled(page, to, path);

        // A reload moves no focus.
        await page.reload();
        await expect(h1(page)).toHaveText(title);
        await expectScrolled(page, to, path);
        expect(await focusPlace(page), path).toBe('no control');
        // The page stays there when its last parts come.
        await settlePage(page);
        await expectScrolled(page, to, path);
        // The learner scrolls on, and the app saves the new position.
        await page.mouse.move(180, 150);
        await page.mouse.wheel(0, -50);
        await expect.poll(() => scrolled(page), path).toBeLessThan(to - 20);
        await expect
          .poll(async () => (await savedPosition(page)) === (await scrolled(page)), path)
          .toBe(true);
      }
    });

    test('a click just after a scroll saves the position', async ({ page }) => {
      const to = await scrollPage(page, 300);
      // No wait for the rest of the scroll: the click saves the position before it opens the page.
      await leave(place(page, 'You'));
      await expect(h1(page)).toHaveText('You');
      await page.goBack();
      await expect(h1(page)).toHaveText('Learn');
      await expectScrolled(page, to);
      // The page stays there when the path comes after the card.
      await settlePage(page);
      await expectScrolled(page, to);
    });

    test('a title that still shows partly keeps the focus, and comes fully into view', async ({
      page,
    }) => {
      // 10 px of the title "Learn" are above the part in view at this position.
      const near = await h1(page).evaluate((title, inMain) => {
        const main = document.querySelector('main')!;
        const view = inMain ? main.getBoundingClientRect().top : 0;
        const top = title.getBoundingClientRect().top - view + main.scrollTop + window.scrollY;
        return Math.round(top + 10);
      }, layout === 'pinned');
      expect(await scrollPage(page, near)).toBe(near);
      await expect.poll(() => savedPosition(page)).toBe(near);
      await leave(place(page, 'You'));
      await expect(h1(page)).toHaveText('You');
      await page.goBack();
      await expect(h1(page)).toHaveText('Learn');
      await expect(h1(page)).toBeFocused();
      await expect(h1(page)).toBeInViewport({ ratio: 1 });
      expect(await focusPlace(page)).toBe('in view');
      expect(await scrolled(page)).toBeLessThan(near);
      // The position that shows the title is the saved one.
      await expect
        .poll(async () => (await savedPosition(page)) === (await scrolled(page)))
        .toBe(true);
      await expect(h1(page)).toBeInViewport({ ratio: 1 });
    });

    test('a title that gets the focus later comes into view, and the page stays there', async ({
      page,
    }) => {
      const to = await scrollPage(page, 300);
      await expect.poll(() => savedPosition(page)).toBe(to);
      await leave(place(page, 'You'));
      await expect(h1(page)).toHaveText('You');
      await page.goBack();
      await expectScrolled(page, to);
      await expect(page.getByRole('main')).toBeFocused();
      // The place of the page in view moves the focus to the title.
      await place(page, 'Learn').click();
      await expect(h1(page)).toBeFocused();
      await expect(h1(page)).toBeInViewport({ ratio: 1 });
      expect(await focusPlace(page)).toBe('in view');
      // The page stays there, and that position is the saved one.
      const top = await scrolled(page);
      expect(top).toBeLessThan(to);
      await expect.poll(() => savedPosition(page)).toBe(top);
      expect(await scrolled(page)).toBe(top);
    });

    test('a click with no press of a pointer ends the return to the position', async ({ page }) => {
      const to = await scrollPage(page, 300);
      await expect.poll(() => savedPosition(page)).toBe(to);
      await leave(place(page, 'You'));
      await expect(h1(page)).toHaveText('You');
      await page.goBack();
      await expect(h1(page)).toHaveText('Learn');
      // Assistive technology sends a click with no press of a pointer and no key. The click comes
      // in the frame in which the page is at the position again: the return has not ended then.
      // Learn and Script have one page shell.
      await page.evaluate(
        (top) =>
          new Promise<void>((done) => {
            const look = () => {
              const now = document.querySelector('main')!.scrollTop + window.scrollY;
              if (Math.abs(now - top) >= 2) return void requestAnimationFrame(look);
              document
                .querySelector('[data-focus="place-script"]')!
                .dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
              done();
            };
            look();
          }),
        to,
      );
      // The new page has the focus on its title, which is fully in view. It does not go to the
      // position of Learn when its content comes.
      await expect(h1(page)).toHaveText('Script');
      await expect(h1(page)).toBeFocused();
      await settlePage(page);
      await expect(h1(page)).toBeFocused();
      await expect(h1(page)).toBeInViewport({ ratio: 1 });
      expect(await focusPlace(page)).toBe('in view');
      expect(await scrolled(page)).toBeLessThan(to - 100);
      // Learn keeps its position.
      await page.goBack();
      await expect(h1(page)).toHaveText('Learn');
      await expectScrolled(page, to);
    });

    /** Opens the Dictionary with the results of a query. The page is at its top. */
    async function openResults(page: Page, query: string) {
      // "Only learned words" is off, as the learner can set it.
      await page.evaluate(async () => {
        const db = await window.otEventLog!.database();
        await db.kv.put({ key: 'dictionaryOnlyLearned', value: false });
      });
      await page.goto('/dictionary');
      await expect(h1(page)).toHaveText('Dictionary');
      await expect(shell(page)).toHaveAttribute('data-pinned', pinned);
      // The query comes with no focus on the field: a focus can scroll the page.
      await field(page).evaluate((input: HTMLInputElement, text) => {
        input.value = text;
        input.dispatchEvent(new Event('input', { bubbles: true }));
      }, query);
      await expect(page.locator('.results a').first()).toBeVisible();
      await settlePage(page);
      // The learner did not scroll the results.
      expect(await scrolled(page)).toBe(0);
    }

    test('"Back" from a word shows the results of the Dictionary at their top again', async ({
      page,
    }) => {
      await openResults(page, 'padam');
      const word = page.locator('.results a').filter({ hasText: 'పదం' });
      await expect(word).toHaveCount(1);
      // Pinned, all of the row shows while the page is at its top. In the small window that pins
      // nothing, no part of the row shows there: the row is below the window.
      const rowShows = layout === 'pinned';
      if (rowShows) await expect(word).toBeInViewport({ ratio: 1 });
      else await expect(word).not.toBeInViewport();
      const main = page.getByRole('main');
      /**
       * The results show from their top. The row that opened the word has the focus if it shows
       * there (dictionary spec, section 11.3, rule 10). If no part of it shows, `main` has the
       * focus and the name of the page, and the page does not scroll to the row.
       */
      const expectResultsAtTop = async () => {
        await expect(h1(page)).toHaveText('Dictionary');
        await expect(rowShows ? word : main).toBeFocused();
        if (rowShows) expect(await focusPlace(page)).toBe('in view');
        else await expect(main).toHaveAccessibleName('Dictionary');
        await expectScrolled(page, 0, 'the results');
      };

      // With no scroll to the row: the small window must stay at the top of the results.
      await leave(word);
      await expect(page).toHaveURL(`/dictionary/${LONG_WORD}`);
      await expect(h1(page)).toHaveText('పదం');
      await expect(h1(page)).toBeFocused();
      // The title has the focus before the word loads. The last meaning comes with the word.
      await expect(main).toContainText('sample meaning 24 of the word');
      const to = await scrollPage(page, 300);
      expect(to).toBe(300);
      await expect.poll(() => savedPosition(page)).toBe(to);
      await expect(h1(page)).not.toBeInViewport();

      // The results and the word have one page shell, so one part of the page scrolls for the 2.
      await page.goBack();
      await expectResultsAtTop();
      await settlePage(page);
      await expectResultsAtTop();

      // "Forward" has no click. The word shows the part that it showed before.
      await page.goForward();
      await expect(h1(page)).toHaveText('పదం');
      await expectScrolled(page, to, 'the word');
      await expect(main).toBeFocused();
      await expect(main).toHaveAccessibleName('పదం');
      await page.goBack();
      await expectResultsAtTop();
    });

    test('"Back" to the results keeps their position, also far from the row that opened a word', async ({
      page,
    }) => {
      await openResults(page, MANY_QUERY);
      const word = page.locator('.results a').first();
      const main = page.getByRole('main');
      // The learner brings the row into view, as for a press. The small window scrolls for it.
      await word.scrollIntoViewIfNeeded();
      await expect(word).toBeInViewport({ ratio: 1 });
      const at = await scrolled(page);
      await expect.poll(() => savedPosition(page)).toBe(at);
      const address = await word.getAttribute('href');
      await word.click();
      await expect(page).toHaveURL(address!);
      await expect(h1(page)).toBeFocused();

      // The row shows at the saved position, so it gets the focus (dictionary spec, section
      // 11.3, rule 10). "Forward" and a second "Back" do the same.
      for (const again of [false, true]) {
        if (again) {
          await page.goForward();
          await expect(page).toHaveURL(address!);
          await expect(h1(page)).toBeFocused();
        }
        await page.goBack();
        await expect(h1(page)).toHaveText('Dictionary');
        await expect(word).toBeFocused();
        await expect(word).toBeInViewport({ ratio: 1 });
        expect(await focusPlace(page)).toBe('in view');
        await expectScrolled(page, at, 'the results');
      }

      // The learner scrolls far from that row, and goes to another place. The wheel ends the
      // return to the position, as each input of the learner does.
      await page.mouse.move(180, 150);
      await page.mouse.wheel(0, 40);
      await expect.poll(() => scrolled(page)).toBeGreaterThan(at);
      const far = await scrollPage(page, at + 900);
      expect(far).toBe(at + 900);
      await expect(word).not.toBeInViewport();
      await expect.poll(() => savedPosition(page)).toBe(far);
      await leave(place(page, 'You'));
      await expect(h1(page)).toHaveText('You');

      // The Dictionary still has the mark of the row. No part of the row shows at the saved
      // position, so the page stays there, and `main` has the focus and the name of the page.
      await page.goBack();
      await expect(h1(page)).toHaveText('Dictionary');
      await expectScrolled(page, far, 'the results');
      await expect(main).toBeFocused();
      await expect(main).toHaveAccessibleName('Dictionary');
      await settlePage(page);
      await expectScrolled(page, far, 'the results');
      await expect(main).toBeFocused();
      await expect(word).not.toBeInViewport();
      await expect.poll(() => savedPosition(page)).toBe(far);
    });

    test.describe('with the service worker', () => {
      test.use({ serviceWorkers: 'allow' });

      test('with no network, "Back" and a reload show the same part', async ({ page, context }) => {
        await waitForServiceWorker(page);
        await settleHome(page);
        await settlePage(page);
        // With a route of the test in place, Firefox does not give a request to the service worker.
        await page.unroute('**/packs/te-core/**');
        await context.setOffline(true);
        const to = await scrollPage(page, 240);
        await expect.poll(() => savedPosition(page)).toBe(to);
        await leave(place(page, 'You'));
        await expect(h1(page)).toHaveText('You');
        await page.goBack();
        await expect(h1(page)).toHaveText('Learn');
        await expectScrolled(page, to);
        await page.reload();
        await expect(h1(page)).toHaveText('Learn');
        await expectScrolled(page, to);
        await settlePage(page);
        await expectScrolled(page, to);
      });
    });
  });
}

// --- Small windows and large text -----------------------------------------------------------

/**
 * No part of the page is wider than the window. Pinned, `main` is the part that scrolls. With
 * `labels`, each place label is also inside its place.
 */
const fits = (page: Page, labels: boolean) =>
  page.evaluate((whole) => {
    const main = document.querySelector('main')!;
    return (
      document.documentElement.scrollWidth <= window.innerWidth &&
      main.scrollWidth <= main.clientWidth &&
      (!whole ||
        [...document.querySelectorAll('nav a')].every((a) => a.scrollWidth <= a.clientWidth))
    );
  }, labels);

/** The text spacing of WCAG 1.4.12. */
const SPACING = `* { line-height: 1.5 !important; letter-spacing: 0.12em !important;
  word-spacing: 0.16em !important }`;

// The required checks of docs/design-standard/layout-navigation.md, "Small windows and large
// text". 320 px with 200% text is not in this version of the standard.
for (const [width, percent, spacing] of [
  [320, 100, false],
  [360, 100, false],
  [360, 200, false],
  [320, 100, true],
] as const) {
  const name = `${width} px with ${percent}% text${spacing ? ' and wider text spacing' : ''}`;
  test(`no main page scrolls sideways at ${name}`, async ({ page }) => {
    await page.setViewportSize({ width, height: 640 });
    await openHome(page);
    for (const [path, title] of PAGES) {
      await page.goto(path);
      await textSize(page, percent);
      if (spacing) await page.addStyleTag({ content: SPACING });
      await expect(h1(page)).toHaveText(title);
      // With the wider spacing, a label can be wider than its place. The page still fits.
      expect(await fits(page, !spacing), path).toBe(true);
    }
  });
}

test('at 320 px, the 4 places are in one row, with equal widths and whole labels', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await openHome(page);
  const boxes = await nav(page)
    .getByRole('link')
    .evaluateAll((links) =>
      links.map((a) => {
        const { top, width, height } = a.getBoundingClientRect();
        // The label is one word on one line.
        const label = a.lastElementChild!.firstChild!;
        const range = document.createRange();
        range.selectNodeContents(label);
        return {
          top: Math.round(top),
          width: Math.round(width),
          height,
          lines: range.getClientRects().length,
        };
      }),
    );
  expect(new Set(boxes.map((box) => box.top)).size).toBe(1);
  expect(new Set(boxes.map((box) => box.width)).size).toBe(1);
  for (const box of boxes) {
    expect(box.lines).toBe(1);
    // Each target is 44 px or more.
    expect(box.height).toBeGreaterThanOrEqual(44);
    expect(box.width).toBeGreaterThanOrEqual(44);
  }
});

test('in forced colors, only the current place has a fill and an underline', async ({ page }) => {
  await page.emulateMedia({ forcedColors: 'active' });
  await openHome(page, '/script');
  const look = (name: Name) =>
    place(page, name).evaluate((element) => {
      const style = getComputedStyle(element);
      return { fill: style.backgroundColor, line: style.textDecorationLine };
    });
  const highlight = await page.evaluate(() => {
    const probe = document.body.appendChild(document.createElement('div'));
    probe.style.backgroundColor = 'Highlight';
    const color = getComputedStyle(probe).backgroundColor;
    probe.remove();
    return color;
  });
  expect(await look('Script')).toEqual({ fill: highlight, line: 'underline' });
  const other = await look('Learn');
  expect(other.fill).not.toBe(highlight);
  expect(other.line).toBe('none');
});
