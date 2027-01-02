// A festival day on the pages that are not a Home page (docs/specs/festivals.md sections 6, 8, 9,
// 11 and 14): the pages with only the badge, the switch of Settings, the pages with no festival
// part, forced colors, no network, and the culture note on a day with 2 festivals. The Home pages
// are in festival.spec.ts. The festivals are test data (lib/festival-data.ts). Their skins are
// test skins: only the test build has them.
import { expect, test, type Page } from '@playwright/test';
import { answer, SESSION } from './lib/account';
import { DESKTOP, h1, PHONE, place, settleHome } from './lib/course';
import {
  BOATS,
  BOATS_LOOK,
  HARVEST,
  HARVEST_DAY,
  LOOK,
  QUIET_DAY,
  RIVER_SKIN,
  SKIN,
  skinnedRows,
  twoFestivals,
} from './lib/festival-data';
import {
  badge,
  cardDrawing,
  cardLetter,
  comeBack,
  expectDrawn,
  first,
  holdDrawingFile,
  lastLine,
  notice,
  noticeDrawing,
  open,
  pause,
  places,
  root,
  rootValues,
  token,
  violations,
  watchAgain,
  watchFirst,
  watchRoot,
} from './lib/festival-page';
import { storedSetting, writeSettings } from './lib/lesson';
import { systemColors } from './lib/pixels';
import { setQueue } from './lib/review-set';
import { waitForServiceWorker } from './lib/service-worker';

const LIST = '/dictionary/culture';
const note = (festivalId: string) => `${LIST}/${festivalId}`;
const ENTRY = '/dictionary/te-muggu';

/** The pages with only the badge that the spec names (section 14), with the text of the `h1`. */
const BADGE_PAGES = [
  ['/dictionary', 'Dictionary'],
  [ENTRY, 'ముగ్గు'],
  ['/settings', 'Settings'],
  [note(HARVEST), 'Harvest Days'],
  ['/welcome', /./],
  ['/privacy', /./],
] as const;

const LAYOUTS = [
  ['phone', PHONE],
  ['desktop', DESKTOP],
] as const;

const decorations = (page: Page) =>
  page.getByRole('checkbox', { name: 'Show festival decorations' });
const section = (page: Page, name: string) =>
  page
    .getByRole('main')
    .locator('section')
    .filter({ has: page.getByRole('heading', { level: 2, name, exact: true }) });

/** The page has the badge on the logo tile that shows, and no other festival part. */
async function expectOnlyBadge(page: Page, skin = SKIN) {
  await expect(root(page)).toHaveAttribute('data-festival', skin);
  await expect(badge(page)).toHaveCount(1);
  await expectDrawn(badge(page), 'the badge');
  await expect(notice(page)).toHaveCount(0);
  await expect(lastLine(page)).toHaveCount(0);
  await expect(cardDrawing(page)).toHaveCount(0);
}

/**
 * The test build signs the test user in at each load of a page (lib/signed-in.ts). After this
 * call, a load has no user: the person who signed out stays signed out.
 */
const forgetUser = (page: Page) => page.evaluate(() => localStorage.removeItem('otE2eUser'));

async function expectNoBadge(page: Page) {
  await expect(root(page)).not.toHaveAttribute('data-festival');
  await expect(badge(page)).toHaveCount(0);
  expect(await token(root(page), '--f-color-1')).toBe('');
}

for (const [layout, size] of LAYOUTS) {
  test(`each page with only the badge has the badge on its logo tile, and no part moves, on a ${layout}`, async ({
    page,
  }) => {
    test.slow();
    await page.setViewportSize(size);
    // A day with no festival first: the place of each heading and each control.
    await open(page, '/', { day: QUIET_DAY });
    const quiet: Record<string, Record<string, string>> = {};
    for (const [path, title] of BADGE_PAGES) {
      await page.goto(path);
      await expect(h1(page)).toHaveText(title);
      await page.waitForLoadState('networkidle');
      await expectNoBadge(page);
      quiet[path] = await places(page);
    }

    await page.clock.setFixedTime(HARVEST_DAY);
    for (const [path, title] of BADGE_PAGES) {
      await page.goto(path);
      await expect(h1(page)).toHaveText(title);
      await page.waitForLoadState('networkidle');
      await expectOnlyBadge(page);
      // The badge is at the upper right of the tile, and it is 17 px wide with 100% text.
      const tile = (await page.locator('.tile').locator('visible=true').boundingBox())!;
      const mark = (await badge(page).boundingBox())!;
      expect(mark.width, path).toBeCloseTo(17, 0);
      expect(mark.x + mark.width / 2, path).toBeGreaterThan(tile.x + tile.width / 2);
      expect(mark.y + mark.height / 2, path).toBeLessThan(tile.y + tile.height / 2);
      // The tile is a decoration: a screen reader does not read the letter or the badge.
      await expect(page.locator('.tile').locator('visible=true')).toHaveAttribute(
        'aria-hidden',
        'true',
      );
      // The badge adds no box: each heading and each control is where it is on a normal day.
      expect(await places(page), path).toEqual(quiet[path]);
    }
  });
}

