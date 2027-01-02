// The chips of the top bar, the note "New: days practiced", the "Today" card of Learn on desktop
// and the group "Motivation" of Settings (docs/specs/practice-days.md, section 10;
// docs/design-standard/components/learning.md, "Day count and daily goal";
// docs/design-standard/components/content.md, "Settings group"). Each test has a fixed clock. A row
// number is the number of the case table of the spec. The store and the counts have unit tests in
// src/lib/practice/. The spec runs in Chromium. The 2 tests with the mark `IN_FIREFOX` also run in
// Firefox: the keys of the group "Motivation".
import { expect, test, type BrowserContext, type Locator, type Page } from '@playwright/test';
import { answer, expectNoViolations, SESSION, tabTo } from './lib/account';
import {
  DESKTOP,
  finishCourseLesson,
  h1,
  link,
  openHome,
  PHONE,
  place,
  row,
  serveCourse,
  settleHome,
} from './lib/course';
import { motionEnd, release, takeMotions, watchMotion, type Motion } from './lib/motion';
import { systemColors } from './lib/pixels';
import { waitForServiceWorker } from './lib/service-worker';

const DAY_MS = 86_400_000;
/** A time in January 2027, UTC. A date of 0 or less is in December 2026. */
const jan = (date: number, hour = 12, minute = 0) => Date.UTC(2027, 0, date, hour, minute);
const janDay = (date: number) => Date.UTC(2027, 0, date) / DAY_MS;
/** "Today is 2027-01-10." */
const NOW = jan(10);

test.use({ timezoneId: 'UTC', viewport: PHONE });

/**
 * In Firefox, only the tests with this mark run. The goal control has code for the Space key that
 * only Firefox needs (src/lib/settings/MotivationGroup.svelte), and Firefox is a keyboard platform.
 */
const IN_FIREFOX = '@firefox';
test.beforeEach(({ browserName }, info) => {
  test.skip(browserName !== 'chromium' && !info.title.includes(IN_FIREFOX), 'Chromium only');
});

interface Seed {
  type: string;
  payload: Record<string, unknown>;
  at: number;
}

const DONE: Seed = { type: 'onboarding.done', payload: {}, at: jan(-30) };
const NOTE_SEEN: Seed = { type: 'setting.changed', payload: { dayNoteSeen: true }, at: jan(-30) };
const goalOf = (dailyGoal: number): Seed => ({
  type: 'setting.changed',
  payload: { dailyGoal },
  at: jan(-30),
});
/** "Practice on a day": one `lesson.completed` event. */
const lessonAt = (at: number): Seed => ({
  type: 'lesson.completed',
  payload: { lessonId: 'te-lesson-1' },
  at,
});
const practiceOn = (...dates: number[]) => dates.map((date) => lessonAt(jan(date)));
/** `count` answers, one second apart. */
const answersAt = (count: number, at: number): Seed[] =>
  Array.from({ length: count }, (_, i) => ({
    type: 'srs.reviewed',
    payload: {
      itemRef: 'te-amma',
      quizType: 'recognition',
      promptFacet: 'script',
      answerFacet: 'gloss',
      grade: 'correct',
      lessonId: 'te-lesson-1',
    },
    at: at + i * 1000,
  }));
/** 7 practice days in December, then 6 to 10 January: 12 days, and 5 in a row. */
const TWELVE_DAYS = practiceOn(-20, -18, -16, -14, -12, -10, -8, 6, 7, 8, 9, 10);

interface Seen {
  count: number;
  start: number;
}

/**
 * Puts events into the log. `synced`: a sync of the account ran to its end on this device before
 * this page load, so the data of the account is ready. `seen`: the streak that the top bar showed
 * last. `seenCard`: the streak that the "Today" card showed last.
 */
async function seed(
  page: Page,
  events: Seed[],
  { synced = true, seen = null as Seen | null, seenCard = null as Seen | null } = {},
) {
  await page.evaluate(
    async ({ events, synced, seen, seenCard }) => {
      const log = window.otEventLog!;
      for (const { type, payload, at } of events) {
        await log.appendEvent({ type, payload, occurredAt: new Date(at) } as never);
      }
      const db = await log.database();
      if (synced) await db.kv.put({ key: 'lastSuccessAt', value: '2026-12-01T00:00:00.000Z' });
      if (seen) await db.kv.put({ key: 'streakSeen:bar', value: seen });
      if (seenCard) await db.kv.put({ key: 'streakSeen:card', value: seenCard });
    },
    { events, synced, seen, seenCard },
  );
}

const content = (page: Page) => page.getByRole('button', { name: 'Romanization' });

/** A page load of Learn or Script, up to its content. */
async function reload(page: Page) {
  await page.reload();
  await expect(content(page)).toBeVisible({ timeout: 30_000 });
}

/**
 * A learner with these events opens Learn. The learner did the first-run tour. The device synced
 * before, if `options` does not say otherwise.
 */
async function start(page: Page, events: Seed[], options: Parameters<typeof seed>[2] = {}) {
  await page.clock.setFixedTime(NOW);
  await openHome(page);
  await seed(page, [DONE, ...events], options);
  await reload(page);
}

const bar = (page: Page) => page.locator('header.topbar');
const chips = (page: Page) => bar(page).locator('.stat');
const dayChip = (page: Page) => bar(page).locator('.day');
const goalChip = (page: Page) => bar(page).locator('.goal');
const note = (page: Page) => page.locator('main .day-note');
const help = (page: Page) => bar(page).getByRole('link', { name: 'Help' });
/** The "Today" card of Learn on desktop, and its parts. */
const card = (page: Page) => page.locator('main section.today');
const goalRow = (page: Page) => card(page).locator('.row.goal');
const dayRow = (page: Page) => card(page).locator('.row.day');
const lastLine = (page: Page) => card(page).locator('.last');
/** The group "Motivation" of Settings, and its 2 controls. */
const motivation = (page: Page) => page.getByRole('region', { name: 'Motivation' });
const goalGroup = (page: Page) => motivation(page).getByRole('group', { name: 'Daily goal' });
const goalChoice = (page: Page, name: string) =>
  goalGroup(page).getByRole('radio', { name, exact: true });
const showDays = (page: Page) =>
  motivation(page).getByRole('checkbox', { name: 'Show the day count' });

/** What a screen reader reads: the text with no hidden part. */
const words = (part: Locator) =>
  part.evaluate((element) => {
    const copy = element.cloneNode(true) as Element;
    for (const hidden of copy.querySelectorAll('[aria-hidden="true"]')) hidden.remove();
    return copy.textContent!.replace(/\s+/g, ' ').trim();
  });
const expectWords = (part: Locator, text: string) => expect.poll(() => words(part)).toBe(text);

/** The streaks that the places showed last, by `kv` key. */
const seenRows = (page: Page) =>
  page.evaluate(async () => {
    const rows = await (await window.otEventLog!.database()).kv.toArray();
    return Object.fromEntries(
      rows.filter((row) => row.key.startsWith('streakSeen:')).map((row) => [row.key, row.value]),
    ) as Record<string, Seen>;
  });
/** The streak that the top bar showed last. */
const seenInBar = async (page: Page) => (await seenRows(page))['streakSeen:bar'];
/** The streak that the "Today" card showed last. */
const seenOnCard = async (page: Page) => (await seenRows(page))['streakSeen:card'];

/** The payloads of the `setting.changed` events of the log. */
const settings = (page: Page) =>
  page.evaluate(async () =>
    (await window.otEventLog!.events())
      .filter((event) => event.type === 'setting.changed')
      .map((event) => event.payload),
  );

/** The same payloads, in the order of their text: the log has no order of time. */
const inOrder = (payloads: object[]) => payloads.map((payload) => JSON.stringify(payload)).sort();
/** The `setting.changed` events of the log are these, in any order. */
const expectSettings = (page: Page, payloads: object[]) =>
  expect.poll(async () => inOrder(await settings(page))).toEqual(inOrder(payloads));

/** The top bar and `main` have no live region with a count. */
async function expectNoLiveCount(page: Page) {
  await expect(bar(page).locator('[aria-live], [role="status"], [role="alert"]')).toHaveCount(0);
  const live = await page.locator('[aria-live], [role="status"], [role="alert"]').allInnerTexts();
  expect(live.join(' ')).not.toMatch(/practiced|in a row|answers today/);
}

// --- The pretend sync API ---------------------------------------------------------------------

interface Stored {
  id: string;
  type?: string;
  occurredAt?: string;
  payload?: Record<string, unknown>;
  serverSeq: number;
}

/**
 * The 2 sync routes, as lib/sync.ts. `hold` makes each pull wait until `release`, so the test
 * decides when a sync ends.
 */
async function serveHeldSync(page: Page) {
  const stored: Stored[] = [];
  let held = false;
  const waiting: (() => void)[] = [];
  await page.route('**/api/v1/sync/events*', async (route) => {
    if (route.request().method() === 'POST') {
      const { events } = route.request().postDataJSON() as { events: Stored[] };
      stored.push(...events.map((event, i) => ({ ...event, serverSeq: stored.length + i + 1 })));
      return route.fulfill({
        json: { accepted: events.map((event) => event.id), duplicates: [], rejected: [] },
      });
    }
    if (held) await new Promise<void>((resolve) => waiting.push(resolve));
    const after = Number(new URL(route.request().url()).searchParams.get('after'));
    const events = stored.filter((event) => event.serverSeq > after);
    await route.fulfill({
      json: { events, cursor: events.at(-1)?.serverSeq ?? after, hasMore: false },
    });
  });
  let other = 0;
  return {
    hold: () => void (held = true),
    release() {
      held = false;
      for (const go of waiting.splice(0)) go();
    },
    /** The `setting.changed` events that the server has, in the order of their times. */
    settings: () =>
      stored
        .filter((event) => event.type === 'setting.changed')
        .sort((one, other) => one.occurredAt!.localeCompare(other.occurredAt!))
        .map((event) => event.payload!),
    /** An event of another device of the learner, on the server. */
    fromOtherDevice({ type, payload, at }: Seed) {
      stored.push({
        id: `01890a5d-ac96-774b-bcce-${String(++other).padStart(12, '0')}`,
        userId: SESSION.user_id,
        deviceId: '00000000-0000-4000-8000-0000000000dd',
        type,
        v: 1,
        occurredAt: new Date(at).toISOString(),
        payload,
        serverSeq: stored.length + 1,
      } as Stored);
    },
  };
}

const you = (page: Page) => place(page, 'You');
const synced = (page: Page) => expect(you(page)).toHaveAccessibleName('You, Synced');

/** The app syncs when the device comes back online. */
async function syncNow(context: BrowserContext) {
  await context.setOffline(true);
  await context.setOffline(false);
}

// --- Counts ----------------------------------------------------------------------------------

test.describe('the day chip and the note', () => {
  test('a new learner sees no chip and no note, and nothing is saved (rows 1 and 43)', async ({
    page,
  }) => {
    await start(page, []);
    await expect(h1(page)).toHaveText('Learn');
    await expect(chips(page)).toHaveCount(0);
    await expect(bar(page).locator('.stats')).toHaveCount(0);
    await expect(note(page)).toHaveCount(0);
    expect(await seenRows(page)).toEqual({});
    expect(await settings(page)).toEqual([]);
  });

  test('after the first lesson, the chip and the note show, and the note shows one time (rows 44 and 45)', async ({
    page,
  }) => {
    await start(page, []);
    await link(page, 'Open lesson 1').click();
    await finishCourseLesson(page);

    await expect(content(page)).toBeVisible();
    await expectWords(dayChip(page), '1 day practiced, 1 in a row');
    await expect(goalChip(page)).toHaveCount(0);
    await expect(note(page)).toBeVisible();
    await expect(note(page)).toHaveText(
      'New: days practiced. The count at the top shows the days on which you practiced, and the days in a row. You can hide it in Settings.',
    );
    await expect(note(page).locator('strong')).toHaveText('New: days practiced.');
    // The note is below the helper switches and above the next-lesson card.
    const noteBox = (await note(page).boundingBox())!;
    const switches = (await content(page).boundingBox())!;
    const card = (await link(page, 'Open next lesson').boundingBox())!;
    expect(noteBox.y).toBeGreaterThanOrEqual(switches.y + switches.height);
    expect(card.y).toBeGreaterThanOrEqual(noteBox.y + noteBox.height);
    // It is no live region, and it has no control.
    await expect(note(page).locator('a, button, [role], [aria-live]')).toHaveCount(0);
    await expect(note(page)).not.toHaveAttribute('role');
    await expectNoLiveCount(page);
    await expect.poll(() => settings(page)).toEqual([{ dayNoteSeen: true }]);
    await expect.poll(() => seenInBar(page)).toEqual({ count: 1, start: janDay(10) });

    // The next page view, and a reload: the chip, no note.
    await place(page, 'Script').click();
    await expect(h1(page)).toHaveText('Script');
    await expectWords(dayChip(page), '1 day practiced, 1 in a row');
    await expect(note(page)).toHaveCount(0);
    await reload(page);
    await expectWords(dayChip(page), '1 day practiced, 1 in a row');
    await expect(note(page)).toHaveCount(0);
    expect(await settings(page)).toEqual([{ dayNoteSeen: true }]);
  });

  test('the note waits for Learn if the first page with the chip is another one (row 46)', async ({
    page,
  }) => {
    await page.clock.setFixedTime(NOW);
    await openHome(page);
    await seed(page, [DONE, ...practiceOn(9, 10)]);
    // A cold start on "You" gets no chip. The Dictionary is then the first page with the chip.
    await page.goto('/you');
    await expect(h1(page)).toHaveText('You');
    await expect(chips(page)).toHaveCount(0);
    // The page is tall until its progress is there. The counts are then ready.
    await expect(page.locator('main .page:not(.tall)')).toBeVisible();
    await expect(chips(page)).toHaveCount(0);
    await place(page, 'Dictionary').click();
    await expect(h1(page)).toHaveText('Dictionary');
    await expectWords(dayChip(page), '2 days practiced, 2 in a row');
    await expect(note(page)).toHaveCount(0);
    expect(await settings(page)).toEqual([]);

    await place(page, 'Learn').click();
    await expect(content(page)).toBeVisible();
    await expect(note(page)).toBeVisible();
    await expectWords(dayChip(page), '2 days practiced, 2 in a row');
    await expect.poll(() => settings(page)).toEqual([{ dayNoteSeen: true }]);
  });

  test('a learner with 12 practice days gets the note one time after the update (row 47)', async ({
    page,
  }) => {
    await start(page, TWELVE_DAYS);
    await expectWords(dayChip(page), '12 days practiced, 5 in a row');
    await expect(note(page)).toBeVisible();
    await reload(page);
    await expectWords(dayChip(page), '12 days practiced, 5 in a row');
    await expect(note(page)).toHaveCount(0);
  });

  test('2 days in a row show as 2 facts (row 4)', async ({ page }) => {
    await start(page, [NOTE_SEEN, ...practiceOn(8, 9)]);
    await expectWords(dayChip(page), '2 days practiced, 2 in a row');
  });

  test('a streak that ended shows no zero and no message (row 5)', async ({ page }) => {
    await start(page, [NOTE_SEEN, ...practiceOn(7, 8)]);
    await expectWords(dayChip(page), '2 days practiced');
    await expect(bar(page)).not.toContainText(/row|0/);
    await expect(page.locator('main')).not.toContainText(/in a row|streak|missed/i);
    // Nothing is in the place of the second fact, and nothing is saved for it.
    expect(await seenRows(page)).toEqual({});
  });

  test('the Tab key does not stop on a chip, and the chip is text (row 70)', async ({ page }) => {
    await start(page, [NOTE_SEEN, goalOf(20), ...TWELVE_DAYS, ...answersAt(14, jan(10, 9))]);
    await expect(chips(page)).toHaveCount(2);
    await expect(dayChip(page)).toMatchAriaSnapshot(`
      - paragraph:
        - strong: 12 days
        - text: practiced, 5 in a row
    `);
    await expect(goalChip(page)).toMatchAriaSnapshot(`
      - paragraph:
        - strong: 14 of 20
        - text: answers today
    `);
    // The accessibility tree of the browser has the comma, which is not in view.
    const client = await page.context().newCDPSession(page);
    const { nodes } = await client.send('Accessibility.getFullAXTree');
    const texts = nodes
      .filter((node) => node.role?.value === 'StaticText' && !node.ignored)
      .map((node) => String(node.name?.value));
    expect(texts).toContain(',');
    const comma = await box(dayChip(page).locator('.comma'));
    expect(comma.width).toBe(0);
    await expect(bar(page).locator('.stat :is(a, button, [tabindex], [aria-label])')).toHaveCount(
      0,
    );
    await expect(bar(page).locator('.stat:is(a, button, [tabindex], [aria-label])')).toHaveCount(0);

    // Each stop of the keyboard in the top bar is "Help".
    const stops: string[] = [];
    for (let press = 0; press < 12; press += 1) {
      await page.keyboard.press('Tab');
      const stop = await page.evaluate(() => {
        const active = document.activeElement;
        return active?.closest('header.topbar') ? active.textContent!.trim() : null;
      });
      if (stop !== null) stops.push(stop);
    }
    expect(stops).toEqual(['Help']);
  });
});

