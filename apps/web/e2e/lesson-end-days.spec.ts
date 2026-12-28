// The day counts of the lesson end: the goal line, the day line with the streak, the motion of the
// count, the status region and "Welcome back." (docs/specs/practice-days.md, sections 4 and 5;
// docs/design-standard/components/learning.md, "Lines at an end"). These are the rows of section
// 10 of the spec that name bead 10 with the test "E". The clock of the page is fixed, and the zone
// is UTC: today is 2027-01-10.
import { expect, test, type Page } from '@playwright/test';
import {
  button,
  expectStep,
  finishLesson,
  heading,
  openLesson,
  PASS_RETYPE,
  press,
  scan,
} from './lib/lesson';
import { motionEnd } from './lib/motion';
import { waitForServiceWorker } from './lib/service-worker';
import { E2E_USER } from './lib/signed-in';

test.use({ timezoneId: 'UTC' });

const DAY_MS = 86_400_000;
/** A time in January 2027, UTC. A date of 0 or less is in December 2026. */
const jan = (date: number, hour = 12) => Date.UTC(2027, 0, date, hour);
const TODAY = jan(10);
/** The day number of a date in January 2027 (spec section 2, rule 2). */
const day = (date: number) => Date.UTC(2027, 0, date) / DAY_MS;

const list = (page: Page) => page.locator('main ul.gains');
const lines = (page: Page) => list(page).getByRole('listitem');
const dayLine = (page: Page) => page.locator('main li.day');
/** The text in view of the day line. A screen reader gets its other text (`spoken`). */
const inView = (page: Page) => dayLine(page).locator('.day-facts');
const region = (page: Page) => page.locator('main .end [role="status"]');
const welcome = (page: Page) => page.getByText('Welcome back.');

const NEW_WORDS = '3 new words are now in review';

/**
 * A wait that is longer than the wait of the app before it writes the status region (`ANNOUNCE_MS`
 * in Gains.svelte, 150 ms). A region that is empty after this time gets no text.
 */
const NO_TEXT_MS = 600;

/**
 * The text of each line for a screen reader: no part with `aria-hidden`. The day line has one
 * text for a screen reader, and its parts in view are hidden from it.
 */
const spoken = (page: Page) =>
  lines(page).evaluateAll((items) =>
    items.map((item) => {
      const copy = item.cloneNode(true) as Element;
      copy.querySelectorAll('[aria-hidden="true"]').forEach((part) => part.remove());
      return (copy.textContent ?? '').replace(/\s+/g, ' ').trim();
    }),
  );

interface Seed {
  /** The times of practice before the run: one `lesson.completed` event for each. */
  practiced?: number[];
  /** More answers of today, before the run. */
  answers?: number;
  /** The payloads of `setting.changed` events. */
  settings?: Record<string, unknown>[];
  /** The streak that an end showed last on this device. */
  seen?: { count: number; start: number };
  /** False: no sync of the account ran to its end on this device. */
  synced?: boolean;
}

/** An event as a pull stores it. The IDs sort before each ID that the app makes. */
const pulled = (number: number, type: string, time: number, payload: Record<string, unknown>) => ({
  id: `01900000-0000-7000-8000-${String(number).padStart(12, '0')}`,
  userId: E2E_USER.userId,
  deviceId: 'another-device',
  type,
  v: 1,
  occurredAt: new Date(time).toISOString(),
  payload,
});

/** Practice on a day: the end of a lesson that the installed pack does not have. */
const practice = (number: number, time: number) =>
  pulled(number, 'lesson.completed', time, { lessonId: 'te-lesson-earlier' });

/**
 * Puts events and values into the database of the user, as a sync of an earlier day did. Test
 * data only. The player reads the log again at the lesson end, so a call before that end is in
 * time.
 */
async function seed(
  page: Page,
  { practiced = [], answers = 0, settings = [], seen, synced = true }: Seed,
) {
  const events = [
    ...practiced.map((time, i) => practice(i, time)),
    ...Array.from({ length: answers }, (_, i) =>
      pulled(1000 + i, 'srs.reviewed', TODAY - 3_600_000, {
        itemRef: 'te-kannu',
        quizType: 'recognition',
        promptFacet: 'script',
        answerFacet: 'gloss',
        grade: 'correct',
        lessonId: 'te-lesson-earlier',
      }),
    ),
    ...settings.map((payload, i) => pulled(2000 + i, 'setting.changed', jan(1), payload)),
  ];
  await page.evaluate(
    async ({ events, seen, synced }) => {
      const db = await window.otEventLog!.database();
      await db.events.bulkPut(events);
      if (synced) await db.kv.put({ key: 'lastSuccessAt', value: '2027-01-01T00:00:00.000Z' });
      if (seen) await db.kv.put({ key: 'streakSeen:end', value: seen });
    },
    { events, seen, synced },
  );
}

/** The streak that the device saved for the place `end`. */
const seenAtEnd = (page: Page) =>
  page.evaluate(
    async () => (await (await window.otEventLog!.database()).kv.get('streakSeen:end'))?.value,
  );

/** Opens the fixture lesson on 10 January 2027, with the data of `data` in the log. */
async function openOn(page: Page, data: Seed = {}) {
  await page.clock.setFixedTime(TODAY);
  await openLesson(page);
  await expect(button(page, 'Start lesson')).toBeVisible();
  await seed(page, data);
}

