// The home screen (design/OtherTongue-6l7.32, option B): the next lesson, the script path, the due
// reviews and its states. The focus rules are in path-focus.spec.ts.
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import {
  addEvents,
  completed,
  DESKTOP,
  finishCourseLesson,
  h1,
  link,
  openHome,
  PHONE,
  place,
  row,
  rows,
  serveCourse,
} from './lib/course';
import { waitForServiceWorker } from './lib/service-worker';

const paneHeading = (page: Page, name: string) =>
  page.getByRole('heading', { level: 2, name, exact: true });

for (const [layout, viewport] of [
  ['phone', PHONE],
  ['desktop', DESKTOP],
] as const) {
  test(`on a ${layout}, the next lesson follows the progress`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await openHome(page);
    await expect(h1(page)).toHaveText('Welcome');
    await expect(page).toHaveTitle('Welcome - Other Tongue');
    await expect(paneHeading(page, 'Mother')).toBeVisible();
    await expect(page.getByText('First lesson · Unit 1 · Lesson 1 · Speech')).toBeVisible();
    await expect(page.getByRole('button', { name: /Unit 1\. Family 0 of 3 done/ })).toBeVisible();

    await link(page, 'Start lesson 1').click();
    await expect(page).toHaveURL('/lesson/te-lesson-1');
    await finishCourseLesson(page);

    await expect(page).toHaveURL('/');
    await expect(h1(page)).toHaveText('Learn');
    await expect(h1(page)).toBeFocused();
    await expect(paneHeading(page, 'First letters')).toBeVisible();
    await expect(page.getByText('Next lesson · Unit 1 · Lesson 2 · Script')).toBeVisible();
    await expect(row(page, 'Mother')).toContainText('Done');
    await expect(row(page, 'First letters')).toContainText('Next');
    await expect(page.getByRole('button', { name: /Unit 1\. Family 1 of 3 done/ })).toBeVisible();
  });
}

test('with no network, the home screen shows the next lesson and the lesson runs', async ({
  page,
  context,
}) => {
  await openHome(page);
  await waitForServiceWorker(page);
  await page.unroute('**/packs/te-core/**');
  await context.setOffline(true);
  await page.reload();

  await expect(paneHeading(page, 'Mother')).toBeVisible();
  await link(page, 'Start lesson 1').click();
  await finishCourseLesson(page);
  await expect(paneHeading(page, 'First letters')).toBeVisible();

  await place(page, 'Script').click();
  await expect(h1(page)).toHaveText('Script');
  await expect(link(page, 'Open script lesson')).toBeVisible();

  await page.reload();
  await expect(h1(page)).toHaveText('Script');
  await expect(paneHeading(page, 'First letters')).toBeVisible();
});

test('the script path lists the script lessons only, and does not need the others', async ({
  page,
}) => {
  await openHome(page);
  await place(page, 'Script').click();
  await expect(page).toHaveURL('/script');
  await expect(page).toHaveTitle('Script - Other Tongue');
  await expect(row(page, 'First letters')).toContainText('Next');
  await expect(row(page, 'Mother')).toHaveCount(0);
  await expect(row(page, 'Older sister')).toHaveCount(0);
  await expect(page.getByRole('button', { name: /Unit 1\. Family 0 of 1 done/ })).toBeVisible();
  await page.getByRole('button', { name: /Unit 2\. More letters/ }).click();
  await expect(row(page, 'More letters')).toBeVisible();

  // Nothing is locked.
  await link(page, 'Open script lesson').click();
  await expect(page).toHaveURL('/lesson/te-lesson-2');
});

test('with "English" off, a letter keeps its name, also for a screen reader', async ({ page }) => {
  await openHome(page, '/script');
  const words = page.locator('.words');
  const grid = page.locator('.letters');
  await page.getByRole('button', { name: 'English' }).click();
  await page.getByRole('button', { name: 'Romanization' }).click();

  await expect(words).toMatchAriaSnapshot(`
    - list:
      - listitem: అ short a
      - listitem: ఆ long a
  `);
  await expect(grid.getByRole('listitem').first()).toHaveText(/అ\s*short a\s*Not yet/);
  await expect(grid).toContainText('long a');

  // A word is not a letter: "English" hides its meaning.
  await place(page, 'Learn').click();
  await expect(page.locator('.words')).toHaveText('అమ్మ');

  // The switches are saved, and the lesson player shares them.
  await page.reload();
  await expect(page.getByRole('button', { name: 'English' })).toHaveAttribute(
    'aria-pressed',
    'false',
  );
  await link(page, 'Start lesson 1').click();
  await expect(page.getByRole('button', { name: 'English' })).toHaveAttribute(
    'aria-pressed',
    'false',
  );
});

