// A festival day on the Home pages, Learn and Script (docs/specs/festivals.md sections 6, 7, 9, 11
// and 14): the 3 drawings, the notice, the last line, "Close" and the day. The pages with only the
// badge, the setting and the pages with no festival part are in festival-pages.spec.ts. The
// festivals are test data (lib/festival-data.ts). Their skins are test skins: only the test build
// has them.
import { readdirSync, readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { answer, SESSION } from './lib/account';
import {
  DESKTOP,
  h1,
  openHome,
  PHONE,
  place,
  serveCourse,
  settleHome,
  type Row,
} from './lib/course';
import {
  BOATS,
  BOATS_NOTICE,
  festivalFiles,
  HARVEST,
  HARVEST_DAY,
  NOTICE,
  QUIET_DAY,
  RIVER_SKIN,
  SKIN,
  skinnedRows,
  SPRING,
  SPRING_DAY,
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
  sideways,
  token,
  violations,
  watchFirst,
} from './lib/festival-page';
import { storedEvents, storedSetting, writeSettings } from './lib/lesson';
import { expectWholeWords, LARGE_TEXT } from './lib/script-words';
import { waitForServiceWorker } from './lib/service-worker';
import { doneOnOtherDevice, serveSync } from './lib/sync';

const NOTE = `/dictionary/culture/${HARVEST}`;
/** The key of the closed notice of `HARVEST` in 2027: the ID and the start of its row. */
const CLOSED_KEY = `${HARVEST}:2027-01-14`;
/** The colors of the test skin `harvest` (src/tokens/festival-te.e2e.css). */
const COLOR_1 = { light: '#2e7d32', dark: '#81c784' };

const FIRST = { card: { selector: '.ncard' }, path: { selector: '.home-path' } };

const read = (page: Page) => notice(page).getByRole('link', { name: 'Read about Harvest Days' });
const close = (page: Page) =>
  notice(page).getByRole('button', { name: 'Close the Harvest Days notice' });
const about = (page: Page) => lastLine(page).getByRole('link', { name: 'About Harvest Days' });
const settingsLink = (page: Page) =>
  lastLine(page).getByRole('link', { name: 'Festival settings' });
const cardTitle = (page: Page) => page.locator('.ncard-title');
const cardTop = async (page: Page) => (await page.locator('.ncard').boundingBox())!.y;

/**
 * A sync brings progress of another device: lesson 1 is done. The Home page that is in view reads
 * its data again, with no load step, and its card shows lesson 2. `stored` is the list of
 * `serveSync`.
 */
async function syncProgress(page: Page, stored: Awaited<ReturnType<typeof serveSync>>) {
  const card = (title: string) => page.getByRole('heading', { level: 2, name: title });
  await expect(card('Mother')).toBeVisible();
  stored.push(doneOnOtherDevice(stored.length + 1));
  await page.context().setOffline(true);
  await page.context().setOffline(false);
  await expect(card('First letters')).toBeVisible();
}

/** Each festival part of a Home page shows. `closed`: the learner closed the notice. */
async function expectFestival(page: Page, { closed = false, skin = SKIN } = {}) {
  await expect(root(page)).toHaveAttribute('data-festival', skin);
  await expect(notice(page)).toHaveCount(closed ? 0 : 1);
  await expect(lastLine(page)).toBeVisible();
  await expect(cardDrawing(page)).toBeVisible();
  await expect(cardLetter(page)).toBeHidden();
  await expect(badge(page)).toHaveCount(1);
  await expectDrawn(cardDrawing(page), 'the card drawing');
  await expectDrawn(badge(page), 'the badge');
  if (!closed) await expectDrawn(noticeDrawing(page), 'the drawing of the notice');
}

/** The page has no festival part. */
async function expectNoFestival(page: Page) {
  await expect(root(page)).not.toHaveAttribute('data-festival');
  await expect(notice(page)).toHaveCount(0);
  await expect(lastLine(page)).toHaveCount(0);
  await expect(cardDrawing(page)).toBeHidden();
  await expect(cardLetter(page)).toBeVisible();
  await expect(badge(page)).toHaveCount(0);
  expect(await token(root(page), '--f-color-1')).toBe('');
}

for (const colorScheme of ['light', 'dark'] as const) {
  for (const [layout, size] of [
    ['phone', PHONE],
    ['desktop', DESKTOP],
  ] as const) {
    test(`a Home page has each festival part in its first paint, in the ${colorScheme} theme on a ${layout}`, async ({
      page,
    }) => {
      await page.setViewportSize(size);
      await page.emulateMedia({ colorScheme });
      await watchFirst(page, FIRST);
      await open(page);
      // A page view with the pack on the device.
      await page.reload();
      await settleHome(page);

      // The first frame with the next-lesson card has the notice, the 3 drawings and the
      // attribute that shows the badge.
      const card = await first(page, 'card');
      expect(card).toMatchObject({ festival: SKIN, notices: 1, symbols: 3 });
      // The last line comes with the path, below the parts that are in view.
      expect(await first(page, 'path')).toMatchObject({ festival: SKIN, notices: 1, lines: 1 });
      await expectFestival(page);
      expect(await token(root(page), '--f-color-1')).toBe(COLOR_1[colorScheme]);

      // The notice: the name, the name in the script, the sentence and the 2 controls.
      await expect(notice(page)).toHaveRole('region');
      await expect(notice(page)).toHaveAccessibleName('Harvest Days');
      await expect(notice(page).locator('.kicker')).toHaveText('Festival today');
      await expect(notice(page).getByRole('heading', { level: 2 })).toHaveText('Harvest Days');
      await expect(notice(page).locator('.fscript')).toHaveText(/పంట పండుగ\s+panta panduga/);
      await expect(notice(page).locator('.why')).toHaveText(NOTICE);
      await expect(read(page)).toHaveAttribute('href', NOTE);
      await expect(close(page)).toHaveText('Close');
      await expect(noticeDrawing(page)).toHaveAttribute('aria-hidden', 'true');
      // The notice is above the next-lesson card.
      const noticeBox = (await notice(page).boundingBox())!;
      const cardBox = (await page.locator('.ncard').boundingBox())!;
      expect(noticeBox.y + noticeBox.height).toBeLessThanOrEqual(cardBox.y);

      // The last line: the reason, and the 2 links.
      await expect(lastLine(page)).toContainText('Festival look today: Harvest Days.');
      await expect(about(page)).toHaveAttribute('href', NOTE);
      await expect(settingsLink(page)).toHaveAttribute('href', '/settings#festivals');
      const report = (await page.getByRole('button', { name: 'Report a problem' }).boundingBox())!;
      const line = (await lastLine(page).boundingBox())!;
      expect(line.y + line.height).toBeLessThanOrEqual(report.y + 0.5);

      // No part moved after the first paint.
      await pause(page);
      expect(Math.abs(cardBox.y - card.top), 'the card moved').toBeLessThan(0.5);
      expect(Math.abs(noticeBox.y - card.noticeTop!), 'the notice moved').toBeLessThan(0.5);

      expect(await violations(page)).toEqual([]);
    });
  }
}

test('the Script page has the same festival parts, with the second color on its card', async ({
  page,
}) => {
  await page.setViewportSize(PHONE);
  await watchFirst(page, FIRST);
  await open(page);
  await page.goto('/script');
  await expect(h1(page)).toHaveText('Script');
  expect(await first(page, 'card')).toMatchObject({ festival: SKIN, notices: 1, symbols: 3 });
  await expectFestival(page);
  await expect(page.locator('.ncard')).toHaveClass(/second/);
  await expect(lastLine(page)).toContainText('Festival look today: Harvest Days.');
});

test('a cold start on a festival day has each festival part in the first page view', async ({
  page,
  context,
}) => {
  await page.setViewportSize(PHONE);
  await open(page);
  await waitForServiceWorker(page);
  await page.close();

  // A new page: the pack is on the device, and the service worker has the files.
  const fresh = await context.newPage();
  await fresh.setViewportSize(PHONE);
  await watchFirst(fresh, FIRST);
  await serveCourse(fresh, skinnedRows(), festivalFiles());
  await fresh.goto('/');
  await settleHome(fresh);
  expect(await first(fresh, 'card')).toMatchObject({ festival: SKIN, notices: 1, symbols: 3 });
  expect(await first(fresh, 'path')).toMatchObject({ lines: 1 });
  await expectFestival(fresh);
});

test.describe('with a drawing file that is late', () => {
  // `page.route` sees no request that a service worker answers.
  test.use({ serviceWorkers: 'block' });

  test('a Home page has no festival part and does not change. The next page view shows the festival', async ({
    page,
  }) => {
    await page.setViewportSize(PHONE);
    const file = await holdDrawingFile(page);
    await watchFirst(page, FIRST);
    // The network is not idle while the file is held, so this does not use `open`.
    await page.clock.setFixedTime(HARVEST_DAY);
    await openHome(page, '/', skinnedRows(), festivalFiles());

    // The page did not wait for the file longer than the limit: it shows with no festival part.
    expect(file.asked()).toBe(1);
    expect(await first(page, 'card')).toMatchObject({ festival: null, notices: 0 });
    await expectNoFestival(page);
    const before = await places(page);

    // The file comes. This page view does not change.
    await file.release();
    await pause(page);
    await expectNoFestival(page);
    expect(await places(page)).toEqual(before);

    // The next page view has the file, so it shows the festival.
    await place(page, 'Script').click();
    await expect(h1(page)).toHaveText('Script');
    await expectFestival(page);
    await place(page, 'Learn').click();
    await expect(h1(page)).toHaveText('Learn');
    await expectFestival(page);
  });

  test('after a late file, a sync adds no festival part to the page that is in view', async ({
    page,
  }) => {
    await page.setViewportSize(PHONE);
    await answer(page, 'session', 200, SESSION);
    const stored = await serveSync(page);
    const file = await holdDrawingFile(page);
    await page.clock.setFixedTime(HARVEST_DAY);
    await openHome(page, '/', skinnedRows(), festivalFiles());
    await expectNoFestival(page);
    await file.release();

    // The page reads its data again. It has the file now, but this page view keeps its decision.
    await syncProgress(page, stored);
    await pause(page);
    await expectNoFestival(page);

    // The next page view shows the festival.
    await place(page, 'Script').click();
    await expect(h1(page)).toHaveText('Script');
    await expectFestival(page);
  });

  test('after a late file, a chosen lesson adds no festival part to the page that is in view', async ({
    page,
  }) => {
    await page.setViewportSize(DESKTOP);
    const file = await holdDrawingFile(page);
    await page.clock.setFixedTime(HARVEST_DAY);
    await openHome(page, '/', skinnedRows(), festivalFiles());
    await expectNoFestival(page);
    await file.release();
    const top = await cardTop(page);

    // On desktop, the lesson shows beside the path: the route changes, and the page stays in view.
    await page.locator('.home-path a').nth(1).click();
    await expect(page).toHaveURL(/\/lessons\/./);
    await pause(page);
    await expectNoFestival(page);
    expect(await cardTop(page)).toBe(top);
  });

  test('after a late file and the first-run tour, the new Home page shows the festival', async ({
    page,
  }) => {
    await page.setViewportSize(PHONE);
    await watchFirst(page, FIRST);
    // A day with no festival: the pack comes to the device, and the page asks for no drawing file.
    await open(page, '/', { day: QUIET_DAY });
    // A first pull that ran to its end, as in onboarding.spec.ts: the next load of the Home page
    // shows the first-run tour.
    await page.evaluate(async () => {
      const db = await window.otEventLog!.database();
      await db.kv.put({ key: 'lastSuccessAt', value: new Date().toISOString() });
    });
    const file = await holdDrawingFile(page);
    await page.clock.setFixedTime(HARVEST_DAY);
    await page.reload();

    // The load step of the Home page did not get the file in time. The tour then took the place
    // of that page, at the same address.
    await expect(h1(page)).toHaveText('Before you start');
    expect(file.asked()).toBe(1);
    await expect(root(page)).not.toHaveAttribute('data-festival');

    // The file comes while the tour is in view. The tour does not change.
    await file.release();
    await pause(page);
    await expect(root(page)).not.toHaveAttribute('data-festival');

    // "Skip to lessons" puts a new Home page at that address. Its load step decides again, and
    // the first paint of its content has each festival part.
    await page.getByRole('button', { name: 'Skip to lessons' }).click();
    await expect(h1(page)).toHaveText('Learn');
    expect(await first(page, 'card')).toMatchObject({ festival: SKIN, notices: 1, symbols: 3 });
    await expectFestival(page);
  });
});

test.describe('a page that stays in view', () => {
  // `page.route` sees no request that a service worker answers.
  test.use({ serviceWorkers: 'block' });

  test('a sync after midnight adds no festival part, and the return to view does', async ({
    page,
  }) => {
    await page.setViewportSize(PHONE);
    await answer(page, 'session', 200, SESSION);
    const stored = await serveSync(page);
    // The day before the festival starts.
    await open(page, '/', { day: new Date('2027-01-13T12:00:00Z') });
    await expectNoFestival(page);

    // Midnight passes. A sync then makes the page read its data again: it gets no festival part.
    await page.clock.setFixedTime(HARVEST_DAY);
    await syncProgress(page, stored);
    await pause(page);
    await expectNoFestival(page);

    // The app comes back into view on the new day: the festival parts come.
    await comeBack(page);
    await expectFestival(page);
  });
});

test.describe('another day', () => {
  test('a Home page that comes back into view on a later day shows no part of the old day', async ({
    page,
  }) => {
    await page.setViewportSize(PHONE);
    await open(page);
    await expectFestival(page);
    await page.evaluate(() => ((window as unknown as { otSame: boolean }).otSame = true));
    const start = page.getByRole('link', { name: /^Open lesson/ });
    await start.focus();

    // A page that stays in view does not change at midnight: the app uses no timer.
    await page.clock.setFixedTime(QUIET_DAY);
    await pause(page);
    await expectFestival(page);

    await comeBack(page);
    await expectNoFestival(page);
    // The page did not load again: the focus stays where it was.
    expect(await page.evaluate(() => (window as unknown as { otSame?: boolean }).otSame)).toBe(
      true,
    );
    await expect(start).toBeFocused();
  });

  test('the focus leaves a notice that goes away, and a dialog holds the change', async ({
    page,
  }) => {
    await page.setViewportSize(PHONE);
    await open(page);
    await expectFestival(page);

    // While a dialog is open, the page below it does not change.
    await page.getByRole('button', { name: 'Report a problem' }).click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await page.clock.setFixedTime(QUIET_DAY);
    await comeBack(page);
    await pause(page);
    await expect(notice(page)).toHaveCount(1);
    await expect(root(page)).toHaveAttribute('data-festival', SKIN);
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expectNoFestival(page);

    // The focus was in the notice: it goes to the title of the next-lesson card.
    await page.clock.setFixedTime(HARVEST_DAY);
    await comeBack(page);
    await expectFestival(page);
    await read(page).focus();
    await page.clock.setFixedTime(QUIET_DAY);
    await comeBack(page, 'pageshow');
    await expectNoFestival(page);
    await expect(cardTitle(page)).toBeFocused();

    // The focus was in the last line: it goes to the same title, not to `body`.
    await page.clock.setFixedTime(HARVEST_DAY);
    await comeBack(page);
    await expectFestival(page);
    await settingsLink(page).focus();
    await page.clock.setFixedTime(QUIET_DAY);
    await comeBack(page);
    await expectNoFestival(page);
    await expect(cardTitle(page)).toBeFocused();
  });

  test('a day with another festival shows that festival, with the texts of an expected date', async ({
    page,
  }) => {
    await page.setViewportSize(PHONE);
    const records = skinnedRows((row) => {
      if (row.id === SPRING)
        Object.assign(row, {
          skin: RIVER_SKIN,
          list_order: 2,
          decoration: true,
          notice_en: 'It is Spring Day about now, so the app looks different.',
          look_en: 'The app shows test drawings.',
        });
    });
    await open(page, '/', { records });
    await expectFestival(page);
    await page.clock.setFixedTime(SPRING_DAY);
    await comeBack(page);

    await expectFestival(page, { skin: RIVER_SKIN });
    await expect(notice(page)).toHaveAccessibleName('Spring Day');
    await expect(notice(page).locator('.kicker')).toHaveText('Festival about now');
    await expect(lastLine(page)).toContainText('Festival look about now: Spring Day.');
    await expect(lastLine(page).getByRole('link', { name: 'About Spring Day' })).toHaveAttribute(
      'href',
      `/dictionary/culture/${SPRING}`,
    );
    await expect(notice(page).getByRole('button')).toHaveAccessibleName(
      'Close the Spring Day notice',
    );
    expect(await token(root(page), '--f-color-1')).toBe('#1565c0');
  });
});

test.describe('a day with 2 festivals', () => {
  test('a Home page shows the festival with the shorter date row, and the other festival on its other days', async ({
    page,
  }) => {
    await page.setViewportSize(PHONE);
    // "Boat Day" has a row of 1 day in the 3 days of "Harvest Days".
    await open(page, '/', { records: twoFestivals() });
    await expectFestival(page, { skin: RIVER_SKIN });
    await expect(notice(page)).toHaveAccessibleName('Boat Day');
    await expect(notice(page).locator('.why')).toHaveText(BOATS_NOTICE);
    await expect(lastLine(page)).toContainText('Festival look today: Boat Day.');
    await expect(lastLine(page).getByRole('link', { name: 'About Boat Day' })).toHaveAttribute(
      'href',
      `/dictionary/culture/${BOATS}`,
    );
    await expect(notice(page)).toHaveCount(1);

    // The day after: "Harvest Days" is the festival of the day.
    await page.clock.setFixedTime(new Date('2027-01-16T12:00:00Z'));
    await comeBack(page);
    await expectFestival(page);
    await expect(notice(page)).toHaveAccessibleName('Harvest Days');
  });
});

test.describe('"Close"', () => {
  test('hides the notice on each Home page, also after a reload, and the focus goes to the card title', async ({
    page,
  }) => {
    await page.setViewportSize(PHONE);
    await open(page);
    await expectFestival(page);
    const before = (await storedEvents(page)).length;

    // With the keyboard only.
    await close(page).focus();
    await page.keyboard.press('Enter');
    await expect(notice(page)).toHaveCount(0);
    await expect(cardTitle(page)).toBeFocused();
    // The title is not a control: a second press of the key starts no lesson.
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL('/');
    // The drawings and the last line stay: the reason is still on the page.
    await expectFestival(page, { closed: true });
    await expect.poll(() => storedSetting(page, 'festivalClosed')).toEqual([CLOSED_KEY]);
    // "Close" is a setting of this device: it is no event.
    expect(await storedEvents(page)).toHaveLength(before);

    await page.reload();
    await settleHome(page);
    await expectFestival(page, { closed: true });
    await place(page, 'Script').click();
    await expect(h1(page)).toHaveText('Script');
    await expectFestival(page, { closed: true });
  });

  test('a key that is older than 7 days leaves the list, and the notice of a new date row shows', async ({
    page,
  }) => {
    await page.setViewportSize(PHONE);
    // The row of 2026 ended long before. The second key is of another festival, 1 day old.
    await writeSettings(page, {
      festivalClosed: [`${HARVEST}:2026-01-14`, `${BOATS}:2027-01-14`, `${SPRING}:2027-01-07`, 7],
    });
    await open(page);
    // The key of the year before does not close the notice of this year.
    await expectFestival(page);
    await expect.poll(() => storedSetting(page, 'festivalClosed')).toEqual([`${BOATS}:2027-01-14`]);

    // 7 days after the start of a row, its key is still in the list. On day 8 it leaves.
    await page.clock.setFixedTime(new Date('2027-01-21T12:00:00Z'));
    await page.reload();
    await settleHome(page);
    await expectNoFestival(page);
    expect(await storedSetting(page, 'festivalClosed')).toEqual([`${BOATS}:2027-01-14`]);
    await page.clock.setFixedTime(new Date('2027-01-22T12:00:00Z'));
    await page.reload();
    await settleHome(page);
    await expect.poll(() => storedSetting(page, 'festivalClosed')).toEqual([]);
  });

  for (const [layout, size] of [
    ['phone', PHONE],
    ['desktop', DESKTOP],
  ] as const) {
    test(`with the notice closed, no control above the last line moves on a festival day, on a ${layout}`, async ({
      page,
    }) => {
      await page.setViewportSize(size);
      await writeSettings(page, { festivalClosed: [CLOSED_KEY] });
      await open(page);
      await expectFestival(page, { closed: true });
      const festival = await places(page, '.festline');
      const lineTop = (await lastLine(page).boundingBox())!.y;

      // The normal day is the day before the festival starts.
      await page.clock.setFixedTime(new Date('2027-01-13T12:00:00Z'));
      await page.reload();
      await settleHome(page);
      await expectNoFestival(page);
      await expect(page.locator('.home-path')).toBeVisible();
      const quiet = await places(page);

      expect(Object.keys(festival).sort()).toEqual(Object.keys(quiet).sort());
      const moved = Object.keys(quiet).filter((name) => quiet[name] !== festival[name]);
      // Only a control below the last line can move: the line is new above it.
      const above = moved.filter((name) => Number(festival[name]!.split(' ')[1]) < lineTop);
      expect(above).toEqual([]);
      expect(moved.length).toBeLessThanOrEqual(1);
    });
  }
});

test.describe('keyboard only', () => {
  test('the tab order has the 2 controls of the notice and the 2 links of the last line, and no drawing', async ({
    page,
  }) => {
    await page.setViewportSize(PHONE);
    await open(page);
    await expectFestival(page);

    await h1(page).focus();
    const order: string[] = [];
    for (let presses = 0; presses < 80; presses++) {
      await page.keyboard.press('Tab');
      const item = await page.evaluate(() => {
        const active = document.activeElement as HTMLElement;
        return {
          tag: active.tagName.toLowerCase(),
          name: (active.getAttribute('aria-label') ?? active.innerText).replace(/\s+/g, ' ').trim(),
        };
      });
      expect(['svg', 'use', 'symbol']).not.toContain(item.tag);
      order.push(item.name);
      if (item.name === 'Festival settings') break;
    }
    const at = (name: string | RegExp) =>
      order.findIndex((item) => (typeof name === 'string' ? item === name : name.test(item)));
    const stops = [
      at('Read about Harvest Days'),
      at('Close the Harvest Days notice'),
      at(/^Open lesson/),
      at('About Harvest Days'),
      at('Festival settings'),
    ];
    expect(
      stops.every((stop) => stop >= 0),
      order.join(' | '),
    ).toBe(true);
    expect(stops).toEqual([...stops].sort((a, b) => a - b));
    // The 2 controls of the notice are next to each other, and so are the 2 links of the line.
    expect(stops[1]).toBe(stops[0]! + 1);
    expect(stops[4]).toBe(stops[3]! + 1);
    // No drawing takes the focus or a pointer press.
    for (const drawing of [noticeDrawing(page), cardDrawing(page), badge(page)]) {
      await expect(drawing).toHaveCSS('pointer-events', 'none');
      await expect(drawing).not.toHaveAttribute('tabindex');
    }
  });

  test('Enter opens the note from the notice and from the last line, and "Back" puts the focus on that link', async ({
    page,
  }) => {
    await page.setViewportSize(PHONE);
    await open(page);
    await expectFestival(page);

    // From the notice of Learn.
    await read(page).focus();
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(NOTE);
    await expect(h1(page)).toHaveText('Harvest Days');
    await expect(h1(page)).toBeFocused();
    // A culture note is a page with only the badge: the attribute stays.
    await expect(root(page)).toHaveAttribute('data-festival', SKIN);
    const back = page.getByRole('main').getByRole('button', { name: /^Back/ });
    await expect(back).toHaveText('Back to Learn');
    await back.focus();
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL('/');
    await expect(read(page)).toBeFocused();

    // From the last line of Script.
    await place(page, 'Script').click();
    await expect(h1(page)).toHaveText('Script');
    await about(page).focus();
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(NOTE);
    await expect(h1(page)).toBeFocused();
    await expect(back).toHaveText('Back to Script');
    await back.focus();
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL('/script');
    await expect(about(page)).toBeFocused();

    // "Festival settings" opens Settings at the group "Festivals": its title takes the focus and
    // is in view. The mark leaves the address. The browser "Back" puts the focus on the link.
    await settingsLink(page).focus();
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL('/settings');
    await expect(h1(page)).toHaveText('Settings');
    const group = page.getByRole('heading', { level: 2, name: 'Festivals' });
    await expect(group).toBeFocused();
    await expect(group).toBeInViewport({ ratio: 1 });
    const decorations = page.getByRole('checkbox', { name: 'Show festival decorations' });
    await expect(decorations).toBeChecked();
    // The switch is the next stop.
    await page.keyboard.press('Tab');
    await expect(decorations).toBeFocused();
    await page.goBack();
    await expect(page).toHaveURL('/script');
    await expect(settingsLink(page)).toBeFocused();

    // A load of the address of the note has no page before it: the way back is the list.
    await page.goto(NOTE);
    await expect(h1(page)).toHaveText('Harvest Days');
    await expect(back).toHaveText('Back to culture notes');
  });
});

test('in the notice, the name in the script and its romanization have their language tags', async ({
  page,
}) => {
  await page.setViewportSize(PHONE);
  await open(page);
  await expectFestival(page);
  const script = notice(page).locator('.fscript');
  await expect(script.locator('[lang="te"]')).toHaveText('పంట పండుగ');
  await expect(script.locator('[lang="te-Latn"]')).toHaveText('panta panduga');
  // Each other text of the notice and of the last line is English: it has the tag of the page.
  const tags = await page.evaluate(() =>
    [
      ...document.querySelectorAll(
        '.fnotice :is(.kicker, h2, .why, a, button), .festline, .festline a',
      ),
    ].map((element) => element.closest('[lang]')?.getAttribute('lang')),
  );
  expect(tags.length).toBeGreaterThanOrEqual(8);
  expect(new Set(tags)).toEqual(new Set(['en']));
  // No Telugu letter is outside the tagged name.
  const untagged = await notice(page).evaluate((section) => {
    const copy = section.cloneNode(true) as HTMLElement;
    for (const tagged of copy.querySelectorAll('[lang="te"]')) tagged.remove();
    return /[\u0C00-\u0C7F]/.test(copy.textContent ?? '');
  });
  expect(untagged).toBe(false);
});

test('the switch "Romanization" hides the romanization in the notice, and the reason stays', async ({
  page,
}) => {
  await page.setViewportSize(PHONE);
  await writeSettings(page, { showRomanization: false });
  await open(page);
  await expectFestival(page);
  await expect(notice(page).locator('.fscript')).toHaveText('పంట పండుగ');
  await expect(notice(page).locator('[lang="te-Latn"]')).toHaveCount(0);
  await expect(notice(page).getByRole('heading', { level: 2 })).toHaveText('Harvest Days');
  await expect(notice(page).locator('.why')).toHaveText(NOTICE);
});

// --- Large text ---------------------------------------------------------------------------------

interface Named {
  id: string;
  nameEn: string;
  script: string;
  romanization: string;
  notice: string;
}

const CONTENT = new URL('../../../content/te/', import.meta.url);
const record = (path: string) =>
  JSON.parse(readFileSync(new URL(path, CONTENT), 'utf8')) as Record<string, unknown>;

/**
 * The names of the festivals that the course decorates for, from the content records. The test
 * reads only their texts: the drawings are those of a test skin.
 */
const DECORATED: Named[] = readdirSync(new URL('festivals/', CONTENT))
  .map((file) => record(`festivals/${file}`))
  .filter((festival) => festival.kind === 'decorate')
  .map((festival) => {
    const name = record(`lexemes/${String(festival.name)}.json`);
    return {
      id: String(festival.id),
      nameEn: String(festival.name_en),
      script: String(name.script),
      romanization: (name.romanization_casual as string[])[0]!,
      notice: String(festival.notice_en),
    };
  });

/** A name with no space, as long as 2 long festival names. It has a break point in the test build. */
const LONG: Named = {
  id: 'te-fest-long',
  nameEn: 'Longfestivalnameday',
  script: 'మహాశివరాత్రి',
  romanization: 'mahaashivaraatri',
  notice: 'It is Longfestivalnameday, so the app looks different today.',
};

/** Day `index` of May 2027: each festival of `namedRows` has one of these days. */
const mayDay = (index: number) => `2027-05-${String(index + 1).padStart(2, '0')}`;

/** The test course with one festival for each name, each on a day of its own. */
const namedRows = (names: Named[]): Row[] => [
  ...skinnedRows(),
  ...names.flatMap((named, index): Row[] => [
    {
      id: `${named.id}-x-name`,
      type: 'lexeme',
      script: named.script,
      romanization_iso15919: named.romanization,
      romanization_casual: [named.romanization],
      gloss_en: [named.nameEn],
      part_of_speech: 'noun',
      register: 'neutral',
      verification: 'native-verified',
    },
    {
      id: named.id,
      type: 'festival',
      name_en: named.nameEn,
      name: `${named.id}-x-name`,
      skin: SKIN,
      list_order: 10 + index,
      decoration: true,
      state: 'native-verified',
      summary_en: 'A test festival',
      when_en: 'May',
      culture_note: `${named.id}-x-note`,
      greetings: [],
      notice_en: named.notice,
      look_en: 'The app shows test drawings.',
      dates: [{ start: mayDay(index), end: mayDay(index), certainty: 'fixed' }],
    },
    { id: `${named.id}-x-note`, type: 'note', text_en: 'A test note.', items: [] },
  ]),
];

/** The text that a drawing covers: each line box of a text of the notice that the drawing crosses. */
const covered = (page: Page) =>
  page.evaluate(() => {
    const drawing = document.querySelector('.fnotice .f-drawing')!.getBoundingClientRect();
    const crossed: string[] = [];
    for (const part of document.querySelectorAll(
      '.fnotice :is(.kicker, h2, .fscript, .why, .actions)',
    )) {
      const range = document.createRange();
      range.selectNodeContents(part);
      for (const box of range.getClientRects()) {
        if (box.width === 0 || box.height === 0) continue;
        const apart =
          box.right <= drawing.left + 0.5 ||
          box.left >= drawing.right - 0.5 ||
          box.bottom <= drawing.top + 0.5 ||
          box.top >= drawing.bottom - 0.5;
        if (!apart)
          crossed.push(
            `${part.className || part.tagName}: ${part.textContent?.trim().slice(0, 30)}`,
          );
      }
    }
    return [...new Set(crossed)];
  });

/** A label that is cut: a control of the notice whose text is wider or taller than its box. */
const cut = (page: Page) =>
  page.evaluate(() =>
    [...document.querySelectorAll<HTMLElement>('.fnotice :is(h2, a, button, .why, .kicker)')]
      .filter(
        (item) =>
          item.scrollWidth > item.clientWidth + 1 || item.scrollHeight > item.clientHeight + 1,
      )
      .map((item) => item.textContent!.trim().slice(0, 30)),
  );

test.describe('200% text', () => {
  test('at a width of 320 px, a Home page has no sideways scroll, no cut word and no drawing on text', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 320, height: 740 });
    await open(page);
    await expectFestival(page);
    await page.addStyleTag({ content: LARGE_TEXT });
    await expect(lastLine(page)).toBeVisible();

    expect(await sideways(page), 'sideways scroll').toEqual([]);
    await expectWholeWords(page, 'a Home page', 3);
    expect(await covered(page), 'the drawing covers text').toEqual([]);
    expect(await cut(page), 'a cut text').toEqual([]);
    // The drawing has the first row alone, at the right. The kicker starts below it.
    const drawing = (await noticeDrawing(page).boundingBox())!;
    const kicker = (await notice(page).locator('.kicker').boundingBox())!;
    expect(kicker.y).toBeGreaterThanOrEqual(drawing.y + drawing.height - 0.5);
    // The badge stays on the logo tile.
    await expectDrawn(badge(page), 'the badge');
    await expect(close(page)).toBeVisible();
    // The last line and its 2 links stay in the page.
    for (const link of [about(page), settingsLink(page)]) {
      const box = (await link.boundingBox())!;
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width).toBeLessThanOrEqual(320.5);
      expect(box.height).toBeGreaterThanOrEqual(44);
    }
  });

  for (const width of [320, 360]) {
    test(`at a width of ${width} px, the notice of each festival name has no cut text and no drawing on text`, async ({
      page,
    }) => {
      // 8 festivals have a decoration in the course (the plan, section 1.1).
      expect(DECORATED.map((named) => named.nameEn).sort()).toEqual([
        'Bathukamma',
        'Christmas',
        'Dasara',
        'Deepavali',
        "New Year's Day",
        'Ramzan',
        'Sankranti',
        'Ugadi',
      ]);
      const names = [...DECORATED, LONG];
      await page.setViewportSize({ width, height: 740 });
      await open(page, '/', { day: QUIET_DAY, records: namedRows(names) });

      for (const [index, named] of names.entries()) {
        await page.clock.setFixedTime(new Date(`${mayDay(index)}T12:00:00Z`));
        await page.reload();
        await settleHome(page);
        await page.addStyleTag({ content: LARGE_TEXT });
        const heading = notice(page).getByRole('heading', { level: 2 });
        await expect(heading, named.nameEn).toHaveText(
          named === LONG ? 'Longfestival\u00ADnameday' : named.nameEn,
        );
        await expect(notice(page).locator('[lang="te"]')).toHaveText(named.script);
        await expect(notice(page).locator('.why')).toHaveText(named.notice);
        await expect(lastLine(page)).toBeVisible();

        expect(await sideways(page), `${named.nameEn}: sideways scroll`).toEqual([]);
        await expectWholeWords(page, named.nameEn, 3);
        expect(await covered(page), `${named.nameEn}: the drawing covers text`).toEqual([]);
        expect(await cut(page), `${named.nameEn}: a cut text`).toEqual([]);
        // The name of each control is the name of the record, with no break point.
        const readLink = notice(page).getByRole('link');
        await expect(readLink).toHaveAccessibleName(
          named === LONG ? 'Read about Longfestival\u00ADnameday' : `Read about ${named.nameEn}`,
        );
        await expect(notice(page).getByRole('button')).toHaveAccessibleName(
          `Close the ${named.nameEn} notice`,
        );
        // A label of more than 2 lines has the corners of a card, and a shorter label does not.
        const label = await readLink.evaluate((link) => {
          const style = getComputedStyle(link);
          const lines = Math.round(
            (link.clientHeight - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom)) /
              parseFloat(style.lineHeight),
          );
          return { lines, tall: link.hasAttribute('data-tall'), radius: style.borderTopLeftRadius };
        });
        expect(label.tall, `${named.nameEn}: ${label.lines} lines`).toBe(label.lines > 2);
        const card = await notice(page).evaluate(
          (section) => getComputedStyle(section).borderTopLeftRadius,
        );
        if (label.tall) expect(label.radius).toBe(card);
        else expect(label.radius).not.toBe(card);
      }
    });
  }

  test('a long name with a break point breaks at that point, with a hyphen', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 740 });
    await open(page, '/', { day: new Date(`${mayDay(0)}T12:00:00Z`), records: namedRows([LONG]) });
    await page.addStyleTag({ content: LARGE_TEXT });
    const heading = notice(page).getByRole('heading', { level: 2 });
    await expect(heading).toHaveText('Longfestival\u00ADnameday');
    // The heading has 2 lines: the first part of the name, then the second part.
    const lines = await heading.evaluate((element) => {
      const text = element.firstChild as Text;
      const at = text.data.indexOf('\u00AD');
      const box = (from: number, to: number) => {
        const range = document.createRange();
        range.setStart(text, from);
        range.setEnd(text, to);
        return range.getBoundingClientRect();
      };
      return { first: box(0, at).top, second: box(at + 1, text.data.length).top };
    });
    expect(lines.second).toBeGreaterThan(lines.first + 10);
    expect(await sideways(page)).toEqual([]);
  });

  // The width of a romanization depends on the font of the device. This one is wider than the
  // notice with each font.
  test('a romanization of one word that is wider than the notice breaks, and the page does not scroll sideways', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 320, height: 740 });
    const wide = { ...LONG, romanization: 'mahaashivaraatrimahaashivaraatrimahaashivaraatri' };
    await open(page, '/', { day: new Date(`${mayDay(0)}T12:00:00Z`), records: namedRows([wide]) });
    await page.addStyleTag({ content: LARGE_TEXT });
    const roman = notice(page).locator('[lang="te-Latn"]');
    await expect(roman).toHaveText(wide.romanization);
    expect(await sideways(page)).toEqual([]);
    // The romanization is in the notice, on 2 lines or more.
    const box = (await roman.boundingBox())!;
    const inside = (await notice(page).boundingBox())!;
    expect(box.x + box.width).toBeLessThanOrEqual(inside.x + inside.width);
    const tops = await roman.evaluate((span) => {
      const text = span.firstChild as Text;
      const top = (at: number) => {
        const range = document.createRange();
        range.setStart(text, at);
        range.setEnd(text, at + 1);
        return range.getBoundingClientRect().top;
      };
      return { first: top(0), last: top(text.data.length - 1) };
    });
    expect(tops.last).toBeGreaterThan(tops.first + 10);
    await expectWholeWords(page, 'the name in the script', 1);
    expect(await covered(page), 'the drawing covers text').toEqual([]);
  });

  test('a romanization of 2 words goes to the next line in one piece', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 740 });
    await open(page);
    const roman = notice(page).locator('[lang="te-Latn"]');
    await expect(roman).toHaveText('panta panduga');
    // The 2 words are on one line: beside the name in the script, or below it.
    const lines = await roman.evaluate((span) => {
      const text = span.firstChild as Text;
      const top = (from: number, to: number) => {
        const range = document.createRange();
        range.setStart(text, from);
        range.setEnd(text, to);
        return range.getBoundingClientRect().top;
      };
      const space = text.data.indexOf(' ');
      return { first: top(0, space), second: top(space + 1, text.data.length) };
    });
    expect(Math.abs(lines.second - lines.first)).toBeLessThan(1);
  });
});