// --- The daily goal --------------------------------------------------------------------------

test.describe('the goal chip', () => {
  test('with the goal Off, there is no goal chip', async ({ page }) => {
    await start(page, [NOTE_SEEN, ...practiceOn(9), ...answersAt(14, jan(10, 9))]);
    await expectWords(dayChip(page), '2 days practiced, 2 in a row');
    await expect(goalChip(page)).toHaveCount(0);
  });

  test('shows 14 of 20, and the word "today" is in view (row 77)', async ({ page }) => {
    await start(page, [NOTE_SEEN, goalOf(20), ...practiceOn(9), ...answersAt(14, jan(10, 9))]);
    await expectWords(goalChip(page), '14 of 20 answers today');
    await expect(goalChip(page).getByText('answers today')).toBeVisible();
    await expect(goalChip(page).locator('svg')).toHaveAttribute('aria-hidden', 'true');
    // The chips are after the logo tile and before "Help", in the markup and in view.
    const order = await bar(page).evaluate((header) =>
      [...header.children].map((child) => child.className.split(' ')[0]),
    );
    expect(order).toEqual(['brand', 'stats', 'help']);
  });

  test('shows 22 of 20 with a full ring (row 78)', async ({ page }) => {
    await start(page, [NOTE_SEEN, goalOf(20), ...answersAt(22, jan(10, 9))]);
    await expectWords(goalChip(page), '22 of 20 answers today');
    const [fill, full] = (await goalChip(page)
      .locator('.fill')
      .getAttribute('stroke-dasharray'))!.split(' ');
    expect(fill).toBe(full);
  });

  test('does not show with 0 answers today (row 79)', async ({ page }) => {
    await start(page, [NOTE_SEEN, goalOf(20), ...practiceOn(9), ...answersAt(14, jan(9, 9))]);
    await expectWords(dayChip(page), '1 day practiced, 1 in a row');
    await expect(goalChip(page)).toHaveCount(0);
  });
});

// --- Time zones ------------------------------------------------------------------------------

/** A lesson end at a UTC time in January 2027. */
const utc = ([date, hour, minute]: readonly [number, number, number]) =>
  lessonAt(jan(date, hour, minute));

/** UTC times in January 2027: the date, the hour and the minute. */
const ROW_16 = [
  [4, 14, 30],
  [5, 2, 30],
  [6, 14, 30],
  [7, 2, 30],
  [8, 14, 30],
  [9, 2, 30],
] as const;
const ROW_19 = [
  [4, 14, 30],
  [5, 2, 30],
] as const;

for (const [zone, row16, row19] of [
  ['Asia/Kolkata', '6 days practiced, 6 in a row', '2 days practiced, 2 in a row'],
  ['America/New_York', '3 days practiced, 1 in a row', '1 day practiced, 1 in a row'],
] as const) {
  test.describe(`in the zone ${zone}`, () => {
    test.use({ timezoneId: zone });

    test('the chip has the days of the zone of the device (rows 16 and 19)', async ({ page }) => {
      await page.clock.setFixedTime(jan(9, 3));
      await openHome(page);
      await seed(page, [DONE, NOTE_SEEN, ...ROW_16.map(utc)]);
      await reload(page);
      await expectWords(dayChip(page), row16);
    });

    test('a move to the east gives more days, a move to the west fewer (row 19)', async ({
      page,
    }) => {
      await page.clock.setFixedTime(jan(5, 3));
      await openHome(page);
      await seed(page, [DONE, NOTE_SEEN, ...ROW_19.map(utc)]);
      await reload(page);
      await expectWords(dayChip(page), row19);
    });
  });
}

// --- Midnight --------------------------------------------------------------------------------

test.describe('midnight', () => {
  const BEFORE = jan(9, 23, 50);
  const AFTER = jan(10, 0, 10);
  const yesterday = [NOTE_SEEN, goalOf(20), ...answersAt(14, jan(9, 20))];

  async function open(page: Page) {
    await page.clock.setFixedTime(BEFORE);
    await openHome(page);
    await seed(page, [DONE, ...yesterday]);
    await reload(page);
    await expectWords(dayChip(page), '1 day practiced, 1 in a row');
    await expectWords(goalChip(page), '14 of 20 answers today');
  }

  test('Learn keeps its counts over midnight, and a return to the app reads them (rows 30 and 31)', async ({
    page,
  }) => {
    await open(page);
    await page.clock.setFixedTime(AFTER);
    // Nothing occurs: there is no timer.
    await page.waitForTimeout(1500);
    await expectWords(goalChip(page), '14 of 20 answers today');

    // The learner comes back to the app.
    await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
    await expect(goalChip(page)).toHaveCount(0);
    await expectWords(dayChip(page), '1 day practiced, 1 in a row');
    await expectNoLiveCount(page);
  });

  test('after midnight, another main page does not show the goal chip of the day before (row 30)', async ({
    page,
  }) => {
    await open(page);
    await page.clock.setFixedTime(AFTER);
    await place(page, 'Dictionary').click();
    await expect(h1(page)).toHaveText('Dictionary');
    // The counts of the new day were not ready when this page opened.
    await expect(goalChip(page)).toHaveCount(0);
    await you(page).click();
    await expect(h1(page)).toHaveText('You');
    await expectWords(dayChip(page), '1 day practiced, 1 in a row');
    await expect(goalChip(page)).toHaveCount(0);
  });
});

// --- Offline ---------------------------------------------------------------------------------

test('with no network, the chips, the note and the seen streak work (row 83)', async ({
  page,
  context,
}) => {
  await page.clock.setFixedTime(NOW);
  await openHome(page);
  await waitForServiceWorker(page);
  await seed(page, [DONE, goalOf(20), ...TWELVE_DAYS, ...answersAt(14, jan(10, 9))]);
  await context.setOffline(true);
  await reload(page);

  await expectWords(dayChip(page), '12 days practiced, 5 in a row');
  await expectWords(goalChip(page), '14 of 20 answers today');
  await expect(note(page)).toBeVisible();
  await expect.poll(() => seenInBar(page)).toEqual({ count: 5, start: janDay(6) });
  await expect.poll(() => settings(page)).toContainEqual({ dayNoteSeen: true });

  await place(page, 'Dictionary').click();
  await expect(h1(page)).toHaveText('Dictionary');
  await expectWords(dayChip(page), '12 days practiced, 5 in a row');
  await expectWords(goalChip(page), '14 of 20 answers today');
});

// --- Sync ------------------------------------------------------------------------------------

test.describe('with the sync API', () => {
  // So that `page.route` sees the requests to the API.
  test.use({ serviceWorkers: 'block' });

  test.beforeEach(async ({ page }) => {
    await answer(page, 'session', 200, SESSION);
    await page.clock.setFixedTime(NOW);
  });

  test('before the first sync ends, nothing shows and nothing is saved. Then the next page view has the chip (rows 96 and 98)', async ({
    page,
  }) => {
    const server = await serveHeldSync(page);
    server.hold();
    await openHome(page);
    await link(page, 'Open lesson 1').click();
    await finishCourseLesson(page);
    await expect(content(page)).toBeVisible();

    await expect(chips(page)).toHaveCount(0);
    await expect(note(page)).toHaveCount(0);
    expect(await seenRows(page)).toEqual({});
    expect(await settings(page)).toEqual([]);

    // The first sync ends while Learn is in view, and it brings no event: Learn does not change.
    server.release();
    await synced(page);
    await expect(chips(page)).toHaveCount(0);
    await expect(note(page)).toHaveCount(0);
    expect(await settings(page)).toEqual([]);

    await place(page, 'Script').click();
    await expect(h1(page)).toHaveText('Script');
    await expectWords(dayChip(page), '1 day practiced, 1 in a row');
    await expect(note(page)).toBeVisible();
  });

  test('a second device shows no second note, also after its first sync (row 48)', async ({
    page,
  }) => {
    const server = await serveHeldSync(page);
    for (const event of [DONE, NOTE_SEEN, ...practiceOn(8, 9, 10)]) server.fromOtherDevice(event);
    await openHome(page);
    await synced(page);
    await expect(note(page)).toHaveCount(0);

    await place(page, 'Script').click();
    await expect(h1(page)).toHaveText('Script');
    await expectWords(dayChip(page), '3 days practiced, 3 in a row');
    await expect(note(page)).toHaveCount(0);
    await reload(page);
    await expectWords(dayChip(page), '3 days practiced, 3 in a row');
    await expect(note(page)).toHaveCount(0);
    // This device wrote no event of its own for the note.
    expect(await settings(page)).toEqual([{ dayNoteSeen: true }]);
  });

  test('a device that synced before can show the note one more time, until its pull ends (row 103)', async ({
    page,
  }) => {
    const server = await serveHeldSync(page);
    await openHome(page);
    await synced(page);
    await seed(page, [DONE, ...practiceOn(8, 9, 10)], { synced: false });
    // The learner saw the note on another device, and this device did not pull it yet.
    server.fromOtherDevice(NOTE_SEEN);
    server.hold();
    await reload(page);
    await expectWords(dayChip(page), '3 days practiced, 3 in a row');
    await expect(note(page)).toBeVisible();

    server.release();
    await expect.poll(() => settings(page)).toHaveLength(2);
    // The note stays until the page view ends. The next page view has no note.
    await expect(note(page)).toBeVisible();
    await place(page, 'Script').click();
    await expect(h1(page)).toHaveText('Script');
    await expect(note(page)).toHaveCount(0);
    await expectWords(dayChip(page), '3 days practiced, 3 in a row');
  });

  test('a sync that adds a day shows the new counts in view, with no live region (rows 11 and 89)', async ({
    page,
    context,
  }) => {
    const server = await serveHeldSync(page);
    await openHome(page);
    await synced(page);
    await seed(page, [DONE, NOTE_SEEN, ...practiceOn(8, 9, 10)], { synced: false });
    await reload(page);
    await expectWords(dayChip(page), '3 days practiced, 3 in a row');

    server.fromOtherDevice(lessonAt(jan(7)));
    await syncNow(context);
    await expectWords(dayChip(page), '4 days practiced, 4 in a row');
    await expectNoLiveCount(page);
    await expect.poll(() => seenInBar(page)).toEqual({ count: 4, start: janDay(7) });
  });
});

// --- First paint -----------------------------------------------------------------------------

interface Frame {
  /** The content of the page is in the document. */
  content: boolean;
  chips: number;
  /** The height of the top bar, in CSS px. The content is below it, so a change moves the content. */
  bar: number;
}

/**
 * Records each frame of the page: `selector` is a part of the content of the page. Each call of
 * `requestAnimationFrame` runs before a paint, so the list has the state of each paint.
 */
const watchFrames = (page: Page, selector: string) =>
  page.addInitScript((selector) => {
    const frames: Frame[] = [];
    (window as unknown as { otFrames: Frame[] }).otFrames = frames;
    const look = () => {
      const part = document.querySelector(selector);
      frames.push({
        content: part !== null,
        chips: document.querySelectorAll('header.topbar .stat').length,
        bar: Math.round(
          document.querySelector('header.topbar')?.getBoundingClientRect().height ?? 0,
        ),
      });
      requestAnimationFrame(look);
    };
    requestAnimationFrame(look);
  }, selector);

/** The frames that have the content of the page. */
const contentFrames = (page: Page) =>
  page.evaluate(() =>
    (window as unknown as { otFrames: Frame[] }).otFrames.filter((frame) => frame.content),
  );

/** Holds each request that matches, until the function that it gives is called. */
async function holdRequests(page: Page, url: string) {
  let let_go = () => {};
  const gate = new Promise<void>((resolve) => (let_go = resolve));
  await page.route(url, async (route) => {
    await gate;
    await route.continue();
  });
  return let_go;
}