/** A review of `itemRef` that was answered long ago, so its card is due. */
const reviewed = (itemRef: string, lessonId: string) => ({
  type: 'srs.reviewed',
  occurredAt: '2026-01-01T10:00:00.000Z',
  payload: {
    itemRef,
    quizType: 'recognition',
    promptFacet: 'script',
    answerFacet: 'gloss',
    grade: 'correct',
    lessonId,
  },
});

const quizCourse = () =>
  rows((row) => {
    if (row.id !== 'te-lesson-1') return;
    row.steps = [
      {
        kind: 'quiz',
        quiz: {
          type: 'recognition',
          target: 'te-amma',
          prompt: 'script',
          answer: 'gloss',
          choices: ['te-akka'],
        },
      },
    ];
  });

/** The whole text of the due box. */
const dueBox = (page: Page) => page.getByRole('paragraph').filter({ hasText: 'due for review' });

test('the home screen counts the due reviews, also with no network', async ({ page, context }) => {
  await openHome(page, '/', quizCourse());
  await expect(page.getByText('due for review')).toHaveCount(0);
  await addEvents(page, [...completed('te-lesson-1'), reviewed('te-amma', 'te-lesson-1')]);
  const text = '1 item is due for review. Your next lesson starts with up to 10 of them.';
  await expect(dueBox(page)).toHaveText(text);

  await waitForServiceWorker(page);
  await page.unroute('**/packs/te-core/**');
  await context.setOffline(true);
  await page.reload();
  await expect(dueBox(page)).toHaveText(text);
});

test('with no "Next", the due box does not name a next lesson', async ({ page }) => {
  await openHome(page, '/', quizCourse());
  // The last lesson of each strand is done, so no strand offers a lesson.
  await addEvents(page, [
    ...completed('te-lesson-1', 'te-lesson-3', 'te-lesson-4'),
    reviewed('te-amma', 'te-lesson-1'),
  ]);
  await expect(paneHeading(page, 'No next lesson')).toBeVisible();
  await expect(dueBox(page)).toHaveText(
    '1 item is due for review. Reviews come inside lessons. Open or practice a lesson, and it starts with up to 10 of them.',
  );

  await addEvents(page, completed('te-lesson-2'));
  await expect(paneHeading(page, 'All lessons done')).toBeVisible();
  await expect(dueBox(page)).toHaveText(
    '1 item is due for review. Reviews come inside lessons. Practice a lesson again, and it starts with up to 10 of them.',
  );
});

test('the course does not wait for a voice list that never arrives', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'speechSynthesis', {
      configurable: true,
      value: { getVoices: () => [], addEventListener: () => {}, removeEventListener: () => {} },
    });
  });
  // With the clock stopped, the 2 second wait for the voice list ends only when the test says so.
  await page.clock.install();
  await openHome(page, '/', quizCourse());
  await page.clock.pauseAt(Date.now() + 60_000);
  await addEvents(page, [...completed('te-lesson-1'), reviewed('te-amma', 'te-lesson-1')]);

  await expect(paneHeading(page, 'First letters')).toBeVisible();
  await expect(page.getByText('due for review')).toHaveCount(0);
  await page.clock.runFor(2000);
  await expect(page.getByText('1 item is due for review.')).toBeVisible();
});

test('a letter tile says if the letter is in review', async ({ page }) => {
  await openHome(page, '/script');
  await addEvents(page, [reviewed('te-a', 'te-lesson-2')]);
  const tiles = page.locator('.letters').getByRole('listitem');
  await expect(tiles.nth(0)).toHaveText(/short a\s*a\s*In review/);
  await expect(tiles.nth(1)).toHaveText(/long a\s*aa\s*Not yet in review/);
});

test('with no "Next", the screen says what is left', async ({ page }) => {
  await openHome(page);
  // The last lesson of each strand is done, so no strand offers a lesson.
  await addEvents(page, completed('te-lesson-3', 'te-lesson-4'));
  await expect(paneHeading(page, 'No next lesson')).toBeVisible();
  await expect(page.getByText('2 lessons are not done. Open them from the list.')).toBeVisible();
  await expect(page.getByRole('button', { name: /Unit 1\. Family .* 2 not done/ })).toBeVisible();
  await expect(link(page, 'Skip to message')).toHaveCount(1);

  // The place "Script" still offers the script lesson that was never done.
  await place(page, 'Script').click();
  await expect(paneHeading(page, 'First letters')).toBeVisible();

  await addEvents(page, completed('te-lesson-1', 'te-lesson-2'));
  await expect(paneHeading(page, 'All script lessons done')).toBeVisible();
  await expect(
    page.getByText('You did all 2 script lessons that are in the app now.'),
  ).toBeVisible();
  await place(page, 'Learn').click();
  await expect(paneHeading(page, 'All lessons done')).toBeVisible();
});