/** What the first render of the end had, and each later change of the status region. */
interface EndWatch {
  first: {
    /** The text of each line for a screen reader. */
    lines: string[];
    /** The text of the status region. Null: the end has no region. */
    region: string | null;
    welcome: boolean;
    /** The old number in the markup, and its `aria-hidden`. */
    old: string | null;
    oldHidden: string | null;
    /** The opacity of the old number, of the new number and of the words "in a row". */
    opacity: (string | null)[];
    /** The height of the day line, in px. */
    height: number | null;
  } | null;
  writes: { text: string; focusOnTitle: boolean }[];
}

/**
 * Notes the first render of the next lesson end, and each change of the status region after it.
 * Call it while no end is in view.
 */
const watchEnd = (page: Page) =>
  page.evaluate(() => {
    const watch: EndWatch = { first: null, writes: [] };
    (window as unknown as { otEndWatch: EndWatch }).otEndWatch = watch;
    let last = '';
    const spoken = (element: Element) => {
      const copy = element.cloneNode(true) as Element;
      copy.querySelectorAll('[aria-hidden="true"]').forEach((part) => part.remove());
      return (copy.textContent ?? '').replace(/\s+/g, ' ').trim();
    };
    const observer = new MutationObserver(() => {
      const title = document.querySelector('main h1');
      if (title?.textContent !== 'Lesson complete') return;
      const status = document.querySelector('main .end [role="status"]');
      const text = status?.textContent ?? '';
      if (watch.first) {
        if (text === last) return;
        last = text;
        watch.writes.push({ text, focusOnTitle: document.activeElement === title });
        return;
      }
      const line = document.querySelector('main li.day');
      const part = (selector: string) => line?.querySelector(selector) ?? null;
      const opacity = (selector: string) => {
        const found = part(selector);
        return found ? getComputedStyle(found).opacity : null;
      };
      watch.first = {
        lines: [...document.querySelectorAll('main ul.gains > li')].map(spoken),
        region: status ? text : null,
        welcome:
          document.querySelector('main .end')?.textContent?.includes('Welcome back') ?? false,
        old: part('.old')?.textContent?.trim() ?? null,
        oldHidden: part('.old')?.getAttribute('aria-hidden') ?? null,
        opacity: [opacity('.old'), opacity('.new'), opacity('.streak-words')],
        height: line?.getBoundingClientRect().height ?? null,
      };
      last = text;
    });
    observer.observe(document.body, { childList: true, subtree: true, characterData: true });
  });

const endWatch = (page: Page) =>
  page.evaluate(() => (window as unknown as { otEndWatch: EndWatch }).otEndWatch);

/** From the start screen to the end screen, with a watch of the first render of the end. */
async function finishWatched(page: Page) {
  await watchEnd(page);
  await finishLesson(page);
  await expect(heading(page)).toBeFocused();
}

/** The steps of the fixture lesson, and the buttons that leave each one with no answer given. */
const STEPS: [title: string, ...buttons: string[]][] = [
  ['New words', 'Next word', 'Next word', 'Continue'],
  ['Note', 'Continue'],
  ['Choose the meaning', 'Show answer', 'Continue'],
  ['Listen, then choose the word', 'Skip this step'],
  ['Match the pairs', 'Show answer', 'Continue'],
  ['Type the word', 'Show answer', ...PASS_RETYPE],
  ['Trace the letter a', 'Done'],
];

/** From "Do the lesson again" to the next end screen, with a new watch. */
async function finishAgain(page: Page) {
  await press(page, 'Do the lesson again');
  await expectStep(page, 1, 'New words');
  await watchEnd(page);
  for (const [at, [title, ...buttons]] of STEPS.entries()) {
    await expectStep(page, at + 1, title);
    for (const name of buttons) await press(page, name);
  }
  await expect(heading(page)).toHaveText('Lesson complete');
  await expect(heading(page)).toBeFocused();
}

/** The motions of the end: each animation that runs or holds its end state. */
const motions = (page: Page) =>
  page.evaluate(() =>
    document.getAnimations().map((animation) => {
      const effect = animation.effect as KeyframeEffect;
      const frames = effect.getKeyframes();
      const changed = new Set(frames.flatMap((frame) => Object.keys(frame)));
      for (const name of ['offset', 'computedOffset', 'easing', 'composite']) changed.delete(name);
      const target = effect.target;
      const timing = effect.getComputedTiming();
      return {
        on: target?.closest('li.day') ? (target.classList[0] ?? '') : '',
        inEnd: !!target?.closest('main .end'),
        changed: [...changed].sort().join(' '),
        from: String(frames[0]?.transform ?? ''),
        to: String(frames.at(-1)?.transform ?? ''),
        start: Number(timing.delay),
        end: Number(timing.endTime),
        iterations: timing.iterations,
        onButton: !!target?.closest('button'),
      };
    }),
  );

/** The count of lines of the text of the element. */
const linesOf = (element: Element) => {
  const range = document.createRange();
  range.selectNodeContents(element);
  return new Set([...range.getClientRects()].map((rect) => Math.round(rect.top))).size;
};

/** The class of the element that a pointer finds at the middle of a part of the day line. */
const under = (page: Page, selector: string) =>
  dayLine(page)
    .locator(selector)
    .evaluate((part) => {
      const { x, y, width, height } = part.getBoundingClientRect();
      return document.elementFromPoint(x + width / 2, y + height / 2)?.className.split(' ')[0];
    });

