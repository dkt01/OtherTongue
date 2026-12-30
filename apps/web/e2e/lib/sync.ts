// The pretend sync API of the end-to-end tests.
import type { Page } from '@playwright/test';

/** An event of the sync API, with the parts that the pretend API reads. */
export interface Sent {
  id: string;
  type?: string;
}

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
