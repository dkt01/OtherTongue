// The matching quiz item: one select for each word, and audio tiles that must be played first.
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Locator, type Page } from '@playwright/test';
import type { LoadedLesson } from '../src/lib/player/types';
import type { Facet } from '../src/lib/lesson/types';
import {
  button,
  fixture,
  goToStep,
  heading,
  openLesson,
  PAUSE_MS,
  press,
  resultHeading,
  reviews,
} from './lib/lesson';
import { atRest } from './lib/motion';
import { spoken, type SpeechMode } from './lib/speech';
import { waitForServiceWorker } from './lib/service-worker';

const MEANING = { అమ్మ: 'mother', అక్క: 'older sister', అన్న: 'older brother' } as const;
type Word = keyof typeof MEANING;
const WORDS = Object.keys(MEANING) as Word[];

const select = (page: Page, name: string) => page.getByRole('combobox', { name, exact: true });
const row = (page: Page, word: Word) =>
  page.locator('.mrow').filter({ has: page.locator('label', { hasText: word }) });

/** Picks a meaning for each word, in the order of `WORDS`. */
async function pickMeanings(page: Page, meanings: string[]) {
  for (const [i, word] of WORDS.entries()) {
    await select(page, word).selectOption({ label: meanings[i]! });
  }
}

const rightMeanings = WORDS.map((word) => MEANING[word]);
/** The first two are swapped. */
const twoWrong = [MEANING.అక్క, MEANING.అమ్మ, MEANING.అన్న];

/** The matching records, in a fixed order. The way to step 5 also makes other records. */
const matched = async (page: Page) =>
  (await reviews(page)).filter((r) => r.startsWith('matching ')).sort();

test('right and wrong pairs are scored and marked, also in the earlier view', async ({ page }) => {
  await openLesson(page);
  await goToStep(page, 5);
  await expect(heading(page)).toHaveText('Match the pairs');
  await expect(page.getByText('Choose the meaning for each word.')).toBeVisible();
  await expect(page.getByRole('combobox')).toHaveCount(3);

  await select(page, 'అమ్మ').selectOption({ label: 'older sister' });
  await press(page, 'Check');
  await expect(page.getByText('Choose a match in every row.')).toBeVisible();

  // Written tiles need no listening: no audio played, and every pick is possible.
  await pickMeanings(page, twoWrong);
  await expect(page.getByText('Choose a match in every row.')).toHaveCount(0);
  await press(page, 'Check');
  expect(await spoken(page)).toEqual([]);

  const expectResult = async () => {
    await expect(page.getByText('1 of 3 pairs right on the first try')).toBeVisible();
    await expect(page.getByText('అమ్మ (amma) is “mother”.')).toBeVisible();
    await expect(page.getByText('అక్క (akka) is “older sister”.')).toBeVisible();
    await expect(row(page, 'అమ్మ')).toContainText('Wrong');
    await expect(row(page, 'అక్క')).toContainText('Wrong');
    await expect(row(page, 'అన్న')).toContainText('Right');
    await expect(select(page, 'అమ్మ')).toHaveValue('te-akka');
    await expect(select(page, 'అమ్మ')).toBeDisabled();
    await expect(select(page, 'అమ్మ')).toHaveAccessibleDescription('Wrong');
  };
  await expectResult();
  await expect(resultHeading(page)).toBeFocused();
  await expect
    .poll(() => matched(page))
    .toEqual(['matching te-akka wrong', 'matching te-amma wrong', 'matching te-anna correct']);

  await press(page, 'Continue');
  await press(page, 'Back');
  await expect(heading(page)).toHaveText(/Match the pairs/);
  await expectResult();
});

test('with no network, right pairs are scored and saved', async ({ page, context }) => {
  await openLesson(page);
  await waitForServiceWorker(page);
  await context.setOffline(true);
  await page.reload();

  await goToStep(page, 5);
  await pickMeanings(page, rightMeanings);
  await press(page, 'Check');
  await expect(page.getByText('3 of 3 pairs right on the first try')).toBeVisible();
  // The small flower of the skin is in the heading, as a decoration. It needs no network.
  await expect(resultHeading(page)).toHaveAccessibleName('3 of 3 pairs right on the first try');
  await expect(resultHeading(page).locator('svg.fb-flower[aria-hidden="true"]')).toBeVisible();
  await expect
    .poll(() => matched(page))
    .toEqual(['matching te-akka correct', 'matching te-amma correct', 'matching te-anna correct']);
});

