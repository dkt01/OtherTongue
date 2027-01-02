// What NVDA says after "Next word" on a "New words" step (docs/screen-reader-checklist.md, section
// 6.1, row L6): "Word 2 of 3" and the new word, one time.
//
// The case of the first test: large text in a small window, so the header and the action bar
// scroll with the page. The player then writes the status line ("Word 2 of 3: …") and moves the
// focus to the new word. NVDA gets two things to say. It could say the word two times, or stop the
// status line for the focus. The second test is the control: the bars stay in view, the focus stays
// on the button, and NVDA gets only the status line.
//
// Result of 2027-01-02: in the first case NVDA says the word two times, and it does not stop the
// status line (bug OtherTongue-cdta.132). The first test expects that result until the bug is
// fixed.
//
// The learner uses the keyboard: Tab to "Next word", then Enter. The lesson is the fixture of the
// browser tests. It is test data, not course content.
//
// Not here: the voice. The log has the text that NVDA sends to its voice, not the sound. The
// TalkBack check of this row needs a phone.
import { nvdaTest as test } from '@guidepup/playwright';
import { expect, type Page } from '@playwright/test';
import { ports } from '../../e2e/lib/ports.ts';
import { signedIn } from '../../e2e/lib/signed-in.ts';
import { logNvda, openWithNvda } from './open.ts';
import { record, wordMoveProblems, type SpeechEvent } from './speech.ts';
import {
  installCourse,
  type Layout,
  LESSON_PATH,
  LESSON_TITLE,
  lessonPage,
  nextWord,
  NOT_PINNED,
  PINNED,
  SECOND,
  startWords,
  tabTo,
  word,
  wordStatus,
} from './words.ts';

test.use({
  storageState: signedIn(`http://localhost:${ports.app}`),
  // All that NVDA says for a key, and not only its first phrase: the status line and the focus are
  // two phrases.
  nvdaStartOptions: { capture: true },
});

test.afterEach(async ({ page, nvda }, testInfo) => {
  if (testInfo.status === testInfo.expectedStatus) return;
  await logNvda(nvda);
  // A key that went to another window leaves the focus where it was.
  console.log(
    await page.evaluate(() => {
      const focused = document.activeElement;
      return `Focus: ${focused?.tagName} "${focused?.textContent?.trim()}" at ${location.pathname}`;
    }),
  );
});

/** The part of the `nvda` fixture that the helpers need. */
interface Nvda {
  navigateToWebContent(): Promise<void>;
  press(key: string, options: { captureOptions: { initialTimeout: number } }): Promise<void>;
  lastSpokenPhrase(): Promise<string>;
  spokenPhraseLog(): Promise<string[]>;
}

/**
 * Guidepup waits 1 s for the speech of a key and then records nothing. A key waits longer, as in
 * culture.sr.ts: the Windows 11 runner can be slow. Speech that comes sooner adds no time.
 */
const SPEECH_WAIT = { captureOptions: { initialTimeout: 5_000 } };

/** Presses a key through NVDA, and gives what NVDA said for it. */
async function press(nvda: Nvda, key: string): Promise<string> {
  await nvda.press(key, SPEECH_WAIT);
  return nvda.lastSpokenPhrase();
}

/**
 * Opens word 1 of the "New words" step with NVDA in the page. Then moves the focus to "Next word"
 * with Tab, as a keyboard user does.
 */
async function toNextWord(page: Page, nvda: Nvda, layout: Layout) {
  // The home page installs the course.
  await installCourse(page);
  await openWithNvda({ page, nvda }, LESSON_PATH, LESSON_TITLE);
  await startWords(page, layout);
  // The helper switches and "Report a problem" come before the button.
  const said = await tabTo(nextWord(page), () => press(nvda, 'Tab'));
  expect(said).toContain('Next word');
  expect(said).toMatch(/button/i);
}

/**
 * Presses Enter on "Next word" through NVDA. Gives the messages of NVDA for that key. It logs them
 * before a check can fail, so that the log of each run shows what NVDA did.
 */
async function pressNextWord(nvda: Nvda): Promise<SpeechEvent[]> {
  const events = await record(() => nvda.press('Enter', SPEECH_WAIT));
  const phrase = await nvda.lastSpokenPhrase();
  console.log('The messages of NVDA for Enter on "Next word":');
  for (const { at, type, text } of events) console.log(`  ${at} ms ${type} ${text}`);
  console.log(`The speech that Guidepup kept for that key: ${phrase}`);
  console.log(await nvda.spokenPhraseLog());

  // `record` reads a private part of Guidepup. If an update of Guidepup changes that part, the
  // record is empty, and the checks of the speech would not know why.
  const spoken = events.filter((event) => event.type === 'speak').map((event) => event.text);
  expect(spoken.join('. '), 'the record has the speech that Guidepup kept').toContain(phrase);
  return events;
}

/** How many times `part` is in the texts that NVDA spoke. */
function timesSaid(events: readonly SpeechEvent[], part: string): number {
  const spoken = events.filter((event) => event.type === 'speak').map((event) => event.text);
  return spoken.join('\n').split(part).length - 1;
}

// KNOWN BUG OtherTongue-cdta.132: NVDA says the new word two times. The status line has the word,
// and then the focus moves to the word. The correct result is "Word 2 of 3" and the word one time
// (checklist, row L6).
test('with no pinned bar, NVDA says "Word 2 of 3" one time and the new word two times (bug OtherTongue-cdta.132)', async ({
  page,
  nvda,
}) => {
  await toNextWord(page, nvda, NOT_PINNED);
  await expect(lessonPage(page)).toHaveAttribute('data-pinned', 'false');

  const events = await pressNextWord(nvda);

  // This is the case with no pinned bar: the page wrote the status line, and the focus is on the
  // new word.
  await expect(word(page)).toHaveText(SECOND.word);
  await expect(wordStatus(page)).toHaveText(SECOND.status);
  await expect(word(page)).toBeFocused();
  await expect(lessonPage(page)).toHaveAttribute('data-pinned', 'false');

  // The known bug, and no other problem: NVDA says the word for the status line and again for the
  // focus. It says the place one time, and it does not stop its speech. This check fails when the
  // bug is fixed. Then expect `[]` here, as the control does, and remove the 2 counts and the bug
  // from the title: bead OtherTongue-cdta.132 has this step.
  expect(wordMoveProblems(events, SECOND.place, SECOND.word)).toEqual(['double read']);
  expect(timesSaid(events, SECOND.place), 'the times that NVDA said the place').toBe(1);
  expect(timesSaid(events, SECOND.word), 'the times that NVDA said the word').toBe(2);
});

test('with pinned bars, NVDA says "Word 2 of 3" and the new word one time', async ({
  page,
  nvda,
}) => {
  await toNextWord(page, nvda, PINNED);
  await expect(lessonPage(page)).toHaveAttribute('data-pinned', 'true');

  const events = await pressNextWord(nvda);

  // The control: the same status line, and no move of the focus.
  await expect(word(page)).toHaveText(SECOND.word);
  await expect(wordStatus(page)).toHaveText(SECOND.status);
  await expect(nextWord(page)).toBeFocused();
  await expect(lessonPage(page)).toHaveAttribute('data-pinned', 'true');

  expect(wordMoveProblems(events, SECOND.place, SECOND.word)).toEqual([]);
});
