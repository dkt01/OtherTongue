// The pretend sync API of the end-to-end tests.
import type { Page } from '@playwright/test';
import { SESSION } from './account';

/** An event of the sync API, with the parts that the pretend API reads. */
export interface Sent {
  id: string;
  type?: string;
}

/**
 * Lesson 1, done on another device. `serverSeq` is after the `onboarding.done` that `openHome`
 * pushed. A test adds it to the list of `serveSync`: the next pull brings it, and a Home page that
 * is in view reads its data again.
 */
export const doneOnOtherDevice = (serverSeq: number) =>
  ({
    id: '01890a5d-ac96-774b-bcce-b302099a8057',
    userId: SESSION.user_id,
    deviceId: '00000000-0000-4000-8000-0000000000dd',
    type: 'lesson.completed',
    v: 1,
    occurredAt: '2026-12-13T10:00:00.000Z',
    payload: { lessonId: 'te-lesson-1' },
    serverSeq,
  }) as Sent & { serverSeq: number };

/** The 2 sync routes. `reason` rejects each pushed event. */
export async function serveSync(page: Page, reason?: string) {
  const stored: (Sent & { serverSeq: number })[] = [];
  await page.route('**/api/v1/sync/events*', async (route) => {
    if (route.request().method() === 'POST') {
      const { events } = route.request().postDataJSON() as { events: Sent[] };
      // The server rejects the changes of the learner, but takes `onboarding.done`: a rejected one
      // would bring the first-run tour back at each start.
      const refused = (event: Sent) => reason !== undefined && event.type !== 'onboarding.done';
      const taken = events.filter((event) => !refused(event));
      stored.push(...taken.map((e, i) => ({ ...e, serverSeq: stored.length + i + 1 })));
      return route.fulfill({
        json: {
          accepted: taken.map((event) => event.id),
          duplicates: [],
          rejected: events
            .filter(refused)
            .map((event) => ({ id: event.id, reason: reason as string })),
        },
      });
    }
    const after = Number(new URL(route.request().url()).searchParams.get('after'));
    const events = stored.filter((event) => event.serverSeq > after);
    await route.fulfill({
      json: { events, cursor: events.at(-1)?.serverSeq ?? after, hasMore: false },
    });
  });
  return stored;
}
