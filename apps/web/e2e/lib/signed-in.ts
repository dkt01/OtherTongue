/**
 * The signed-in user of the tests with the stub API, which has no sign-in. The `--mode e2e` build
 * reads it from `localStorage` (src/lib/auth/e2e-user.ts) and signs that user in one time: after
 * a sign-out, a reload stays signed out. The tests against the real API do not use this state: they
 * sign in with `signIn` or `signInDevice` of real-api.ts.
 */
export const E2E_USER = { userId: '00000000-0000-4000-8000-0000000000e2', username: 'Asha' };
/** `ot-user-<userId>` of that user. */
export const E2E_USER_DB = `ot-user-${E2E_USER.userId}`;

/** The browser state of a test that starts signed in, for the app at `origin`. */
export const signedIn = (origin: string) => ({
  cookies: [],
  origins: [{ origin, localStorage: [{ name: 'otE2eUser', value: JSON.stringify(E2E_USER) }] }],
});

/** The browser state of a test that starts with nobody signed in. */
export const SIGNED_OUT = { cookies: [], origins: [] };
