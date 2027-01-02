// "Quiz letters as names" (ADR-0010 section 5, rule 13): the notice, a lesson with a screen
// reader in mind, the offer after a late change, the setting and the stored v2 events.
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Locator, type Page } from '@playwright/test';
import {
  button,
  fixture,
  goToStep,
  heading,
  openLesson,
  passWords,
  PAUSE_MS,
  press,
  storedEvents,
  storedSetting,
  writeSettings,
} from './lib/lesson';
import { atRest } from './lib/motion';
import { waitForServiceWorker } from './lib/service-worker';

const TELUGU = /[ఀ-౿]/;
const AMMA = 'short a, ma, virama, ma';
const NOTICE = 'Learn letters by name?';

/** No Telugu text in the accessibility tree of the whole page. */
const noTelugu = async (page: Page) =>
  expect(await page.locator('body').ariaSnapshot()).not.toMatch(TELUGU);

const violations = async (page: Page) =>
  (await new AxeBuilder({ page: await atRest(page) }).analyze()).violations;

const answers = async (page: Page) =>
  (await storedEvents(page))
    .filter((e) => e.type === 'srs.reviewed')
    .map((e) => {
      const { v, payload } = e as typeof e & { v: number };
      return `v${v} ${payload.quizType} ${payload.itemRef} ${payload.variant ?? '-'}`;
    });

/** The fixture with the script on the answer side of the matching step. */
const scriptAnswers = {
  ...fixture,
  lesson: {
    ...fixture.lesson,
    steps: fixture.lesson.steps.map((step) =>
      step.kind === 'quiz' && step.quiz.type === 'matching'
        ? { kind: 'quiz' as const, quiz: { ...step.quiz, left: 'gloss', right: 'script' } as const }
        : step,
    ),
  },
};

test('the notice comes before the first step with letters, and only once', async ({ page }) => {
  await openLesson(page, { notice: true });
  await press(page, 'Start lesson');
  await expect(heading(page)).toHaveText(NOTICE);
  await expect(heading(page)).toBeFocused();
  expect(await violations(page)).toEqual([]);

  await press(page, 'Use letter names');
  await expect(heading(page)).toHaveText('New words');
  await expect(heading(page)).toBeFocused();
  // A present step keeps the Telugu text and adds the names.
  await expect(page.locator('.word [data-word]')).toHaveText('అమ్మ');
  await expect(page.locator('.word .names').first()).toHaveText(AMMA);
  expect(await storedSetting(page, 'quizLetterNames')).toBe(true);
  // The status line of the next word has the names too.
  await press(page, 'Next word');
  await expect(page.locator('[data-word-status]')).toHaveText(
    'Word 2 of 3: అక్క, short a, ka, virama, ka, akka, older sister',
  );

  await page.reload();
  await press(page, 'Start lesson');
  await expect(heading(page)).toHaveText('New words');
});

// The notice is a task page (docs/design-standard, chapter 6). Its layout at each text size is in
// lesson-layout.spec.ts.
test('the notice is a task page with the 2 answers in its action bar, and it has no axe violations in light and dark', async ({
  page,
}) => {
  await page.emulateMedia({ colorScheme: 'light' });
  await openLesson(page, { notice: true, data: { ...fixture, draft: true } });
  await press(page, 'Start lesson');
  await expect(heading(page)).toHaveText(NOTICE);

  // The order of the parts: the header, the part that scrolls, the action bar.
  const lesson = page.locator('main.lesson');
  expect(
    await lesson.evaluate((main) =>
      [...main.children]
        .filter((part) => part.matches('header, .panes, .abar'))
        .map((part) => part.className || part.localName),
    ),
  ).toEqual(['header', 'panes', 'abar']);
  const PARTS = [
    ':scope > header > *',
    ':scope > .panes > .draft-banner',
    ':scope > .panes h1',
    ':scope > .panes > .stim > p',
    ':scope > .panes button',
    ':scope > .abar button',
  ];
  expect(
    await lesson.evaluate(
      (main, selector) =>
        [...main.querySelectorAll(selector)].map(
          (part) =>
            part.getAttribute('aria-label') ??
            part.textContent!.trim().replace(/\s+/g, ' ').slice(0, 24),
        ),
      PARTS.join(', '),
    ),
  ).toEqual([
    'Leave lesson',
    'Lesson progress: step 1 of 7 reached',
    'Step 1 of 7',
    'Draft lesson, not yet ch',
    NOTICE,
    'This lesson teaches Telu',
    'You can change this late',
    'Report a problem',
    'Use letter names',
    'Keep letters',
  ]);
  // "Report a problem" shows one time: as the last item of the part that scrolls.
  await expect(button(page, 'Report a problem')).toHaveCount(1);
  expect(
    await page.locator('main > .panes').evaluate((panes) => panes.lastElementChild?.textContent),
  ).toMatch(/^\s*Report a problem\s*$/);

  // The 2 answers have the same style: no answer is the main button.
  const answers = page.locator('main > .abar button');
  await expect(answers).toHaveText(['Use letter names', 'Keep letters']);
  await expect(page.locator('main > .abar .primary')).toHaveCount(0);
  const looks = () =>
    answers.evaluateAll((buttons) =>
      buttons.map((each) => {
        const style = getComputedStyle(each);
        return [
          style.backgroundColor,
          style.color,
          style.borderTopColor,
          style.borderTopWidth,
          style.borderTopStyle,
          style.fontSize,
          style.fontWeight,
          style.minHeight,
        ].join(' | ');
      }),
    );
  const light = await looks();
  expect(light[0]).toBe(light[1]);
  expect(await violations(page)).toEqual([]);

  await page.emulateMedia({ colorScheme: 'dark' });
  // The theme changed, so the second scan reads other colors.
  await expect.poll(looks).not.toEqual(light);
  const dark = await looks();
  expect(dark[0]).toBe(dark[1]);
  expect(await violations(page)).toEqual([]);
});