test('on a change of route between 2 pages with the badge, the root element keeps the attribute', async ({
  page,
}) => {
  await page.setViewportSize(PHONE);
  await watchRoot(page);
  await open(page, '/settings');
  await expectOnlyBadge(page);
  expect(await rootValues(page)).toEqual([SKIN]);

  // Settings, the Dictionary, a culture note, then a Home page: the attribute never goes.
  await place(page, 'Dictionary').click();
  await expect(h1(page)).toHaveText('Dictionary');
  await expectOnlyBadge(page);
  await page.goto(LIST);
  await expect(page.getByRole('main').locator('ul.results a.result')).toHaveCount(4);
  await expectOnlyBadge(page);
  await page
    .getByRole('main')
    .getByRole('link', { name: /Harvest Days/ })
    .click();
  await expect(h1(page)).toHaveText('Harvest Days');
  await expectOnlyBadge(page);
  await place(page, 'Learn').click();
  await expect(h1(page)).toHaveText('Learn');
  await expect(notice(page)).toHaveCount(1);
  await place(page, 'Script').click();
  await expect(h1(page)).toHaveText('Script');
  await expect(notice(page)).toHaveCount(1);
  await pause(page);
  expect(await rootValues(page)).toEqual([SKIN]);
});

test.describe('with a drawing file that does not load', () => {
  // `page.route` sees no request that a service worker answers.
  test.use({ serviceWorkers: 'block' });

  test('a page has no badge and does not change, and a Home page has no festival part', async ({
    page,
  }) => {
    await page.setViewportSize(PHONE);
    let asked = 0;
    await page.route(`**/assets/${SKIN}-*.js`, (route) => {
      asked += 1;
      return route.abort();
    });
    await open(page);
    expect(asked).toBeGreaterThan(0);
    await expectNoBadge(page);
    await expect(notice(page)).toHaveCount(0);
    await expect(lastLine(page)).toHaveCount(0);
    await expect(cardLetter(page)).toBeVisible();

    await page.goto('/settings');
    await expect(h1(page)).toHaveText('Settings');
    await page.waitForLoadState('networkidle');
    const before = await places(page);
    await pause(page);
    await expectNoBadge(page);
    expect(await places(page)).toEqual(before);

    // The next page view tries again.
    await page.unroute(`**/assets/${SKIN}-*.js`);
    await place(page, 'Dictionary').click();
    await expect(h1(page)).toHaveText('Dictionary');
    await expectOnlyBadge(page);
  });
});

test.describe('another day', () => {
  test('a page with only the badge that comes back into view on a day with no festival shows no badge', async ({
    page,
  }) => {
    await page.setViewportSize(PHONE);
    await open(page, '/settings');
    await expectOnlyBadge(page);
    await page.clock.setFixedTime(QUIET_DAY);
    // A page that stays in view does not change.
    await pause(page);
    await expectOnlyBadge(page);
    await comeBack(page);
    await expectNoBadge(page);
    await expect(page).toHaveURL('/settings');

    // The badge comes on a festival day, also from the back-forward cache.
    await page.clock.setFixedTime(HARVEST_DAY);
    await comeBack(page, 'pageshow');
    await expectOnlyBadge(page);
  });
});