/**
 * The width of each fact of the day line when it is on one line, and the room that the line has
 * for its text, in px. The first fact counts with its dot. A fact fits in one piece if it is not
 * wider than the room. The font of the computer decides the width of a fact, so the test measures
 * it.
 */
const measureFacts = (page: Page) =>
  dayLine(page).evaluate((line) => {
    const width = (selector: string) => line.querySelector(selector)!.getBoundingClientRect().width;
    const facts = line.querySelector<HTMLElement>('.day-facts')!;
    facts.style.whiteSpace = 'nowrap';
    const first = width('strong') + width('.dot');
    const second = width('.streak');
    facts.style.whiteSpace = '';
    const style = getComputedStyle(line);
    const px = (value: string) => parseFloat(value) || 0;
    const room =
      line.getBoundingClientRect().width -
      px(style.borderLeftWidth) -
      px(style.borderRightWidth) -
      px(style.paddingLeft) -
      px(style.paddingRight) -
      px(style.columnGap) -
      width('.flower');
    return { first, second, room };
  });

/** A fact against the room of the line. Within 1 px of the room, the test does not judge it. */
const fit = (fact: number, room: number) =>
  fact <= room - 1 ? 'fits' : fact >= room + 1 ? 'too wide' : 'at the limit';

const sidewaysScroll = (page: Page) =>
  page.evaluate(() => {
    const { scrollWidth, clientWidth } = document.documentElement;
    const panes = document.querySelector('main > .panes')!;
    return Math.max(scrollWidth - clientWidth, panes.scrollWidth - panes.clientWidth);
  });

test('the day line shows the counts after this run in the first render, and a second end on the same day is silent', async ({
  page,
}) => {
  test.setTimeout(90_000);
  // Practice on 8 and 9 January. The end showed 2 in a row on 9 January.
  await openOn(page, { practiced: [jan(8), jan(9)], seen: { count: 2, start: day(8) } });
  await finishWatched(page);

  // Rows 59 and 62: the new count, with the words of the standard.
  expect(await spoken(page)).toEqual([NEW_WORDS, '3 days practiced, 3 in a row']);
  await expect(inView(page)).toHaveText('3 days practiced · 3 in a row');
  expect(await spoken(page)).toEqual([NEW_WORDS, '3 days practiced, 3 in a row']);
  // The day line is the last line, and the first fact is bold.
  await expect(dayLine(page).locator('strong')).toHaveText('3 days practiced');
  await expect(dayLine(page).locator('strong')).toHaveCSS('font-weight', '900');
  await expect(dayLine(page).locator('.new')).toHaveCSS('font-variant-numeric', 'tabular-nums');
  // The number has the look of the words after it. No other style sheet reaches it.
  const look = (selector: string) =>
    dayLine(page)
      .locator(selector)
      .evaluate((part) => {
        const { color, fontSize, fontWeight, lineHeight } = getComputedStyle(part);
        return { color, fontSize, fontWeight, lineHeight };
      });
  expect(await look('.new')).toEqual(await look('.streak-words'));
  await expect(welcome(page)).toHaveCount(0);

  // Row 68: the lines are in the first render, and the region is empty then. The region gets the
  // text one time, while the focus is on the title.
  const watch = await endWatch(page);
  expect(watch.first).toMatchObject({
    lines: [NEW_WORDS, '3 days practiced, 3 in a row'],
    region: '',
    welcome: false,
    // Row 88: the tests run with reduced motion, so the old number is never in the markup.
    old: null,
  });
  await expect(region(page)).toHaveText('3 days practiced, 3 in a row');
  expect((await endWatch(page)).writes).toEqual([
    { text: '3 days practiced, 3 in a row', focusOnTitle: true },
  ]);
  // The region is the next element after the list, and it is not in view.
  expect(
    await region(page).evaluate((one) => one.previousElementSibling?.matches('ul.gains')),
  ).toBe(true);
  expect((await region(page).boundingBox())!.width).toBeLessThanOrEqual(1);
  // The day line in view is in no live region.
  await expect(
    dayLine(page).locator('xpath=ancestor-or-self::*[@role="status" or @aria-live]'),
  ).toHaveCount(0);
  // The content security policy of the server allows no `style` attribute.
  await expect(page.locator('main [style]')).toHaveCount(0);
  // The app saved the streak as seen for the ends.
  await expect.poll(() => seenAtEnd(page)).toEqual({ count: 3, start: day(8) });

  // Rows 60 and 69: a second lesson end on the same day has the line, and says nothing.
  await finishAgain(page);
  await expect(inView(page)).toHaveText('3 days practiced · 3 in a row');
  // Each word has a review now, so the day line is the only line.
  await expect(lines(page)).toHaveCount(1);
  await page.waitForTimeout(NO_TEXT_MS);
  await expect(region(page)).toHaveText('');
  expect((await endWatch(page)).writes).toEqual([]);
});