test('with no "Next" on the script path after a reset, it says how many are not done', async ({
  page,
}) => {
  await openHome(page, '/script');
  await addEvents(page, [
    ...completed('te-lesson-2', 'te-lesson-4'),
    { type: 'lesson.reset', payload: { lessonId: 'te-lesson-2' } },
  ]);
  await expect(paneHeading(page, 'No next script lesson')).toBeVisible();
  await expect(page.getByText('1 script lesson is not done. Open it from the list.')).toBeVisible();
  await expect(page.getByRole('button', { name: /Unit 1\. Family .* 1 not done/ })).toBeVisible();
});

test('a lesson that is not "Next" shows its state and opens', async ({ page }) => {
  await openHome(page);
  await addEvents(page, completed('te-lesson-1'));
  await row(page, 'Mother').click();
  await expect(page).toHaveURL('/lessons/te-lesson-1');
  await expect(paneHeading(page, 'Mother')).toBeFocused();
  await expect(page.getByText(/^Done · 1 time · last activity /)).toBeVisible();
  await expect(row(page, 'Mother')).toContainText('Showing');
  await expect(row(page, 'Mother')).toContainText('Redo options');
  await expect(link(page, 'Open lesson')).toHaveCount(0);
  await link(page, 'Practice again').click();
  await expect(page).toHaveURL('/lesson/te-lesson-1');
});

test('loading, then an error that takes the focus, then "Try again"', async ({ page }) => {
  let release = () => {};
  const held = new Promise<void>((resolve) => (release = resolve));
  await page.route('**/packs/te-core/**', async (route) => {
    await held;
    await route.fulfill({ status: 503 });
  });
  await page.goto('/');
  await expect(page.getByRole('status').filter({ hasText: 'Loading' })).toHaveText(
    'Loading your lessons…',
  );
  release();

  const error = page.getByRole('heading', { name: 'The lessons could not load' });
  await expect(error).toBeFocused();
  await expect(page.getByRole('alert')).toHaveCount(0);
  await expect(page).toHaveTitle('Lessons could not load - Other Tongue');
  await page.keyboard.press('Tab');
  await expect(page.getByRole('button', { name: 'Try again' })).toBeFocused();

  await page.unroute('**/packs/te-core/**');
  let answer = () => {};
  const waiting = new Promise<void>((resolve) => (answer = resolve));
  await serveCourse(page);
  // The last route runs first: it holds the pack until the test has looked at the focus.
  await page.route('**/packs/te-core/**', async (route) => {
    await waiting;
    await route.fallback();
  });
  await page.keyboard.press('Enter');
  // The button is gone while the app loads, so the heading has the focus.
  await expect(page.getByRole('status').filter({ hasText: 'Loading' })).toHaveText(
    'Loading your lessons…',
  );
  await expect(h1(page)).toBeFocused();
  answer();
  await expect(h1(page)).toHaveText('Welcome');
  await expect(h1(page)).toBeFocused();
});

test('a pack with no lessons shows an empty state', async ({ page }) => {
  await serveCourse(
    page,
    rows().filter((r) => r.type === 'lexeme'),
  );
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'No lessons yet' })).toBeVisible();
  await page.getByRole('button', { name: 'Check again' }).click();
  await expect(page.getByRole('heading', { name: 'No lessons yet' })).toBeVisible();
  await expect(h1(page)).toBeFocused();
  await place(page, 'Script').click();
  await expect(page.getByRole('heading', { name: 'No script lessons yet' })).toBeVisible();
});

// --- Accessibility ------------------------------------------------------------------------------

const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

async function scan(page: Page, screen: string) {
  const results = await new AxeBuilder({ page }).withTags(TAGS).analyze();
  const violations = results.violations.flatMap((v) =>
    v.nodes.map((node) => `${screen}: ${v.id}: ${node.target.join(' ')} (${v.helpUrl})`),
  );
  expect(violations).toEqual([]);
  // Telugu text with no `lang="te"` on it or above it.
  const unmarked = await page.evaluate(() => {
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    const found: string[] = [];
    while (walker.nextNode()) {
      const node = walker.currentNode;
      if (!/[\u0C00-\u0C7F]/.test(node.textContent ?? '')) continue;
      if (node.parentElement?.closest('[lang]')?.getAttribute('lang') !== 'te') {
        found.push(node.textContent!);
      }
    }
    return found;
  });
  expect(unmarked, screen).toEqual([]);
}

