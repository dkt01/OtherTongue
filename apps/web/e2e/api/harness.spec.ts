// The harness works against the real API: the web origin, the test data helpers and the mail sink.
// The tests of the screens are in auth.spec.ts. This file makes 1 sign-up and 1 sign-in request
// (see the limits in ../lib/real-api.ts).
import { expect } from '@playwright/test';
import { realApiSettings } from '../lib/real-api-env';
import {
  apiFetch,
  makeInviteCode,
  makeUser,
  newUsername,
  PASSWORD,
  signIn,
  test,
  waitForMail,
} from '../lib/real-api';

const SESSION = '/api/v1/auth/session';
const signedOut = { status: 401, body: { error: 'unauthenticated' } };

test.beforeEach(async ({ page }) => {
  await page.goto('/');
});

test('the web origin reaches the real API', async ({ page }) => {
  expect(await apiFetch(page, '/api/health')).toMatchObject({ body: { status: 'ok' } });
  expect(await apiFetch(page, SESSION)).toEqual(signedOut);
});

test('a session of the test setup signs the browser in', async ({ page, context }) => {
  const user = await makeUser();
  await signIn(context, user.username);
  expect(await apiFetch(page, SESSION)).toMatchObject({
    status: 200,
    body: { user_id: user.userId, username: user.username, roles: ['student'] },
  });
});

test('a test user can sign in and out with its password', async ({ page }) => {
  const { username, password } = await makeUser();
  expect(await apiFetch(page, '/api/v1/auth/login', { username, password })).toMatchObject({
    status: 200,
    body: { username },
  });
  expect(await apiFetch(page, SESSION)).toMatchObject({ status: 200 });
  expect(await apiFetch(page, '/api/v1/auth/logout', {})).toMatchObject({ status: 204 });
  expect(await apiFetch(page, SESSION)).toEqual(signedOut);
});

test('an invite code of the test setup makes an account', async ({ page }) => {
  const body = {
    invite_code: await makeInviteCode(),
    username: newUsername(),
    password: PASSWORD,
  };
  expect(await apiFetch(page, '/api/v1/auth/signup', body)).toMatchObject({
    status: 201,
    body: { session: { username: body.username } },
  });
  // The cookies of the answer are a session of the new account.
  expect(await apiFetch(page, SESSION)).toMatchObject({
    status: 200,
    body: { username: body.username },
  });
});

test('the tests can read the mail sink', async ({ request }) => {
  const address = `${newUsername()}@example.test`;
  // No API route sends mail yet, so put one into the sink with its own send API.
  const sent = await request.post(`${realApiSettings().mailUrl}/api/v1/send`, {
    data: {
      From: { Email: 'noreply@mail.example.test' },
      To: [{ Email: address }],
      Subject: 'Harness check',
      Text: 'Hello',
    },
  });
  expect(sent.ok()).toBe(true);
  expect(await waitForMail(address)).toEqual([
    { subject: 'Harness check', text: expect.stringContaining('Hello') },
  ]);
});