test.describe('a cold start on another main page', () => {
  // So that `page.route` sees the requests for the chunks.
  test.use({ serviceWorkers: 'block', viewport: { width: 320, height: 740 } });

  const practice = [NOTE_SEEN, goalOf(10), ...practiceOn(8, 9), ...answersAt(14, jan(10, 9))];

  test('on the Dictionary, the chips and the content show in the same paint (row 90)', async ({
    page,
  }) => {
    await start(page, practice);
    await watchFrames(page, '#dictionary-search');
    // The counts are ready when the content is ready: the file of the page arrives late.
    const letGo = await holdRequests(page, '**/assets/screen-*.js');
    await page.goto('/dictionary');
    await expect(h1(page)).toHaveText('Dictionary');
    // A fixed wait is deliberate: no event shows that the read of the counts ended.
    await page.waitForTimeout(1500);
    await expect(chips(page)).toHaveCount(0);
    letGo();
    await expect(page.locator('#dictionary-search')).toBeVisible();
    await expectWords(dayChip(page), '3 days practiced, 3 in a row');
    await expectWords(goalChip(page), '14 of 10 answers today');

    await page.waitForTimeout(500);
    const frames = await contentFrames(page);
    // Each paint with the content has the 2 chips, from the first one. The top bar keeps its
    // height, so the chips do not move the content.
    expect(frames[0]!.chips).toBe(2);
    expect(new Set(frames.map((frame) => frame.chips))).toEqual(new Set([2]));
    expect(new Set(frames.map((frame) => frame.bar))).toEqual(new Set([109]));
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      320,
    );
  });

  test('with counts that are late, the page shows no chip until the next page view (row 91)', async ({
    page,
  }) => {
    await start(page, practice);
    await watchFrames(page, '#dictionary-search');
    // The code of the chips, and so the counts, arrive after the content.
    const letGo = await holdRequests(page, '**/assets/TopChips-*.js');
    await page.goto('/dictionary');
    await expect(page.locator('#dictionary-search')).toBeVisible();
    await expect(chips(page)).toHaveCount(0);

    letGo();
    // The end of the read shows no chip, and it moves no content. A fixed wait is deliberate: no
    // event shows that the read ended.
    await page.waitForTimeout(1500);
    await expect(chips(page)).toHaveCount(0);
    const frames = await contentFrames(page);
    expect(new Set(frames.map((frame) => frame.chips))).toEqual(new Set([0]));
    expect(new Set(frames.map((frame) => frame.bar))).toEqual(new Set([60]));

    await you(page).click();
    await expect(h1(page)).toHaveText('You');
    await expectWords(dayChip(page), '3 days practiced, 3 in a row');
    await expectWords(goalChip(page), '14 of 10 answers today');
  });

  test('on Settings, a goal that changes in that page view shows no chip (row 92)', async ({
    page,
    context,
  }) => {
    await answer(page, 'session', 200, SESSION);
    const server = await serveHeldSync(page);
    await page.clock.setFixedTime(NOW);
    await openHome(page);
    await synced(page);
    await seed(page, [DONE, ...practice], { synced: false });
    const letGo = await holdRequests(page, '**/assets/TopChips-*.js');
    await page.goto('/settings');
    await expect(h1(page)).toHaveText('Settings');
    // The group does not wait for the code of the chips: it reads its settings itself.
    await expect(goalChoice(page, '10 answers')).toBeChecked();
    letGo();
    await synced(page);
    await expect(chips(page)).toHaveCount(0);

    // The goal changes to 30 on another device, and a sync brings it.
    server.fromOtherDevice({ ...goalOf(30), at: jan(10, 11) });
    await syncNow(context);
    await expect.poll(() => settings(page)).toContainEqual({ dailyGoal: 30 });
    await expect(chips(page)).toHaveCount(0);
    await expect(goalChoice(page, '30 answers')).toBeChecked();

    // The learner sets the goal to 20: the control shows it, and the app saves it.
    await goalChoice(page, '20 answers').click();
    await expect(goalChoice(page, '20 answers')).toBeChecked();
    await expect.poll(() => settings(page)).toContainEqual({ dailyGoal: 20 });
    await expect(chips(page)).toHaveCount(0);

    await you(page).click();
    await expect(h1(page)).toHaveText('You');
    await expectWords(goalChip(page), '14 of 20 answers today');
  });
});

// --- The note needs the day chip ---------------------------------------------------------------

const CHIPS_CODE = '**/assets/TopChips-*.js';

/** Records each chip and each note that is in the page, at any time of a page load. */
const watchChipsAndNote = (page: Page) =>
  page.addInitScript(() => {
    const seen: string[] = [];
    (window as unknown as { otParts: string[] }).otParts = seen;
    new MutationObserver(() => {
      for (const part of document.querySelectorAll('header.topbar .stat, main .day-note'))
        seen.push(part.className);
    }).observe(document, { subtree: true, childList: true });
  });
const chipsAndNotes = (page: Page) =>
  page.evaluate(() => (window as unknown as { otParts: string[] }).otParts);

/** The next response with the code of the chips. Call it before the request can start. */
const chipsCodeResponse = (page: Page) =>
  page.waitForResponse((response) => /\/assets\/TopChips-[^/]*\.js$/.test(response.url()));

/** Waits until the page has run the code of the chips, and the tasks that waited for it. */
async function chipsCodeRan(page: Page, response: ReturnType<typeof chipsCodeResponse>) {
  const url = (await response).url();
  // The text of an import: the test transform does not change it.
  await page.evaluate(`import(${JSON.stringify(url)}).then(() => {})`);
}

test.describe('on Learn, with a note that is due and no code of the chips', () => {
  // So that `page.route` sees the requests for the chunks.
  test.use({ serviceWorkers: 'block' });

  /** A learner with 2 practice days, who did not see the note, has Learn open. */
  async function ready(page: Page) {
    await page.clock.setFixedTime(NOW);
    await watchChipsAndNote(page);
    await openHome(page);
    await seed(page, [DONE, ...practiceOn(9, 10)]);
  }

  /** This page load had no chip and no note at any time, and it saved nothing. */
  async function expectNothingShown(page: Page) {
    await expect(chips(page)).toHaveCount(0);
    await expect(note(page)).toHaveCount(0);
    expect(await chipsAndNotes(page)).toEqual([]);
    expect(await settings(page)).toEqual([]);
    expect(await seenRows(page)).toEqual({});
  }

  test('code that arrives after the content shows no chip and no note, and the next page view has both', async ({
    page,
  }) => {
    await ready(page);
    const letGo = await holdRequests(page, CHIPS_CODE);
    await reload(page);
    await expect(h1(page)).toHaveText('Learn');
    await expectNothingShown(page);

    // The code arrives while Learn is in view. Learn does not change, and nothing is saved.
    const arrived = chipsCodeResponse(page);
    letGo();
    await chipsCodeRan(page, arrived);
    await expectNothingShown(page);

    await place(page, 'Script').click();
    await expect(h1(page)).toHaveText('Script');
    await expectWords(dayChip(page), '2 days practiced, 2 in a row');
    await expect(note(page)).toBeVisible();
    await expect.poll(() => settings(page)).toEqual([{ dayNoteSeen: true }]);
  });

  test('code that does not load shows no chip and no note, and a later page view has both', async ({
    page,
  }) => {
    await ready(page);
    // Each request fails: the page can ask 2 times, to preload the file and to import it.
    let fails = true;
    await page.route(CHIPS_CODE, (route) => (fails ? route.abort() : route.continue()));
    const warned = page.waitForEvent('console', (message) =>
      message.text().includes('cannot load the chips of the top bar'),
    );
    await reload(page);
    await warned;
    await expect(h1(page)).toHaveText('Learn');
    await expectNothingShown(page);

    // The same page shell does not ask for the code again: Script has no chip and no note.
    fails = false;
    await place(page, 'Script').click();
    await expect(h1(page)).toHaveText('Script');
    await expect(content(page)).toBeVisible();
    await expectNothingShown(page);

    // The next page shell loads the code. Learn then has the chip and the note.
    const arrived = chipsCodeResponse(page);
    await place(page, 'Dictionary').click();
    await expect(h1(page)).toHaveText('Dictionary');
    await chipsCodeRan(page, arrived);
    await expect(note(page)).toHaveCount(0);
    expect(await settings(page)).toEqual([]);
    await place(page, 'Learn').click();
    await expect(content(page)).toBeVisible();
    await expectWords(dayChip(page), '2 days practiced, 2 in a row');
    await expect(note(page)).toBeVisible();
    await expect.poll(() => settings(page)).toEqual([{ dayNoteSeen: true }]);
  });
});

// --- Motion ----------------------------------------------------------------------------------

/**
 * The motions of the chips: the numbers, the words, the flower, the chip and the note. A number of
 * the top bar has the class `bar`, and a number of the "Today" card has the class `card`
 * (StreakNumber.svelte).
 */
const ofChips = (motions: Motion[]) =>
  motions.filter(({ on }) =>
    /^(span\.(new|old)\.bar|span\.(words|sep)|svg\.small-flower|p\.(stat|day-note))/.test(on),
  );

/** Records each old number that is in the markup of the top bar or of the card, at any time. */
const watchOldNumbers = (page: Page) =>
  page.addInitScript(() => {
    const seen: string[] = [];
    (window as unknown as { otOld: string[] }).otOld = seen;
    new MutationObserver(() => {
      for (const old of document.querySelectorAll('header.topbar .old, main .today .old'))
        seen.push(old.textContent!);
    }).observe(document, { subtree: true, childList: true });
  });
const oldNumbers = (page: Page) =>
  page.evaluate(() => (window as unknown as { otOld: string[] }).otOld);

/** 5 to 10 January: 6 in a row. The bar showed 5 in a row from 5 January. */
const SIX_IN_A_ROW = [NOTE_SEEN, ...practiceOn(5, 6, 7, 8, 9, 10)];
const SAW_FIVE = { seen: { count: 5, start: janDay(5) } };

test.describe('the motion of the streak', () => {
  test.use({ reducedMotion: 'no-preference' });

  test('at a rise, the old number shows first and goes out of the markup (row 87)', async ({
    page,
  }) => {
    await watchMotion(page, { hold: true });
    await start(page, SIX_IN_A_ROW, SAW_FIVE);

    // The first paint: the 5 is in the box, and the 6 is not in view.
    const old = dayChip(page).locator('.old');
    await expect(old).toHaveText('5');
    await expect(old).toHaveAttribute('aria-hidden', 'true');
    await expect(dayChip(page).locator('.new')).toHaveText('6');
    await expect(dayChip(page).locator('.new')).toHaveCSS('opacity', '0');
    // The text for a screen reader has only the new count, from the first paint.
    await expectWords(dayChip(page), '6 days practiced, 6 in a row');
    await expectNoLiveCount(page);
    // The box cuts the number.
    await expect(dayChip(page).locator('.box')).toHaveCSS('overflow-y', 'clip');
    const held = [
      await dayChip(page).boundingBox(),
      await dayChip(page).locator('.words').boundingBox(),
    ];

    const motions = ofChips(await takeMotions(page));
    const by = (start: string) => motions.find(({ on }) => on.startsWith(start))!;
    expect(by('span.old')).toMatchObject({ name: 'to', props: 'opacity transform', duration: 160 });
    expect(by('span.new')).toMatchObject({
      name: 'from',
      props: 'opacity transform',
      duration: 280,
    });
    expect(by('svg.small-flower')).toMatchObject({ name: 'from', duration: 420 });
    // The new number starts 2 units after the old one, and all ends 0.65 s or less after the start.
    expect(by('span.old').end).toBe(225 + 160);
    expect(by('span.new').end).toBe(315 + 280);
    for (const motion of motions) {
      expect(motion.end, motion.on).toBeLessThanOrEqual(650);
      expect(motion.iterations, motion.on).toBe(1);
    }

    await release(page);
    await expect(old).toHaveCount(0);
    await expect(dayChip(page).locator('.box')).toHaveCount(0);
    await expect(bar(page)).not.toContainText('5');
    await expectWords(dayChip(page), '6 days practiced, 6 in a row');
    // The box has the size of the number, so no part of the chip moves when the box goes away.
    expect([
      await dayChip(page).boundingBox(),
      await dayChip(page).locator('.words').boundingBox(),
    ]).toEqual(held);
  });

  test('the motion plays one time: at the return to Learn, and not at a reload (rows 59 and 60)', async ({
    page,
  }) => {
    await watchMotion(page);
    await start(page, [NOTE_SEEN, ...practiceOn(9)], { seen: { count: 1, start: janDay(9) } });
    await expectWords(dayChip(page), '1 day practiced, 1 in a row');
    expect(ofChips(await takeMotions(page))).toEqual([]);

    // The first lesson end of the day, then the return to Learn. The day line of the lesson end
    // has a motion of its own (lesson-end-days.spec.ts), with a number of the same class. The test
    // drops the motions of the lesson end, so that only those of the top bar count.
    await link(page, 'Open next lesson').click();
    await finishCourseLesson(page, async () => {
      await motionEnd(page);
      await takeMotions(page);
    });
    await expect(content(page)).toBeVisible();
    await expectWords(dayChip(page), '2 days practiced, 2 in a row');
    await expect(dayChip(page).locator('.old')).toHaveCount(0);
    const played = ofChips(await takeMotions(page)).map(({ on }) =>
      on.split('.').slice(0, 2).join('.'),
    );
    expect(played.sort()).toEqual(['span.new', 'span.old', 'svg.small-flower']);
    await expect.poll(() => seenInBar(page)).toEqual({ count: 2, start: janDay(9) });

    await reload(page);
    await expectWords(dayChip(page), '2 days practiced, 2 in a row');
    await page.waitForTimeout(700);
    expect(ofChips(await takeMotions(page))).toEqual([]);
  });

  test('after a break only the 1 comes in, and no element has the old count (row 52)', async ({
    page,
  }) => {
    await watchOldNumbers(page);
    await watchMotion(page, { hold: true });
    // 5 in a row from 3 January, then no practice on 8 and 9 January.
    await start(page, [NOTE_SEEN, ...practiceOn(3, 4, 5, 6, 7, 10)], {
      seen: { count: 5, start: janDay(3) },
    });
    await expectWords(dayChip(page), '6 days practiced, 1 in a row');
    // The first paint keeps the place of the streak, and nothing of it is in view.
    await expect(dayChip(page).locator('.new')).toHaveCSS('opacity', '0');
    await expect(dayChip(page).locator('.words')).toHaveCSS('opacity', '0');
    await expect(bar(page)).not.toContainText('5');
    await expect(bar(page).locator('[aria-label], [title]')).toHaveCount(0);
    const played = ofChips(await takeMotions(page)).map(({ on }) =>
      on.split('.').slice(0, 2).join('.'),
    );
    // The middle dot of the desktop form is not in the phone form.
    expect(played.sort()).toEqual(['span.new', 'span.words', 'svg.small-flower']);

    await release(page);
    await expect(dayChip(page).locator('.box')).toHaveCount(0);
    await expect(dayChip(page).locator('.words')).toHaveCSS('opacity', '1');
    await expect(bar(page)).not.toContainText('5');
    await expectNoLiveCount(page);
    expect(await oldNumbers(page)).toEqual([]);
  });

  test('in the page view with the note, the chip grows in and the note rises', async ({ page }) => {
    await watchMotion(page, { hold: true });
    await start(page, practiceOn(8, 9, 10));
    await expect(note(page)).toBeAttached();
    await expectWords(dayChip(page), '3 days practiced, 3 in a row');
    const motions = ofChips(await takeMotions(page));
    const by = (start: string) => motions.find(({ on }) => on.startsWith(start))!;
    expect(by('p.stat')).toMatchObject({
      name: 'from',
      from: 'scale(0.4)',
      duration: 420,
      end: 645,
    });
    expect(by('svg.small-flower')).toMatchObject({
      from: 'rotate(-180deg)',
      duration: 560,
      end: 875,
    });
    expect(by('p.day-note')).toMatchObject({ from: 'translateY(8px)', duration: 280, end: 1045 });
    // Motion 15 does not play in the top bar then.
    expect(motions.filter(({ on }) => /^span\./.test(on))).toEqual([]);
    await release(page);
    await expect(note(page)).toBeVisible();
  });

  test('the note and the chip come in one time, also after the page of a lesson and "Back to the path"', async ({
    page,
  }) => {
    await watchMotion(page);
    await start(page, practiceOn(8, 9, 10));
    await expect(note(page)).toBeVisible();
    await motionEnd(page);
    const first = ofChips(await takeMotions(page)).map(({ on }) =>
      on.split('.').slice(0, 2).join('.'),
    );
    expect(first.sort()).toEqual(['p.day-note', 'p.stat', 'svg.small-flower']);

    // On a phone, the page of a lesson takes the place of the path. The top bar stays.
    await row(page, 'Mother').click();
    await expect(h1(page)).toHaveText('Mother');
    await expect(note(page)).toHaveCount(0);
    await expectWords(dayChip(page), '3 days practiced, 3 in a row');
    await page.getByRole('button', { name: 'Back to the path' }).click();
    await expect(h1(page)).toHaveText('Learn');

    // The same page view: the note is there, and nothing comes in a second time.
    await expect(note(page)).toBeVisible();
    await expect(note(page)).toHaveCSS('opacity', '1');
    await expect(dayChip(page)).toHaveCSS('opacity', '1');
    await motionEnd(page);
    expect(ofChips(await takeMotions(page))).toEqual([]);
    expect(await settings(page)).toEqual([{ dayNoteSeen: true }]);
  });
});