test('on the notice, a held key does not answer, the close button opens the leave dialog, and "Keep letters" keeps the letters', async ({
  page,
}) => {
  await openLesson(page, { notice: true });
  await press(page, 'Start lesson');
  await expect(heading(page)).toHaveText(NOTICE);
  await expect(heading(page)).toBeFocused();

  // A key that the learner still holds when an answer gets the focus: a second `down` with no
  // `up` is a key repeat.
  await page.waitForTimeout(PAUSE_MS);
  await page.keyboard.down('Enter');
  for (const name of ['Use letter names', 'Keep letters']) {
    await button(page, name).focus();
    await page.keyboard.down('Enter');
  }
  await page.waitForTimeout(PAUSE_MS);
  await page.keyboard.up('Enter');
  await expect(heading(page)).toHaveText(NOTICE);
  expect(await storedSetting(page, 'letterNamesNoticeSeen')).toBeUndefined();

  await press(page, 'Leave lesson');
  const dialog = page.getByRole('dialog', { name: 'Leave this lesson?' });
  await expect(dialog).toBeVisible();
  await press(page, 'Keep learning');
  await expect(dialog).toBeHidden();
  await expect(heading(page)).toHaveText(NOTICE);

  await press(page, 'Keep letters');
  await expect(heading(page)).toHaveText('New words');
  await expect(heading(page)).toBeFocused();
  await expect(page.locator('.word [data-word]')).toHaveText('అమ్మ');
  await expect(page.locator('.word .names')).toHaveCount(0);
  await expect.poll(() => storedSetting(page, 'quizLetterNames')).toBe(false);
  await expect.poll(() => storedSetting(page, 'letterNamesNoticeSeen')).toBe(true);

  await page.reload();
  await press(page, 'Start lesson');
  await expect(heading(page)).toHaveText('New words');
});