test('rows 33 and 83: with no network, the first lesson of a new learner has the day line in the first render', async ({
  page,
  context,
}) => {
  test.setTimeout(90_000);
  await page.clock.setFixedTime(TODAY);
  await openLesson(page);
  await waitForServiceWorker(page);
  await context.setOffline(true);
  await page.reload();
  await expect(button(page, 'Start lesson')).toBeVisible();
  await seed(page, {});

  await finishWatched(page);
  expect(await spoken(page)).toEqual([NEW_WORDS, '1 day practiced, 1 in a row']);
  await expect(inView(page)).toHaveText('1 day practiced · 1 in a row');
  const watch = await endWatch(page);
  expect(watch.first).toMatchObject({
    lines: [NEW_WORDS, '1 day practiced, 1 in a row'],
    region: '',
    welcome: false,
  });
  await expect(welcome(page)).toHaveCount(0);
  await expect(region(page)).toHaveText('1 day practiced, 1 in a row');
  await expect.poll(() => seenAtEnd(page)).toEqual({ count: 1, start: day(10) });
});

test('rows 35, 36 and 52: "Welcome back." shows one time, and after a break only the 1 comes in', async ({
  page,
}) => {
  test.setTimeout(90_000);
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  // 5 days in a row up to 1 January, and the end showed that count. Then 8 days with no practice.
  await openOn(page, {
    practiced: [-3, -2, -1, 0, 1].map((date) => jan(date)),
    seen: { count: 5, start: day(-3) },
  });
  await finishWatched(page);

  // Below the title, and above the counts of this run.
  await expect(welcome(page)).toBeVisible();
  expect(
    await page.locator('main .end .column').evaluate((column) => {
      const parts = [...column.children];
      const at = (selector: string) => parts.findIndex((part) => part.matches(selector));
      return [at('h1'), at('p.welcome-back'), at('p.counts'), at('.gains-box')];
    }),
  ).toEqual([1, 2, 3, 4]);
  await expect(welcome(page)).toHaveCSS('font-weight', '600');
  // The day line has the look of each other day.
  expect(await spoken(page)).toEqual([NEW_WORDS, '6 days practiced, 1 in a row']);

  // The motion of a start at 1: the place of the streak is kept, and nothing goes out.
  const watch = await endWatch(page);
  expect(watch.first).toMatchObject({
    lines: [NEW_WORDS, '6 days practiced, 1 in a row'],
    region: '',
    welcome: true,
    old: null,
    // The new number and the words "in a row" are not in view before they come in.
    opacity: [null, '0', '0'],
  });
  await expect(dayLine(page)).toContainClass('enter');
  const moving = (await motions(page)).filter((motion) => motion.on !== '');
  expect(moving.map((motion) => motion.on).sort()).toEqual([
    'dot',
    'flower',
    'gain',
    'new',
    'streak-words',
  ]);
  // The number comes up by the height of its line. The dot and the words do not move.
  expect(moving.find((motion) => motion.on === 'new')!.from).toBe('translateY(100%)');
  for (const name of ['dot', 'streak-words']) {
    expect(moving.find((motion) => motion.on === name)!.from).toBe('none');
  }
  expect(moving.find((motion) => motion.on === 'flower')!.from).toBe('rotate(-180deg)');

  await motionEnd(page);
  await expect(dayLine(page).locator('.new')).toHaveCSS('opacity', '1');
  await expect(region(page)).toHaveText('6 days practiced, 1 in a row');
  // No element has the old count: not in view, not in the markup, not in a name and not in a
  // live region. The drawings have numbers that are not counts.
  await expect(page.locator('main .old')).toHaveCount(0);
  const counts = await page.locator('main .end').evaluate((end) => {
    const parts = [
      ...end.querySelectorAll('ul.gains, ul.gains *, [role="status"], p.welcome-back'),
    ];
    // The numbers of a drawing and the name of a style class are not counts.
    const named = parts
      .filter((part) => !part.closest('svg'))
      .flatMap((part) => [...part.attributes])
      .filter((attribute) => attribute.name !== 'class')
      .map((attribute) => attribute.value);
    return [...parts.map((part) => part.textContent), ...named].join(' ');
  });
  expect(counts).toContain('6 days practiced, 1 in a row');
  expect(counts).not.toContain('5');
  // No text names the missed days or a streak that ended.
  expect(await page.locator('main').innerText()).not.toMatch(
    /lost|lose|miss|broke|ended|keep it|streak|hurry|expire|since|ago\b/i,
  );

  // Row 36: a second lesson end on the same day has no text and no motion.
  await finishAgain(page);
  await expect(inView(page)).toHaveText('6 days practiced · 1 in a row');
  await expect(welcome(page)).toHaveCount(0);
  await expect(dayLine(page)).not.toContainClass('enter');
  expect((await motions(page)).filter((motion) => !['', 'gain'].includes(motion.on))).toEqual([]);
  expect((await endWatch(page)).first).toMatchObject({ welcome: false, region: '' });
});