test.describe('with the sync API and motion', () => {
  test.use({ serviceWorkers: 'block', reducedMotion: 'no-preference' });

  test('a count that a sync changes in view shows with no motion, also at the next page view (row 61)', async ({
    page,
    context,
  }) => {
    await answer(page, 'session', 200, SESSION);
    await page.clock.setFixedTime(NOW);
    await watchOldNumbers(page);
    await watchMotion(page);
    const server = await serveHeldSync(page);
    await openHome(page);
    await synced(page);
    await seed(page, [DONE, NOTE_SEEN, ...practiceOn(9)], {
      synced: false,
      seen: { count: 1, start: janDay(9) },
    });
    await reload(page);
    await expectWords(dayChip(page), '1 day practiced, 1 in a row');
    await takeMotions(page);

    // The learner practiced today on another device: the same streak, 1 more day.
    server.fromOtherDevice(lessonAt(jan(10, 9)));
    await syncNow(context);
    await expectWords(dayChip(page), '2 days practiced, 2 in a row');
    await page.waitForTimeout(700);
    expect(ofChips(await takeMotions(page))).toEqual([]);

    await place(page, 'Script').click();
    await expect(h1(page)).toHaveText('Script');
    await expectWords(dayChip(page), '2 days practiced, 2 in a row');
    await page.waitForTimeout(700);
    expect(ofChips(await takeMotions(page))).toEqual([]);
    expect(await oldNumbers(page)).toEqual([]);
  });
});

test('with reduced motion, the new count shows at once and the motion does not play later (rows 62 and 88)', async ({
  page,
}) => {
  await watchOldNumbers(page);
  await watchMotion(page);
  await start(page, SIX_IN_A_ROW, SAW_FIVE);
  await expectWords(dayChip(page), '6 days practiced, 6 in a row');
  await expect(dayChip(page).locator('.box, .new, .old')).toHaveCount(0);
  await expect(bar(page)).not.toContainText('5');
  await expect.poll(() => seenInBar(page)).toEqual({ count: 6, start: janDay(5) });
  expect(ofChips(await takeMotions(page))).toEqual([]);

  // The device stops asking for reduced motion: the count that showed has no motion.
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await reload(page);
  await expectWords(dayChip(page), '6 days practiced, 6 in a row');
  await page.waitForTimeout(700);
  expect(ofChips(await takeMotions(page))).toEqual([]);
  expect(await oldNumbers(page)).toEqual([]);
});

// --- Layout ----------------------------------------------------------------------------------

const textSize = (page: Page, percent: number) =>
  page.addStyleTag({ content: `html { font-size: ${percent}% }` });

const box = async (part: Locator) => (await part.boundingBox())!;
const barHeight = async (page: Page) => Math.round((await box(bar(page))).height);
type Box = Awaited<ReturnType<typeof box>>;
/** `lower` is on a line below `upper`. The boxes of 2 lines of text can share 1 or 2 px. */
const lineBelow = (lower: Box, upper: Box) => lower.y >= upper.y + upper.height / 2;
/** `later` comes after `earlier` in view: below it, or at the right of it. */
const comesAfter = (later: Box, earlier: Box) =>
  later.y >= earlier.y + earlier.height || later.x >= earlier.x + earlier.width;

/**
 * True if the group of chips fits beside the logo tile, in the first line of the top bar. The top
 * bar is a row that wraps. The group is in its first line only if the line has room for the
 * narrowest form of the group. The page gives each size, because the width of a text depends on
 * the font of the device.
 */
const chipsFitBesideLogo = (page: Page) =>
  bar(page).evaluate((top) => {
    const style = getComputedStyle(top);
    const inner = top.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
    const logo = top.querySelector('.brand')!.getBoundingClientRect().width;
    const group = top.querySelector<HTMLElement>('.stats')!;
    const before = group.style.cssText;
    group.style.cssText = 'flex: none; width: min-content';
    const narrowest = group.getBoundingClientRect().width;
    group.style.cssText = before;
    return logo + parseFloat(style.columnGap) + narrowest <= inner;
  });

/** The page and `main` do not scroll sideways. */
async function expectNoSidewaysScroll(page: Page) {
  const wide = await page.evaluate(() => {
    const main = document.querySelector('main')!;
    return [
      document.documentElement.scrollWidth - document.documentElement.clientWidth,
      main.scrollWidth - main.clientWidth,
    ];
  });
  expect(wide).toEqual([0, 0]);
}

/** Each word of the chips is in view: it has a box in its chip, and the chip is in the window. */
async function expectEachWordInView(page: Page, texts: string[]) {
  const width = page.viewportSize()!.width;
  for (const chip of await chips(page).all()) {
    const outer = await box(chip);
    expect(outer.x).toBeGreaterThanOrEqual(0);
    expect(outer.x + outer.width).toBeLessThanOrEqual(width);
  }
  for (const text of texts) {
    const word = bar(page).getByText(text, { exact: true });
    await expect(word, text).toBeVisible();
    const inner = await box(word);
    const outer = await box(word.locator('xpath=ancestor::p'));
    expect(inner.x, text).toBeGreaterThanOrEqual(outer.x);
    expect(inner.x + inner.width, text).toBeLessThanOrEqual(outer.x + outer.width + 0.5);
    expect(inner.y, text).toBeGreaterThanOrEqual(outer.y);
    expect(inner.y + inner.height, text).toBeLessThanOrEqual(outer.y + outer.height + 0.5);
  }
}

const BOTH = [NOTE_SEEN, goalOf(20), ...TWELVE_DAYS, ...answersAt(14, jan(10, 9))];
const BOTH_WORDS = ['12 days', 'practiced', 'in a row', '14 of 20', 'answers today'];

test.describe('the chips on a phone', () => {
  test('with the goal Off at 360 px, the top bar keeps its height and the chip has its wide form', async ({
    page,
  }) => {
    await start(page, [NOTE_SEEN, ...TWELVE_DAYS]);
    await expectWords(dayChip(page), '12 days practiced, 5 in a row');
    expect(await barHeight(page)).toBe(60);
    // "practiced" is beside "12 days", and the streak has its own line.
    const days = await box(dayChip(page).getByText('12 days'));
    const practiced = await box(dayChip(page).getByText('practiced'));
    const row = await box(dayChip(page).locator('.k'));
    expect(practiced.x).toBeGreaterThan(days.x + days.width);
    expect(lineBelow(row, practiced)).toBe(true);
    // The middle dot is for the desktop form only.
    await expect(dayChip(page).locator('.sep')).toBeHidden();
    // The chips are at the right, before "Help".
    const chip = await box(dayChip(page));
    const helpBox = await box(help(page));
    expect(helpBox.x).toBeGreaterThanOrEqual(chip.x + chip.width);
    expect(helpBox.x - (chip.x + chip.width)).toBeLessThan(8);
    await expectEachWordInView(page, ['12 days', 'practiced', 'in a row']);
    await expectNoSidewaysScroll(page);
  });

  test('before the next practice, the chip has its one-fact form', async ({ page }) => {
    await start(page, [NOTE_SEEN, ...practiceOn(1, 2, 3)]);
    await expectWords(dayChip(page), '3 days practiced');
    const days = await box(dayChip(page).getByText('3 days'));
    const practiced = await box(dayChip(page).getByText('practiced'));
    expect(lineBelow(practiced, days)).toBe(true);
    expect(await barHeight(page)).toBe(60);
  });

  test('with the goal on at 360 px, the 2 chips are in one row in their narrow forms', async ({
    page,
  }) => {
    await start(page, BOTH);
    await expect(chips(page)).toHaveCount(2);
    const [day, goal] = [await box(dayChip(page)), await box(goalChip(page))];
    expect(Math.round(goal.y)).toBe(Math.round(day.y));
    expect(goal.x).toBeGreaterThanOrEqual(day.x + day.width);
    // Each chip has 3 lines: "practiced" and "today" are on their own lines.
    const practiced = await box(dayChip(page).getByText('practiced'));
    const days = await box(dayChip(page).getByText('12 days'));
    expect(lineBelow(practiced, days)).toBe(true);
    expect(Math.round(day.height)).toBe(59);
    expect(Math.round(goal.height)).toBe(59);
    expect(await barHeight(page)).toBe(75);
    await expectEachWordInView(page, BOTH_WORDS);
    await expectNoSidewaysScroll(page);
  });

  test('at 320 px, the goal chip goes below the day chip, and "Help" stays after the group', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 320, height: 740 });
    await start(page, BOTH);
    const [day, goal] = [await box(dayChip(page)), await box(goalChip(page))];
    expect(goal.y).toBeGreaterThanOrEqual(day.y + day.height);
    // Each chip has its wide form: 2 lines.
    expect(Math.round(day.height)).toBe(44);
    expect(Math.round(goal.height)).toBe(44);
    expect(await barHeight(page)).toBe(109);
    // "Help" is at the right of the column of chips, in the bar.
    const helpBox = await box(help(page));
    expect(helpBox.x).toBeGreaterThanOrEqual(Math.max(day.x + day.width, goal.x + goal.width));
    expect(helpBox.x + helpBox.width).toBeLessThanOrEqual(320);
    await expectEachWordInView(page, BOTH_WORDS);
    await expectNoSidewaysScroll(page);
  });

  test('on the first day at 320 px with 130% text, nothing scrolls sideways', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 740 });
    await start(page, [goalOf(20), ...answersAt(3, jan(10, 9))]);
    await textSize(page, 130);
    await expectWords(dayChip(page), '1 day practiced, 1 in a row');
    await expectWords(goalChip(page), '3 of 20 answers today');
    await expect(note(page)).toBeVisible();
    await expectEachWordInView(page, [
      '1 day',
      'practiced',
      'in a row',
      '3 of 20',
      'answers today',
    ]);
    await expectNoSidewaysScroll(page);
    const noteBox = await box(note(page));
    expect(noteBox.x).toBeGreaterThanOrEqual(0);
    expect(noteBox.x + noteBox.width).toBeLessThanOrEqual(320);
  });

  test('at 360 px with 200% text, the chips are in a column, beside the logo if they fit there, and "Help" is after them', async ({
    page,
  }) => {
    await start(page, BOTH);
    await textSize(page, 200);
    await expect(page.locator('.shell')).toHaveAttribute('data-pinned', 'false');
    const [day, goal] = [await box(dayChip(page)), await box(goalChip(page))];
    const logo = await box(bar(page).locator('.brand'));
    const helpBox = await box(help(page));
    expect(goal.y).toBeGreaterThanOrEqual(day.y + day.height);
    // The width of a text depends on the font of the device: the font of the CI runner is wider
    // than that of Windows. So the page says if the column fits beside the logo tile.
    if (await chipsFitBesideLogo(page)) {
      expect(day.x).toBeGreaterThanOrEqual(logo.x + logo.width);
      expect(day.y).toBeLessThan(logo.y + logo.height);
    } else {
      // The column has its own lines, below the logo tile. No part covers another part.
      expect(day.y).toBeGreaterThanOrEqual(logo.y + logo.height);
    }
    expect(comesAfter(helpBox, day)).toBe(true);
    expect(comesAfter(helpBox, goal)).toBe(true);
    await expectEachWordInView(page, BOTH_WORDS);
    await expectNoSidewaysScroll(page);
    // The keyboard order does not change: no chip is a stop.
    await expect(bar(page).locator('.stat [tabindex], .stat a, .stat button')).toHaveCount(0);
  });

  test('at 320 px with 200% text, each word of the chips and the note is in view, and nothing scrolls sideways', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 320, height: 740 });
    await start(page, [goalOf(20), ...TWELVE_DAYS, ...answersAt(14, jan(10, 9))]);
    await textSize(page, 200);
    await expect(page.locator('.shell')).toHaveAttribute('data-pinned', 'false');
    await expectWords(dayChip(page), '12 days practiced, 5 in a row');
    await expectWords(goalChip(page), '14 of 20 answers today');
    const [day, goal] = [await box(dayChip(page)), await box(goalChip(page))];
    const helpBox = await box(help(page));
    // The order in view is the day chip, the goal chip, "Help". The test does not assume the
    // width of a text, so it does not say which parts share a line.
    expect(comesAfter(goal, day)).toBe(true);
    expect(comesAfter(helpBox, day)).toBe(true);
    expect(comesAfter(helpBox, goal)).toBe(true);
    expect(helpBox.x).toBeGreaterThanOrEqual(0);
    expect(helpBox.x + helpBox.width).toBeLessThanOrEqual(320);
    await expectEachWordInView(page, BOTH_WORDS);
    await expectNoSidewaysScroll(page);
    await expect(note(page)).toBeVisible();
    const noteBox = await box(note(page));
    expect(noteBox.x).toBeGreaterThanOrEqual(0);
    expect(noteBox.x + noteBox.width).toBeLessThanOrEqual(320);
    // The keyboard order does not change: in the top bar, only "Help" is a stop.
    await expect(bar(page).locator('a, button, [tabindex]')).toHaveCount(1);
    await help(page).focus();
    await expect(help(page)).toBeFocused();
  });
});

