// Due reviews at the start of a lesson (docs/specs/spaced-repetition.md section 6).
import { expect, test, type Page } from '@playwright/test';
import type { Lesson, Step } from '../src/lib/lesson/types';
import type { PlayerRecord } from '../src/lib/player/types';
import {
  button,
  fixture,
  heading,
  LESSON_ID,
  openLesson,
  passRetype,
  passWords,
  press,
  storedEvents,
} from './lib/lesson';
import { waitForServiceWorker } from './lib/service-worker';

const EARLIER_ID = 'te-lesson-earlier';

/** 12 words that only the earlier lesson asks: 2 more than a lesson takes. Test data. */
const refs = Array.from({ length: 12 }, (_, i) => `te-test-${String(i + 1).padStart(2, '0')}`);
const words = refs.map((id, i): PlayerRecord => ({
  type: 'lexeme',
  id,
  script: `అమ్మ ${i + 1}`,
  romanization_iso15919: `amma ${i + 1}`,
  romanization_casual: [`amma ${i + 1}`],
  part_of_speech: 'noun',
  gloss_en: [`test word ${i + 1}`],
}));

/** The earlier lesson asks each word by sight, except the last one, which it asks by ear. */
const earlier: Lesson = {
  type: 'lesson',
  id: EARLIER_ID,
  language: 'te',
  strand: 'speech',
  title_en: 'Earlier lesson',
  new_items: [],
  steps: refs.map((target, i): Step => {
    const choices = [refs[(i + 1) % refs.length]!];
    return {
      kind: 'quiz',
      quiz:
        i === 0
          ? { type: 'listening', target, answer: 'script', choices }
          : { type: 'recognition', target, prompt: 'script', answer: 'gloss', choices },
    };
  }),
};

const data = { ...fixture, records: [...fixture.records, ...words], draft: true };

/**
 * The learner completed the earlier lesson 5 days ago and reviewed all 12 words. The word that the
 * lesson asks by ear is the most overdue.
 */
async function seedHistory(page: Page) {
  await page.goto('/');
  // The app has the event log when it knows the user.
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await page.evaluate(
    async ({ lessonId, refs }) => {
      const log = window.otEventLog!;
      const start = Date.now() - 5 * 86_400_000;
      await log.appendEvent({
        type: 'lesson.completed',
        payload: { lessonId },
        occurredAt: new Date(start),
      });
      for (const [i, itemRef] of refs.entries()) {
        await log.appendEvent({
          type: 'srs.reviewed',
          payload: {
            itemRef,
            quizType: i === 0 ? 'listening' : 'recognition',
            promptFacet: i === 0 ? 'audio' : 'script',
            answerFacet: i === 0 ? 'script' : 'gloss',
            grade: 'correct',
            lessonId,
          },
          occurredAt: new Date(start + i * 1000),
        });
      }
    },
    { lessonId: EARLIER_ID, refs },
  );
}

/**
 * The pages whose document started the lesson with no due reviews, because the database did not
 * open in time. This occurs on a loaded machine (bead OtherTongue-dqi9).
 */
const slowOpen = new WeakSet<Page>();

function watchSlowOpen(page: Page) {
  page.on('request', (request) => {
    if (request.isNavigationRequest() && request.frame() === page.mainFrame()) {
      slowOpen.delete(page);
    }
  });
  page.on('console', (message) => {
    const text = message.text();
    // Only the time limit of the open. A read that fails for a different cause stays a failure.
    if (
      text.startsWith('lesson player: no due reviews') &&
      text.includes('storage: no answer in')
    ) {
      slowOpen.add(page);
    }
  });
}

function open(page: Page, lessonData = data) {
  watchSlowOpen(page);
  return openLesson(page, { data: lessonData, earlier: [earlier] });
}

/**
 * The start screen counts the due reviews and the 7 steps of the fixture lesson. After a slow open
 * of the database, the app keeps the 7 steps (spec spaced-repetition.md section 6), so only then
 * the page loads one more time. The app logs the warning before it shows the start screen.
 */
async function stepCount(page: Page, steps: number) {
  const items = page.getByRole('listitem');
  await expect(items.filter({ hasText: /\d+ steps/ })).toBeVisible();
  if (slowOpen.has(page)) await page.reload();
  await expect(items.filter({ hasText: `${steps} steps` })).toBeVisible();
}

/** The reviews that this lesson saved. */
const saved = async (page: Page) =>
  (await storedEvents(page)).filter(
    (e) => e.type === 'srs.reviewed' && e.payload.lessonId === LESSON_ID,
  );

/** Ends the quiz step on screen without an answer, and goes on. */
async function showAnswer(page: Page) {
  await press(page, 'Show answer');
  // A recall step asks for a retype, and its main button is "Check".
  if (await button(page, 'Check').isVisible()) await passRetype(page);
  else await press(page, 'Continue');
}