test('rows 59 and 87: at a rise, the old number goes out and the new number comes in, inside 1.6 s', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await openOn(page, { practiced: [jan(8), jan(9)], seen: { count: 2, start: day(8) } });
  await finishWatched(page);

  // The first render shows the state from which the motion starts: the old number is in view,
  // hidden from a screen reader, and the new number is not in view. The text for a screen reader
  // has the new count.
  const watch = await endWatch(page);
  expect(watch.first).toMatchObject({
    lines: [NEW_WORDS, '3 days practiced, 3 in a row'],
    region: '',
    old: '2',
    oldHidden: 'true',
    opacity: ['1', '0', '1'],
  });
  await expect(dayLine(page)).toContainClass('rise');
  // The buttons work while the motion plays.
  await expect(button(page, 'Back to the path')).toBeEnabled();
  await expect(button(page, 'Do the lesson again')).toBeEnabled();
  // The box of the number cuts what is outside it.
  await expect(dayLine(page).locator('.streak-count')).toHaveCSS('overflow', 'clip');

  const all = (await motions(page)).filter((motion) => motion.inEnd);
  expect([...new Set(all.map((motion) => motion.changed))]).toEqual(['opacity transform']);
  expect(all.every((motion) => motion.iterations === 1)).toBe(true);
  expect(all.some((motion) => motion.onButton)).toBe(false);
  // Motion 10 takes 1.6 s or less with the count of the streak (motion.md, rule 3).
  expect(Math.max(...all.map((motion) => motion.end))).toBeLessThanOrEqual(1600);
  const part = (name: string) => all.find((motion) => motion.on === name)!;
  // The lines are in their places when the count starts, 24 gaps of 45 ms after the start.
  expect(part('gain').end).toBeLessThanOrEqual(1080);
  const times = (name: string) => [part(name).start, part(name).end].map(Math.round);
  expect(part('old').to).toBe('translateY(-100%)');
  expect(times('old')).toEqual([1080, 1240]);
  // The new number starts 2 gaps after the old one. The flower starts with the old one.
  expect(part('new').from).toBe('translateY(100%)');
  expect(times('new')).toEqual([1170, 1450]);
  expect(part('flower').from).toBe('rotate(-180deg)');
  expect(times('flower')).toEqual([1080, 1500]);
  // At a rise, the words "in a row" and the dot are in view all the time.
  expect(all.filter((motion) => ['dot', 'streak-words'].includes(motion.on))).toEqual([]);

  // After the motion, the old number is not in the markup, and no live region had it.
  await motionEnd(page);
  await expect(dayLine(page).locator('.old')).toHaveCount(0);
  await expect(dayLine(page).locator('.new')).toHaveText('3');
  await expect(dayLine(page).locator('.new')).toHaveCSS('opacity', '1');
  await expect(region(page)).toHaveText('3 days practiced, 3 in a row');
  expect((await endWatch(page)).writes).toEqual([
    { text: '3 days practiced, 3 in a row', focusOnTitle: true },
  ]);
  // The line has the same height before and after the motion.
  expect((await dayLine(page).boundingBox())!.height).toBe(watch.first!.height);
  // A part that moved is not on top of the text for a screen reader.
  expect(await under(page, '.new')).toBe('spoken');
  expect(await under(page, '.flower')).toBe('spoken');
});

test('rows 77 and 78: a goal that the learner reached has its line, and a goal that the learner did not reach has none', async ({
  page,
}) => {
  test.setTimeout(90_000);
  // A goal of 10, and 4 answers today before the lesson. A run of the lesson gives 5 answers.
  await openOn(page, { answers: 4, settings: [{ dailyGoal: 10 }] });
  await finishWatched(page);
  expect(await spoken(page)).toEqual([NEW_WORDS, '1 day practiced, 1 in a row']);
  await expect(inView(page)).toHaveText('1 day practiced · 1 in a row');
  await expect(page.getByText('answers today')).toHaveCount(0);
  await expect(page.getByText('goal')).toHaveCount(0);

  // 14 answers now: the count is not limited to the goal.
  await finishAgain(page);
  expect(await spoken(page)).toEqual([
    '14 answers today. You reached your goal of 10.',
    '1 day practiced, 1 in a row',
  ]);
  expect((await endWatch(page)).first!.lines).toEqual([
    '14 answers today. You reached your goal of 10.',
    '1 day practiced, 1 in a row',
  ]);
  await expect(lines(page).first().locator('strong')).toHaveText('14 answers today.');
});

test('row 69: with the day count off, the end has no day line, and the region stays empty', async ({
  page,
}) => {
  await openOn(page, { practiced: [jan(2)], settings: [{ showDayCount: false }] });
  await finishWatched(page);
  await expect(lines(page)).toHaveText([NEW_WORDS]);
  await expect(dayLine(page)).toHaveCount(0);
  // The control does not hide "Welcome back.": the text has no count.
  await expect(welcome(page)).toBeVisible();
  await page.waitForTimeout(NO_TEXT_MS);
  await expect(region(page)).toHaveText('');
  expect((await endWatch(page)).writes).toEqual([]);
  expect(await seenAtEnd(page)).toBeUndefined();
});

test('row 67: when the log does not answer in time, the end shows with no line and no "Welcome back."', async ({
  page,
}) => {
  await openOn(page, { practiced: [jan(2)], answers: 20, settings: [{ dailyGoal: 10 }] });
  // The log of the page does not answer a read.
  await page.evaluate(() => {
    window.otEventLog!.events = () => new Promise(() => {});
  });
  await finishWatched(page);
  await expect(page.getByText('0 right, 5 to review, 1 step skipped.')).toBeVisible();
  await expect(list(page)).toHaveCount(0);
  await expect(welcome(page)).toHaveCount(0);
  expect((await endWatch(page)).first).toMatchObject({ lines: [], region: '', welcome: false });
  await expect(button(page, 'Back to the path')).toBeEnabled();
  await page.waitForTimeout(NO_TEXT_MS);
  await expect(region(page)).toHaveText('');
  expect(await seenAtEnd(page)).toBeUndefined();
});