test.describe('when the letter names do not load', () => {
  // With no service worker, so that the test can block the file of the names.
  test.use({ serviceWorkers: 'block' });

  /** True if no other part, for example a pinned bar, is on top of the center of `part`. */
  const uncovered = (part: Locator) =>
    part.evaluate((element) => {
      const box = element.getBoundingClientRect();
      const hit = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
      return !!hit && element.contains(hit);
    });

  /**
   * Where the alert and the control that has the focus are in the window. `cut` is the height of
   * a part that is out of the window, in px. `room` is the height of the window, less the height
   * from the start of the alert to the end of the control. It is 0 or more if the 2 fit together.
   */
  const placed = (alert: Locator) =>
    alert.evaluate((text) => {
      const cut = (box: DOMRect) => Math.max(0, -box.top, box.bottom - window.innerHeight);
      const above = text.getBoundingClientRect();
      const below = document.activeElement!.getBoundingClientRect();
      return {
        alert: { top: above.top, cut: cut(above) },
        control: { cut: cut(below) },
        room: window.innerHeight - (below.bottom - above.top),
      };
    });

  /**
   * After each press of "Use letter names". The alert is fully in view, and no pinned bar is on
   * top of it. The button keeps the focus. It is fully in view too if the 2 fit in the window
   * together. If they do not fit, the alert is at the start of the window, so the button has all
   * the room that is left. A cut of less than 1 px counts as in view, because a browser scrolls by
   * whole px. Gives `room`.
   */
  async function inViewTogether(page: Page, alert: Locator) {
    await expect(button(page, 'Use letter names')).toBeFocused();
    // `toBeVisible` is also true for a text that is out of view.
    await expect.poll(async () => (await placed(alert)).alert.cut).toBeLessThan(1);
    expect(await uncovered(alert)).toBe(true);
    const at = await placed(alert);
    if (at.room >= 0) expect(at.control.cut).toBeLessThan(1);
    else expect(Math.abs(at.alert.top)).toBeLessThan(1);
    return at.room;
  }

  // The 2 last values. The learner can scroll the alert out of view. The alert and the button
  // have much room in the window, so they are in view together with each font.
  for (const [textSize, viewport, pinned, scrolls, roomy] of [
    // Run 1 of the pinned parts. The text fits in the part that scrolls.
    ['100%', { width: 360, height: 553 }, 'true', false, true],
    // A short window. The text is longer than the part that scrolls, so the alert comes below
    // the edge of that part. It scrolls into view.
    ['100%', { width: 360, height: 440 }, 'true', true, true],
    // The size of a 1280 by 1024 px window at 400% zoom. Nothing is pinned: the document scrolls,
    // and the answers are below the text.
    ['100%', { width: 320, height: 256 }, 'false', true, false],
    // At 200% text, the bars take more than 50% of the height, so nothing is pinned there too.
    ['200%', { width: 360, height: 740 }, 'false', true, true],
    ['200%', { width: 320, height: 640 }, 'false', true, false],
  ] as const) {
    test(`at ${textSize} text and ${viewport.width} by ${viewport.height} px, each press of "Use letter names" gives an alert that is in view with the button, and the notice stays`, async ({
      page,
    }) => {
      await page.setViewportSize(viewport);
      // The names table is the chunk of packages/lang-te/src/keyboard.ts.
      let blocked = 0;
      await page.context().route(/\/assets\/keyboard-[^/]+\.js$/, (route) => {
        blocked += 1;
        return route.abort();
      });
      await openLesson(page, { notice: true, data: { ...fixture, draft: true } });
      await page.evaluate((size) => (document.documentElement.style.fontSize = size), textSize);
      await press(page, 'Start lesson');
      await expect(heading(page)).toHaveText(NOTICE);
      expect(blocked).toBeGreaterThan(0);
      await expect(page.locator('main.lesson')).toHaveAttribute('data-pinned', pinned);
      const alert = page.getByRole('alert').filter({ hasText: 'The letter names did not load.' });
      await expect(alert).toHaveCount(0);

      // The alert does not push the button that the learner pressed out of view, also while
      // nothing is pinned.
      await press(page, 'Use letter names');
      await expect(alert).toBeVisible();
      const room = await inViewTogether(page, alert);
      if (roomy) expect(room).toBeGreaterThanOrEqual(0);
      // The choice was not made.
      await expect(heading(page)).toHaveText(NOTICE);
      expect(await storedSetting(page, 'letterNamesNoticeSeen')).toBeUndefined();
      expect(await storedSetting(page, 'quizLetterNames')).toBeUndefined();

      // A second press, with the keyboard. The learner went back to the start of the text first.
      await alert.evaluate((first) => first.setAttribute('data-first', ''));
      await page.evaluate(() => {
        document.querySelector('main > .panes')!.scrollTop = 0;
        window.scrollTo(0, 0);
      });
      if (scrolls) await expect(alert).not.toBeInViewport({ ratio: 0.9 });
      await page.waitForTimeout(PAUSE_MS);
      await page.keyboard.press('Enter');
      // A new alert took the place of the first one, so a screen reader says the text again.
      await expect(alert).not.toHaveAttribute('data-first', '');
      await expect(alert).toHaveCount(1);
      // It is in view again, with the button.
      await inViewTogether(page, alert);
      await expect(heading(page)).toHaveText(NOTICE);
      expect(await storedSetting(page, 'letterNamesNoticeSeen')).toBeUndefined();

      // The other answer needs no names.
      await press(page, 'Keep letters');
      await expect(heading(page)).toHaveText('New words');
      await expect(alert).toHaveCount(0);
    });
  }
});

