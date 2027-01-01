// The move of guest progress against the real API (docs/specs/guest-mode.md section 8, case 19;
// bead OtherTongue-oacy.8). No screen makes a guest or asks the question yet, so the test calls
// the sign-in state through `window.otAuth`. This file makes 1 sign-up request (see the limits in
// ../lib/real-api.ts).
import { expect } from '@playwright/test';
import { addEvents, h1, serveCourse } from '../lib/course';
import {
  apiFetch,
  makeInviteCode,
  newUsername,
  PASSWORD,
  signInDevice,
  test,
  waitForEmptyOutbox,
} from '../lib/real-api';

interface Row {
  id: string;
  type: string;
}

test('a second device shows the lesson that a guest finished before the sign-up', async ({
  page,
  browser,
  baseURL,
}) => {
  await serveCourse(page);
  await page.goto('/');
  await expect(h1(page)).toHaveText('Sign in');
  await page.evaluate(() => window.otAuth!.startGuest());
  await addEvents(page, [
    { type: 'lesson.started', payload: { lessonId: 'te-lesson-1' } },
    { type: 'lesson.completed', payload: { lessonId: 'te-lesson-1' } },
  ]);
  const guest = await page.evaluate(async () =>
    (await window.otEventLog!.events()).map((event) => event.id),
  );

  const username = newUsername();
  const body = { username, password: PASSWORD, invite_code: await makeInviteCode() };
  const added = await page.evaluate(async (body) => {
    const auth = window.otAuth!;
    const signedUp = await auth.signUp(body);
    auth.dismissCodes();
    const question = auth.guestQuestion;
    return {
      signedUp: signedUp.ok,
      lessonsDone: question?.counts?.lessonsDone,
      result: question && (await auth.addGuest(question)),
      userId: auth.user?.userId,
    };
  }, body);
  expect(added).toMatchObject({ signedUp: true, lessonsDone: 1, result: 'added' });
  await waitForEmptyOutbox(page);

  const answer = await apiFetch(page, '/api/v1/sync/events?after=0');
  const lessons = (answer.body as { events: Row[] }).events.filter((event) =>
    event.type.startsWith('lesson.'),
  );
  expect(lessons.map((event) => event.id).sort()).toEqual([...guest].sort());

  const device = await browser.newContext({ baseURL });
  const second = await device.newPage();
  await signInDevice(device, { userId: added.userId!, username });
  await serveCourse(second);
  await second.goto('/');
  // Lesson 1 is done, so the card has lesson 2.
  await expect(second.getByRole('heading', { level: 2, name: 'First letters' })).toBeVisible({
    timeout: 20_000,
  });
  await device.close();
});