/** The pretend sync API of an account. `pages` are the answers to the pulls, by their cursor. */
async function serveAccount(page: Page, pages: Record<number, () => unknown[] | null>) {
  await page.route('**/api/v1/sync/events*', async (route) => {
    if (route.request().method() === 'POST') {
      const { events } = route.request().postDataJSON() as { events: { id: string }[] };
      const accepted = events.map((event) => event.id);
      return route.fulfill({ json: { accepted, duplicates: [], rejected: [] } });
    }
    const after = Number(new URL(route.request().url()).searchParams.get('after'));
    const events = pages[after]?.();
    // The connection fails in the middle of the first sync.
    if (events === null) return route.fulfill({ status: 503, json: { error: 'unavailable' } });
    const next = events ?? [];
    await route.fulfill({
      json: {
        events: next.map((event, i) => ({ ...(event as object), serverSeq: after + i + 1 })),
        cursor: after + next.length,
        hasMore: pages[after + next.length] !== undefined,
      },
    });
  });
}

const syncedAt = (page: Page) =>
  page.evaluate(
    async () => (await (await window.otEventLog!.database()).kv.get('lastSuccessAt'))?.value,
  );

const storedIds = (page: Page) =>
  page.evaluate(async () => (await window.otEventLog!.events()).map((event) => event.id));

test.describe('with the sync API of an account', () => {
  // A route of the page does not get the requests that a service worker sends.
  test.use({ serviceWorkers: 'block' });

  test('rows 96 and 102: before the first sync ends, the end has no day line, no goal line and no "Welcome back."', async ({
    page,
  }) => {
    test.setTimeout(90_000);
    // A sign-in on a new device. The account has practice on 2 and 9 January, and a goal of 10. The
    // first sync stops after the page that has 2 January.
    let rest: unknown[] | null = null;
    const first = [
      practice(1, jan(2)),
      pulled(2, 'setting.changed', jan(2), { dailyGoal: 10 }),
      ...Array.from({ length: 10 }, (_, i) =>
        pulled(10 + i, 'srs.reviewed', TODAY - 3_600_000, {
          itemRef: 'te-kannu',
          quizType: 'recognition',
          promptFacet: 'script',
          answerFacet: 'gloss',
          grade: 'correct',
          lessonId: 'te-lesson-earlier',
        }),
      ),
    ];
    await serveAccount(page, { 0: () => first, [first.length]: () => rest });
    await page.clock.setFixedTime(TODAY);
    await openLesson(page);
    await expect(button(page, 'Start lesson')).toBeVisible();
    await expect.poll(async () => (await storedIds(page)).length).toBe(first.length);
    expect(await syncedAt(page)).toBeUndefined();

    await finishWatched(page);
    // The list of gains does not wait for the data of the account.
    await expect(lines(page)).toHaveText([NEW_WORDS]);
    await expect(welcome(page)).toHaveCount(0);
    expect((await endWatch(page)).first).toMatchObject({
      lines: [NEW_WORDS],
      region: '',
      welcome: false,
    });
    await page.waitForTimeout(NO_TEXT_MS);
    await expect(region(page)).toHaveText('');
    // The app saves no seen streak.
    expect(await seenAtEnd(page)).toBeUndefined();

    // The sync ends: it brings the practice of 9 January.
    rest = [practice(100, jan(9))];
    await page.evaluate(() => window.dispatchEvent(new Event('online')));
    await expect.poll(() => syncedAt(page), { timeout: 30_000 }).toEqual(expect.any(String));

    // Row 102: the second lesson end has the lines, and no "Welcome back.": it is not the first
    // lesson end after the gap, and the account has no gap of 7 days.
    await finishAgain(page);
    expect(await spoken(page)).toEqual([
      '20 answers today. You reached your goal of 10.',
      '3 days practiced, 2 in a row',
    ]);
    await expect(welcome(page)).toHaveCount(0);
  });

  test('row 40: a sync that changes the days does not change an end screen in view', async ({
    page,
  }) => {
    // The account has practice on 8 and 9 January, and the first sync brings it.
    const account = [practice(1, jan(8)), practice(2, jan(9))];
    let more: unknown[] = [];
    await serveAccount(page, { 0: () => account, [account.length]: () => more });
    await page.clock.setFixedTime(TODAY);
    await openLesson(page);
    await expect(button(page, 'Start lesson')).toBeVisible();
    await expect.poll(() => syncedAt(page), { timeout: 30_000 }).toEqual(expect.any(String));

    await finishWatched(page);
    await expect(inView(page)).toHaveText('3 days practiced · 3 in a row');
    await expect(region(page)).toHaveText('3 days practiced, 3 in a row');
    const before = await page.locator('main .end').innerHTML();

    // Another device practiced on 7 January. The next pull brings that event.
    const late = practice(100, jan(7));
    more = [late];
    await page.evaluate(() => window.dispatchEvent(new Event('online')));
    await expect.poll(() => storedIds(page), { timeout: 30_000 }).toContain(late.id);
    await page.waitForTimeout(NO_TEXT_MS);
    expect(await page.locator('main .end').innerHTML()).toBe(before);
    expect((await endWatch(page)).writes).toHaveLength(1);
  });
});