test('picks stay when the learner looks back, and the step counts as a hint', async ({ page }) => {
  await openLesson(page);
  await goToStep(page, 5);
  await pickMeanings(page, rightMeanings);
  await press(page, 'Back');
  await press(page, 'Return to step 5');
  await expect(select(page, 'అక్క')).toHaveValue('te-akka');
  await press(page, 'Check');
  await expect(page.getByText('Counted as a hint')).toBeVisible();
  await expect(row(page, 'అక్క')).toContainText('Right');
  await expect
    .poll(() => matched(page))
    .toEqual(['matching te-akka hint', 'matching te-amma hint', 'matching te-anna hint']);
});

test('"Show answer" gives each pair, and marks no pick', async ({ page }) => {
  await openLesson(page);
  await goToStep(page, 5);
  await select(page, 'అమ్మ').selectOption({ label: 'older brother' });
  await press(page, 'Show answer');
  await expect(page.getByText('Counted as a hint')).toBeVisible();
  for (const word of WORDS) {
    await expect(row(page, word)).toContainText('Correct answer');
    await expect(row(page, word)).not.toContainText('Wrong');
  }
  await expect(select(page, 'అమ్మ')).toHaveValue('te-amma');
});

test('the keyboard alone makes the pairs and checks them', async ({ page }) => {
  await openLesson(page);
  await goToStep(page, 5);
  await expect(heading(page)).toBeFocused();
  const selects = page.getByRole('combobox');
  for (let i = 0; i < 3; i += 1) {
    await page.keyboard.press('Tab');
    await expect(selects.nth(i)).toBeFocused();
    await page.keyboard.press('ArrowDown');
    await expect(selects.nth(i)).not.toHaveValue('');
  }
  // "Use letter names", which a step with a script side has, "Show answer", the 3 helper
  // switches, "Report a problem", "Back", then the main button.
  for (let stop = 0; stop < 8; stop += 1) await page.keyboard.press('Tab');
  await expect(button(page, 'Check')).toBeFocused();
  await page.waitForTimeout(PAUSE_MS);
  await page.keyboard.press('Enter');
  await expect(resultHeading(page)).toBeFocused();
  await expect(page.getByText('pairs right on the first try')).toBeVisible();
});

test('the Telugu words are marked as Telugu, as labels and as options', async ({ page }) => {
  await openMatching(page, 'gloss', 'script');
  await expect(page.getByText('Choose the word for each meaning.')).toBeVisible();
  await expect(select(page, 'mother').locator('option[lang="te"]')).toHaveCount(3);
});

/** Presses Tab until `target` has the focus. */
async function tabTo(page: Page, target: Locator) {
  for (let i = 0; i < 20; i += 1) {
    await page.keyboard.press('Tab');
    if (await target.evaluate((element) => element === document.activeElement)) return;
  }
  await expect(target).toBeFocused();
}

async function pressEnter(page: Page) {
  await page.waitForTimeout(PAUSE_MS);
  await page.keyboard.press('Enter');
}

for (const [left, right] of [
  ['audio', 'script'],
  ['script', 'audio'],
] as const) {
  test(`the keyboard alone plays the sounds and pairs them, ${left} to ${right}`, async ({
    page,
  }) => {
    await openMatching(page, left, right);
    await expect(heading(page)).toBeFocused();
    const selects = page.getByRole('combobox');
    const play = (n: number) => button(page, `Play audio, sound ${n}`);
    const choose = async (i: number) => {
      await tabTo(page, selects.nth(i));
      await page.keyboard.press('ArrowDown');
      await expect(selects.nth(i)).not.toHaveValue('');
    };
    for (const i of [0, 1, 2]) {
      await tabTo(page, play(i + 1));
      await pressEnter(page);
      // A sound on the left side unlocks its own row, which is next in the Tab order.
      if (left === 'audio') {
        await expect(selects.nth(i)).toBeEnabled();
        await choose(i);
      }
    }
    if (right === 'audio') {
      await expect.poll(async () => (await spoken(page)).length).toBe(3);
      for (const i of [0, 1, 2]) await choose(i);
    }
    await tabTo(page, button(page, 'Check'));
    await pressEnter(page);
    await expect(page.getByText('pairs right on the first try')).toBeVisible();
    await expect(resultHeading(page)).toBeFocused();
  });
}

