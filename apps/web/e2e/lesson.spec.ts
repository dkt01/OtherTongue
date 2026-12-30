// The lesson player: the main path, "Back", exit, and the sound cases of docs/specs/lessons.md.
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import {
  button,
  expectStep,
  finishLesson,
  fixture,
  goToStep,
  passRetype,
  heading,
  LESSON_ID,
  openLesson,
  passWords,
  PAUSE_MS,
  press,
  resultHeading,
  reviews,
  storedEvents,
  storedSetting,
  wordPlace,
  WORDS,
} from './lib/lesson';
import { serveCourse } from './lib/course';
import { atRest } from './lib/motion';
import { waitForServiceWorker } from './lib/service-worker';

test('a lesson runs from start to end and saves its events', async ({ page }) => {
  await openLesson(page);
  await expect(heading(page)).toHaveText('Fixture lesson');
  await expect(page).toHaveTitle('Fixture lesson - Other Tongue');
  await finishLesson(page);

  await expect(page.getByText('0 right, 5 to review, 1 step skipped.')).toBeVisible();
  await expect(page.getByRole('cell', { name: 'mother' })).toBeVisible();
  await expect.poll(async () => (await storedEvents(page)).length).toBe(7);
  const events = await storedEvents(page);
  expect(events[0]).toMatchObject({ type: 'lesson.started', payload: { lessonId: LESSON_ID } });
  expect(events.at(-1)).toMatchObject({ type: 'lesson.completed' });
  expect(await reviews(page)).toEqual([
    'recognition te-amma hint',
    'matching te-amma hint',
    'matching te-akka hint',
    'matching te-anna hint',
    'recall te-anna hint',
  ]);

  await press(page, 'Back to the path');
  await expect(heading(page)).toHaveText('Learn');
  await expect(page).toHaveURL('/');
});

test('with no network, a lesson runs to the end and the progress stays', async ({
  page,
  context,
}) => {
  await openLesson(page);
  await waitForServiceWorker(page);
  await context.setOffline(true);
  await page.reload();

  await finishLesson(page);
  await expect.poll(async () => (await storedEvents(page)).length).toBe(7);

  await page.reload();
  await expect(heading(page)).toHaveText('Fixture lesson');
  expect(await storedEvents(page)).toHaveLength(7);
});

test('leaving a lesson asks first, and the next run starts at step 1', async ({ page }) => {
  await openLesson(page);
  await goToStep(page, 3);

  await press(page, 'Leave lesson');
  const dialog = page.getByRole('dialog', { name: 'Leave this lesson?' });
  await expect(dialog).toBeVisible();
  await press(page, 'Keep learning');
  await expect(dialog).toBeHidden();
  await expectStep(page, 3, 'Choose the meaning');

  await press(page, 'Leave lesson');
  await dialog.getByRole('button', { name: 'Leave lesson' }).click();
  await expect(heading(page)).toHaveText('Learn');

  await page.goto(`/lesson/${LESSON_ID}`);
  await press(page, 'Start lesson');
  await expectStep(page, 1, 'New words');
  await expect(button(page, 'Back')).toHaveCount(0);
});

test('"Back" shows earlier steps read only and makes an open quiz a hint', async ({ page }) => {
  await openLesson(page);
  await goToStep(page, 3);
  await expect(button(page, 'Back')).toHaveAccessibleDescription(
    'Back before you answer counts as a hint.',
  );

  await press(page, 'Back');
  await expectStep(page, 2, 'Step 2, earlier, read only: Note');
  await expect(heading(page)).toBeFocused();
  await expect(page.getByText('Earlier step. Read only.')).toBeVisible();
  await expect(page.getByText('You looked back before you answered step 3.')).toBeVisible();
  // "Next step" is hidden when the next step is the current step.
  await expect(button(page, 'Next step')).toHaveCount(0);
  await expect(page.getByRole('progressbar')).toHaveAccessibleName(
    'Lesson progress: step 3 of 7 reached',
  );

  await press(page, 'Back');
  await expectStep(page, 1, /New words/);
  await press(page, 'Next step');
  await expectStep(page, 2, /Note/);
  await press(page, 'Return to step 3');
  await expectStep(page, 3, 'Choose the meaning');
  await expect(
    page.getByText('This step now counts as a hint. You can still answer.'),
  ).toBeVisible();
  await expect(button(page, 'Back')).toHaveAccessibleDescription('');
  await expect(button(page, 'Check')).toBeVisible();
  await expect.poll(() => reviews(page)).toEqual(['recognition te-amma hint']);

  // "Back" from the next open quiz counts for that step. The answered step gets no new record.
  await press(page, 'Show answer');
  await press(page, 'Continue');
  await press(page, 'Back');
  await expectStep(page, 3, /Choose the meaning/);
  await expect(page.getByText('The answer is:')).toBeVisible();
  await expect(button(page, 'Show answer')).toHaveCount(0);
  await expect
    .poll(() => reviews(page))
    .toEqual(['recognition te-amma hint', 'listening te-akka hint']);
});

