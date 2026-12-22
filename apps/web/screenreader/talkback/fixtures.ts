// The TalkBack test fixture: a page of the app in Chrome on the phone, real keys, and the text that
// TalkBack asked the speech engine to say.
//
// Real swipes and double-taps are not possible here: see docs/spikes/0007-screen-reader-tests.md.
// TalkBack follows the input focus, so the tests move the focus with the Tab key.
import { expect, test as base } from '@playwright/test';
import { adb, shell, sleep, topActivity } from './adb.ts';
import { setUp, restore, talkBackOff, talkBackOn } from './device.ts';
import { screen, tap, type UiNode } from './ui.ts';

export const APP_PORT = 47830;
export const API_PORT = 47831;
const ORIGIN = `localhost:${APP_PORT}`;
const CHROME = 'com.android.chrome';

/**
 * What TalkBack said since the last action, in order. A notification of another app is left out.
 * The log tag of each line is `talkback: <class>`, so a tag filter of logcat does not find it.
 */
export function spoken(): string[] {
  const line =
    /^V\/talkback: SpeechControllerImpl: Speaking fragment text="([\s\S]*?)", utteranceId=(.*)$/gm;
  return [...adb('logcat', '-d', '-v', 'tag').matchAll(line)]
    .filter(([, , event]) => !event!.includes('TYPE_NOTIFICATION_STATE_CHANGED'))
    .map(([, text]) => text!);
}

export interface Phone {
  /**
   * Opens a path of the app in a new Chrome tab, taps the text `heading`, then turns TalkBack on.
   * The tap puts the start of the Tab order in the page. It must not be a control.
   */
  open(path: string, heading: string): Promise<void>;
  /** Presses a key, for example `TAB` or `ENTER` (Android key names). */
  press(key: string): void;
  /** Waits until TalkBack said something that matches each pattern. */
  hears(...patterns: RegExp[]): Promise<void>;
}

/** The text of the address bar of the tab in front, or `''`. */
const addressIn = (nodes: UiNode[]) =>
  nodes.find((node) => node.id === `${CHROME}:id/url_bar`)?.text ?? '';

/**
 * The node of the heading on the test page. Chrome builds the tree of a page only after the first
 * dump asks for it, so the first dumps can hold no page text.
 */
async function findHeading(heading: string): Promise<UiNode> {
  let nodes: UiNode[] = [];
  for (let tries = 0; tries < 5; tries++) {
    nodes = screen();
    expect(addressIn(nodes), 'the test page is in front').toContain(ORIGIN);
    const title = nodes.find((node) => node.text === heading);
    if (title) return title;
    await sleep(2000);
  }
  throw new Error(`"${heading}" is not on the page.`);
}

/** Unregisters the service worker and deletes the data of the test origin only (stub.mjs). */
async function cleanOrigin() {
  openUrl(`http://${ORIGIN}/api/sr/clear`);
  await sleep(3000);
}

const openUrl = (url: string) =>
  shell(
    'am',
    'start',
    '-a',
    'android.intent.action.VIEW',
    '-d',
    url,
    // Chrome uses the same tab again for the next URL of this id.
    '--es',
    'com.android.browser.application_id',
    'othertongue-screen-reader-test',
    CHROME,
  );

/** Closes the tab of the tests, and no other tab. */
async function closeTab() {
  if (!topActivity().startsWith(CHROME) || !addressIn(screen()).includes(ORIGIN)) return;
  shell('input', 'keycombination', 'CTRL_LEFT', 'W');
  await sleep(1000);
}

export const test = base.extend<object, { phone: Phone }>({
  phone: [
    // Playwright reads the fixtures of a fixture from this pattern, so it must stay.
    // eslint-disable-next-line no-empty-pattern
    async ({}, use) => {
      try {
        await setUp();
        adb('reverse', `tcp:${APP_PORT}`, `tcp:${APP_PORT}`);
        await use({
          async open(path, heading) {
            // TalkBack stays off while Chrome comes to the front, so that it does not read a tab of
            // the person who owns the phone.
            talkBackOff();
            openUrl(`http://${ORIGIN}${path}`);
            await sleep(5000);
            const title = await findHeading(heading);
            tap(title);
            await sleep(1000);
            await talkBackOn();
            adb('logcat', '-c');
          },
          press(key) {
            adb('logcat', '-c');
            shell('input', 'keyevent', `KEYCODE_${key}`);
          },
          async hears(...patterns) {
            for (const pattern of patterns) {
              await expect.poll(() => spoken().join(' | '), { timeout: 10_000 }).toMatch(pattern);
            }
          },
        });
      } finally {
        // TalkBack goes off first: the tab that shows after the test tab is not ours.
        try {
          talkBackOff();
          await cleanOrigin();
          await closeTab();
          shell('input', 'keyevent', 'KEYCODE_HOME');
          adb('reverse', '--remove', `tcp:${APP_PORT}`);
        } finally {
          await restore();
        }
      }
    },
    { scope: 'worker', timeout: 180_000 },
  ],
});