test.describe('the chips on desktop', () => {
  test.use({ viewport: DESKTOP });

  test('each chip is one line, with a middle dot that a screen reader does not read', async ({
    page,
  }) => {
    await start(page, BOTH);
    await expectWords(dayChip(page), '12 days practiced, 5 in a row');
    await expectWords(goalChip(page), '14 of 20 answers today');
    await expect(dayChip(page)).toContainText('practiced, · 5 in a row');
    await expect(dayChip(page).locator('.sep')).toBeVisible();
    const [day, goal] = [await box(dayChip(page)), await box(goalChip(page))];
    expect(Math.round(day.height)).toBe(44);
    expect(Math.round(goal.height)).toBe(44);
    expect(Math.round(goal.y)).toBe(Math.round(day.y));
    const helpBox = await box(help(page));
    expect(helpBox.x).toBeGreaterThanOrEqual(goal.x + goal.width);
    // The logo tile is in the rail, so the top bar starts with the chips.
    await expect(bar(page).locator('.brand')).toHaveCount(0);
    await expectNoSidewaysScroll(page);
  });
});

// --- Accessibility checks ----------------------------------------------------------------------

for (const colorScheme of ['light', 'dark'] as const) {
  test(`axe finds no violations with the chips, the note and the "Today" card, in the ${colorScheme} theme`, async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' });
    await start(page, [goalOf(20), ...TWELVE_DAYS, ...answersAt(14, jan(10, 9))]);
    await expect(chips(page)).toHaveCount(2);
    await expect(note(page)).toBeVisible();
    await expectNoViolations(page);
    // Desktop has the card, with its 2 rows and its last line.
    await page.setViewportSize(DESKTOP);
    await expect(dayChip(page).locator('.sep')).toBeVisible();
    await expect(goalRow(page)).toBeVisible();
    await expect(dayRow(page)).toBeVisible();
    await expect(lastLine(page)).toBeVisible();
    await expectNoViolations(page);
  });
}

test.describe('with forced colors', () => {
  test('each chip and the note have an edge, the flower is hidden and the words carry each count', async ({
    page,
  }) => {
    await page.emulateMedia({ forcedColors: 'active' });
    await start(page, [goalOf(20), ...TWELVE_DAYS, ...answersAt(14, jan(10, 9))]);
    const system = await systemColors(page);
    for (const part of [dayChip(page), goalChip(page), note(page)]) {
      await expect(part).toHaveCSS('border-top-color', system.CanvasText);
      await expect(part).toHaveCSS('border-top-style', 'solid');
      await expect(part).not.toHaveCSS('border-top-width', '0px');
      await expect(part).toHaveCSS('color', system.CanvasText);
    }
    // The flower has the color of the page, so it does not show.
    await expect(dayChip(page).locator('.small-flower')).toHaveCSS('fill', system.Canvas);
    await expect(note(page).locator('.small-flower')).toHaveCSS('fill', system.Canvas);
    await expect(goalChip(page).locator('.track')).toHaveCSS('stroke', system.GrayText);
    await expect(goalChip(page).locator('.fill')).toHaveCSS('stroke', system.Highlight);
    await expectWords(dayChip(page), '12 days practiced, 5 in a row');
    await expectWords(goalChip(page), '14 of 20 answers today');
    await expectEachWordInView(page, BOTH_WORDS);
  });
});

// --- The "Today" card --------------------------------------------------------------------------

const goodToKnow = (page: Page) => page.getByRole('heading', { name: 'Good to know' });

/** The motions of the card: the numbers, the words and the flower. */
const ofCard = (motions: Motion[]) =>
  motions.filter(({ on }) => /^(span\.(new|old)\.card|span\.tail|svg\.day-flower)/.test(on));
/** The tag and the first class of each part that moved, in the order of the alphabet. */
const parts = (motions: Motion[]) =>
  motions.map(({ on }) => on.split('.').slice(0, 2).join('.')).sort();

/** `inner` is in `outer`. The boxes of a text can differ by a part of a px. */
const isIn = (inner: Box, outer: Box) =>
  inner.x >= outer.x - 0.5 &&
  inner.x + inner.width <= outer.x + outer.width + 0.5 &&
  inner.y >= outer.y - 0.5 &&
  inner.y + inner.height <= outer.y + outer.height + 0.5;

/**
 * The size of the card, and the place of `part` in it. The page comes in from the side while a
 * motion is held, so the place in the window is not the same before and after.
 */
async function cardLayout(page: Page, part: Locator) {
  const [outer, inner] = [await box(card(page)), await box(part)];
  const values = [outer.width, outer.height, inner.x - outer.x, inner.y - outer.y, inner.width];
  return values.map((value) => Math.round(value * 10) / 10);
}

/** The test course has 4 lessons, and these events have 1 of them done and 1 item in review. */
const CARD_LAST = '1 item in review, 1 of 4 lessons done';
const HIDE_DAYS: Seed = {
  type: 'setting.changed',
  payload: { showDayCount: false },
  at: jan(-30),
};

test.describe('the "Today" card on desktop', () => {
  test.use({ viewport: DESKTOP });

  test('has the title, the goal row, the day row and the last line, with the numbers of the chips', async ({
    page,
  }) => {
    await start(page, BOTH);
    // The card is a section, and its name is its title.
    const region = page.getByRole('region', { name: 'Today' });
    await expect(region).toBeVisible();
    await expect(region).toHaveCount(1);
    const title = region.getByRole('heading', { level: 2, name: 'Today' });
    await expect(title).toBeVisible();
    await expectWords(goalRow(page), '14 of 20 answers today');
    await expectWords(dayRow(page), '12 days practiced, 5 in a row');
    await expectWords(lastLine(page), CARD_LAST);
    // The middle dot is in view, and a screen reader does not read it.
    await expect(lastLine(page)).toContainText('1 item in review, · 1 of 4 lessons done');
    await expect(lastLine(page).locator('[aria-hidden="true"]')).toHaveText('·');

    // The card and the chips show the same numbers.
    expect(await words(dayRow(page))).toBe(await words(dayChip(page)));
    expect(await words(goalRow(page))).toBe(await words(goalChip(page)));

    // The order: the title, the goal row, the day row, the last line.
    const tops = [];
    for (const part of [title, goalRow(page), dayRow(page), lastLine(page)]) {
      tops.push((await box(part)).y);
    }
    expect(tops).toEqual([...tops].sort((a, b) => a - b));
    // The card is in the side column, at the right of the next-lesson card.
    const [side, main] = [await box(card(page)), await box(page.locator('.home-main'))];
    expect(side.x).toBeGreaterThanOrEqual(main.x + main.width);
    await expect(page.locator('.home-side section.today')).toHaveCount(1);

    // Each drawing is 3.25 rem, and it is centered on the height of its row.
    for (const row of [goalRow(page), dayRow(page)]) {
      const [drawing, text] = [await box(row.locator('svg')), await box(row.locator('.text'))];
      expect([drawing.width, drawing.height]).toEqual([52, 52]);
      expect(text.x).toBeGreaterThanOrEqual(drawing.x + drawing.width);
      expect(
        Math.abs(drawing.y + drawing.height / 2 - (text.y + text.height / 2)),
      ).toBeLessThanOrEqual(1);
      await expect(row.locator('svg')).toHaveAttribute('aria-hidden', 'true');
    }
    // The day row has 3 lines: the days, "practiced" and the streak.
    const lines = [];
    for (const line of ['strong', '.quiet', '.k'])
      lines.push(await box(dayRow(page).locator(line)));
    expect(lineBelow(lines[1]!, lines[0]!)).toBe(true);
    expect(lineBelow(lines[2]!, lines[1]!)).toBe(true);
    await expect(dayRow(page).locator('strong')).toHaveCSS('font-size', '28px');
    await expect(goalRow(page).locator('strong')).toHaveCSS('font-size', '28px');

    await expectNoLiveCount(page);
    await expect(card(page).locator('[aria-live], [role], [aria-label], [title]')).toHaveCount(0);
    await expectNoSidewaysScroll(page);
  });

  test('the Tab key does not stop in the card: no part is a control', async ({ page }) => {
    await start(page, BOTH);
    await expect(card(page)).toBeVisible();
    await expect(
      card(page).locator('a, button, input, select, textarea, summary, [tabindex]'),
    ).toHaveCount(0);
    // One round through the page. The focus is never in the card.
    const stops = new Set<string>();
    for (let press = 0; press < 60; press += 1) {
      await page.keyboard.press('Tab');
      const stop = await page.evaluate(() => {
        const active = document.activeElement;
        return {
          inCard: !!active?.closest('.today'),
          name: `${active?.localName}: ${active?.textContent?.trim().slice(0, 30)}`,
        };
      });
      expect(stop.inCard, stop.name).toBe(false);
      stops.add(stop.name);
    }
    // The round went through the page: it has the places and the helper switches.
    expect(stops.size).toBeGreaterThan(6);
  });

  test('is on Learn only, and only with the side column: not on a phone and not at 320 px', async ({
    page,
  }) => {
    await start(page, BOTH);
    await expect(card(page)).toBeVisible();

    await place(page, 'Script').click();
    await expect(h1(page)).toHaveText('Script');
    await expect(content(page)).toBeVisible();
    await expect(chips(page)).toHaveCount(2);
    await expect(card(page)).toHaveCount(0);
    await place(page, 'Dictionary').click();
    await expect(h1(page)).toHaveText('Dictionary');
    await expect(chips(page)).toHaveCount(2);
    await expect(card(page)).toHaveCount(0);
    await place(page, 'Learn').click();
    await expect(h1(page)).toHaveText('Learn');
    await expectWords(dayRow(page), '12 days practiced, 5 in a row');

    // The rail is there from 48 rem, and the side column from 60 rem.
    for (const width of [800, 360, 320]) {
      await page.setViewportSize({ width, height: 740 });
      await expect(card(page)).toHaveCount(0);
      await expect(page.getByRole('heading', { name: 'Today' })).toHaveCount(0);
      await expect(chips(page)).toHaveCount(2);
      await expectNoSidewaysScroll(page);
    }
    await page.setViewportSize(DESKTOP);
    await expectWords(dayRow(page), '12 days practiced, 5 in a row');
    await expectWords(goalRow(page), '14 of 20 answers today');
  });

  test('a new learner sees "Good to know" and no card. After the first lesson, the card is in its place (rows 1 and 44)', async ({
    page,
  }) => {
    await start(page, []);
    await expect(goodToKnow(page)).toBeVisible();
    await expect(card(page)).toHaveCount(0);
    await expect(page.locator('.home-side')).not.toContainText(/\d/);
    expect(await seenRows(page)).toEqual({});

    await link(page, 'Open lesson 1').click();
    await finishCourseLesson(page);
    await expect(content(page)).toBeVisible();
    await expectWords(dayRow(page), '1 day practiced, 1 in a row');
    // The goal is Off: the card has no goal row and no ring.
    await expect(goalRow(page)).toHaveCount(0);
    await expect(card(page).locator('.ring')).toHaveCount(0);
    // The lesson has no answer, so no item is in review: that fact is not in the line.
    await expectWords(lastLine(page), '1 of 4 lessons done');
    await expect(lastLine(page).locator('[aria-hidden="true"]')).toHaveCount(0);
    await expect(card(page)).not.toContainText('0');
    await expect(goodToKnow(page)).toHaveCount(0);
    expect(await words(dayRow(page))).toBe(await words(dayChip(page)));
    await expect.poll(() => seenOnCard(page)).toEqual({ count: 1, start: janDay(10) });
  });

  const STATES: {
    name: string;
    events: Seed[];
    goal: string | null;
    day: string | null;
    /** The day row has the streak. */
    streak: boolean;
  }[] = [
    {
      name: 'with the goal Off, the card has only the day row',
      events: [NOTE_SEEN, ...TWELVE_DAYS, ...answersAt(14, jan(10, 9))],
      goal: null,
      day: '12 days practiced, 5 in a row',
      streak: true,
    },
    {
      name: 'with 0 answers today, the card has no goal row and no empty ring (row 79)',
      events: [NOTE_SEEN, goalOf(20), ...practiceOn(9)],
      goal: null,
      day: '1 day practiced, 1 in a row',
      streak: true,
    },
    {
      name: 'before the next practice, the day row has 2 lines and no zero (row 5)',
      events: [NOTE_SEEN, ...practiceOn(7, 8)],
      goal: null,
      day: '2 days practiced',
      streak: false,
    },
    {
      name: 'with "Show the day count" off, the card has only the goal row (row 76)',
      events: [NOTE_SEEN, HIDE_DAYS, goalOf(20), ...TWELVE_DAYS, ...answersAt(14, jan(10, 9))],
      goal: '14 of 20 answers today',
      day: null,
      streak: false,
    },
  ];
  for (const { name, events, goal, day, streak } of STATES) {
    test(name, async ({ page }) => {
      await start(page, events);
      await expect(card(page)).toBeVisible();
      if (goal) await expectWords(goalRow(page), goal);
      else await expect(card(page).locator('.row.goal, .ring')).toHaveCount(0);
      if (day) await expectWords(dayRow(page), day);
      else await expect(card(page).locator('.row.day, .day-flower')).toHaveCount(0);
      // A row shows when its chip shows.
      await expect(dayChip(page)).toHaveCount(day ? 1 : 0);
      await expect(goalChip(page)).toHaveCount(goal ? 1 : 0);
      if (day) expect(await words(dayRow(page))).toBe(await words(dayChip(page)));
      // The streak leaves no empty place when it does not show.
      if (day && !streak) {
        await expect(dayRow(page).locator('.k, .comma')).toHaveCount(0);
        await expect(card(page)).not.toContainText(/in a row|\b0\b/);
        expect(await seenOnCard(page)).toBeUndefined();
      }
      await expect(card(page).locator('.row')).toHaveCount(goal && day ? 2 : 1);
    });
  }

  test('with each part off, there is no card and no empty box', async ({ page }) => {
    await start(page, [NOTE_SEEN, HIDE_DAYS, ...TWELVE_DAYS, ...answersAt(14, jan(10, 9))]);
    await expect(chips(page)).toHaveCount(0);
    await expect(card(page)).toHaveCount(0);
    await expect(page.getByRole('heading', { name: 'Today' })).toHaveCount(0);
    // The learner is not new, so "Good to know" is not there either.
    await expect(goodToKnow(page)).toHaveCount(0);
    await expect(page.locator('.home-side .plain-card')).toHaveCount(0);
    expect(await seenRows(page)).toEqual({});
  });

  test('with no network, the card shows its counts and saves the seen streak (row 83)', async ({
    page,
    context,
  }) => {
    await page.clock.setFixedTime(NOW);
    await openHome(page);
    await waitForServiceWorker(page);
    await seed(page, [DONE, ...BOTH]);
    await context.setOffline(true);
    await reload(page);
    await expectWords(goalRow(page), '14 of 20 answers today');
    await expectWords(dayRow(page), '12 days practiced, 5 in a row');
    await expectWords(lastLine(page), CARD_LAST);
    await expect.poll(() => seenOnCard(page)).toEqual({ count: 5, start: janDay(6) });
  });

  test('at 200% text, each word is in the card and nothing scrolls sideways', async ({ page }) => {
    // 128 days in a row up to today, and 15 days before them: 143 days practiced.
    const row128 = Array.from({ length: 128 }, (_, i) => 10 - i);
    const before = Array.from({ length: 15 }, (_, i) => -150 + 2 * i);
    await start(page, [
      NOTE_SEEN,
      goalOf(20),
      ...practiceOn(...before, ...row128),
      ...answersAt(14, jan(10, 9)),
    ]);
    await textSize(page, 200);
    await expectWords(dayRow(page), '143 days practiced, 128 in a row');
    await expectWords(goalRow(page), '14 of 20 answers today');
    await expectNoSidewaysScroll(page);
    const outer = await box(card(page));
    expect(isIn(outer, await box(page.locator('.home-side')))).toBe(true);
    for (const part of await card(page).locator('h2, svg, strong, .quiet, .k, .fact').all()) {
      await expect(part).toBeVisible();
      expect(isIn(await box(part), outer), (await part.textContent()) ?? '').toBe(true);
    }
    // No text is on top of a drawing.
    for (const row of [goalRow(page), dayRow(page)]) {
      const [drawing, text] = [await box(row.locator('svg')), await box(row.locator('.text'))];
      const beside = text.x >= drawing.x + drawing.width;
      const below = text.y >= drawing.y + drawing.height;
      expect(beside || below).toBe(true);
    }
  });

  for (const colorScheme of ['light', 'dark'] as const) {
    test(`axe finds no violations with the card at rest, in the ${colorScheme} theme`, async ({
      page,
    }) => {
      await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' });
      await start(page, BOTH);
      await expect(card(page)).toBeVisible();
      await expectNoViolations(page);
    });
  }

  test('with forced colors, the card has an edge, the flower is an outline and the words carry each count', async ({
    page,
  }) => {
    await page.emulateMedia({ forcedColors: 'active' });
    await start(page, BOTH);
    const system = await systemColors(page);
    await expect(card(page)).toHaveCSS('border-top-color', system.CanvasText);
    await expect(card(page)).toHaveCSS('border-top-style', 'solid');
    await expect(card(page)).not.toHaveCSS('border-top-width', '0px');
    for (const text of ['h2', '.row.goal strong', '.row.day strong', '.quiet', '.k', '.last']) {
      await expect(card(page).locator(text).first(), text).toHaveCSS('color', system.CanvasText);
    }
    // The flower: no fill shows, and each petal and the center have a line.
    for (const shape of ['.outer ellipse', '.second ellipse', '.inner ellipse', '.center']) {
      const part = card(page).locator(`.day-flower ${shape}`).first();
      await expect(part, shape).toHaveCSS('fill', system.Canvas);
      await expect(part, shape).toHaveCSS('stroke', system.CanvasText);
    }
    // The ring is as in the goal chip.
    await expect(goalRow(page).locator('.track')).toHaveCSS('stroke', system.GrayText);
    await expect(goalRow(page).locator('.fill')).toHaveCSS('stroke', system.Highlight);
    await expectWords(goalRow(page), '14 of 20 answers today');
    await expectWords(dayRow(page), '12 days practiced, 5 in a row');
    await expectWords(lastLine(page), CARD_LAST);
  });
});