test('the browser back gesture works like "Back"', async ({ page }) => {
  await openLesson(page);
  await goToStep(page, 3);
  const dialog = page.getByRole('dialog');

  await page.goBack();
  await expectStep(page, 2, /Note/);
  await expect(page.getByText('You looked back before you answered step 3.')).toBeVisible();
  await page.goBack();
  await expectStep(page, 1, /New words/);

  // On step 1 it asks before it leaves. In the dialog it closes the dialog.
  await page.goBack();
  await expect(dialog).toBeVisible();
  // The player restores the step entry asynchronously after it opens the dialog.
  await expect.poll(() => page.evaluate(() => history.state?.otLessonDepth)).toBe(1);
  await page.goBack();
  await expect(dialog).toBeHidden();
  // Wait for the second restoration before the next lesson action.
  await expect.poll(() => page.evaluate(() => history.state?.otLessonDepth)).toBe(1);
  await expectStep(page, 1, /New words/);

  await press(page, 'Return to step 3');
  await page.goBack();
  await expectStep(page, 2, /Note/);
});

test('a back or forward gesture focuses a new heading, so it is announced', async ({ page }) => {
  await openLesson(page);
  await press(page, 'Start lesson');
  await passWords(page);
  await expect(heading(page)).toHaveText('Note');
  await expect(heading(page)).toBeFocused();

  // The focus is on the heading already. Only a new node makes a screen reader speak.
  for (const [move, title] of [
    [() => page.goBack(), /New words/],
    [() => page.goForward(), 'Note'],
  ] as const) {
    const before = await heading(page).elementHandle();
    await move();
    await expect(heading(page)).toHaveText(title);
    await expect(heading(page)).toBeFocused();
    expect(await before!.evaluate((node) => node.isConnected)).toBe(false);
  }
});

test('after a new run, a forward gesture stays on step 1', async ({ page }) => {
  await openLesson(page);
  await finishLesson(page);
  await press(page, 'Do the lesson again');
  await expectStep(page, 1, 'New words');
  await page.goForward();
  await expectStep(page, 1, 'New words');
  // The screen and the history still agree: back on step 1 asks to leave.
  await page.goBack();
  await expect(page.getByRole('dialog')).toBeVisible();
});

test('after leaving, the focus is on the home heading, and forward opens the lesson', async ({
  page,
}) => {
  await openLesson(page);
  await press(page, 'Start lesson');
  await press(page, 'Leave lesson');
  await page.getByRole('dialog').getByRole('button', { name: 'Leave lesson' }).click();
  await expect(heading(page)).toHaveText('Learn');
  await expect(heading(page)).toBeFocused();

  await page.goForward();
  await expect(page).toHaveURL(`/lesson/${LESSON_ID}`);
  await expect(heading(page)).toHaveText('Fixture lesson');
  await page.goBack();
  await expect(heading(page)).toHaveText('Learn');
  await expect(page).toHaveURL('/');
});

test('a second forward gesture after leaving stays on the lesson start screen', async ({
  page,
}) => {
  await openLesson(page);
  await goToStep(page, 3);
  await press(page, 'Leave lesson');
  await page.getByRole('dialog').getByRole('button', { name: 'Leave lesson' }).click();
  await expect(heading(page)).toHaveText('Learn');

  await page.goForward();
  await expect(heading(page)).toHaveText('Fixture lesson');
  await page.goForward();
  await expect(heading(page)).toHaveText('Fixture lesson');
  await expect(page).toHaveURL(`/lesson/${LESSON_ID}`);
  // The screen and the history still agree.
  await press(page, 'Start lesson');
  await expectStep(page, 1, 'New words');
  await page.goBack();
  await expect(page.getByRole('dialog')).toBeVisible();
});