test('at 320 px and at 200% text, the day line breaks between its 2 facts, a fact breaks only if it is wider than the line, and the keyboard reaches the buttons', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 640 });
  // Long counts: 143 days practiced, and 128 in a row with today. A goal of 10 that is reached.
  const row = Array.from({ length: 127 }, (_, i) => jan(9 - i));
  const older = Array.from({ length: 15 }, (_, i) => jan(-130 - 2 * i));
  await openOn(page, { practiced: [...older, ...row], answers: 17, settings: [{ dailyGoal: 10 }] });
  await finishWatched(page);
  expect(await spoken(page)).toEqual([
    NEW_WORDS,
    '22 answers today. You reached your goal of 10.',
    '143 days practiced, 128 in a row',
  ]);

  const streak = dayLine(page).locator('.streak');
  const first = dayLine(page).locator('strong');
  const heights: number[] = [];
  const CASES: { width: number | 'fits' | 'too wide'; textSize: string }[] = [
    { width: 320, textSize: '100%' },
    // The size of the mockup of the standard.
    { width: 360, textSize: '200%' },
    // The narrowest case.
    { width: 320, textSize: '200%' },
    // The 2 widths at the limit of the second fact: the fact has 2 px of room, and the fact is
    // 2 px too wide. The test gets the 2 widths from the measure, so each computer runs the 2
    // cases with its own font.
    { width: 'fits', textSize: '200%' },
    { width: 'too wide', textSize: '200%' },
  ];
  for (const { width: at, textSize: size } of CASES) {
    await page.evaluate((size) => (document.documentElement.style.fontSize = size), size);
    let width = at;
    if (typeof width !== 'number') {
      // The line gets each px of a wider window, so its room grows as the window does.
      await page.setViewportSize({ width: 360, height: 640 });
      const { second, room } = await measureFacts(page);
      const limit = 360 + second - room;
      width = at === 'fits' ? Math.ceil(limit) + 2 : Math.floor(limit) - 2;
    }
    const textSize = `${at === width ? '' : `${at}: `}${width} px, ${size}`;
    await page.setViewportSize({ width, height: 640 });
    expect(await sidewaysScroll(page), textSize).toBe(0);
    const facts = await measureFacts(page);
    const second = fit(facts.second, facts.room);
    // At 100% text, the second fact fits with each font. At the limit, the case gives the result.
    if (size === '100%') expect(second, textSize).toBe('fits');
    if (typeof at !== 'number') expect(second, textSize).toBe(at);
    const [number, words] = await Promise.all([
      streak.locator('.streak-count').boundingBox(),
      streak.locator('.streak-words').boundingBox(),
    ]);
    if (second === 'fits') {
      // The second fact is whole: its words are on one line, and the number is on that line.
      expect(await streak.locator('.streak-words').evaluate(linesOf), textSize).toBe(1);
      expect(number!.y, textSize).toBeLessThan(words!.y + words!.height);
      expect(words!.y, textSize).toBeLessThan(number!.y + number!.height);
      expect(number!.x + number!.width, textSize).toBeLessThanOrEqual(words!.x);
    }
    if (second === 'too wide') {
      // The fact is wider than the line, so it breaks inside, and no text goes out of the page.
      // The number is on the first line, and words are on a line below it.
      expect(words!.y + words!.height, textSize).toBeGreaterThan(number!.y + number!.height * 1.5);
    }
    // The first fact, with its dot, breaks only if it is wider than the line.
    const firstLines = await first.evaluate(linesOf);
    if (fit(facts.first, facts.room) === 'fits') expect(firstLines, textSize).toBe(1);
    if (fit(facts.first, facts.room) === 'too wide') {
      expect(firstLines, textSize).toBeGreaterThan(1);
    }
    const [top, below] = await Promise.all([first.boundingBox(), streak.boundingBox()]);
    // With large text, the second fact starts on a line below the first fact.
    if (size === '200%') {
      expect(below!.y, textSize).toBeGreaterThanOrEqual(top!.y + top!.height - 1);
    }
    // Each word of the 2 facts is in view inside the line.
    const box = (await dayLine(page).boundingBox())!;
    for (const part of [top!, below!]) {
      expect(part.x, textSize).toBeGreaterThanOrEqual(box.x);
      expect(part.x + part.width, textSize).toBeLessThanOrEqual(box.x + box.width + 0.5);
    }
    // The box of the number takes its size from the text: it is as high as the digits or
    // higher, and not higher than the line of the second fact.
    const sizes = await streak.locator('.streak-count').evaluate((count) => ({
      box: count.getBoundingClientRect().height,
      text: parseFloat(getComputedStyle(count).fontSize),
      line: count.parentElement!.getBoundingClientRect().height,
    }));
    expect(sizes.box, textSize).toBeGreaterThanOrEqual(sizes.text);
    expect(sizes.box, textSize).toBeLessThanOrEqual(sizes.line + 0.5);
    heights.push(sizes.box);
  }
  // With text 2 times as large, the box of the number is 2 times as high: it has no size in px.
  expect(heights[1]! / heights[0]!).toBeCloseTo(2, 1);
  await page.setViewportSize({ width: 320, height: 640 });
  await page.evaluate(() => (document.documentElement.style.fontSize = ''));

  // Keyboard only: no line is a stop. The Tab key goes from the title to the controls.
  await expect(list(page).locator('a, button, [tabindex]')).toHaveCount(0);
  await heading(page).focus();
  const stops: string[] = [];
  for (let i = 0; i < 3; i += 1) {
    await page.keyboard.press('Tab');
    stops.push(await page.evaluate(() => document.activeElement?.textContent?.trim() ?? ''));
  }
  expect(stops).toEqual(['Report a problem', 'Back to the path', 'Do the lesson again']);

  // With forced colors, each line has an edge, and the small flower is hidden.
  await page.emulateMedia({ forcedColors: 'active', reducedMotion: 'reduce' });
  const colors = await page.evaluate(() => {
    const probe = document.body.appendChild(document.createElement('div'));
    probe.style.backgroundColor = 'Canvas';
    probe.style.borderTop = '1px solid CanvasText';
    const { backgroundColor: canvas, borderTopColor: text } = getComputedStyle(probe);
    probe.remove();
    const edges = [...document.querySelectorAll('main li.gain')].map((line) => {
      const style = getComputedStyle(line);
      return style.borderTopWidth !== '0px' && style.borderTopColor !== canvas;
    });
    const flower = getComputedStyle(document.querySelector('main li.day .flower')!).fill;
    const icons = [...document.querySelectorAll('main li.gain .gain-icon')].map(
      (icon) => getComputedStyle(icon).stroke,
    );
    return { canvas, text, edges, flower, icons };
  });
  expect(colors.edges).toEqual([true, true, true]);
  expect(colors.flower).toBe(colors.canvas);
  expect(colors.icons).toEqual([colors.text, colors.text]);
});