test.describe('the "Today" card and the motion of the streak', () => {
  test.use({ viewport: DESKTOP, reducedMotion: 'no-preference' });

  /** The card and the top bar showed 5 in a row from 5 January. */
  const BOTH_SAW_FIVE = { ...SAW_FIVE, seenCard: SAW_FIVE.seen };

  test('at a rise, only the number moves: the old number goes out, and the flower does not turn (row 87)', async ({
    page,
  }) => {
    await watchMotion(page, { hold: true });
    await start(page, SIX_IN_A_ROW, BOTH_SAW_FIVE);

    // The first paint: the 5 is in the box, and the 6 is not in view. The words are in view.
    const old = dayRow(page).locator('.old');
    await expect(old).toHaveText('5');
    await expect(old).toHaveAttribute('aria-hidden', 'true');
    await expect(dayRow(page).locator('.new')).toHaveText('6');
    await expect(dayRow(page).locator('.new')).toHaveCSS('opacity', '0');
    await expect(dayRow(page).locator('.tail')).toHaveCSS('opacity', '1');
    // The text for a screen reader has only the new count, from the first paint.
    await expectWords(dayRow(page), '6 days practiced, 6 in a row');
    await expectNoLiveCount(page);
    // The box cuts the number.
    await expect(dayRow(page).locator('.box')).toHaveCSS('overflow-y', 'clip');
    const held = await cardLayout(page, dayRow(page).locator('.tail'));

    const motions = ofCard(await takeMotions(page));
    const by = (start: string) => motions.find(({ on }) => on.startsWith(start))!;
    expect(parts(motions)).toEqual(['span.new', 'span.old']);
    expect(by('span.old')).toMatchObject({ name: 'to', props: 'opacity transform', duration: 160 });
    expect(by('span.new')).toMatchObject({
      name: 'from',
      props: 'opacity transform',
      duration: 280,
    });
    // The motion starts 5 units after the start of the page view. The new number starts 2 units
    // after the old one, and all ends 0.65 s or less after the start.
    expect(by('span.old').end).toBe(225 + 160);
    expect(by('span.new').end).toBe(315 + 280);
    for (const motion of motions) {
      expect(motion.end, motion.on).toBeLessThanOrEqual(650);
      expect(motion.iterations, motion.on).toBe(1);
    }

    await release(page);
    await expect(old).toHaveCount(0);
    await expect(dayRow(page).locator('.box, .new')).toHaveCount(0);
    await expect(dayRow(page)).not.toContainText('5');
    await expectWords(dayRow(page), '6 days practiced, 6 in a row');
    // The box has the size of the number, so no part of the card moves when the box goes away.
    expect(await cardLayout(page, dayRow(page).locator('.tail'))).toEqual(held);
    await expect.poll(() => seenOnCard(page)).toEqual({ count: 6, start: janDay(5) });
  });

  test('the motion plays one time: at the return to Learn, and not at a reload (rows 59 and 60)', async ({
    page,
  }) => {
    await watchMotion(page);
    const sawOne = { count: 1, start: janDay(9) };
    await start(page, [NOTE_SEEN, ...practiceOn(9)], { seen: sawOne, seenCard: sawOne });
    await expectWords(dayRow(page), '1 day practiced, 1 in a row');
    await motionEnd(page);
    expect(ofCard(await takeMotions(page))).toEqual([]);

    // The first lesson end of the day, then the return to Learn.
    await link(page, 'Open next lesson').click();
    await finishCourseLesson(page, async () => {
      await motionEnd(page);
      await takeMotions(page);
    });
    await expect(content(page)).toBeVisible();
    await expectWords(dayRow(page), '2 days practiced, 2 in a row');
    await expect(dayRow(page).locator('.old, .box')).toHaveCount(0);
    expect(parts(ofCard(await takeMotions(page)))).toEqual(['span.new', 'span.old']);
    await expect.poll(() => seenOnCard(page)).toEqual({ count: 2, start: janDay(9) });

    await reload(page);
    await expectWords(dayRow(page), '2 days practiced, 2 in a row');
    await page.waitForTimeout(700);
    expect(ofCard(await takeMotions(page))).toEqual([]);
  });

  test('after a page load of Script, the motion plays one time at the first page view of Learn', async ({
    page,
  }) => {
    await watchMotion(page);
    await page.clock.setFixedTime(NOW);
    await openHome(page);
    await seed(page, [DONE, ...SIX_IN_A_ROW], BOTH_SAW_FIVE);
    await page.goto('/script');
    await expect(h1(page)).toHaveText('Script');
    await expect(content(page)).toBeVisible({ timeout: 30_000 });
    // Script has the chips and no card. The top bar saves its count, and the card keeps its own.
    await expectWords(dayChip(page), '6 days practiced, 6 in a row');
    await expect(card(page)).toHaveCount(0);
    await expect.poll(() => seenInBar(page)).toEqual({ count: 6, start: janDay(5) });
    expect(await seenOnCard(page)).toEqual({ count: 5, start: janDay(5) });
    await motionEnd(page);
    expect(ofCard(await takeMotions(page))).toEqual([]);

    // Learn and Script are one page: the place changes with no load, and a page view starts.
    await place(page, 'Learn').click();
    await expect(h1(page)).toHaveText('Learn');
    await expectWords(dayRow(page), '6 days practiced, 6 in a row');
    await expect(dayRow(page).locator('.old, .box')).toHaveCount(0);
    expect(parts(ofCard(await takeMotions(page)))).toEqual(['span.new', 'span.old']);
    await expect.poll(() => seenOnCard(page)).toEqual({ count: 6, start: janDay(5) });
  });

  test('after a break only the 1 comes in, and no element has the old count (row 52)', async ({
    page,
  }) => {
    await watchOldNumbers(page);
    await watchMotion(page, { hold: true });
    // 5 in a row from 3 January, then no practice on 8 and 9 January.
    const sawFive = { count: 5, start: janDay(3) };
    await start(page, [NOTE_SEEN, ...practiceOn(3, 4, 5, 6, 7, 10)], {
      seen: sawFive,
      seenCard: sawFive,
    });
    await expectWords(dayRow(page), '6 days practiced, 1 in a row');
    // The first paint keeps the place of the streak, and nothing of it is in view.
    await expect(dayRow(page).locator('.new')).toHaveCSS('opacity', '0');
    await expect(dayRow(page).locator('.tail')).toHaveCSS('opacity', '0');
    // Not in view, not in the markup and not in a name.
    await expect(card(page)).not.toContainText('5');
    await expect(card(page).locator('.old')).toHaveCount(0);
    await expect(card(page).locator('[aria-label], [title]')).toHaveCount(0);
    const held = await cardLayout(page, dayRow(page).locator('.tail'));
    expect(parts(ofCard(await takeMotions(page)))).toEqual(['span.new', 'span.tail']);

    await release(page);
    await expect(dayRow(page).locator('.box')).toHaveCount(0);
    await expect(dayRow(page).locator('.tail')).toHaveCSS('opacity', '1');
    await expect(card(page)).not.toContainText('5');
    // The place was kept, so no part moved when the streak came in.
    expect(await cardLayout(page, dayRow(page).locator('.tail'))).toEqual(held);
    await expectNoLiveCount(page);
    expect(await oldNumbers(page)).toEqual([]);
  });

  test('a card that comes later in its page view shows the count with no motion, and saves it', async ({
    page,
  }) => {
    // The page view starts in a window with no side column.
    await page.setViewportSize(PHONE);
    await watchMotion(page);
    await start(page, SIX_IN_A_ROW, BOTH_SAW_FIVE);
    await expectWords(dayChip(page), '6 days practiced, 6 in a row');
    await expect.poll(() => seenInBar(page)).toEqual({ count: 6, start: janDay(5) });
    // A place that does not show saves nothing.
    expect(await seenOnCard(page)).toEqual({ count: 5, start: janDay(5) });
    await motionEnd(page);
    await takeMotions(page);

    await page.setViewportSize(DESKTOP);
    await expectWords(dayRow(page), '6 days practiced, 6 in a row');
    await expect(dayRow(page).locator('.old, .new, .box')).toHaveCount(0);
    await page.waitForTimeout(700);
    expect(ofCard(await takeMotions(page))).toEqual([]);
    await expect.poll(() => seenOnCard(page)).toEqual({ count: 6, start: janDay(5) });
  });
});

test('on desktop with reduced motion, the card shows the new count at once and the motion does not play later (rows 62 and 88)', async ({
  page,
}) => {
  await page.setViewportSize(DESKTOP);
  await watchOldNumbers(page);
  await watchMotion(page);
  await start(page, SIX_IN_A_ROW, { ...SAW_FIVE, seenCard: SAW_FIVE.seen });
  await expectWords(dayRow(page), '6 days practiced, 6 in a row');
  await expect(dayRow(page).locator('.box, .new, .old')).toHaveCount(0);
  await expect(dayRow(page)).not.toContainText('5');
  await expect.poll(() => seenOnCard(page)).toEqual({ count: 6, start: janDay(5) });
  expect(ofCard(await takeMotions(page))).toEqual([]);

  // The device stops asking for reduced motion: the count that showed has no motion.
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await reload(page);
  await expectWords(dayRow(page), '6 days practiced, 6 in a row');
  await page.waitForTimeout(700);
  expect(ofCard(await takeMotions(page))).toEqual([]);
  expect(await oldNumbers(page)).toEqual([]);
});

