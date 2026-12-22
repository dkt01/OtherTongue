// The TalkBack test fixture: a page of the app in Chrome on the phone, real keys, and the text that
// TalkBack asked the speech engine to say.
//
// Real swipes and double-taps are not possible here: see docs/spikes/0007-screen-reader-tests.md.
// TalkBack follows the input focus, so the tests move the focus with the Tab key.
import { expect, test as base } from '@playwright/test';
import { adb, shell, sleep, topActivity } from './adb.ts';
import { setUp, restore, talkBackOff, talkBackOn } from './device.ts';
import { listen } from './speech.ts';
import { screen, type UiNode } from './ui.ts';

export const APP_PORT = 47830;
export const API_PORT = 47831;
const ORIGIN = `localhost:${APP_PORT}`;
const CHROME = 'com.android.chrome';

export interface Phone {
  /**
   * Opens a path of the app in the Chrome tab of the run, puts the start of the Tab order at the top of the
   * page, then turns TalkBack on.
   */
  open(path: string): Promise<void>;
  /** Presses a key, for example `TAB` or `ENTER` (Android key names). */
  press(key: string): void;
  /** Waits until TalkBack said something that matches each pattern. */
  hears(...patterns: RegExp[]): Promise<void>;
}

/** The text of the address bar of the tab in front, or `''`. */
const addressIn = (nodes: UiNode[]) =>
  nodes.find((node) => node.id === `${CHROME}:id/url_bar`)?.text ?? '';

/**
 * A point on the empty left edge of the page, just below the toolbar. A tap there puts the start of
 * the Tab order at the top of the page. Also checks that the test page is in front.
 */
function pageStart() {
  const nodes = screen();
  expect(addressIn(nodes), 'the test page is in front').toContain(ORIGIN);
  const bar = nodes.find((node) => node.id === `${CHROME}:id/url_bar`)!;
  return { x: '8', y: String(bar.bottom + 16) };
}

/**
 * The one tab of a run. An intent opens it, and each later address goes into its address bar, so a
 * run never adds a second tab to the Chrome of the person who owns the phone.
 */
function testTab() {
  let open = false;
  return {
    async go(path: string) {
      const url = `http://${ORIGIN}${path}`;
      if (!open) {
        shell('am', 'start', '-a', 'android.intent.action.VIEW', '-d', url, CHROME);
        open = true;
      } else {
        shell('input', 'keycombination', 'CTRL_LEFT', 'L');
        shell('input', 'text', url);
        // Removes a completion that Chrome adds after the typed text.
        shell('input', 'keyevent', 'KEYCODE_FORWARD_DEL', 'KEYCODE_ENTER');
      }
      await sleep(5000);
    },
    /** Deletes the data and the service worker of the test origin (stub.mjs), then closes the tab. */
    async close() {
      if (!open || !topActivity().startsWith(CHROME)) return;
      await this.go('/api/sr/clear');
      // Only a tab that shows the test origin, and only one.
      if (addressIn(screen()).includes(ORIGIN)) shell('input', 'keycombination', 'CTRL_LEFT', 'W');
    },
  };
}

/**
 * Waits until TalkBack says nothing new for a few seconds. A page can take that long to load on a
 * phone, and TalkBack speaks while it does ("Loading").
 */
async function quiet(speech: ReturnType<typeof listen>) {
  let count = -1;
  for (let tries = 0; tries < 8 && count !== speech.said().length; tries++) {
    count = speech.said().length;
    await sleep(4000);
  }
}

export const test = base.extend<object, { phone: Phone }>({
  phone: [
    // Playwright reads the fixtures of a fixture from this pattern, so it must stay.
    // eslint-disable-next-line no-empty-pattern
    async ({}, use) => {
      let ear: ReturnType<typeof listen> | undefined;
      const tab = testTab();
      try {
        await setUp();
        adb('reverse', `tcp:${APP_PORT}`, `tcp:${APP_PORT}`);
        const speech = (ear = listen());
        await use({
          async open(path) {
            // TalkBack stays off while Chrome comes to the front, so that it does not read a tab of
            // the person who owns the phone.
            talkBackOff();
            await tab.go(path);
            const start = pageStart();
            await talkBackOn();
            // Chrome builds the tree of a page for TalkBack when the page loads.
            shell('input', 'keycombination', 'CTRL_LEFT', 'R');
            await quiet(speech);
            shell('input', 'tap', start.x, start.y);
            await quiet(speech);
            speech.forget();
          },
          press(key) {
            speech.forget();
            shell('input', 'keyevent', `KEYCODE_${key}`);
          },
          async hears(...patterns) {
            for (const pattern of patterns) {
              await expect
                .poll(() => speech.said().join(' | '), { timeout: 20_000 })
                .toMatch(pattern);
            }
          },
        });
      } finally {
        // TalkBack goes off first: the tab that shows after the test tab is not ours.
        ear?.stop();
        try {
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
    },
    { scope: 'worker', timeout: 180_000 },
  ],
});