test('at 640 by 320 px, the end does not make the page longer, and the parts that are not in view move with the list', async ({
  page,
}) => {
  const pageScroll = () =>
    page.evaluate(() => {
      const { scrollHeight, clientHeight, scrollWidth, clientWidth } = document.documentElement;
      return [scrollHeight - clientHeight, scrollWidth - clientWidth];
    });
  await page.setViewportSize({ width: 640, height: 320 });
  await openOn(page, { practiced: [jan(8), jan(9)], answers: 17, settings: [{ dailyGoal: 10 }] });
  // How much longer and wider than the window the page is, before the end. The parts of the app
  // outside the lesson decide these values.
  const before = await pageScroll();
  await finishWatched(page);
  await expect(region(page)).toHaveText('3 days practiced, 3 in a row');
  // The bars are pinned: only the part between them scrolls.
  await expect(page.locator('main.lesson')).toHaveAttribute('data-pinned', 'true');
  const boxes = () =>
    page.evaluate(() => {
      const box = (selector: string) => {
        const { x, y, width, height } = document.querySelector(selector)!.getBoundingClientRect();
        return { x, y, width, height, bottom: y + height };
      };
      return {
        line: box('main li.day'),
        text: box('main li.day .spoken'),
        list: box('main ul.gains'),
        region: box('main .end [role="status"]'),
      };
    });
  const first = await boxes();
  // The day line is below the part that scrolls: the action bar is on top of it.
  expect(first.line.y).toBeGreaterThan((await page.locator('main .abar').boundingBox())!.y);
  // A part that is not in view does not make the page longer or wider.
  expect(await pageScroll()).toEqual(before);

  // The line comes into view. The parts that are not in view moved with it.
  await dayLine(page).evaluate((line) => line.scrollIntoView({ block: 'center' }));
  const moved = await boxes();
  const down = first.line.y - moved.line.y;
  expect(down).toBeGreaterThan(100);
  expect(first.text.y - moved.text.y).toBeCloseTo(down, 0);
  expect(first.region.y - moved.region.y).toBeCloseTo(down, 0);
  expect(await pageScroll()).toEqual(before);
  // The text for a screen reader has the box of the line, inside its edge.
  for (const side of ['x', 'y', 'width', 'height'] as const) {
    expect(Math.abs(moved.text[side] - moved.line[side]), side).toBeLessThanOrEqual(4);
  }
  // The status region is at the end of the list.
  expect(moved.region.y).toBeGreaterThanOrEqual(moved.list.bottom - 1);
  expect(moved.region.y).toBeLessThanOrEqual(moved.list.bottom + 16);
  // A touch or a pointer on a part of the line finds the text for a screen reader.
  for (const part of ['.flower', 'strong', '.dot', '.streak-count', '.streak-words']) {
    expect(await under(page, part), part).toBe('spoken');
  }
  await expect(dayLine(page).locator('.spoken')).toHaveCSS('opacity', '0');
  await scan(page, 'end with the day counts at 640 by 320 px');
});

for (const colorScheme of ['light', 'dark'] as const) {
  test(`the lesson end with the lines and "Welcome back." has no axe violations in the ${colorScheme} theme`, async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' });
    await openOn(page, { practiced: [jan(1), jan(2)], answers: 7, settings: [{ dailyGoal: 10 }] });
    await finishWatched(page);
    await expect(welcome(page)).toBeVisible();
    await expect(lines(page)).toHaveCount(3);
    await expect(region(page)).toHaveText('3 days practiced, 1 in a row');
    await scan(page, `end with the day counts, ${colorScheme}`);
    await page.setViewportSize({ width: 320, height: 640 });
    await expect(dayLine(page)).toBeVisible();
    await scan(page, `end with the day counts at 320 px, ${colorScheme}`);
    await page.evaluate(() => (document.documentElement.style.fontSize = '200%'));
    await scan(page, `end with the day counts at 320 px and 200% text, ${colorScheme}`);
  });
}
