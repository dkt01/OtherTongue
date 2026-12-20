// Helpers for the tests against the real API (e2e/api/). Import `test` from here.
//
// Bead OtherTongue-uei.39 adds the rate limits (docs/specs/auth.md section 6). All tests come from
// one address, so then the whole run gets 10 requests a minute from that address on each auth route
// that needs no session, and 5 accounts made by sign-up. So make accounts and sessions here, and
// call the sign-up and sign-in routes only in the tests of those routes.
import { execFile } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { test as base, expect, type BrowserContext, type Page } from '@playwright/test';
import { buildNumber } from '../../build-number';
import { binaries } from './real-api-binaries';
import { realApiSettings } from './real-api-env';

/** The password of each account that `makeUser` makes. */
export const PASSWORD = 'correct horse battery';

const run = promisify(execFile);
let build: string | undefined;
let cached: ReturnType<typeof binaries> | undefined;

async function command(program: 'api' | 'fixture', ...args: string[]) {
  cached ??= binaries();
  const { stdout } = await run(cached[program], args, { env: realApiSettings().apiEnv });
  return stdout;
}

/**
 * Run a command of the API binary that the operator uses (for example `reviewer grant`), with the
 * settings of the test API. `input` goes to standard input. A failed command rejects.
 */
export function adminCommand(args: string[], input?: string) {
  cached ??= binaries();
  return new Promise<{ stdout: string; stderr: string }>((resolve, reject) => {
    const child = execFile(
      cached!.api,
      args,
      { env: realApiSettings().apiEnv, maxBuffer: 16 * 1024 * 1024 },
      (error, stdout, stderr) =>
        error
          ? reject(new Error(`${args.join(' ')}: ${stderr || error.message}`))
          : resolve({ stdout, stderr }),
    );
    child.stdin?.end(input);
  });
}

/** A test fails when the API answers 429 to the page. A test does not retry after a 429. */
export const test = base.extend<{ noRateLimit: void }>({
  noRateLimit: [
    async ({ context }, use) => {
      const limited: string[] = [];
      context.on('response', (response) => {
        if (response.status() === 429) limited.push(response.url());
      });
      await use();
      expect(limited, 'requests that got 429').toEqual([]);
    },
    { auto: true },
  ],
});

/** A username that no other test has. */
export const newUsername = () => `e2e${randomBytes(6).toString('hex')}`;

/** A new account with `PASSWORD`, put into the database (no sign-up request). */
export async function makeUser(username = newUsername()) {
  const answer = await command('fixture', 'user', username, PASSWORD);
  const { userId } = JSON.parse(answer) as { userId: string };
  return { userId, username, password: PASSWORD };
}

/** Sign the browser context in: a new session row and its cookies (no sign-in request). */
export async function signIn(context: BrowserContext, username: string) {
  const answer = await command('fixture', 'session', username);
  const cookies = JSON.parse(answer) as {
    name: string;
    value: string;
    sameSite: 'Lax' | 'Strict';
  }[];
  await context.addCookies(
    cookies.map((cookie) => ({ ...cookie, domain: 'localhost', path: '/', httpOnly: true })),
  );
}

/** `signIn`, and also the user of the device, so that the app opens signed in. */
export async function signInDevice(
  context: BrowserContext,
  { userId, username }: { userId: string; username: string },
) {
  await signIn(context, username);
  // The `e2e` build takes the user of the device from here (src/lib/auth/e2e-user.ts).
  await context.addInitScript(
    (value) => localStorage.setItem('otE2eUser', value),
    JSON.stringify({ userId, username }),
  );
}

/** A new invite code, from the command that the operator uses. */
export async function makeInviteCode() {
  const answer = await command('api', 'invite', 'create');
  const code = /^Invite code: (\S+)$/m.exec(answer)?.[1];
  if (!code) throw new Error('"invite create" printed no code');
  return code;
}

/**
 * Call an API route from the page, as the app does: same origin, with the cookies of the context.
 * The page must be on the app already.
 */
export function apiFetch(page: Page, path: string, body?: unknown) {
  build ??= buildNumber(fileURLToPath(new URL('.', import.meta.url)));
  return page.evaluate(
    async ({ path, body, build }) => {
      const headers: Record<string, string> = { 'OT-App-Build': build };
      const init: RequestInit = { headers };
      if (body !== undefined) {
        headers['Content-Type'] = 'application/json';
        init.method = 'POST';
        init.body = JSON.stringify(body);
      }
      const response = await fetch(path, init);
      const text = await response.text();
      return { status: response.status, body: text ? (JSON.parse(text) as unknown) : null };
    },
    { path, body, build },
  );
}

/**
 * Waits until the server has each change of the signed-in user: the outbox of the device is empty.
 * A sign-out before that asks about unsynced changes. Do not use the sync state of the masthead
 * here: it can say "Synced" for a moment after a new event. Call it after a page shows that
 * stored its event, for example the home screen after "Skip to lessons".
 */
export async function waitForEmptyOutbox(page: Page) {
  const answer = await apiFetch(page, '/api/v1/auth/session');
  const { user_id: userId } = answer.body as { user_id: string };
  const count = () =>
    page.evaluate(async (name) => {
      const db = await new Promise<IDBDatabase>((resolve, reject) => {
        const request = indexedDB.open(name);
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
      const rows = await new Promise<number>((resolve, reject) => {
        const request = db.transaction('outbox').objectStore('outbox').count();
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
      db.close();
      return rows;
    }, `ot-user-${userId}`);
  // A new event goes out 5 s after it, so this takes more than one retry.
  await expect.poll(count, { message: 'changes in the outbox', timeout: 20_000 }).toBe(0);
}

export interface Mail {
  subject: string;
  text: string;
}

/** The mails to `address` in the mail sink, when at least `count` of them are there. */
export async function waitForMail(address: string, count = 1): Promise<Mail[]> {
  const { mailUrl } = realApiSettings();
  const read = async <T>(path: string) => {
    const response = await fetch(`${mailUrl}${path}`);
    if (!response.ok) throw new Error(`the mail sink answered ${response.status} to ${path}`);
    return (await response.json()) as T;
  };
  const search = `/api/v1/search?query=${encodeURIComponent(`to:${address}`)}`;
  let found: { ID: string }[] = [];
  await expect
    .poll(async () => {
      found = (await read<{ messages: { ID: string }[] }>(search)).messages;
      return found.length;
    })
    .toBeGreaterThanOrEqual(count);
  return Promise.all(
    found.map(async ({ ID }) => {
      const mail = await read<{ Subject: string; Text: string }>(`/api/v1/message/${ID}`);
      return { subject: mail.Subject, text: mail.Text };
    }),
  );
}