test('after a reload in a lesson, one back gesture on the start screen goes home', async ({
  page,
}) => {
  await page.goto('/');
  await openLesson(page);
  await goToStep(page, 3);
  await page.reload();
  await expect(heading(page)).toHaveText('Fixture lesson');

  // Not `goBack`: the player passes the entries from before the reload by itself.
  await page.evaluate(() => window.history.back());
  await expect(heading(page)).toHaveText('Learn');
  await expect(page).toHaveURL('/');
});

test('a jump from a step to the home entry stays on the home screen', async ({ page }) => {
  await openLesson(page);
  await press(page, 'Start lesson');
  await press(page, 'Leave lesson');
  await page.getByRole('dialog').getByRole('button', { name: 'Leave lesson' }).click();
  await expect(heading(page)).toHaveText('Learn');
  // Forward opens the lesson, so the home entry is just before it in the same page.
  await page.goForward();
  await press(page, 'Start lesson');
  await passWords(page);
  await expectStep(page, 2, 'Note');

  // As from the history menu of the browser: three entries at once.
  await page.evaluate(() => window.history.go(-3));
  await expect(heading(page)).toHaveText('Learn');
  await expect(heading(page)).toBeFocused();
  await expect(page).toHaveURL('/');
});

test('a double press on "Skip this step" skips one step', async ({ page }) => {
  const listening = fixture.lesson.steps[3]!;
  const data = {
    ...fixture,
    lesson: { ...fixture.lesson, steps: [listening, listening, listening] },
  };
  await openLesson(page, { data });
  await press(page, 'Start lesson');
  await page.waitForTimeout(PAUSE_MS);
  await button(page, 'Skip this step').dblclick();
  await expect(page.locator('header')).toContainText('Step 2 of 3');
});

test('progress that cannot be saved is announced, and leaving warns about it', async ({ page }) => {
  await openLesson(page);
  await expect(button(page, 'Start lesson')).toBeVisible();
  await page.evaluate(() => {
    const log = window.otEventLog!;
    const append = log.appendEvent.bind(log);
    const control = window as unknown as { otBroken: boolean };
    control.otBroken = true;
    log.appendEvent = (event) =>
      control.otBroken ? Promise.reject(new Error('full')) : append(event);
  });
  await press(page, 'Start lesson');
  const alert = page.getByRole('alert');
  await expect(alert).toContainText('could not be saved');

  const first = await alert.locator('p').elementHandle();
  await press(page, 'Save again');
  // A new node, so that the repeat failure is announced.
  await expect.poll(() => first!.evaluate((node) => node.isConnected)).toBe(false);
  await expect(button(page, 'Save again')).toBeFocused();

  await press(page, 'Leave lesson');
  await expect(page.getByRole('dialog')).toContainText('Some of your progress is not saved.');
  await press(page, 'Keep learning');

  await page.evaluate(() => ((window as unknown as { otBroken: boolean }).otBroken = false));
  await press(page, 'Save again');
  await expect(page.getByRole('status').filter({ hasText: 'Progress saved.' })).toHaveCount(1);
  await expect(alert).toHaveCount(0);
  await expect(heading(page)).toBeFocused();
  await expect.poll(async () => (await storedEvents(page)).length).toBe(1);
});

test('when the player cannot load, the error screen has a way home', async ({ browser }) => {
  // With no service worker, so that the test can block the player file.
  const context = await browser.newContext({ serviceWorkers: 'block' });
  const page = await context.newPage();
  // With a course, so that the home screen has a list and takes the focus on its heading.
  await serveCourse(page);
  await page.route(/LessonPlayer.*\.js$/, (route) => route.abort());
  await page.goto(`/lesson/${LESSON_ID}`);
  await expect(heading(page)).toHaveText('We could not load this lesson.');
  await expect(heading(page)).toBeFocused();
  await expect(page).toHaveTitle('We could not load this lesson - Other Tongue');
  await expect(button(page, 'Try again')).toBeVisible();
  await button(page, 'Back to the path').click();
  await expect(heading(page)).toHaveText('Learn');
  await expect(heading(page)).toBeFocused();
  await context.close();
});

test('on the end screen, the back gesture goes to the path', async ({ page }) => {
  await openLesson(page);
  await finishLesson(page);
  await page.goBack();
  await expect(heading(page)).toHaveText('Learn');
  await expect(page).toHaveURL('/');
});