test('a lesson with letter names has no Telugu text before a result, and saves v2', async ({
  page,
}) => {
  await openLesson(page, { notice: true, data: scriptAnswers });
  await press(page, 'Start lesson');
  await press(page, 'Use letter names');
  await passWords(page);
  await press(page, 'Continue');

  // Recognition: the script is the prompt.
  await expect(page.getByRole('group', { name: `Meaning of ${AMMA}` })).toBeVisible();
  // The glyph stays on the screen.
  await expect(page.locator('.stim .huge')).toHaveText('అమ్మ');
  await noTelugu(page);
  expect(await violations(page)).toEqual([]);
  await page.getByRole('radio', { name: 'mother' }).check();
  await press(page, 'Check');
  await expect(page.getByRole('list', { name: 'Choices' })).toBeVisible();
  expect(await page.locator('main').ariaSnapshot()).toMatch(TELUGU);
  await expect(page.locator('.feedback .names')).toHaveText(AMMA);

  // Listening: the script is the answer. It is not answered here.
  await press(page, 'Continue');
  await noTelugu(page);
  await press(page, 'Show answer');
  await expect(page.locator('.feedback .names')).toBeVisible();

  // Matching: the script is the answer.
  await press(page, 'Continue');
  await expect(heading(page)).toHaveText('Match the pairs');
  await noTelugu(page);
  expect(await violations(page)).toEqual([]);
  const select = page.getByRole('combobox').first();
  await expect(select.locator('option').nth(1)).toHaveText(/virama/);
  for (const [meaning, ref] of [
    ['mother', 'te-amma'],
    ['older sister', 'te-akka'],
    ['older brother', 'te-anna'],
  ] as const) {
    await page.getByRole('combobox', { name: meaning }).selectOption(ref);
  }
  await noTelugu(page);
  await press(page, 'Check');
  // The select has the names. The glyph beside it has none, so a reader does not hear them twice.
  await expect(page.locator('.mrow').first().locator('.names')).toHaveCount(0);
  await expect(page.locator('.mrow').first().locator('[lang="te"]')).toBeVisible();
  expect(await violations(page)).toEqual([]);

  await expect
    .poll(async () => (await answers(page)).sort())
    .toEqual(
      [
        'v2 recognition te-amma non-visual',
        'v2 listening te-akka non-visual',
        'v2 matching te-amma non-visual',
        'v2 matching te-akka non-visual',
        'v2 matching te-anna non-visual',
      ].sort(),
    );
});

test('turned on late: one offer of the names and sounds, with no look-back', async ({ page }) => {
  await openLesson(page);
  await goToStep(page, 3);
  await expect(page.getByRole('button', { name: 'Show the letter names' })).toHaveCount(0);
  await press(page, 'Use letter names');
  // The focus stays on the button, and the status area says what changed.
  await expect(button(page, 'Use letters instead')).toBeFocused();
  await expect(page.getByText('Letter names on.', { exact: true })).toBeVisible();
  await noTelugu(page);

  await press(page, 'Show the letter names you have seen');
  const list = page.getByRole('group', { name: 'Names and sounds from this lesson' });
  await expect(list.getByRole('listitem')).toHaveCount(3);
  await expect(list.getByRole('button', { name: `Play ${AMMA}` })).toBeVisible();
  await noTelugu(page);
  expect(await violations(page)).toEqual([]);

  // The button changes the setting back.
  await press(page, 'Use letters instead');
  await expect(list).toHaveCount(0);
  await expect(page.getByText('Letter names off.', { exact: true })).toBeVisible();
  // Off and on again on the same step makes no second offer.
  await press(page, 'Use letter names');
  await expect(page.getByRole('button', { name: 'Show the letter names' })).toHaveCount(0);
  await press(page, 'Use letters instead');
  await expect(page.getByRole('group', { name: 'Meaning of అమ్మ' })).toBeVisible();

  await page.getByRole('radio', { name: 'mother' }).check();
  await press(page, 'Check');
  // The offer changed no outcome, and the answer was scored with letters.
  await expect(page.getByText('Right', { exact: true })).toBeVisible();
  await expect.poll(() => answers(page)).toEqual(['v1 recognition te-amma -']);

  // No second offer in this lesson.
  await press(page, 'Continue');
  await press(page, 'Use letter names');
  await expect(page.getByRole('button', { name: 'Show the letter names' })).toHaveCount(0);
});

test('with no network, a letter-name answer is scored and saved', async ({ page, context }) => {
  await openLesson(page);
  await writeSettings(page, { quizLetterNames: true });
  await waitForServiceWorker(page);
  await context.setOffline(true);
  await page.reload();

  await goToStep(page, 3);
  await noTelugu(page);
  await page.getByRole('radio', { name: 'mother' }).check();
  await press(page, 'Check');
  await expect(page.getByText('Right', { exact: true })).toBeVisible();
  await expect.poll(() => answers(page)).toEqual(['v2 recognition te-amma non-visual']);
});

test('Settings has the switch', async ({ page }) => {
  await page.goto('/settings');
  const toggle = page.getByRole('checkbox', { name: 'Quiz letters as names' });
  await expect(toggle).not.toBeChecked();
  await toggle.check();
  await expect.poll(() => storedSetting(page, 'quizLetterNames')).toBe(true);
  expect(await violations(page)).toEqual([]);
  await expect(button(page, 'Sign out')).toBeVisible();
});
