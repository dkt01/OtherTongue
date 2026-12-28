import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import type { PracticeCounts } from '../src/lib/practice/counts';
import { median } from './lib/tti';

/**
 * Loose CI guards for 2 time budgets, with one fixture: 10,000 events, CPU throttle 4x, median of
 * 10 runs.
 * - The progress fold (docs/specs/progress.md section 7, rule 2): at most 300 ms.
 * - The counts of the days practiced (docs/specs/practice-days.md section 8, rule 2): at most
 *   150 ms.
 * They do not measure the 100 ms budget of the reference phone (bead OtherTongue-6l7.164).
 */
const EVENTS = 10_000;
const RUNS = 10;
const GUARD_MS = 300;
const COUNTS_GUARD_MS = 150;
const SLOWDOWN = 4;

/**
 * The fixture. It runs in the page: 8,000 srs.reviewed and 2,000 lesson.* events, in a fixed
 * pseudo-random order, in the 90 days from 2026-01-01.
 */
function fixture(events: number) {
  let seed = 12345;
  const rand = () => (seed = (Math.imul(seed, 1103515245) + 12345) >>> 0) / 4294967296;
  const lessonTypes = ['lesson.started', 'lesson.completed', 'lesson.reset'];
  const grades = ['correct', 'hint', 'wrong'];
  const base = Date.UTC(2026, 0, 1);
  return Array.from({ length: events }, (_, i) => {
    const lessonId = `lesson-${Math.floor(rand() * 160)}`;
    const isLesson = i % 5 === 4;
    return {
      id: `01900000-0000-7000-8000-${String(i).padStart(12, '0')}`,
      userId: 'u1',
      deviceId: 'd1',
      type: isLesson ? lessonTypes[Math.floor(rand() * 3)]! : 'srs.reviewed',
      v: 1,
      occurredAt: new Date(base + Math.floor(rand() * 90 * 86_400_000)).toISOString(),
      payload: isLesson
        ? { lessonId }
        : {
            itemRef: `item-${Math.floor(rand() * 600)}`,
            quizType: 'recognition',
            promptFacet: 'script',
            answerFacet: 'gloss',
            grade: grades[Math.floor(rand() * 3)]!,
            lessonId,
          },
    };
  });
}

/** Opens the app with the slow CPU, and makes the fixture in the page. */
async function slowPage(page: Page, context: BrowserContext) {
  await page.goto('/');
  const cdp = await context.newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: SLOWDOWN });
  return page.evaluateHandle(fixture, EVENTS);
}

test('the full rebuild of 10,000 events stays under the guard at 4x CPU throttle', async ({
  page,
  context,
}) => {
  const all = await slowPage(page, context);
  const times = await page.evaluate(
    async ({ all, runs }) => {
      const rebuild = await window.otFullRebuild!();
      const out: number[] = [];
      for (let i = 0; i < runs; i++) {
        const start = performance.now();
        rebuild(all);
        out.push(performance.now() - start);
      }
      return out;
    },
    { all, runs: RUNS },
  );

  const m = median(times);
  console.log(`full rebuild, ${EVENTS} events, ${SLOWDOWN}x throttle: median ${m.toFixed(1)} ms`);
  expect(m).toBeLessThanOrEqual(GUARD_MS);
});

test('the counts of 10,000 events stay under the guard at 4x CPU throttle', async ({
  page,
  context,
}) => {
  const all = await slowPage(page, context);
  const { times, counts } = await page.evaluate(
    async ({ all, runs }) => {
      const practiceCounts = await window.otPracticeCounts!();
      // After the last event, so that no event is on a day after today.
      const now = Date.UTC(2026, 3, 15);
      const out: number[] = [];
      let last: PracticeCounts | undefined;
      for (let i = 0; i < runs; i++) {
        const start = performance.now();
        last = practiceCounts(all, now);
        out.push(performance.now() - start);
      }
      return { times: out, counts: last };
    },
    { all, runs: RUNS },
  );

  // The measured call counted the events: the fixture has practice on each of its days. The zone
  // of the browser can put the first or the last events on one more day.
  expect(counts?.days).toBeGreaterThanOrEqual(90);
  expect(counts?.days).toBeLessThanOrEqual(91);
  expect(counts).toMatchObject({ streak: null, answersToday: 0 });

  const m = median(times);
  console.log(
    `practice counts, ${EVENTS} events, ${SLOWDOWN}x throttle: median ${m.toFixed(1)} ms`,
  );
  expect(m).toBeLessThanOrEqual(COUNTS_GUARD_MS);
});
