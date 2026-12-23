// The TalkBack test fixture: a page of the app in Chrome on the phone, real keys, and the text that
// TalkBack asked the speech engine to say.
//
// Real swipes and double-taps are not possible here: see docs/spikes/0007-screen-reader-tests.md.
// TalkBack follows the input focus, so the tests move the focus with the Tab key.
import { expect, test as base } from '@playwright/test';
import { adb, shell, sleep, topActivity } from './adb.ts';
import { restore, settingsSaved, setUp, talkBackOff, talkBackOn } from './device.ts';
import { listen } from './speech.ts';
import { startStub, type Content } from './stub.ts';
import { isAddressOf, screen, type UiNode } from './ui.ts';

// Fixed ports, not OT_E2E_PORT: the port is part of the origin in the Chrome of the phone. So the
// cleanup of a run also deletes the data that a stopped run left there.
export const APP_PORT = 47830;
export const API_PORT = 47831;
const ORIGIN = `localhost:${APP_PORT}`;
const CHROME = 'com.android.chrome';
// On the test phone, the cache work started up to 4 seconds after the last speech, had gaps of up
// to 4 seconds, and took up to 45 seconds.
const QUIET_MS = 8000;
const QUIET_LIMIT_MS = 120_000;

export interface Phone {
  /**
   * Signs in the test user of the e2e tests (e2e/lib/signed-in.ts) on this origin. The next
   * `open` shows the app as that user. The user stays until the end of the test.
   */
  signIn(): Promise<void>;
  /**
   * Sets the course and the saved progress that the stand-in server gives (stub.ts). The next
   * `open` installs the course, and pulls the progress of a signed-in user. The app keeps both
   * until the end of the test.
   */
  serve(content: Content): void;
  /**
   * Opens a path of the app in the Chrome tab of the run, puts the start of the Tab order at the
   * top of the page, then turns TalkBack on. On a screen with a header, the first Tab can go to a
   * control of the header that is not the first one.
   */
  open(path: string): Promise<void>;
  /**
   * Waits until TalkBack is quiet (`quiet`), then presses a key, for example `TAB` or `ENTER`
   * (Android key names).
   */
  press(key: string): Promise<void>;
  /**
   * Waits until TalkBack said something that matches each pattern. Returns what TalkBack said since
   * the last `press` or `open`, one item for each line.
   */
  hears(...patterns: RegExp[]): Promise<string[]>;
  /**
   * Presses Tab until TalkBack says something that matches the pattern, `keys` times at most. After
   * the last control of a page, Tab goes to Chrome, so keep `keys` near the count of controls.
   */
  tabTo(pattern: RegExp, keys: number): Promise<string[]>;
}

/** Throws if Chrome is not in front. A key or a tap would then go to another app. */
function requireChrome() {
  if (!topActivity().startsWith(CHROME)) {
    throw new Error('Chrome is not in front on the phone. The harness sends no input.');
  }
}

/**
 * The address bar of the tab in front, if Chrome is in front and the tab shows the test origin.
 * Looks for a few seconds: right after TalkBack goes off, or while a page loads, the screen can
 * show no address. Call it only while TalkBack is off (ui.ts). It gives no other address back: the
 * address of another tab is private.
 */
async function testBar(): Promise<UiNode | undefined> {
  for (let tries = 0; tries < 5; tries++) {
    if (topActivity().startsWith(CHROME)) {
      const bar = screen().find((node) => node.id === `${CHROME}:id/url_bar`);
      if (bar && isAddressOf(ORIGIN, bar.text)) return bar;
    }
    await sleep(2000);
  }
  return undefined;
}

/**
 * Types `url` in the address bar and presses Enter. The bar can lose the first key after Ctrl+L,
 * and Chrome then sends the rest to a web search. So Enter comes only when the bar shows `url`.
 */
