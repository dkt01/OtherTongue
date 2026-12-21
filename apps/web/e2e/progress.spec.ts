// The Progress tab (design/OtherTongue-6l7.32, option B, screen 5): counts from the event log, on

// the phone and the desktop layout, offline, with axe and the keyboard.

import AxeBuilder from '@axe-core/playwright';

import { expect, test, type Page } from '@playwright/test';

import {
  addEvents,
  completed,
  DESKTOP,
  h1,
  openHome,
  PHONE,
  rows,
  settleHome,
  tab,
} from './lib/course';

import { waitForServiceWorker } from './lib/service-worker';

const review = (quizType: string, promptFacet: string, answerFacet: string, grade: string) => ({
  type: 'srs.reviewed',

  payload: {
    itemRef: 'te-amma',

    quizType,

    promptFacet,

    answerFacet,

    grade,

    lessonId: 'te-lesson-1',
  },
});

/** 2 lessons done of 4. Listening: 1 right, 1 wrong. Reading script: 1 right, 1 wrong (the same two answers). Typed: 1 hint. */

const EVENTS = [
  ...completed('te-lesson-1', 'te-lesson-4'),

  { type: 'lesson.completed', payload: { lessonId: 'other-pack-lesson' } },

  review('listening', 'audio', 'script', 'correct'),

  review('listening', 'audio', 'script', 'wrong'),

  review('recall', 'gloss', 'script', 'hint'),
];

const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

async function scan(page: Page) {
  const results = await new AxeBuilder({ page }).withTags(TAGS).analyze();

  expect(
    results.violations.flatMap((v) => v.nodes.map((n) => `${v.id}: ${n.target.join(' ')}`)),
  ).toEqual([]);

  // This page has no Telugu text, so the scan only checks that no Telugu appears without lang="te".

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

  expect(unmarked).toEqual([]);
}

async function checkNumbers(page: Page) {
  const main = page.getByRole('main');

  await expect(main).toContainText('2 lessons done of 4 in the app now');

  await expect(main).toContainText('1 item in review');

  await expect(main.getByRole('listitem').filter({ hasText: 'Listening' })).toHaveText(
    /Listening\s*1 right, 0 with a hint, 1 wrong/,
  );

  await expect(main.getByRole('listitem').filter({ hasText: 'Reading script' })).toHaveText(
    /Reading script\s*1 right, 0 with a hint, 1 wrong/,
  );

  await expect(main.getByRole('listitem').filter({ hasText: 'Typed recall' })).toHaveText(
    /Typed recall\s*0 right, 1 with a hint, 0 wrong/,
  );

  await expect(main).toContainText(
    'One answer can count in two rows. Typed recall accepts answers in English letters.',
  );

  await expect(main).toContainText(
    'Speaking and tracing are practice. The app does not count them.',
  );

  await expect(main).toContainText('Unit 1. Family 1 of 3 done');

  await expect(main).toContainText('Unit 2. More letters 1 of 1 done');

  await expect(main).not.toContainText(/level|streak|score|%|minutes|hours/i);
}

for (const [layout, viewport] of [
  ['phone', PHONE],

  ['desktop', DESKTOP],
] as const) {
  for (const colorScheme of ['light', 'dark'] as const) {
    test(`on a ${layout}, in ${colorScheme}, the Progress tab shows the counts`, async ({
      page,
    }) => {
      await page.emulateMedia({ colorScheme });

      await page.setViewportSize(viewport);

      await openHome(page);

      await addEvents(page, EVENTS);

      await settleHome(page);

      await tab(page, 'Progress').click();

      await expect(page).toHaveURL('/progress');

      await expect(page).toHaveTitle('Progress - Other Tongue');

      await expect(h1(page)).toHaveText('Progress');

      await expect(h1(page)).toBeFocused();

      await expect(tab(page, 'Progress')).toHaveAttribute('aria-current', 'page');

      await checkNumbers(page);

      await expect(page.getByRole('heading', { level: 2 })).toHaveText([
        'Answers by skill',

        'Lessons by unit',
      ]);

      await scan(page);
    });
  }
}

test('the keyboard reaches the Progress tab and opens it', async ({ page }) => {
  await page.setViewportSize(DESKTOP);

  await openHome(page);

  await addEvents(page, EVENTS);

  await settleHome(page);

  await tab(page, 'Script').focus();

  await page.keyboard.press('Tab');

  await expect(tab(page, 'Progress')).toBeFocused();

  await page.keyboard.press('Enter');

  await expect(h1(page)).toHaveText('Progress');

  await expect(h1(page)).toBeFocused();

  // The way back is by keyboard too.

  await tab(page, 'Lessons').focus();

  await page.keyboard.press('Enter');

  await expect(h1(page)).toHaveText('Lessons');
});

test('a due review card shows in the due box with its note', async ({ page }) => {
  // The quiz step makes te-amma a card of the lesson. Its review is old, so the card is due.

  await openHome(
    page,

    '/',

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
    }),
  );

  await addEvents(page, [
    ...completed('te-lesson-1'),

    {
      type: 'srs.reviewed',

      occurredAt: '2026-01-01T10:00:00.000Z',

      payload: {
        itemRef: 'te-amma',

        quizType: 'recognition',

        promptFacet: 'script',

        answerFacet: 'gloss',

        grade: 'correct',

        lessonId: 'te-lesson-1',
      },
    },
  ]);

  await settleHome(page);

  await tab(page, 'Progress').click();

  await expect(h1(page)).toHaveText('Progress');

  await expect(page.getByRole('paragraph').filter({ hasText: 'due for review' })).toHaveText(
    '1 item is due for review. Your next lesson starts with up to 10 of them.',
  );
});

test('a new learner sees zero counts, and a reload keeps the tab', async ({ page }) => {
  await openHome(page);

  await tab(page, 'Progress').click();

  await expect(h1(page)).toHaveText('Progress');

  await expect(page.getByRole('main')).toContainText('0 lessons done of 4 in the app now');

  await expect(page.getByRole('main')).toContainText('No items are due for review.');

  await page.reload();

  await expect(h1(page)).toHaveText('Progress');
});

test('with no network, the Progress tab shows the same counts', async ({ page, context }) => {
  await openHome(page);

  await addEvents(page, EVENTS);

  await settleHome(page);

  await waitForServiceWorker(page);

  await page.unroute('**/packs/te-core/**');

  await context.setOffline(true);

  await page.goto('/progress');

  await expect(h1(page)).toHaveText('Progress');

  await checkNumbers(page);

  await scan(page);
});