test.describe('the "Today" card with the sync API', () => {
  // So that `page.route` sees the requests to the API and for the chunks.
  test.use({ viewport: DESKTOP, serviceWorkers: 'block', reducedMotion: 'no-preference' });

  test('before the first sync ends, there is no card and nothing is saved. Then the next page view has it (rows 96 and 98)', async ({
    page,
  }) => {
    await answer(page, 'session', 200, SESSION);
    await page.clock.setFixedTime(NOW);
    const server = await serveHeldSync(page);
    server.hold();
    await openHome(page);
    await link(page, 'Open lesson 1').click();
    await finishCourseLesson(page);
    await expect(content(page)).toBeVisible();
    await expect(chips(page)).toHaveCount(0);
    await expect(card(page)).toHaveCount(0);
    expect(await seenRows(page)).toEqual({});

    // The first sync ends while Learn is in view, and it brings no event: Learn does not change.
    server.release();
    await synced(page);
    await expect(chips(page)).toHaveCount(0);
    await expect(card(page)).toHaveCount(0);
    expect(await seenRows(page)).toEqual({});

    await place(page, 'Script').click();
    await expect(h1(page)).toHaveText('Script');
    await expectWords(dayChip(page), '1 day practiced, 1 in a row');
    await place(page, 'Learn').click();
    await expect(h1(page)).toHaveText('Learn');
    await expectWords(dayRow(page), '1 day practiced, 1 in a row');
    await expect.poll(() => seenOnCard(page)).toEqual({ count: 1, start: janDay(10) });
  });

  test('a count that a sync changes in view shows with no motion and with no live region, also at the next page view (rows 61 and 89)', async ({
    page,
    context,
  }) => {
    await answer(page, 'session', 200, SESSION);
    await page.clock.setFixedTime(NOW);
    await watchOldNumbers(page);
    await watchMotion(page);
    const server = await serveHeldSync(page);
    await openHome(page);
    await synced(page);
    const sawOne = { count: 1, start: janDay(9) };
    await seed(page, [DONE, NOTE_SEEN, ...practiceOn(9)], {
      synced: false,
      seen: sawOne,
      seenCard: sawOne,
    });
    await reload(page);
    await expectWords(dayRow(page), '1 day practiced, 1 in a row');
    await motionEnd(page);
    await takeMotions(page);

    // The learner practiced today on another device: the same streak, 1 more day.
    server.fromOtherDevice(lessonAt(jan(10, 9)));
    await syncNow(context);
    await expectWords(dayRow(page), '2 days practiced, 2 in a row');
    expect(await words(dayRow(page))).toBe(await words(dayChip(page)));
    await page.waitForTimeout(700);
    expect(ofCard(await takeMotions(page))).toEqual([]);
    await expectNoLiveCount(page);
    await expect.poll(() => seenOnCard(page)).toEqual({ count: 2, start: janDay(9) });

    // The next page view of Learn.
    await place(page, 'Script').click();
    await expect(h1(page)).toHaveText('Script');
    await place(page, 'Learn').click();
    await expect(h1(page)).toHaveText('Learn');
    await expectWords(dayRow(page), '2 days practiced, 2 in a row');
    await page.waitForTimeout(700);
    expect(ofCard(await takeMotions(page))).toEqual([]);
    expect(await oldNumbers(page)).toEqual([]);
  });

  test('a page view with no chips has no card: the code of the chips arrived after the content', async ({
    page,
  }) => {
    await page.clock.setFixedTime(NOW);
    await openHome(page);
    await seed(page, [DONE, NOTE_SEEN, ...practiceOn(9, 10)]);
    const letGo = await holdRequests(page, CHIPS_CODE);
    await reload(page);
    await expect(h1(page)).toHaveText('Learn');
    await expect(chips(page)).toHaveCount(0);
    await expect(card(page)).toHaveCount(0);

    // The code arrives while Learn is in view. Learn does not change, and nothing is saved.
    const arrived = chipsCodeResponse(page);
    letGo();
    await chipsCodeRan(page, arrived);
    await expect(chips(page)).toHaveCount(0);
    await expect(card(page)).toHaveCount(0);
    expect(await seenRows(page)).toEqual({});

    await place(page, 'Script').click();
    await expect(h1(page)).toHaveText('Script');
    await expectWords(dayChip(page), '2 days practiced, 2 in a row');
    await place(page, 'Learn').click();
    await expect(h1(page)).toHaveText('Learn');
    await expectWords(dayRow(page), '2 days practiced, 2 in a row');
    expect(await words(dayRow(page))).toBe(await words(dayChip(page)));
  });
});

// --- The group "Motivation" of Settings ---------------------------------------------------------

const DAILY_GOAL_HINT =
  'Counts the answers that you give each day. Nothing happens when you miss the goal. “Off” hides the goal at the top, on the “Today” card on desktop, and at the end of a lesson or a short review. Saved with your progress.';
const SHOW_DAY_COUNT_HINT =
  'Counts the days on which you answered 1 item or more, and the days in a row up to today. Turn this off to hide the 2 counts at the top, on the “Today” card on desktop, and after a lesson or a short review. The app sends no reminders. Saved with your progress.';

/** The headings of the groups of Settings, in the order of the page. */
const groupNames = (page: Page) =>
  page.locator('main').getByRole('heading', { level: 2 }).allInnerTexts();

/** The group has the settings of this device: its controls are available. */
const settingsShown = (page: Page) => expect(showDays(page)).toBeEnabled();

/** Opens Settings from the place "You", as a learner does. */
async function openSettings(page: Page) {
  await you(page).click();
  await expect(h1(page)).toHaveText('You');
  await link(page, 'Settings').click();
  await expect(h1(page)).toHaveText('Settings');
  await settingsShown(page);
}

/** A cold start on Settings. */
async function loadSettings(page: Page) {
  await page.goto('/settings');
  await expect(h1(page)).toHaveText('Settings');
  await settingsShown(page);
}

/** From a main page to Learn, up to its content. */
async function openLearn(page: Page) {
  await place(page, 'Learn').click();
  await expect(h1(page)).toHaveText('Learn');
  await expect(content(page)).toBeVisible();
}

/** The lines of the day counts at an end, and the text "Welcome back.". */
const endGoalLine = (page: Page) => page.locator('main li.goal');
const endDayLine = (page: Page) => page.locator('main li.day');
const endRegion = (page: Page) => page.locator('main .end [role="status"]');
const welcomeBack = (page: Page) => page.getByText('Welcome back.');
/** Longer than the wait of the app before it writes the status region of an end (150 ms). */
const NO_TEXT_MS = 600;

/**
 * The next lesson of the test course, from Learn to its end and back to Learn. `atEnd` runs on the
 * end screen. A lesson of this course has no quiz, so it adds no answer.
 */
async function nextLesson(page: Page, atEnd: () => Promise<unknown>) {
  await link(page, 'Open next lesson').click();
  await finishCourseLesson(page, atEnd);
  await expect(content(page)).toBeVisible();
}