async function typeAddress(url: string) {
  const bare = (address: string) => address.replace(/^http:\/\//, '');
  for (let tries = 0; tries < 3; tries++) {
    requireChrome();
    shell('input', 'keycombination', 'CTRL_LEFT', 'L');
    await sleep(1500);
    shell('input', 'text', url);
    // Removes a completion that Chrome adds after the typed text.
    shell('input', 'keyevent', 'KEYCODE_FORWARD_DEL');
    await sleep(500);
    const bar = screen().find((node) => node.id === `${CHROME}:id/url_bar`);
    if (bar && bare(bar.text) === bare(url)) {
      shell('input', 'keyevent', 'KEYCODE_ENTER');
      return;
    }
    // Leaves the address bar as it was.
    shell('input', 'keyevent', 'KEYCODE_ESCAPE');
    await sleep(500);
  }
  throw new Error('The address bar of Chrome did not take the address of the test page.');
}

/**
 * A point on the empty left edge of the page, just below the toolbar. A tap there puts the start of
 * the Tab order at the top of the page. Also checks that the test page is in front.
 */
async function pageStart() {
  const bar = await testBar();
  // A boolean, so that a failure does not print the address of another tab.
  expect(!!bar, 'the test page is in front').toBe(true);
  return { x: '8', y: String(bar!.bottom + 16) };
}

/**
 * The one tab of a run. An intent opens it, and each later address goes into its address bar, so a
 * run never adds a second tab to the Chrome of the person who owns the phone.
 */
function testTab() {
  let open = false;
  return {
    async go(path: string) {
      if (!open) {
        // The first load deletes what a stopped run left on this origin (stub.ts).
        const clear = `http://${ORIGIN}/api/sr/clear`;
        shell('am', 'start', '-a', 'android.intent.action.VIEW', '-d', clear, CHROME);
        open = true;
        await sleep(3000);
      }
      if (!(await testBar())) {
        throw new Error('The test tab is not in front on the phone. The harness types nothing.');
      }
      await typeAddress(`http://${ORIGIN}${path}`);
      // A fixed wait: the address shows before the page loads, and nothing on the phone says
      // that the load ended.
      await sleep(5000);
    },
    /** Deletes the data and service worker of the test origin (stub.ts), then closes the tab. */
    async close() {
      if (!open) return;
      // A failure here must not skip the rest of the cleanup of the run.
      try {
        if (await testBar()) {
          await this.go('/api/sr/clear');
          // Only a tab that shows the test origin, and only one.
          if (await testBar()) {
            shell('input', 'keycombination', 'CTRL_LEFT', 'W');
            return;
          }
        }
      } catch (error) {
        console.warn(String(error));
      }
      console.warn(
        `The test tab can still be open. If it is, close the tab of ${ORIGIN} on the phone.`,
      );
    },
  };
}

/**
 * Waits until TalkBack said nothing and did no work on its speech cache (`fillsCache`) for
 * `QUIET_MS`. A page can take some seconds to load on a phone, and TalkBack speaks while it does
 * ("Loading"). The cache work starts some seconds after the on-screen keyboard opens. A key in that
 * time gets no speech.
 */
async function quiet(speech: ReturnType<typeof listen>) {
  const start = Date.now();
  while (Date.now() - Math.max(start, speech.lastActivity()) < QUIET_MS) {
    if (Date.now() - start > QUIET_LIMIT_MS) {
      throw new Error(`TalkBack was not quiet within ${QUIET_LIMIT_MS / 1000} seconds.`);
    }
    await sleep(500);
  }
}

/** `reset` is not for tests: the `cleanOrigin` fixture calls it. */
type WorkerPhone = Phone & { reset(): Promise<void> };

export const test = base.extend<{ cleanOrigin: void }, { phone: WorkerPhone }>({
  // Each test starts with no data on the origin: no user, no pack, no events, no settings. So a
  // test does not depend on the tests that ran before it.
  cleanOrigin: [
    async ({ phone }, use) => {
      await phone.reset();
      await use();
    },
    { auto: true },
  ],
  phone: [
    // Playwright reads the fixtures of a fixture from this pattern, so it must stay.
    // eslint-disable-next-line no-empty-pattern
    async ({}, use) => {
      let ear: ReturnType<typeof listen> | undefined;
      const tab = testTab();
      let stub: Awaited<ReturnType<typeof startStub>> | undefined;
      try {
        stub = await startStub(API_PORT);
        const server = stub;
        await setUp();
        adb('reverse', `tcp:${APP_PORT}`, `tcp:${APP_PORT}`);
        const speech = listen();
        ear = speech;
        const send = (key: string) => {
          requireChrome();
          speech.forget();
          shell('input', 'keyevent', `KEYCODE_${key}`);
        };
        await use({
          async reset() {
            server.serve({});
            talkBackOff();
            await tab.go('/api/sr/clear');
          },
          async signIn() {
            talkBackOff();
            await tab.go('/api/sr/sign-in');
          },
          serve: (content) => server.serve(content),
          async open(path) {
            // TalkBack stays off while Chrome comes to the front, so that it does not read a tab of
            // the person who owns the phone.
            talkBackOff();
            await tab.go(path);
            const start = await pageStart();
            await talkBackOn();
            requireChrome();
            // Chrome builds the tree of a page for TalkBack when the page loads.
            shell('input', 'keycombination', 'CTRL_LEFT', 'R');
            await quiet(speech);
            requireChrome();
            shell('input', 'tap', start.x, start.y);
            await quiet(speech);
            speech.forget();
          },
          async press(key) {
            await quiet(speech);
            send(key);
          },
          async hears(...patterns) {
            for (const pattern of patterns) {
              await expect
                .poll(() => speech.said().join(' | '), { timeout: 20_000 })
                .toMatch(pattern);
            }
            return speech.said();
          },
          async tabTo(pattern, keys) {
            const heard: string[] = [];
            await quiet(speech);
            for (let key = 0; key < keys; key++) {
              send('TAB');
              // Waits for all of the speech of this key. The next key needs no second wait.
              await quiet(speech);
              heard.push(speech.said().join(' | '));
              if (pattern.test(heard.at(-1)!)) return speech.said();
            }
            throw new Error(`No match of ${pattern} in ${keys} Tab keys:\n${heard.join('\n')}`);
          },
        });
      } finally {
        ear?.stop();
        // Only after `setUp` saved the settings. If it failed before that, it changed nothing, and
        // TalkBack must stay as the person had it.
        if (settingsSaved) {
          try {
            // TalkBack goes off first: the tab that shows after the test tab is not ours.
            talkBackOff();
            await tab.close();
            shell('input', 'keyevent', 'KEYCODE_HOME');
            // `--remove` fails if the run stopped before it made the rule.
            if (adb('reverse', '--list').includes(`tcp:${APP_PORT}`)) {
              adb('reverse', '--remove', `tcp:${APP_PORT}`);
            }
          } finally {
            await restore();
          }
        }
        // After the tab: its last request deletes the data of the origin.
        stub?.close();
      }
    },
    { scope: 'worker', timeout: 180_000 },
  ],
});
