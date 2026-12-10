// Due reviews at the start of a lesson (docs/specs/spaced-repetition.md section 6).
import { expect, test, type Page } from '@playwright/test';
import type { Lesson, Step } from '../src/lib/lesson/types';
import type { PlayerRecord } from '../src/lib/player/types';
import { fixture, heading, LESSON_ID, openLesson, press, storedEvents } from './lib/lesson';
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

const open = (page: Page) => openLesson(page, { data, earlier: [earlier] });

/** The start screen counts the due reviews and the 7 steps of the fixture lesson. */
const stepCount = (page: Page, steps: number) =>
  expect(page.getByRole('listitem').filter({ hasText: `${steps} steps` })).toBeVisible();

/** The reviews that this lesson saved. */
const saved = async (page: Page) =>
  (await storedEvents(page)).filter(
    (e) => e.type === 'srs.reviewed' && e.payload.lessonId === LESSON_ID,
  );

/** Ends the quiz step on screen without an answer, and goes on. */
async function showAnswer(page: Page) {
  await press(page, 'Show answer');
  await press(page, 'Continue');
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
  await press(page, 'Continue');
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
  // Words 2 to 10 and 3 words of the lesson have a review now. Word 1 was skipped.
  expect((await saved(page)).map((e) => e.payload.itemRef)).toEqual(
    expect.arrayContaining(refs.slice(1, 10)),
  );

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
  // The next most overdue word takes the place of the listening review.
  await stepCount(page, 17);
  await press(page, 'Start lesson');
  await expect(heading(page)).toHaveText('Choose the meaning');
});