for (const colorScheme of ['light', 'dark'] as const) {
  for (const [layout, viewport] of [
    ['phone', PHONE],
    ['desktop', DESKTOP],
  ] as const) {
    test(`no axe violations, ${layout}, ${colorScheme}`, async ({ page }) => {
      await page.emulateMedia({ colorScheme });
      await page.setViewportSize(viewport);
      await openHome(page);
      await scan(page, 'first run');
      await addEvents(page, completed('te-lesson-1'));
      await expect(h1(page)).toHaveText('Learn');
      await scan(page, 'lessons');
      await row(page, 'Mother').click();
      await expect(link(page, 'Practice again')).toBeVisible();
      await scan(page, 'one lesson');
      await page.getByRole('button', { name: 'Start again from scratch' }).first().click();
      await expect(page.getByRole('dialog')).toBeVisible();
      await scan(page, 'reset dialog');
      await page.getByRole('button', { name: 'Cancel' }).click();
      await place(page, 'Script').click();
      await expect(h1(page)).toHaveText('Script');
      await scan(page, 'script');
      await addEvents(page, completed('te-lesson-2', 'te-lesson-3', 'te-lesson-4'));
      await expect(page.getByRole('heading', { name: 'All script lessons done' })).toBeVisible();
      await scan(page, 'all done');
    });
  }
}

test('no axe violations on the load error', async ({ page }) => {
  await page.route('**/packs/te-core/**', (route) => route.fulfill({ status: 503 }));
  await page.goto('/');
  await expect(page.getByRole('button', { name: 'Try again' })).toBeVisible();
  await scan(page, 'load error');
});

/** The page does not scroll sideways. While the bars are pinned, `main` is the part that scrolls. */
const fits = (page: Page) =>
  page.evaluate(() => {
    const main = document.querySelector('main')!;
    return (
      document.documentElement.scrollWidth <= window.innerWidth &&
      main.scrollWidth <= main.clientWidth
    );
  });

for (const [name, viewport] of [
  ['320 px wide', { width: 320, height: 640 }],
  ['landscape phone', { width: 740, height: 360 }],
  ['desktop', DESKTOP],
] as const) {
  test(`with 200% text and wider text spacing, nothing goes off the side: ${name}`, async ({
    page,
  }) => {
    await page.setViewportSize(viewport);
    await openHome(page);
    await page.addStyleTag({
      content: `html { font-size: 200% }
        * { line-height: 1.5 !important; letter-spacing: 0.12em !important;
            word-spacing: 0.16em !important }`,
    });
    expect(await fits(page)).toBe(true);
    await row(page, 'Mother').click();
    expect(await fits(page)).toBe(true);
    await place(page, 'Script').click();
    await expect(h1(page)).toHaveText('Script');
    expect(await fits(page)).toBe(true);
  });
}

// A place bar that is not pinned and "Report a problem" follow the page. Where the page grows or shrinks at a
// change of state, they must not move on the first screen.
for (const [name, path, result] of [
  ['the list arrives', '/', 'list'],
  ['the progress arrives', '/progress', 'progress'],
  ['a lesson page arrives', '/lessons/te-lesson-1', 'lesson'],
  ['the pack has no lessons', '/', 'empty'],
  ['the first load fails', '/', 'error'],
  ['the first load of a lesson page fails', '/lessons/te-lesson-1', 'error'],
] as const) {
  test(`on a phone, the page does not shift when ${name}`, async ({ page }) => {
    await page.setViewportSize(PHONE);
    await page.addInitScript(() => {
      const marks = window as unknown as { otShift: number };
      marks.otShift = 0;
      new PerformanceObserver((list) => {
        for (const entry of list.getEntries() as (PerformanceEntry & { value: number })[])
          marks.otShift += entry.value;
      }).observe({ type: 'layout-shift', buffered: true });
    });
    const painted = () =>
      page.evaluate(
        () => new Promise((done) => requestAnimationFrame(() => setTimeout(done, 100))),
      );
    await serveCourse(
      page,
      rows().filter((r) => result !== 'empty' || r.type === 'lexeme'),
    );
    let release!: () => void;
    const held = new Promise<void>((done) => (release = done));
    await page.route('**/packs/*/manifest.json', async (route) => {
      await held;
      await (result === 'error' ? route.abort() : route.fallback());
    });

    await page.goto(path);
    await expect(
      page.getByText(result === 'progress' ? 'Loading your progress…' : 'Loading your lessons…'),
    ).toBeVisible();
    await painted();
    release();
    const arrived = {
      list: row(page, 'Mother'),
      progress: page.getByRole('heading', { name: 'Answers by skill' }),
      lesson: page.getByRole('heading', { level: 1, name: 'Mother' }),
      empty: page.getByRole('heading', { name: 'No lessons yet' }),
      error: page.getByRole('button', { name: 'Try again' }),
    }[result];
    await expect(arrived).toBeVisible();
    await painted();

    const shift = await page.evaluate(() => (window as unknown as { otShift: number }).otShift);
    expect(shift).toBeLessThan(0.1);
  });
}