/** Meanings that are much longer than a phone row. */
const longMeanings: LoadedLesson = {
  ...fixture,
  records: fixture.records.map((record) =>
    'gloss_en' in record
      ? { ...record, gloss_en: [`${record.gloss_en![0]}, or an older relative in the family`] }
      : record,
  ),
};

/** A lesson of a note, then one matching step with these sides. */
async function openMatching(
  page: Page,
  left: Facet,
  right: Facet,
  { speech, data: base = fixture }: { speech?: SpeechMode; data?: LoadedLesson } = {},
) {
  const quiz = {
    type: 'matching' as const,
    pairs: ['te-amma', 'te-akka', 'te-anna'],
    left,
    right,
  };
  const steps = [fixture.lesson.steps[1]!, { kind: 'quiz' as const, quiz }];
  const data = { ...base, lesson: { ...base.lesson, steps } };
  await openLesson(page, { data, ...(speech && { speech }) });
  await press(page, 'Start lesson');
  await press(page, 'Continue');
  await expect(heading(page)).toHaveText('Match the pairs');
}

test('a sound on the right side cannot be picked before it played', async ({ page }) => {
  await openMatching(page, 'script', 'audio');
  const first = select(page, 'అమ్మ');
  const options = first.locator('option:not([value=""])');
  await expect(options).toHaveCount(3);
  for (let i = 0; i < 3; i += 1) await expect(options.nth(i)).toBeDisabled();
  await expect(first).toHaveAccessibleDescription('Play a sound before you can choose it.');

  await press(page, 'Check');
  await expect(page.getByText('Play each sound, then choose a match in every row.')).toBeVisible();

  await press(page, 'Play audio, sound 2');
  await expect(options.nth(1)).toBeEnabled();
  await expect(page.getByRole('status').getByText('You can now choose sound 2.')).toHaveCount(1);
  await expect(options.nth(1)).toHaveText('Sound 2');
  await expect(options.nth(0)).toBeDisabled();
  await expect(options.nth(2)).toHaveText('Sound 3 (play it first)');

  await press(page, 'Play audio, sound 1');
  await press(page, 'Play audio, sound 3');
  await expect(page.getByText('Play a sound before you can choose it.')).toHaveCount(0);
  await expect(first).toHaveAccessibleDescription('');
  // The pretend voice says which word each sound was: sounds 2, 1 and 3.
  await expect.poll(async () => (await spoken(page)).length).toBe(3);
  const [two, one, three] = (await spoken(page)).map((s) => s.text);
  for (const [number, text] of [one, two, three].entries()) {
    const word = WORDS.find((w) => text!.includes(w))!;
    await select(page, word).selectOption({ label: `Sound ${number + 1}` });
  }
  await press(page, 'Check');
  await expect(page.getByText('3 of 3 pairs right on the first try')).toBeVisible();
  // After the result, the word of each sound shows, with its romanization and meaning.
  const sounds = page.getByRole('list', { name: 'Sounds' });
  await expect(sounds.locator('[lang="te"]')).toHaveCount(3);
  await expect(sounds.locator('[lang="te-Latn"]')).toHaveCount(3);
  for (const meaning of Object.values(MEANING)) await expect(sounds).toContainText(meaning);
});

test('a sound on the left side locks its row until it played', async ({ page }) => {
  await openMatching(page, 'audio', 'script');
  await expect(page.getByText('Choose the word for each sound.')).toBeVisible();
  for (const n of [1, 2, 3]) await expect(select(page, `Match for sound ${n}`)).toBeDisabled();
  const second = select(page, 'Match for sound 2');
  await expect(second).toHaveAccessibleDescription('Play sound 2 first.');

  await expect(page.getByText('Play a sound before you can choose its match.')).toBeVisible();

  await press(page, 'Play audio, sound 2');
  await expect(second).toBeEnabled();
  await expect(
    page.getByRole('status').getByText('You can now choose a match for sound 2.'),
  ).toHaveCount(1);
  await expect(select(page, 'Match for sound 1')).toBeDisabled();
  await second.selectOption('te-amma');
  await press(page, 'Check');
  await expect(page.getByText('Play each sound, then choose a match in every row.')).toBeVisible();

  // The sound stays played when the learner looks back and returns.
  await press(page, 'Back');
  await press(page, 'Return to step 2');
  await expect(second).toBeEnabled();
  await expect(second).toHaveValue('te-amma');
});