test.describe('the setting', () => {
  test('with the setting off, no page has a festival part, and the culture notes stay', async ({
    page,
  }) => {
    await page.setViewportSize(PHONE);
    await writeSettings(page, { festivalDecorations: false });
    await open(page);
    await expectNoBadge(page);
    await expect(notice(page)).toHaveCount(0);
    await expect(lastLine(page)).toHaveCount(0);
    await expect(cardDrawing(page)).toBeHidden();
    await expect(cardLetter(page)).toBeVisible();

    for (const [path, title] of BADGE_PAGES) {
      await page.goto(path);
      await expect(h1(page)).toHaveText(title);
      await page.waitForLoadState('networkidle');
      await expectNoBadge(page);
    }
    await page.goto(LIST);
    await expect(page.getByRole('main').locator('ul.results a.result')).toHaveCount(4);
    await expectNoBadge(page);
  });

  for (const [layout, size] of LAYOUTS) {
    test(`on Settings, the badge goes and comes with the switch, with no change of route, on a ${layout}`, async ({
      page,
    }) => {
      await page.setViewportSize(size);
      await open(page, '/settings');
      await expectOnlyBadge(page);
      await expect(decorations(page)).toBeChecked();
      await expect(decorations(page)).toHaveAccessibleDescription(/Saved on this device\.$/);
      await page.evaluate(() => ((window as unknown as { otSame: boolean }).otSame = true));

      // With the keyboard only.
      await decorations(page).focus();
      await page.keyboard.press('Space');
      await expect(decorations(page)).not.toBeChecked();
      await expectNoBadge(page);
      await expect(page).toHaveURL('/settings');
      await expect(decorations(page)).toBeFocused();
      await expect.poll(() => storedSetting(page, 'festivalDecorations')).toBe(false);

      await page.keyboard.press('Space');
      await expect(decorations(page)).toBeChecked();
      await expectOnlyBadge(page);
      await expect(decorations(page)).toBeFocused();
      await expect.poll(() => storedSetting(page, 'festivalDecorations')).toBe(true);
      expect(await page.evaluate(() => (window as unknown as { otSame?: boolean }).otSame)).toBe(
        true,
      );

      // Off again: a Home page then has no festival part.
      await decorations(page).uncheck();
      await expectNoBadge(page);
      await place(page, 'Learn').click();
      await expect(h1(page)).toHaveText('Learn');
      await expect(page.locator('.home-path')).toBeVisible();
      await expectNoBadge(page);
      await expect(notice(page)).toHaveCount(0);
      await expect(lastLine(page)).toHaveCount(0);
    });
  }

  test('the group "Festivals" has no switch for a pack that decorates no festival', async ({
    page,
  }) => {
    await page.setViewportSize(PHONE);
    const records = skinnedRows((row) => {
      if (row.type === 'festival') row.decoration = false;
    });
    await open(page, '/settings', { records });
    await expect(page.getByRole('heading', { level: 2, name: 'Festivals' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Open culture notes' })).toBeVisible();
    await expect(decorations(page)).toHaveCount(0);
    await expectNoBadge(page);
  });
});

test('a festival day and a culture note work with no network', async ({ page, context }) => {
  await page.setViewportSize(PHONE);
  await open(page);
  await waitForServiceWorker(page);
  await context.setOffline(true);

  // The rule, the festival chunk and the drawing file are in the precache.
  await page.reload();
  await settleHome(page);
  await expect(root(page)).toHaveAttribute('data-festival', SKIN);
  await expect(notice(page)).toHaveAccessibleName('Harvest Days');
  await expect(lastLine(page)).toBeVisible();
  await expectDrawn(cardDrawing(page), 'the card drawing');
  await expectDrawn(badge(page), 'the badge');
  await expectDrawn(noticeDrawing(page), 'the drawing of the notice');

  await notice(page).getByRole('link', { name: 'Read about Harvest Days' }).click();
  await expect(page).toHaveURL(note(HARVEST));
  await expect(h1(page)).toHaveText('Harvest Days');
  // The drawing of the note is the tile drawing of the skin.
  const drawing = page.getByRole('main').locator('.drawing');
  await expect(drawing).toHaveAttribute('data-festival', SKIN);
  await expect(drawing.locator('svg')).toHaveAttribute('viewBox', '0 0 72 72');
  expect(await drawing.locator('svg > *').count()).toBeGreaterThan(0);
  await expectOnlyBadge(page);

  await page.goto('/settings');
  await expect(h1(page)).toHaveText('Settings');
  await expectOnlyBadge(page);
});

for (const colorScheme of ['light', 'dark'] as const) {
  test(`with forced colors, no festival drawing shows, and the notice has an edge, in the ${colorScheme} theme`, async ({
    page,
  }) => {
    await page.setViewportSize(PHONE);
    await page.emulateMedia({ colorScheme, forcedColors: 'active' });
    await open(page);
    // The app knows the festival, and it hides each drawing.
    await expect(root(page)).toHaveAttribute('data-festival', SKIN);
    await expect(notice(page)).toBeVisible();
    await expect(lastLine(page)).toBeVisible();
    await expect(noticeDrawing(page)).toBeHidden();
    await expect(badge(page)).toHaveCount(0);
    await expect(cardDrawing(page)).toBeHidden();
    await expect(cardLetter(page)).toBeHidden();

    const system = await systemColors(page);
    await expect(notice(page)).toHaveCSS('border-top-style', 'solid');
    expect(
      parseFloat(await notice(page).evaluate((box) => getComputedStyle(box).borderTopWidth)),
    ).toBeGreaterThanOrEqual(1);
    const colors = await page.evaluate(() => {
      const color = (selector: string, property: 'color' | 'backgroundColor' | 'borderTopColor') =>
        getComputedStyle(document.querySelector(`.fnotice ${selector}`.trim())!)[property];
      return {
        edge: getComputedStyle(document.querySelector('.fnotice')!).borderTopColor,
        fill: getComputedStyle(document.querySelector('.fnotice')!).backgroundColor,
        name: color('h2', 'color'),
        why: color('.why', 'color'),
        read: color('a.button', 'color'),
        close: color('button', 'color'),
      };
    });
    const known = new Set(Object.values(system));
    for (const [part, value] of Object.entries(colors))
      expect(known.has(value), `${part}: ${value} is a system color`).toBe(true);
    expect(colors.name).toBe(system.CanvasText);
    expect(colors.why).toBe(system.CanvasText);
    expect(colors.fill).toBe(system.Canvas);

    // The drawing of a culture note is hidden too.
    await page.goto(note(HARVEST));
    await expect(h1(page)).toHaveText('Harvest Days');
    await expect(page.getByRole('main').locator('.drawing')).toBeHidden();
    await expect(badge(page)).toHaveCount(0);
  });
}

test.describe('the culture notes on a day with 2 festivals', () => {
  test('the list has the festival of the day first, and the note of the other festival names it', async ({
    page,
  }) => {
    await page.setViewportSize(PHONE);
    await open(page, LIST, { records: twoFestivals() });
    const rows = page.getByRole('main').locator('ul.results a.result');
    await expect(rows).toHaveCount(4);
    // "Boat Day" has the shorter date row, so it is the festival of the day. Both are on.
    await expect(rows.nth(0)).toContainText('Boat Day');
    await expect(rows.nth(0)).toContainText('Today');
    await expect(rows.nth(1)).toContainText('Harvest Days');
    await expect(rows.nth(1)).toContainText('Today');
    await expect(root(page)).toHaveAttribute('data-festival', RIVER_SKIN);

    // The note of the other festival: the fixed text names the festival of the day.
    await rows.nth(1).click();
    await expect(h1(page)).toHaveText('Harvest Days');
    const why = section(page, 'Why the app looks different');
    await expect(why.locator('p').first()).toHaveText(
      'The app shows the festival look of Boat Day now.',
    );
    await expect(page.getByRole('main').getByText(LOOK)).toHaveCount(0);
    await expect(why.getByRole('link')).toHaveText([
      'About Boat Day',
      'Turn festival decorations off in Settings',
    ]);
    // The drawing of the note is the drawing of its own festival, with its own colors.
    const drawing = page.getByRole('main').locator('.drawing');
    await expect(drawing).toHaveAttribute('data-festival', SKIN);
    expect(await token(drawing, '--f-color-1')).toBe('#2e7d32');
    expect(await token(root(page), '--f-color-1')).toBe('#1565c0');
    expect(await violations(page)).toEqual([]);

    // The link opens the note of the festival of the day, by keyboard. "Back" returns to the link.
    const other = why.getByRole('link', { name: 'About Boat Day' });
    await other.focus();
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(note(BOATS));
    await expect(h1(page)).toHaveText('Boat Day');
    await expect(h1(page)).toBeFocused();
    await expect(section(page, 'Why the app looks different').locator('p').first()).toHaveText(
      BOATS_LOOK,
    );
    await expect(section(page, 'Why the app looks different').getByRole('link')).toHaveText([
      'Turn festival decorations off in Settings',
    ]);
    await expect(drawing).toHaveAttribute('data-festival', RIVER_SKIN);
    const back = page.getByRole('main').getByRole('button', { name: 'Back', exact: true });
    await back.focus();
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(note(HARVEST));
    await expect(other).toBeFocused();
  });

  test('with the setting off, the note has only the text "off"', async ({ page }) => {
    await page.setViewportSize(PHONE);
    await writeSettings(page, { festivalDecorations: false });
    await open(page, note(HARVEST), { records: twoFestivals() });
    const why = section(page, 'Why the app looks different');
    await expect(why.locator('p').first()).toHaveText(/^Festival decorations are off/);
    await expect(why.getByRole('link')).toHaveText(['Turn festival decorations on in Settings']);
    await expectNoBadge(page);
  });

  test('on a day when only its own festival is on, the note has the text of the record', async ({
    page,
  }) => {
    await page.setViewportSize(PHONE);
    await open(page, note(HARVEST), {
      day: new Date('2027-01-16T12:00:00Z'),
      records: twoFestivals(),
    });
    const why = section(page, 'Why the app looks different');
    await expect(why.locator('p').first()).toHaveText(LOOK);
    await expect(why.getByRole('link')).toHaveText(['Turn festival decorations off in Settings']);
  });
});

test.describe('a page with no festival part, on a festival day', () => {
  // The review portal needs the answers of a pretend API, and `page.route` sees no request that a
  // service worker answers.
  test.use({ serviceWorkers: 'block' });

  test('a task page has no festival token and no drawing when it paints', async ({ page }) => {
    await page.setViewportSize(PHONE);
    await watchFirst(page, { lesson: { selector: 'main.lesson, .lesson' } });
    await open(page);
    await expect(root(page)).toHaveAttribute('data-festival', SKIN);

    // A change of route from a Home page: the attribute goes before the lesson paints.
    await page.getByRole('link', { name: /^Open lesson/ }).click();
    await expect(page).toHaveURL('/lesson/te-lesson-1');
    expect(await first(page, 'lesson')).toMatchObject({ festival: null });
    await expectNoBadge(page);
    expect(await page.locator('svg use[href^="#f-motif-"]').locator('visible=true').count()).toBe(
      0,
    );
    for (const name of ['--f-color-1', '--f-color-2', '--f-color-3'])
      expect(await token(page.locator('main').first(), name)).toBe('');

    // A load of the address of a lesson.
    await page.reload();
    await expect(h1(page)).toBeVisible();
    await page.waitForLoadState('networkidle');
    await pause(page);
    await expectNoBadge(page);

    // "Back" to the Home page: the festival parts are there again.
    await page.goBack();
    await expect(h1(page)).toHaveText('Learn');
    await expect(root(page)).toHaveAttribute('data-festival', SKIN);
    await expect(notice(page)).toHaveCount(1);
  });

  test('the review portal has no festival token, and its logo tile has no badge', async ({
    page,
  }) => {
    await page.setViewportSize(DESKTOP);
    await answer(page, 'session', 200, { ...SESSION, roles: ['student', 'reviewer'] });
    await page.route('**/api/v1/review/queue', (route) => route.fulfill({ json: setQueue() }));
    await watchFirst(page, { portal: { selector: 'h1', text: 'Review queue' } });
    await open(page, '/settings');
    await expectOnlyBadge(page);

    await page.getByRole('link', { name: 'Review queue' }).click();
    await expect(page).toHaveURL('/review');
    await expect(h1(page)).toHaveText('Review queue');
    expect(await first(page, 'portal')).toMatchObject({ festival: null });
    await expectNoBadge(page);
    await expect(page.locator('.tile').locator('visible=true')).toHaveCount(1);
    expect(await token(page.locator('main').first(), '--f-color-1')).toBe('');

    await page.reload();
    await expect(h1(page)).toHaveText('Review queue');
    await page.waitForLoadState('networkidle');
    await pause(page);
    await expectNoBadge(page);
  });

  test('the sign-in page has no badge after a change of route from a page with the badge', async ({
    page,
  }) => {
    await page.setViewportSize(PHONE);
    await watchFirst(page, { form: { selector: 'h1', text: 'Sign in' } });
    await open(page, '/settings');
    await expectOnlyBadge(page);

    await page.getByRole('button', { name: 'Sign out', exact: true }).click();
    await expect(h1(page)).toHaveText('Sign in');
    // The root element has no attribute when the form paints, and the logo tile has no badge.
    expect(await first(page, 'form')).toMatchObject({ festival: null });
    await expectNoBadge(page);
    await expect(page.locator('.tile').locator('visible=true')).toHaveCount(1);
    await pause(page);
    await expectNoBadge(page);
  });

  test('a form has no badge after the privacy note, for a person with no session', async ({
    page,
  }) => {
    await page.setViewportSize(PHONE);
    await watchFirst(page, {
      signUp: { selector: 'h1', text: 'Create your account' },
      signIn: { selector: 'h1', text: 'Sign in' },
    });
    await open(page, '/settings');
    await expectOnlyBadge(page);
    await page.getByRole('button', { name: 'Sign out', exact: true }).click();
    await expect(h1(page)).toHaveText('Sign in');
    await page.getByRole('link', { name: 'Create an account' }).click();
    await expect(h1(page)).toHaveText('Create your account');
    await expectNoBadge(page);

    // The pack stays on the device after the sign-out, so the privacy note has the badge.
    await page.getByRole('link', { name: /privacy note/ }).click();
    await expect(page).toHaveURL('/privacy');
    await expectOnlyBadge(page);

    // Back to the form. No value of the session changes: only the route does.
    await watchAgain(page, 'signUp');
    await page.getByRole('link', { name: 'Back to create account' }).first().click();
    await expect(h1(page)).toHaveText('Create your account');
    expect(await first(page, 'signUp')).toMatchObject({ festival: null });
    await expectNoBadge(page);
    await expect(page.locator('.tile').locator('visible=true')).toHaveCount(1);

    // A load of the privacy note, then its way to the sign-in page.
    await forgetUser(page);
    await page.goto('/privacy');
    await expectOnlyBadge(page);
    await page.getByRole('link', { name: 'Back to sign in' }).first().click();
    await expect(h1(page)).toHaveText('Sign in');
    expect(await first(page, 'signIn')).toMatchObject({ festival: null });
    await expectNoBadge(page);
    await pause(page);
    await expectNoBadge(page);
  });

  test('a form gets no badge from a drawing file that comes after the privacy note', async ({
    page,
  }) => {
    await page.setViewportSize(PHONE);
    await open(page, '/settings');
    await expectOnlyBadge(page);
    await page.getByRole('button', { name: 'Sign out', exact: true }).click();
    await expect(h1(page)).toHaveText('Sign in');

    // A load of the sign-up page with no session: the festival code is not loaded. The privacy
    // note loads it. The drawing file does not come.
    const file = await holdDrawingFile(page);
    await forgetUser(page);
    await page.goto('/sign-up');
    await expect(h1(page)).toHaveText('Create your account');
    await page.getByRole('link', { name: /privacy note/ }).click();
    await expect(page).toHaveURL('/privacy');
    await expect.poll(file.asked).toBe(1);
    await expectNoBadge(page);

    // The person goes back to the form before the file comes. No value of the session changes.
    // The file then changes nothing.
    await page.getByRole('link', { name: 'Back to create account' }).first().click();
    await expect(h1(page)).toHaveText('Create your account');
    await file.release();
    await pause(page);
    await expectNoBadge(page);
    // The page has no symbol of a drawing.
    await expect(page.locator('symbol[id^="f-motif-"]')).toHaveCount(0);
  });
});

test('a dictionary entry keeps the badge when the window gets the desktop layout', async ({
  page,
}) => {
  await page.setViewportSize(PHONE);
  await watchRoot(page);
  await open(page, ENTRY);
  await expect(h1(page)).toHaveText('ముగ్గు');
  await expectOnlyBadge(page);
  const phone = (await badge(page).boundingBox())!;

  // The shell changes its layout when the media query reports the new width, after the call
  // returns. The logo tile then is a new element. So the test waits for the new layout before it
  // reads the badge: a read of the tile that left the page gives no box.
  const rail = page.locator('nav.rail');
  await page.setViewportSize(DESKTOP);
  await expect(rail).toBeVisible();
  await expectOnlyBadge(page);
  const desktop = (await badge(page).boundingBox())!;
  expect(desktop.width).toBeCloseTo(phone.width, 0);
  // The rule for the day does not read the width: the attribute did not change.
  expect(await rootValues(page)).toEqual([SKIN]);
  await page.setViewportSize(PHONE);
  await expect(rail).toHaveCount(0);
  await expectOnlyBadge(page);
  expect(await rootValues(page)).toEqual([SKIN]);
});