test('"Do the lesson again" starts at step 1', async ({ page }) => {
  await openLesson(page);
  await finishLesson(page);
  await press(page, 'Do the lesson again');
  await expectStep(page, 1, 'New words');
  await page.goBack();
  await expect(page.getByRole('dialog')).toBeVisible();
});

test('"Check" with no answer asks for one, each time', async ({ page }) => {
  await openLesson(page);
  await goToStep(page, 6);
  await press(page, 'Check');
  const message = page.getByText('Type an answer.');
  await expect(message).toBeVisible();
  const first = await message.elementHandle();
  await press(page, 'Check');
  // A new node in the status region, so that a screen reader says it again.
  await expect.poll(() => first!.evaluate((node) => node.isConnected)).toBe(false);
  await expect(message).toBeVisible();
});

test('the "Romanization" switch adds nothing to a quiz before the answer', async ({ page }) => {
  await openLesson(page);
  await goToStep(page, 3);
  await expect(button(page, 'Romanization')).toHaveAttribute('aria-pressed', 'true');
  const step = page.locator('.panes');
  await expect(step.locator('p[lang="te"]')).toHaveText('అమ్మ');
  await expect(step).not.toContainText('amma');
  // The meanings are the answer choices. No other text gives one.
  await expect(page.locator('.stim')).not.toContainText('mother');
  await press(page, 'Show answer');
  // The result is in the action bar.
  await expect(page.locator('.abar')).toContainText('amma');
});

test('the helper switches hide romanization and English in a word step', async ({ page }) => {
  await openLesson(page);
  await press(page, 'Start lesson');
  const card = page.locator('.word');
  await expect(card).toContainText('amma');
  await expect(card).toContainText('mother');

  await press(page, 'Romanization');
  await press(page, 'English');
  await expect(card).not.toContainText('amma');
  // The text on screen. The play button keeps the meaning in a hidden description.
  await expect(card).not.toContainText('mother', { useInnerText: true });
  // With both helpers off, the play button still says what the word means.
  await expect(card.getByRole('button', { name: /^Play/ })).toHaveAccessibleDescription(
    'mother Draft audio device voice (synthetic)',
  );
  await press(page, 'Show romanization');
  await expect(card).toContainText('amma');
  await expect(card.locator('.rom')).toBeFocused();

  await passWords(page);
  await expectStep(page, 2, 'Note');
  const note = page.locator('ul.items');
  await expect(note).toContainText('amma');
  await expect(note).not.toContainText('mother');
  await press(page, 'English');
  await expect(note).toContainText('mother');
});

test('"Got it" closes the tip and moves the focus to "Start lesson"', async ({ page }) => {
  await openLesson(page);
  await press(page, 'Got it');
  await expect(button(page, 'Got it')).toHaveCount(0);
  await expect(button(page, 'Start lesson')).toBeFocused();
});

test('with "Sound steps" off, a listening step is a reading version', async ({ page }) => {
  await openLesson(page);
  await press(page, 'Sound');
  await goToStep(page, 3);
  await press(page, 'Show answer');
  await press(page, 'Continue');

  await expectStep(page, 4, 'Reading version: sound is off');
  await expect(page.locator('.panes')).toContainText('akka');
  await expect(page.locator('.panes')).toContainText('older sister');
  await expect(button(page, 'Show answer')).toHaveCount(0);
  await expect(button(page, 'Back')).toHaveAccessibleDescription('');

  // Turning sound on applies from the next step, and the screen says so.
  await press(page, 'Sound');
  await expectStep(page, 4, 'Reading version: sound is off');
  await expect(
    page.getByRole('status').filter({ hasText: 'Sound is on. It applies from the next step.' }),
  ).toHaveCount(1);
  await press(page, 'Continue');
  await expectStep(page, 5, 'Match the pairs');
  // The earlier view of a reading version is the reading version.
  await press(page, 'Back');
  await expectStep(page, 4, /Reading version: sound is off/);
  await press(page, 'Return to step 5');
  await press(page, 'Show answer');
  await press(page, 'Continue');
  await press(page, 'Show answer');
  await passRetype(page);
  await press(page, 'Done');
  await expect(page.getByText('1 step read, not scored (sound off).')).toBeVisible();
  // The last event is stored, so all the events before it are stored too.
  await expect.poll(async () => (await storedEvents(page)).at(-1)?.type).toBe('lesson.completed');
  expect((await reviews(page)).filter((r) => r.startsWith('listening'))).toEqual([]);
});

