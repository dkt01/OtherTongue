import { expect, test } from '@playwright/test';
import { median } from './lib/tti';

/**
 * Loose CI guard for the time budget of the progress fold (docs/specs/progress.md section 7,
 * rule 2): 10,000 events, CPU throttle 4x, median of 10 runs, at most 300 ms. It does not
 * measure the 100 ms budget of the reference phone (bead OtherTongue-6l7.164).
 */
const EVENTS = 10_000;
const RUNS = 10;
const GUARD_MS = 300;
const SLOWDOWN = 4;

test('the full rebuild of 10,000 events stays under the guard at 4x CPU throttle', async ({
  page,
  context,
}) => {
  await page.goto('/');
  const cdp = await context.newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: SLOWDOWN });

  const times = await page.evaluate(
    async ({ events, runs }) => {
      const rebuild = await window.otFullRebuild!();
      // 8,000 srs.reviewed and 2,000 lesson.* events, in a fixed pseudo-random order.
      let seed = 12345;
      const rand = () => (seed = (Math.imul(seed, 1103515245) + 12345) >>> 0) / 4294967296;
      const lessonTypes = ['lesson.started', 'lesson.completed', 'lesson.reset'];
      const grades = ['correct', 'hint', 'wrong'];
      const base = Date.UTC(2026, 0, 1);
      const all = Array.from({ length: events }, (_, i) => {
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
      const out: number[] = [];
      for (let i = 0; i < runs; i++) {
        const start = performance.now();
        rebuild(all);
        out.push(performance.now() - start);
      }
      return out;
    },
    { events: EVENTS, runs: RUNS },
  );

  const m = median(times);
  console.log(`full rebuild, ${EVENTS} events, ${SLOWDOWN}x throttle: median ${m.toFixed(1)} ms`);
  expect(m).toBeLessThanOrEqual(GUARD_MS);
});