test.describe('the group "Motivation" of Settings', () => {
  test('is after "Sync", and it has the 2 controls with the hints of the standard. A new learner has the goal Off (row 71)', async ({
    page,
  }) => {
    await start(page, []);
    await openSettings(page);
    const groups = await groupNames(page);
    expect(groups.indexOf('Motivation')).toBe(groups.indexOf('Sync') + 1);
    expect(groups.indexOf('Motivation')).toBeLessThan(groups.indexOf('Account'));

    await expect(goalGroup(page).getByRole('radio')).toHaveCount(4);
    await expect(goalGroup(page).locator('label')).toHaveText([
      'Off',
      '10 answers',
      '20 answers',
      '30 answers',
    ]);
    await expect(goalChoice(page, 'Off')).toBeChecked();
    await expect(showDays(page)).toBeChecked();
    // One control for the days practiced and the days in a row: the streak has none of its own.
    await expect(motivation(page).getByRole('checkbox')).toHaveCount(1);
    await expect(motivation(page)).not.toContainText(/streak/i);
    // The hint of each setting is the description of its control.
    await expect(goalGroup(page)).toHaveAccessibleDescription(DAILY_GOAL_HINT);
    await expect(showDays(page)).toHaveAccessibleDescription(SHOW_DAY_COUNT_HINT);
    await expect(motivation(page).getByText(DAILY_GOAL_HINT)).toBeVisible();
    await expect(motivation(page).getByText(SHOW_DAY_COUNT_HINT)).toBeVisible();
    // The row of a choice is the target, and it has the smallest size of a target.
    for (const row of await goalGroup(page).locator('label').all()) {
      const { width, height } = await box(row);
      expect(Math.min(width, height)).toBeGreaterThanOrEqual(44);
    }
    expect((await box(showDays(page).locator('xpath=..'))).height).toBeGreaterThanOrEqual(44);
    // A page view of Settings writes nothing.
    expect(await settings(page)).toEqual([]);
  });

  test('a learner with practice and no choice has the goal Off, and a choice stays after a reload (rows 71 and 74)', async ({
    page,
  }) => {
    await start(page, [NOTE_SEEN, ...TWELVE_DAYS, ...answersAt(14, jan(10, 9))]);
    await expect(goalChip(page)).toHaveCount(0);
    await openSettings(page);
    await expect(goalChoice(page, 'Off')).toBeChecked();
    await expect(showDays(page)).toBeChecked();

    await goalChoice(page, '20 answers').click();
    await expect(goalChoice(page, '20 answers')).toBeChecked();
    await showDays(page).click();
    await expect(showDays(page)).not.toBeChecked();
    // One event for each choice.
    await expectSettings(page, [NOTE_SEEN.payload, { dailyGoal: 20 }, { showDayCount: false }]);

    await page.reload();
    await expect(h1(page)).toHaveText('Settings');
    await settingsShown(page);
    await expect(goalChoice(page, '20 answers')).toBeChecked();
    await expect(showDays(page)).not.toBeChecked();
    expect(await settings(page)).toHaveLength(3);
  });

  test(`at 320 px with 200% text, the keyboard alone makes each choice, and nothing scrolls sideways ${IN_FIREFOX}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 320, height: 740 });
    await start(page, [NOTE_SEEN, ...TWELVE_DAYS]);
    await openSettings(page);
    await textSize(page, 200);
    await expect(page.locator('.shell')).toHaveAttribute('data-pinned', 'false');
    await expectNoSidewaysScroll(page);

    // From the title, the Tab key reaches the radio group: its stop is the choice that shows.
    await h1(page).focus();
    for (let press = 0; press < 12; press += 1) {
      await page.keyboard.press('Tab');
      if (await goalChoice(page, 'Off').evaluate((radio) => radio === document.activeElement))
        break;
    }
    await expect(goalChoice(page, 'Off')).toBeFocused();
    // The focus alone is not a choice.
    expect(await settings(page)).toEqual([NOTE_SEEN.payload]);
    // An arrow key moves the choice.
    await page.keyboard.press('ArrowDown');
    await expect(goalChoice(page, '10 answers')).toBeFocused();
    await expect(goalChoice(page, '10 answers')).toBeChecked();
    await page.keyboard.press('ArrowDown');
    await expect(goalChoice(page, '20 answers')).toBeChecked();
    // The control with the focus is in view. The edge of a box can be a part of a px outside.
    await expect(goalChoice(page, '20 answers')).toBeInViewport({ ratio: 0.95 });
    // The next stop is the check box, and the Space key turns it off.
    await tabTo(page, 'Show the day count');
    await expect(showDays(page)).toBeInViewport({ ratio: 0.95 });
    await page.keyboard.press('Space');
    await expect(showDays(page)).not.toBeChecked();
    // One event for each choice: 10, then 20, then the check box.
    await expectSettings(page, [
      NOTE_SEEN.payload,
      { dailyGoal: 10 },
      { dailyGoal: 20 },
      { showDayCount: false },
    ]);

    // Each word of the group is in the window.
    for (const part of await motivation(page).locator('h2, legend, label, .hint').all()) {
      const { x, width } = await box(part);
      expect(x).toBeGreaterThanOrEqual(0);
      expect(x + width).toBeLessThanOrEqual(320);
    }
    await expectNoSidewaysScroll(page);

    // The choices are those of the next page load.
    await page.reload();
    await expect(h1(page)).toHaveText('Settings');
    await settingsShown(page);
    await expect(goalChoice(page, '20 answers')).toBeChecked();
    await expect(showDays(page)).not.toBeChecked();
  });

  test('with the day count off, "Welcome back." shows, and no note shows and none is saved (rows 42 and 49)', async ({
    page,
  }) => {
    await page.clock.setFixedTime(NOW);
    await openHome(page);
    // Practice on 2 January only: 7 days with no practice before today. The learner did not see
    // the note.
    await seed(page, [DONE, ...practiceOn(2)]);
    await loadSettings(page);
    await showDays(page).click();
    await expect(showDays(page)).not.toBeChecked();

    await openLearn(page);
    await expect(chips(page)).toHaveCount(0);
    await expect(note(page)).toHaveCount(0);
    await nextLesson(page, async () => {
      // The control does not hide the text: it has no count.
      await expect(welcomeBack(page)).toBeVisible();
      await expect(endDayLine(page)).toHaveCount(0);
    });
    await expect(chips(page)).toHaveCount(0);
    await expect(note(page)).toHaveCount(0);
    // The app did not save the note as seen.
    expect(await settings(page)).toEqual([{ showDayCount: false }]);

    // With the day count on again, the note shows: the learner did not see it.
    await openSettings(page);
    await showDays(page).click();
    await expect(showDays(page)).toBeChecked();
    await openLearn(page);
    await expectWords(dayChip(page), '2 days practiced, 1 in a row');
    await expect(note(page)).toBeVisible();
    await expect.poll(() => settings(page)).toContainEqual({ dayNoteSeen: true });
  });

  test('with no network, Settings opens, each choice is saved, and the next page view shows it (row 83)', async ({
    page,
    context,
  }) => {
    await page.clock.setFixedTime(NOW);
    await openHome(page);
    await waitForServiceWorker(page);
    await seed(page, [DONE, NOTE_SEEN, ...TWELVE_DAYS, ...answersAt(14, jan(10, 9))]);
    await context.setOffline(true);
    await reload(page);
    await expectWords(dayChip(page), '12 days practiced, 5 in a row');
    await expect(goalChip(page)).toHaveCount(0);

    await openSettings(page);
    await goalChoice(page, '20 answers').click();
    await showDays(page).click();
    await expect.poll(() => settings(page)).toHaveLength(3);
    await openLearn(page);
    await expectWords(goalChip(page), '14 of 20 answers today');
    await expect(dayChip(page)).toHaveCount(0);

    await reload(page);
    await expectWords(goalChip(page), '14 of 20 answers today');
    await expect(dayChip(page)).toHaveCount(0);
    await openSettings(page);
    await expect(goalChoice(page, '20 answers')).toBeChecked();
    await expect(showDays(page)).not.toBeChecked();
  });

  test('after a sign-out that failed, the group has the choices again, and a choice keeps the other one', async ({
    page,
  }) => {
    await start(page, [NOTE_SEEN, goalOf(20), HIDE_DAYS, ...TWELVE_DAYS]);
    await openSettings(page);
    await expect(goalChoice(page, '20 answers')).toBeChecked();
    await expect(showDays(page)).not.toBeChecked();
    // The sync state loads after the page, and it moves "Sign out" down.
    await expect(page.locator('.syncpanel')).toBeVisible();
    // The device cannot save the sign-out.
    await page.evaluate(() => {
      const put = IDBObjectStore.prototype.put;
      IDBObjectStore.prototype.put = function (...args: Parameters<typeof put>) {
        if (this.name === 'device') throw new DOMException('full', 'QuotaExceededError');
        return put.apply(this, args);
      };
    });
    // Notes each time the check box stops to be available, and each time it is available again.
    await showDays(page).evaluate((control) => {
      const available: boolean[] = [];
      (window as unknown as { otAvailable: boolean[] }).otAvailable = available;
      new MutationObserver(() => available.push(!(control as HTMLInputElement).disabled)).observe(
        control,
        { attributes: true, attributeFilter: ['disabled'] },
      );
    });
    await page.getByRole('button', { name: 'Sign out', exact: true }).click();
    // The app asks first, because the events of the test are not synced.
    const lose = page.getByRole('button', { name: /^Sign out and lose (it|them)$/ });
    const failed = page.getByText('We could not sign you out. Try again.');
    await expect(lose.or(failed)).toBeVisible();
    if (await lose.isVisible()) await lose.click();
    await expect(failed).toBeVisible();

    // The user has a new event log, and the group reads it at once, before the next choice. During
    // that read, the controls are not available. This test does not prove the read that the group
    // starts for its prop `renewed`: another read also runs here, so the test passes without it. The
    // unit test "after a sign-out that failed, the group reads the settings of the new event log"
    // (src/lib/settings/MotivationGroup.svelte.test.ts) fails without that read.
    await expect
      .poll(() =>
        page.evaluate(() => (window as unknown as { otAvailable: boolean[] }).otAvailable),
      )
      .toEqual([false, true]);
    await settingsShown(page);
    await expect(goalChoice(page, '20 answers')).toBeChecked();
    await expect(showDays(page)).not.toBeChecked();
    await goalChoice(page, '10 answers').click();
    await expect(goalChoice(page, '10 answers')).toBeChecked();
    await expect(showDays(page)).not.toBeChecked();
    await expect.poll(() => settings(page)).toContainEqual({ dailyGoal: 10 });
  });
});

test.describe('the 2 controls and the 3 places', () => {
  // The "Today" card is on desktop only.
  test.use({ viewport: DESKTOP });

  test('"Daily goal" shows and hides the goal in the top bar, on the "Today" card and at the lesson end, and a new goal applies to the answers of today (row 80)', async ({
    page,
  }) => {
    test.setTimeout(120_000);
    // A goal of 20, and 14 answers today.
    await start(page, BOTH);
    await expectWords(goalChip(page), '14 of 20 answers today');
    await expectWords(goalRow(page), '14 of 20 answers today');
    await nextLesson(page, async () => {
      // The learner did not reach the goal: no line.
      await expect(endDayLine(page)).toBeVisible();
      await expect(endGoalLine(page)).toHaveCount(0);
    });

    // From 20 to 10: the 3 places have the new goal.
    await openSettings(page);
    await expect(goalChoice(page, '20 answers')).toBeChecked();
    await goalChoice(page, '10 answers').click();
    await expect(goalChoice(page, '10 answers')).toBeChecked();
    await openLearn(page);
    await expectWords(goalChip(page), '14 of 10 answers today');
    await expectWords(goalRow(page), '14 of 10 answers today');
    await nextLesson(page, async () => {
      await expectWords(endGoalLine(page), '14 answers today. You reached your goal of 10.');
    });

    // Off: the goal is in none of the 3 places. The day count stays in each of them.
    await openSettings(page);
    await goalChoice(page, 'Off').click();
    await expect(goalChoice(page, 'Off')).toBeChecked();
    await openLearn(page);
    await expect(goalChip(page)).toHaveCount(0);
    await expect(card(page).locator('.row.goal, .ring')).toHaveCount(0);
    await expectWords(dayChip(page), '12 days practiced, 5 in a row');
    await expectWords(dayRow(page), '12 days practiced, 5 in a row');
    await nextLesson(page, async () => {
      await expect(endDayLine(page)).toBeVisible();
      await expect(endGoalLine(page)).toHaveCount(0);
      await expect(page.locator('main')).not.toContainText(/answers today|goal/);
    });
    await expect.poll(() => settings(page)).toHaveLength(4);
  });

  test('"Show the day count" hides and shows the 2 counts in the top bar, on the "Today" card and at the lesson end, and the goal stays (rows 69 and 76)', async ({
    page,
  }) => {
    test.setTimeout(120_000);
    // A goal of 10, and 14 answers today: each place has the goal and the day count.
    await start(page, [NOTE_SEEN, goalOf(10), ...TWELVE_DAYS, ...answersAt(14, jan(10, 9))]);
    await expectWords(dayChip(page), '12 days practiced, 5 in a row');
    await expectWords(dayRow(page), '12 days practiced, 5 in a row');

    await openSettings(page);
    await showDays(page).click();
    await expect(showDays(page)).not.toBeChecked();
    await openLearn(page);
    // The top bar and the card: no days practiced and no days in a row. The goal stays.
    await expect(dayChip(page)).toHaveCount(0);
    await expect(bar(page)).not.toContainText(/practiced|in a row/);
    await expect(card(page).locator('.row.day, .day-flower')).toHaveCount(0);
    await expect(card(page).locator('.row')).toHaveCount(1);
    await expectWords(goalChip(page), '14 of 10 answers today');
    await expectWords(goalRow(page), '14 of 10 answers today');
    // The lesson end: no day line, and the status region stays empty. The goal line stays.
    await nextLesson(page, async () => {
      await expectWords(endGoalLine(page), '14 answers today. You reached your goal of 10.');
      await expect(endDayLine(page)).toHaveCount(0);
      await expect(page.locator('main')).not.toContainText(/practiced|in a row/);
      await page.waitForTimeout(NO_TEXT_MS);
      await expect(endRegion(page)).toHaveText('');
    });
    // The end saved no streak as seen.
    expect((await seenRows(page))['streakSeen:end']).toBeUndefined();

    // On again: each of the 3 places has the 2 counts.
    await openSettings(page);
    await showDays(page).click();
    await expect(showDays(page)).toBeChecked();
    await openLearn(page);
    await expectWords(dayChip(page), '12 days practiced, 5 in a row');
    await expectWords(dayRow(page), '12 days practiced, 5 in a row');
    await expect(card(page).locator('.row')).toHaveCount(2);
    await nextLesson(page, async () => {
      await expectWords(endDayLine(page), '12 days practiced, 5 in a row');
      await expectWords(endGoalLine(page), '14 answers today. You reached your goal of 10.');
    });
  });
});

for (const colorScheme of ['light', 'dark'] as const) {
  test(`axe finds no violations in the group "Motivation" of Settings, in the ${colorScheme} theme`, async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' });
    await start(page, BOTH);
    await openSettings(page);
    await goalChoice(page, '10 answers').click();
    await expect(goalChoice(page, '10 answers')).toBeChecked();
    await expectNoViolations(page);
    await page.setViewportSize(DESKTOP);
    await expect(motivation(page)).toBeVisible();
    await expectNoViolations(page);
  });
}

test.describe('the group "Motivation" with the sync API', () => {
  // So that `page.route` sees the requests to the API.
  test.use({ serviceWorkers: 'block' });

  test.beforeEach(async ({ page }) => {
    await answer(page, 'session', 200, SESSION);
    await page.clock.setFixedTime(NOW);
  });

  const account = [DONE, NOTE_SEEN, ...practiceOn(8, 9, 10), ...answersAt(3, jan(10, 9))];

  /** A sign-in on a new device: its first page is Settings, and its first sync did not end. */
  async function openOnNewDevice(page: Page) {
    await serveCourse(page);
    await page.goto('/settings');
    await expect(h1(page)).toHaveText('Settings');
  }

  test('the choices come back after a sign-out and a new sign-in (row 75)', async ({
    page,
    context,
  }) => {
    test.setTimeout(120_000);
    const server = await serveHeldSync(page);
    await answer(page, 'login', 200, SESSION);
    await answer(page, 'logout', 204, {});
    await openHome(page);
    await synced(page);
    await seed(page, account, { synced: false });
    await loadSettings(page);
    await goalChoice(page, '20 answers').click();
    await showDays(page).click();
    await expect(showDays(page)).not.toBeChecked();
    // Each choice is an event of the account.
    await syncNow(context);
    await expect
      .poll(() => server.settings())
      .toEqual([NOTE_SEEN.payload, { dailyGoal: 20 }, { showDayCount: false }]);
    await synced(page);

    // Sign-out removes the data of the user from the device.
    await expect(page.locator('.syncpanel')).toBeVisible();
    await page.getByRole('button', { name: 'Sign out', exact: true }).click();
    await expect(h1(page)).toHaveText('Sign in');
    await page.getByLabel('Username').fill(SESSION.username);
    await page.getByLabel('Password', { exact: true }).fill('correct horse battery');
    await page.getByRole('button', { name: 'Sign in' }).click();
    await settleHome(page);
    await synced(page);

    // After the first sync: the goal is 20, and the day count is off.
    await openSettings(page);
    await expect(goalChoice(page, '20 answers')).toBeChecked();
    await expect(showDays(page)).not.toBeChecked();
    await openLearn(page);
    await expectWords(goalChip(page), '3 of 20 answers today');
    await expect(dayChip(page)).toHaveCount(0);
    // The new sign-in wrote no event of its own.
    expect(server.settings()).toHaveLength(3);
  });

  test('a second device shows the defaults until its first sync ends, and then the choices of the account (rows 94 and 101)', async ({
    page,
  }) => {
    const server = await serveHeldSync(page);
    for (const event of [...account, goalOf(20), HIDE_DAYS]) server.fromOtherDevice(event);
    server.hold();
    await openOnNewDevice(page);
    // The controls do not wait for the sync: they are available, with the defaults.
    await settingsShown(page);
    await expect(goalChoice(page, 'Off')).toBeChecked();
    await expect(goalChoice(page, 'Off')).toBeEnabled();
    await expect(showDays(page)).toBeChecked();
    expect(await settings(page)).toEqual([]);

    server.release();
    await synced(page);
    // The sync brought the values, and the controls show them. The learner set nothing.
    await expect(goalChoice(page, '20 answers')).toBeChecked();
    await expect(showDays(page)).not.toBeChecked();
    expect(server.settings()).toHaveLength(3);

    await place(page, 'Learn').click();
    await settleHome(page);
    await expectWords(goalChip(page), '3 of 20 answers today');
    await expect(dayChip(page)).toHaveCount(0);
    await expect(note(page)).toHaveCount(0);
  });

  test('a goal that the learner sets before the first sync ends wins over the goal of the account (row 100)', async ({
    page,
  }) => {
    const server = await serveHeldSync(page);
    for (const event of [...account, goalOf(10)]) server.fromOtherDevice(event);
    server.hold();
    await openOnNewDevice(page);
    await settingsShown(page);
    await expect(goalChoice(page, 'Off')).toBeChecked();

    await goalChoice(page, '20 answers').click();
    // The control shows 20 at once.
    await expect(goalChoice(page, '20 answers')).toBeChecked();
    await expectSettings(page, [{ dailyGoal: 20 }]);

    server.release();
    await synced(page);
    // After the sync, the goal is 20 on this device and in the account: the latest choice wins.
    await expect(goalChoice(page, '20 answers')).toBeChecked();
    await expect.poll(() => server.settings().at(-1)).toEqual({ dailyGoal: 20 });
    expect(server.settings().filter((payload) => 'dailyGoal' in payload)).toEqual([
      { dailyGoal: 10 },
      { dailyGoal: 20 },
    ]);
    await page.reload();
    await expect(h1(page)).toHaveText('Settings');
    await settingsShown(page);
    await expect(goalChoice(page, '20 answers')).toBeChecked();
  });

  // Chromium gives no `click` for the Space key on the choice that shows, and Firefox gives one.
  // So the case of that key also runs in Firefox.
  for (const [how, mark] of [
    ['a click', ''],
    ['the Space key', ` ${IN_FIREFOX}`],
  ] as const) {
    test(`before the first sync ends, ${how} on the goal that shows is a choice, and it writes one event (row 106)${mark}`, async ({
      page,
    }) => {
      const server = await serveHeldSync(page);
      // The account has the goal 20. This device does not have it yet, so the control shows Off.
      for (const event of [...account, goalOf(20)]) server.fromOtherDevice(event);
      server.hold();
      await openOnNewDevice(page);
      await settingsShown(page);
      await expect(goalChoice(page, 'Off')).toBeChecked();

      if (how === 'a click') await goalChoice(page, 'Off').click();
      else {
        await goalChoice(page, 'Off').focus();
        // The focus alone is not a choice.
        expect(await settings(page)).toEqual([]);
        await page.keyboard.press('Space');
      }
      await expectSettings(page, [{ dailyGoal: 0 }]);
      await expect(goalChoice(page, 'Off')).toBeChecked();

      server.release();
      await synced(page);
      // After the sync, the goal is Off on this device and in the account.
      await expect(goalChoice(page, 'Off')).toBeChecked();
      await expect.poll(() => server.settings().at(-1)).toEqual({ dailyGoal: 0 });
      // One event with the goal 0, and no more.
      expect(server.settings().filter((payload) => 'dailyGoal' in payload)).toEqual([
        { dailyGoal: 20 },
        { dailyGoal: 0 },
      ]);
      const local = (await settings(page)).filter((payload) => payload.dailyGoal === 0);
      expect(local).toHaveLength(1);
    });
  }

  test('a device that synced before shows the day chip until its pull brings the choice of another device (row 105)', async ({
    page,
  }) => {
    const server = await serveHeldSync(page);
    await openHome(page);
    await synced(page);
    await seed(page, [DONE, NOTE_SEEN, ...practiceOn(8, 9, 10)], { synced: false });
    // The learner turned the day count off on another device, and this device did not pull it yet.
    server.fromOtherDevice({ ...HIDE_DAYS, at: jan(10, 11) });
    server.hold();
    await reload(page);
    await expectWords(dayChip(page), '3 days practiced, 3 in a row');

    server.release();
    // The pull ends: the chip goes away, and it leaves no empty group.
    await expect(dayChip(page)).toHaveCount(0);
    await expect(bar(page).locator('.stats')).toHaveCount(0);
    await place(page, 'Script').click();
    await expect(h1(page)).toHaveText('Script');
    await expect(dayChip(page)).toHaveCount(0);
  });
});