test('with no Telugu voice, a sound step says why it is a reading version', async ({ page }) => {
  await openLesson(page, { voice: false });
  await press(page, 'Start lesson');
  await expect(page.getByText('No audio for this word')).toBeVisible();
  await passWords(page);
  await press(page, 'Continue');
  await press(page, 'Show answer');
  await press(page, 'Continue');
  await expectStep(page, 4, 'Reading version: no Telugu voice on this device');
});

test('the "Sound" switch changes the open step and stays saved', async ({ page }) => {
  await openLesson(page);
  await goToStep(page, 4);
  await press(page, 'Sound');
  await expectStep(page, 4, 'Reading version: sound is off');
  await expect(button(page, 'Sound')).toBeFocused();
  await expect(button(page, 'Sound')).toHaveAttribute('aria-pressed', 'false');
  await expect(
    page.getByRole('status').filter({ hasText: 'Reading version: sound is off' }),
  ).toHaveCount(1);

  // The write ends a moment after the press. A reload before that can lose it.
  await expect.poll(() => storedSetting(page, 'soundSteps')).toBe(false);
  await page.reload();
  await expect(button(page, 'Sound')).toHaveAttribute('aria-pressed', 'false');
});

test('when audio fails, the step offers a skip and the reading version', async ({ page }) => {
  await openLesson(page, { speech: 'fails' });
  await goToStep(page, 4);
  await press(page, 'Play audio, item 4');
  await expect(page.getByText('Audio is not available on this device')).toBeVisible();
  await expect(button(page, 'Play audio, item 4')).toBeFocused();
  await expect(button(page, 'Skip this step')).toBeVisible();
  await expect(page.getByRole('status').filter({ hasText: 'You can skip this step.' })).toHaveCount(
    1,
  );
  const message = page.getByText('Audio is not available on this device');
  const first = await message.elementHandle();
  await press(page, 'Play audio, item 4');
  // A new node, so that the second failure is announced.
  await expect.poll(() => first!.evaluate((node) => node.isConnected)).toBe(false);
  await expect(message).toBeVisible();
  // The learner cannot answer, so "Back" does not count.
  await expect(button(page, 'Back')).toHaveAccessibleDescription('');
  await press(page, 'Back');
  await press(page, 'Return to step 4');
  expect((await reviews(page)).filter((r) => r.startsWith('listening'))).toEqual([]);

  await press(page, 'Show reading version');
  await expectStep(page, 4, 'Reading version: no Telugu voice on this device');
  await expect(heading(page)).toBeFocused();
});

test('on a tracing step, "Done" is before "Back" for the keyboard and after it on screen', async ({
  page,
}) => {
  await openLesson(page);
  await goToStep(page, 7);
  const done = button(page, 'Done');
  const back = button(page, 'Back');
  // "Done" is the first control of the action bar, after the part that scrolls.
  await button(page, 'Report a problem').focus();
  await page.keyboard.press('Tab');
  await expect(done).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(back).toBeFocused();
  expect((await back.boundingBox())!.x).toBeLessThan((await done.boundingBox())!.x);
});

/** Presses Tab until the control has the focus, then Enter. */
async function activate(page: Page, name: string) {
  const target = button(page, name);
  await expect(target).toBeVisible();
  await page.waitForTimeout(PAUSE_MS);
  for (let i = 0; i < 30; i++) {
    if (await target.evaluate((node) => node === document.activeElement)) break;
    await page.keyboard.press('Tab');
  }
  await expect(target).toBeFocused();
  await page.keyboard.press('Enter');
}