/** From step 1 to the end: 10 due reviews, then the fixture lesson. */
async function finish(page: Page) {
  // The first review is the listening step.
  await expect(heading(page)).toHaveText('Listen, then choose the word');
  await press(page, 'Skip this step');
  for (let number = 2; number <= 10; number += 1) {
    await expect(page.locator('header')).toContainText(`Step ${number} of 17`);
    await showAnswer(page);
  }
  // Step 11 is step 1 of the lesson itself.
  await expect(heading(page)).toHaveText('New words');
  await passWords(page);
  await press(page, 'Continue');
  await showAnswer(page);
  await press(page, 'Skip this step');
  await showAnswer(page);
  await showAnswer(page);
  await press(page, 'Done');
  await expect(heading(page)).toHaveText('Lesson complete');
}

test('a lesson starts with 10 due reviews and saves their answers', async ({ page }) => {
  await seedHistory(page);
  await open(page);
  await stepCount(page, 17);

  await press(page, 'Start lesson');
  await press(page, 'Skip this step');
  // A real answer to the second review, which is about the second word.
  await expect(page.locator('header')).toContainText('Step 2 of 17');
  await expect(heading(page)).toHaveText('Choose the meaning');
  await expect(page.getByText('Draft lesson, not yet checked by a native speaker')).toBeVisible();
  await page.getByRole('radio', { name: 'test word 2' }).check();
  await press(page, 'Check');
  await expect
    .poll(async () => (await saved(page)).map((e) => e.payload))
    .toEqual([
      {
        itemRef: refs[1],
        quizType: 'recognition',
        promptFacet: 'script',
        answerFacet: 'gloss',
        grade: 'correct',
        lessonId: LESSON_ID,
      },
    ]);
});

test('with no network, the reviews come, and the next start chooses again', async ({
  page,
  context,
}) => {
  await seedHistory(page);
  await open(page);
  await waitForServiceWorker(page);
  await context.setOffline(true);
  await page.reload();
  await stepCount(page, 17);

  await press(page, 'Start lesson');
  await finish(page);
  // Each of words 2 to 10 saved a review. Word 1 was skipped, so it saved none.
  const savedRefs = (await saved(page)).map((e) => e.payload.itemRef);
  expect(savedRefs).toEqual(expect.arrayContaining(refs.slice(1, 10)));
  expect(savedRefs).not.toContain(refs[0]);

  // Still due: the skipped word and the 2 words that did not fit.
  await press(page, 'Do the lesson again');
  await expect(page.locator('header')).toContainText('Step 1 of 10');
  await expect(heading(page)).toHaveText('Listen, then choose the word');
});

test('with sound off before the start, no review needs sound', async ({ page }) => {
  await seedHistory(page);
  await open(page);
  await stepCount(page, 17);

  await press(page, 'Sound');
  await press(page, 'Start lesson');
  // The listening review is gone, and not only shown as a reading version.
  await expect(heading(page)).toHaveText('Choose the meaning');
  await expect(page.getByRole('radio', { name: 'test word 2' })).toBeVisible();
  // So the 11th most overdue word takes the last of the 10 places.
  for (let number = 1; number <= 9; number += 1) {
    await expect(page.locator('header')).toContainText(`Step ${number} of 17`);
    await showAnswer(page);
  }
  await expect(page.locator('header')).toContainText('Step 10 of 17');
  await expect(page.getByRole('radio', { name: 'test word 11' })).toBeVisible();
});

test('when the answers cannot be saved, the next run does not repeat them', async ({ page }) => {
  await seedHistory(page);
  await open(page);
  await stepCount(page, 17);
  await page.evaluate(() => {
    window.otEventLog!.appendEvent = () => Promise.reject(new Error('full'));
  });
  await press(page, 'Start lesson');
  await finish(page);

  // Only the skipped word 1 got no answer. The events cannot say more, so no other word comes.
  await press(page, 'Do the lesson again');
  await expect(page.locator('header')).toContainText('Step 1 of 8');
  await expect(heading(page)).toHaveText('Listen, then choose the word');
});

test('a lesson with no new words can be done again', async ({ page }) => {
  const errors: Error[] = [];
  page.on('pageerror', (e) => errors.push(e));
  await seedHistory(page);
  // The end screen lists the words that the run asked, also those of the due reviews.
  await open(page, { ...data, lesson: { ...data.lesson, new_items: [] } });
  await stepCount(page, 17);
  await press(page, 'Start lesson');
  await finish(page);

  await press(page, 'Do the lesson again');
  await expect(page.locator('header')).toContainText('Step 1 of 10');
  await expect(heading(page)).toBeFocused();
  expect(errors).toEqual([]);
});
