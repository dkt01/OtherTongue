// What NVDA says in the list of culture notes and in a note (docs/specs/festivals.md section 14,
// "Screen reader"): the name of the view, each row with its lines and the tag "Today", the title
// and each heading of a note, and the name of each play control. The festivals are test data
// (e2e/lib/festival-data.ts).
//
// The check of the language of a greeting stays with a person: the log of NVDA has the text that
// it says, not the voice that says it.
import { nvdaTest as test } from '@guidepup/playwright';
import { expect, type Page } from '@playwright/test';
import { openHome } from '../../e2e/lib/course.ts';
import { festivalFiles, festivalRows, HARVEST, HARVEST_DAY } from '../../e2e/lib/festival-data.ts';
import { ports } from '../../e2e/lib/ports.ts';
import { signedIn } from '../../e2e/lib/signed-in.ts';
import { logNvda, openWithNvda } from './open.ts';

test.use({
  storageState: signedIn(`http://localhost:${ports.app}`),
  // What NVDA says for each step, and not only the first.
  nvdaStartOptions: { capture: true },
});

test.afterEach(async ({ nvda }, testInfo) => {
  if (testInfo.status !== testInfo.expectedStatus) await logNvda(nvda);
});

/** The part of the `nvda` fixture that `read` needs. */
interface Reader<Command> {
  perform(command: Command, options: { captureOptions: { initialTimeout: number } }): Promise<void>;
  lastSpokenPhrase(): Promise<string>;
}

/**
 * Guidepup waits 1 s for the speech of a key and then records nothing. On the Windows 11 runner, a
 * key on the first play button recorded nothing, and NVDA did move to it (CI run 52782971038). So
 * a key waits longer. Speech that comes sooner adds no time.
 */
const SPEECH_WAIT = { captureOptions: { initialTimeout: 5_000 } };

/** Presses a browse mode key `times` times, and gives all that NVDA said for these keys. */
async function read<Command>(
  nvda: Reader<Command>,
  command: Command,
  times: number,
): Promise<string> {
  const said: string[] = [];
  for (let at = 0; at < times; at++) {
    await nvda.perform(command, SPEECH_WAIT);
    said.push(await nvda.lastSpokenPhrase());
  }
  return said.join('\n');
}

/** The home page installs the pack with the test festivals, on a day of the festival `HARVEST`. */
async function install(page: Page) {
  await page.clock.setFixedTime(HARVEST_DAY);
  await openHome(page, '/', festivalRows(), festivalFiles());
}

test('NVDA reads the list of culture notes: the views and each row', async ({ page, nvda }) => {
  await install(page);
  await openWithNvda({ page, nvda }, '/dictionary/culture', 'Dictionary');
  await expect(page.locator('ul.results a.result')).toHaveCount(4);

  // The links of the frame, the 2 views, then the 4 rows. A row is one link: its name has the
  // name in the script, the romanization, the English name, the tag and the time of the year.
  const links = await read(nvda, nvda.keyboardCommands.moveToNextLink, 16);
  expect(links).toMatch(/Culture notes/);
  expect(links).toMatch(/current page/i);
  expect(links).toMatch(/panta panduga[\s\S]*Harvest Days[\s\S]*Today[\s\S]*January/);
  expect(links).toMatch(/Lamp Night[\s\S]*Unverified/);

  console.log(await nvda.spokenPhraseLog());
});

test('NVDA reads a culture note: the title, each heading and each play control', async ({
  page,
  nvda,
}) => {
  await install(page);
  await openWithNvda({ page, nvda }, `/dictionary/culture/${HARVEST}`, 'Harvest Days');
  await expect(page.getByRole('main').getByRole('button', { name: /^Play/ })).toHaveCount(2);

  // The title and the first 2 parts.
  const first = await read(nvda, nvda.keyboardCommands.moveToNextHeading, 3);
  expect(first).toMatch(/Harvest Days[\s\S]*level 1/i);
  expect(first).toMatch(/What it is[\s\S]*level 2/i);
  expect(first).toContain('What people say');

  // 2 greetings have a clip. The name of each play control has the romanization of its greeting,
  // so the 2 controls have 2 names. Then the control for slow audio.
  const buttons = await read(nvda, nvda.keyboardCommands.moveToNextButton, 3);
  expect(buttons).toMatch(/Play[\s\S]*panduga shubhaakaankshalu/);
  expect(buttons).toMatch(/Play[\s\S]*shubham/);
  expect(buttons).toMatch(/Slow all audio on this page/);

  // The parts after the greetings. The app has no skin for this festival, so the note has no
  // part "Why the app looks different".
  const last = await read(nvda, nvda.keyboardCommands.moveToNextHeading, 2);
  expect(last).toContain('Words for the festival');
  expect(last).toContain('Read it again');

  console.log(await nvda.spokenPhraseLog());
});