test('a lesson works with the keyboard only, and the focus follows', async ({ page }) => {
  await openLesson(page);
  await activate(page, 'Start lesson');
  await expect(heading(page)).toBeFocused();
  // The 3 words of the step. The bars are pinned, so the focus stays on the button.
  await activate(page, 'Next word');
  await expect(button(page, 'Next word')).toBeFocused();
  await activate(page, 'Next word');
  await expect(button(page, 'Continue')).toBeFocused();
  await activate(page, 'Continue');
  await expect(heading(page)).toHaveText('Note');
  await expect(heading(page)).toBeFocused();
  await activate(page, 'Continue');
  await activate(page, 'Show answer');
  // After "Show answer" the focus is on the heading of the result.
  await expect(resultHeading(page)).toBeFocused();
  await activate(page, 'Continue');
  await activate(page, 'Skip this step');
  await activate(page, 'Back');
  await expect(heading(page)).toBeFocused();
  await activate(page, 'Return to step 5');

  await activate(page, 'Leave lesson');
  await expect(button(page, 'Keep learning')).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(button(page, 'Leave lesson')).toBeFocused();

  await activate(page, 'Show answer');
  await activate(page, 'Continue');
  await activate(page, 'Show answer');
  await activate(page, 'Check');
  await activate(page, 'Continue without typing');
  await activate(page, 'Done');
  await expect(heading(page)).toHaveText('Lesson complete');
  await expect(heading(page)).toBeFocused();
});

test('a lesson that is not on the device shows an error with a way out', async ({ page }) => {
  await page.goto('/lesson/te-lesson-missing');
  await expect(heading(page)).toHaveText('We could not load this lesson.');
  await expect(heading(page)).toBeFocused();
  await expect(page.getByRole('alert')).toContainText('This lesson needs a content update.');
  await press(page, 'Try again');
  await expect(heading(page)).toHaveText('We could not load this lesson.');
  await press(page, 'Back to the path');
  await expect(heading(page)).toHaveText('Learn');
});

test('a lesson with a missing record shows the content update screen', async ({ page }) => {
  const data = { ...fixture, records: fixture.records.filter((r) => r.id !== 'te-anna') };
  await openLesson(page, { data });
  await expect(heading(page)).toHaveText('We could not load this lesson.');
  await expect(page.getByRole('alert')).toContainText('This lesson needs a content update.');
  await expect(page).toHaveTitle('We could not load this lesson - Other Tongue');
});

const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

async function scan(page: Page, screen: string) {
  const results = await new AxeBuilder({ page: await atRest(page) }).withTags(TAGS).analyze();
  const violations = results.violations.flatMap((v) =>
    v.nodes.map((node) => `${screen}: ${v.id}: ${node.target.join(' ')} (${v.helpUrl})`),
  );
  expect(violations).toEqual([]);
}

/** Every element with its own Telugu text is inside `lang="te"`. */
async function expectTeluguMarked(page: Page, screen: string) {
  const unmarked = await page.evaluate(() => {
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    const out: string[] = [];
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const text = node.textContent ?? '';
      if (/\p{Script=Telugu}/u.test(text) && !node.parentElement?.closest('[lang="te"]')) {
        out.push(text);
      }
    }
    return out;
  });
  expect(unmarked, screen).toEqual([]);
}

for (const colorScheme of ['light', 'dark'] as const) {
  test(`the lesson screens have no axe violations in the ${colorScheme} theme`, async ({
    page,
  }) => {
    test.setTimeout(90_000);
    await page.emulateMedia({ colorScheme });
    // A draft lesson, so that the scan also covers the banner.
    await openLesson(page, { data: { ...fixture, draft: true }, speech: 'fails' });
    const check = async (screen: string) => {
      await scan(page, screen);
      await expectTeluguMarked(page, screen);
    };
    await expect(button(page, 'Start lesson')).toBeVisible();
    await check('start');
    await press(page, 'Start lesson');
    await passWords(page, WORDS, () => check('new words'));
    await check('note');
    await press(page, 'Continue');
    await check('recognition');
    await press(page, 'Back');
    await check('earlier step');
    await press(page, 'Back');
    await expect(wordPlace(page)).toHaveText(`Word ${WORDS} of ${WORDS}`);
    await check('earlier new words');
    await press(page, 'Back');
    await check('earlier new words, with "Next word"');
    await press(page, 'Return to step 3');
    await press(page, 'Show answer');
    await check('answer shown');
    await press(page, 'Continue');
    await check('listening');
    await press(page, 'Play audio, item 4');
    await check('audio failed');
    await press(page, 'Show reading version');
    await check('reading version');
    await press(page, 'Continue');
    await check('matching');
    await press(page, 'Show answer');
    await check('matching result');
    await press(page, 'Continue');
    await press(page, 'Check');
    await check('recall');
    await press(page, 'Show answer');
    await check('retype');
    await passRetype(page);
    await check('tracing');
    await press(page, 'Leave lesson');
    await check('leave dialog');
    await press(page, 'Keep learning');
    await press(page, 'Done');
    await check('end');
  });
}