test('when a sound does not play, the learner can skip the step', async ({ page }) => {
  await openMatching(page, 'script', 'audio', { speech: 'fails' });
  await press(page, 'Play audio, sound 1');
  await expect(page.getByText('Audio is not available on this device')).toBeVisible();
  await expect(page.getByRole('combobox')).toHaveCount(0);
  await expect(button(page, 'Skip this step')).toBeFocused();
});

test('with a missed sound, the result gives the word and its meaning', async ({ page }) => {
  await openMatching(page, 'audio', 'gloss');
  await press(page, 'Play audio, sound 1');
  await press(page, 'Play audio, sound 2');
  await press(page, 'Play audio, sound 3');
  await expect.poll(async () => (await spoken(page)).length).toBe(3);
  const words = (await spoken(page)).map((s) => WORDS.find((w) => s.text.includes(w))!);
  // Each row gets the meaning of the next sound, so every row is wrong.
  for (const i of [0, 1, 2]) {
    await select(page, `Match for sound ${i + 1}`).selectOption({
      label: MEANING[words[(i + 1) % 3]!],
    });
  }
  await press(page, 'Check');
  await expect(page.getByText('0 of 3 pairs right on the first try')).toBeVisible();
  for (const [i, word] of words.entries()) {
    await expect(
      page.getByText(new RegExp(`^Sound ${i + 1} is ${word} \\(.+\\), “${MEANING[word]}”\\.$`)),
    ).toBeVisible();
  }
});

test('a skipped step has no rows in the earlier view', async ({ page }) => {
  await openLesson(page, {
    data: {
      ...fixture,
      lesson: {
        ...fixture.lesson,
        steps: [
          {
            kind: 'quiz',
            quiz: {
              type: 'matching',
              pairs: ['te-amma', 'te-akka'],
              left: 'script',
              right: 'audio',
            },
          },
          fixture.lesson.steps[1]!,
        ],
      },
    },
  });
  await press(page, 'Start lesson');
  await press(page, 'Skip this step');
  await press(page, 'Back');
  await expect(page.getByText('You skipped this step')).toBeVisible();
  await expect(page.getByRole('combobox')).toHaveCount(0);
});

const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

async function scan(page: Page, screen: string) {
  const results = await new AxeBuilder({ page: await atRest(page) }).withTags(TAGS).analyze();
  const violations = results.violations.flatMap((v) =>
    v.nodes.map((node) => `${screen}: ${v.id}: ${node.target.join(' ')} (${v.helpUrl})`),
  );
  expect(violations).toEqual([]);
}

for (const colorScheme of ['light', 'dark'] as const) {
  test(`the matching screens have no axe violations in the ${colorScheme} theme`, async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme });
    await openLesson(page);
    await goToStep(page, 5);
    await pickMeanings(page, twoWrong);
    await scan(page, 'picked pairs');
    await press(page, 'Check');
    await expect(row(page, 'అమ్మ')).toContainText('Wrong');
    await scan(page, 'result');

    await openMatching(page, 'audio', 'script');
    await scan(page, 'locked rows');
    await press(page, 'Show answer');
    await scan(page, 'sound answers');

    await openMatching(page, 'script', 'audio');
    await scan(page, 'locked options');
  });
}

const overflow = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);

/** Every select keeps a width at which the pick can be read, and the page does not scroll across. */
async function expectReadableRows(page: Page) {
  const selects = page.getByRole('combobox');
  await expect(selects).toHaveCount(3);
  for (let i = 0; i < 3; i += 1) {
    expect((await selects.nth(i).boundingBox())!.width).toBeGreaterThanOrEqual(150);
  }
  expect(await overflow(page)).toBeLessThanOrEqual(0);
}

for (const [left, right] of [
  ['script', 'gloss'],
  ['gloss', 'script'],
  ['audio', 'script'],
  ['audio', 'gloss'],
  ['script', 'audio'],
  ['gloss', 'audio'],
] as const) {
  for (const textSize of ['100%', '200%']) {
    test(`${left} to ${right} fits a narrow screen with ${textSize} text`, async ({ page }) => {
      await page.setViewportSize({ width: 320, height: 640 });
      await openMatching(page, left, right, { data: longMeanings });
      await page.evaluate((size) => (document.documentElement.style.fontSize = size), textSize);
      await expectReadableRows(page);
      await press(page, 'Show answer');
      await expect(page.getByText('Counted as a hint')).toBeVisible();
      await expectReadableRows(page);
    });
  }
}
