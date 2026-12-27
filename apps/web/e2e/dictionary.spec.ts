// Dictionary search (docs/specs/dictionary.md, design/OtherTongue-6l7.34 option A).
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page, type Request } from '@playwright/test';
import { addEvents, DESKTOP, h1, openHome, PHONE, rows, serveCourse, type Row } from './lib/course';
import { atRest } from './lib/motion';
import { FIRST_RELEASE } from './lib/releases';
import { waitForServiceWorker } from './lib/service-worker';

const word = (id: string, script: string, roman: string, gloss: string[], extra = {}): Row => ({
  id,
  type: 'lexeme',
  script,
  romanization_iso15919: roman,
  romanization_casual: [roman],
  gloss_en: gloss,
  part_of_speech: 'noun',
  verification: 'native-verified',
  ...extra,
});

/** The test course, with words for the match rules. */
const words = () => [
  ...rows(),
  word('te-tammudu', 'తమ్ముడు', 'tammudu', ['younger brother', 'son']),
  word('te-koduku', 'కొడుకు', 'koduku', ['son']),
  word('te-muppai', 'ముప్పై', 'muppai', ['thirty'], { search_spellings: ['mupai'] }),
  word('te-kannu', 'కన్ను', 'kannu', ['eye'], {
    forms: [
      {
        id: 'te-kallu-plural',
        kind: 'plural',
        script: 'కళ్ళు',
        romanization_casual: ['kallu'],
        romanization_iso15919: 'kaḷḷu',
      },
    ],
  }),
];
/** More words than one step of the list. */
const many = () => [
  ...words(),
  ...Array.from({ length: 60 }, (_, i) =>
    word(`te-many-${i}`, 'పదం', 'padam', [`sample number ${'x'.repeat(i + 1)}`]),
  ),
];

const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];
const field = (page: Page) => page.getByRole('searchbox', { name: 'Search words' });
/** The status region of the dictionary. The update notices have their own region in `main`. */
const status = (page: Page) => page.locator('main .contents [role="status"]');
/** The place "Dictionary" of the bar or the rail: it gives the search field. */
const dictionaryPlace = (page: Page) =>
  page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Dictionary' });
/**
 * Opens the search soon after a reload. Not with a click: Firefox can lose the `mousedown` of a
 * Playwright click, then no `click` event fires (microsoft/playwright#44265). Other tests in this
 * file still click the link.
 */
const openSearchAfterReload = (page: Page) => dictionaryPlace(page).press('Enter');
const results = (page: Page) => page.locator('.results a');
const result = (page: Page, script: string) => results(page).filter({ hasText: script });

/**
 * Waits until the screens can render in the tap of the place "Dictionary". Most tests are not
 * about the learned-words filter, so the filter is off, as the learner can set it. `learnedOnly`
 * keeps the default. The wait for the preload cannot end under a fake clock, which empties the
 * resource entries: install the clock after this function.
 */
async function openCourse(page: Page, items = words(), path = '/', learnedOnly = false) {
  await openHome(page, path, items);
  await page.waitForLoadState('networkidle');
  await waitForDictionaryPreload(page);
  await setFilter(page, learnedOnly);
}

/** Writes the saved state of "Only learned words", as the app does (spec section 8, rule 8). */
async function setFilter(page: Page, value: boolean) {
  await page.evaluate(async (on) => {
    const db = await window.otEventLog!.database();
    await db.kv.put({ key: 'dictionaryOnlyLearned', value: on });
  }, value);
}

/** A scored answer for a word, long ago: the word is learned. */
const answered = (itemRef: string, grade = 'correct') => ({
  type: 'srs.reviewed',
  occurredAt: '2026-01-01T10:00:00.000Z',
  payload: {
    itemRef,
    quizType: 'recognition',
    promptFacet: 'script',
    answerFacet: 'gloss',
    grade,
    lessonId: 'te-lesson-1',
  },
});

const onlyLearned = (page: Page) => page.getByRole('checkbox', { name: 'Only learned words' });
const showAll = (page: Page) => page.getByRole('button', { name: 'Show all words' });

/**
 * The address path of the index code of this build. The sync code also has a chunk with the name
 * `engine-*.js`, which the app loads at start, so the name does not identify the index code.
 */
function indexCodePath(): string {
  const manifest = JSON.parse(
    readFileSync(join(FIRST_RELEASE, '.vite', 'manifest.json'), 'utf8'),
  ) as Record<string, { file: string }>;
  return `/${manifest['src/lib/dictionary/engine.ts']!.file}`;
}

/**
 * Waits for the idle preload of the dictionary screens (spec dictionary.md 11.3, rule 7). A tap on
 * the place "Dictionary" before it puts the focus on the heading, not in the field. The signal is
 * the request for the index code: only the screen chunk makes it, when it runs. This does not
 * navigate, so the test fails if the preload does not run.
 */
async function waitForDictionaryPreload(page: Page) {
  await page.waitForFunction(
    (path) =>
      performance.getEntriesByType('resource').some(({ name }) => new URL(name).pathname === path),
    indexCodePath(),
  );
}

async function axe(page: Page) {
  const found = await new AxeBuilder({ page: await atRest(page) }).withTags(TAGS).analyze();
  return found.violations.flatMap((v) => v.nodes.map((n) => `${v.id}: ${n.target.join(' ')}`));
}

test('"Report a problem" comes after the words load, so it does not move', async ({ page }) => {
  await page.addInitScript(() => {
    const seen = { early: false, loading: false };
    Object.assign(window, { otSeen: seen });
    new MutationObserver(() => {
      if (!document.querySelector('main .contents .skeleton')) return;
      seen.loading = true;
      seen.early ||= !!document.querySelector('.report-entry');
    }).observe(document, { childList: true, subtree: true });
  });
  await openCourse(page);
  await page.goto('/dictionary');

  await expect(page.getByRole('button', { name: 'Report a problem' })).toBeVisible();
  expect(await page.evaluate(() => (window as unknown as { otSeen: object }).otSeen)).toEqual({
    early: false,
    loading: true,
  });
});

test.describe('while the list still loads', () => {
  // With a service worker, the route below does not get the request for the index code.
  test.use({ serviceWorkers: 'block' });

  test('an open report form stays at a change of page', async ({ page }) => {
    await page.setViewportSize(PHONE);
    await openCourse(page);
    // The index code never arrives, so the list loads for the whole test. The entry does not need it.
    await page.route(`**${indexCodePath()}`, () => {});
    await page.goto('/dictionary/te-akka');
    await expect(h1(page)).toHaveText('అక్క');

    await dictionaryPlace(page).click();
    await expect(page).toHaveURL('/dictionary');
    await page.goBack();
    await page.getByRole('button', { name: 'Report a problem' }).click();
    await expect(page.getByRole('dialog')).toBeVisible();

    // The browser goes to the search page, where the words still load.
    await page.goForward();
    await expect(page).toHaveURL('/dictionary');
    await expect(page.locator('main .contents .skeleton').first()).toBeVisible();
    await expect(page.getByRole('dialog')).toBeVisible();
  });
});

test('with no network, each kind of query finds the word, and "Back" returns to it', async ({
  page,
  context,
}) => {
  await page.setViewportSize(PHONE);
  await openCourse(page);
  await waitForServiceWorker(page);
  await page.unroute('**/packs/te-core/**');
  await context.setOffline(true);
  await page.reload();
  await waitForDictionaryPreload(page);

  await openSearchAfterReload(page);
  await expect(page).toHaveURL('/dictionary');
  await expect(page).toHaveTitle('Dictionary - Other Tongue');
  await expect(field(page)).toBeFocused();
  // The place is the one way to the field. No other search control is there.
  await expect(dictionaryPlace(page)).toHaveAttribute('aria-current', 'page');
  await expect(page.getByRole('link', { name: /search/i })).toHaveCount(0);

  for (const query of ['mother', 'amma', 'అమ్మ']) {
    await field(page).fill(query);
    await expect(result(page, 'అమ్మ')).toHaveCount(1);
    await expect(status(page)).toHaveText('1 word.');
  }
  await expect(field(page)).toHaveAttribute('lang', 'te');
  await expect(result(page, 'అమ్మ').locator('[lang="te"]')).not.toHaveCount(0);
  await expect(result(page, 'అమ్మ')).toContainText('Unverified');
  // The query is not in the address.
  await expect(page).toHaveURL('/dictionary');

  await result(page, 'అమ్మ').click();
  await expect(page).toHaveURL('/dictionary/te-amma');
  await expect(page).toHaveTitle('amma - Other Tongue');
  await expect(h1(page)).toHaveText('అమ్మ');
  await expect(h1(page)).toHaveAttribute('lang', 'te');
  await expect(h1(page)).toBeFocused();
  await expect(page.getByRole('listitem').filter({ hasText: 'mother' })).toBeVisible();

  await page.getByRole('button', { name: 'Back to results' }).click();
  await expect(field(page)).toHaveValue('అమ్మ');
  await expect(result(page, 'అమ్మ')).toBeFocused();

  // A reload keeps the query of the history entry.
  await page.reload();
  await expect(field(page)).toHaveValue('అమ్మ');
  await expect(result(page, 'అమ్మ')).toHaveCount(1);
});

test('the field has the focus when the tap handler of the place "Dictionary" returns', async ({
  page,
}) => {
  await openCourse(page);
  const focused = await page.evaluate(() => {
    document.querySelector<HTMLElement>('[data-focus="place-dictionary"]')!.click();
    return document.activeElement?.id;
  });
  expect(focused).toBe('dictionary-search');
});

test('a vowel letter shows no akshara, and a match marks whole aksharas', async ({ page }) => {
  await openCourse(page);
  await dictionaryPlace(page).click();

  await field(page).fill('అ');
  await expect(status(page)).toHaveText('2 words.');
  await expect(results(page)).toHaveCount(2);
  await expect(results(page).filter({ hasText: 'short a' })).toHaveCount(0);

  await field(page).fill('తమ్');
  await expect(results(page).locator('mark')).toHaveText('తమ్ము');
  await expect(results(page)).toHaveAccessibleName(/^తమ్ముడు tammudu younger brother/);
  const size = (selector: string) =>
    results(page)
      .locator(selector)
      .first()
      .evaluate((element) => getComputedStyle(element).fontSize);
  expect(await size('.mid')).toBe('30px');
  expect(await size('mark')).toBe('30px');
  expect(await size('.mid [aria-hidden]')).toBe('30px');

  // A matched form is at the size of running Telugu text.
  await field(page).fill('కళ్ళు');
  await expect(results(page)).toHaveCount(1);
  expect(await size('.small')).toBe('22px');
  expect(await size('.small mark')).toBe('22px');
});

test('with no network, one letter finds words and opens one', async ({ page, context }) => {
  await openCourse(page);
  await waitForServiceWorker(page);
  // The wait above can load the page again, and the new page has its own preload.
  await waitForDictionaryPreload(page);
  await page.unroute('**/packs/te-core/**');
  await context.setOffline(true);
  await dictionaryPlace(page).press('Enter');
  await expect(field(page)).toBeFocused();

  // Punctuation alone is as an empty field. A message shows first, so that its removal is seen.
  await page.keyboard.type('30');
  await expect(status(page)).toHaveText('Type the number as a word, for example "thirty".');
  await field(page).fill('-');
  await expect(status(page)).toHaveText('');
  await expect(results(page)).toHaveCount(0);

  await field(page).fill('t');
  await expect(result(page, 'తమ్ముడు')).toHaveCount(1);
  const lower = await results(page).allTextContents();
  await field(page).fill('T');
  await expect(results(page)).toHaveText(lower);
  await expect(status(page)).toHaveText(/^\d+ words?\.$/);

  const opened = result(page, 'తమ్ముడు');
  await expect(opened.locator('[lang="te"]').first()).toBeVisible();
  await expect(opened.locator('[lang="te-Latn"]')).toHaveText('tammudu');
  await opened.press('Enter');
  await expect(h1(page)).toHaveText('తమ్ముడు');
  await expect(h1(page)).toBeFocused();
});

test('the status region says why there is no result', async ({ page }) => {
  await openCourse(page);
  await dictionaryPlace(page).click();
  for (const [query, message] of [
    ['30', 'Type the number as a word, for example "thirty".'],
    ['qqqq', 'No words found. Check the spelling, or try the English word.'],
  ] as const) {
    await field(page).fill(query);
    await expect(status(page)).toHaveText(message);
    await expect(field(page)).toBeFocused();
    await expect(results(page)).toHaveCount(0);
  }
});

test('a row adds "Matched:" for another meaning, and no search spelling', async ({ page }) => {
  await openCourse(page);
  await dictionaryPlace(page).click();
  await field(page).fill('son');
  await expect(result(page, 'తమ్ముడు')).toContainText('Matched: son');
  await expect(result(page, 'తమ్ముడు')).toHaveAccessibleName(/Matched: son/);
  await expect(result(page, 'కొడుకు')).not.toContainText('Matched');

  await field(page).fill('mupai');
  await expect(result(page, 'ముప్పై')).toHaveCount(1);
  await expect(result(page, 'ముప్పై')).not.toContainText('mupai');
});

for (const [layout, viewport] of [
  ['phone', PHONE],
  ['desktop', DESKTOP],
] as const) {
  test(`on a ${layout}, the keyboard shows more, opens a word and goes back`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await openCourse(page, many());
    await dictionaryPlace(page).press('Enter');
    await expect(field(page)).toBeFocused();
    await page.keyboard.type('padam');
    await expect(status(page)).toHaveText('60 words. 50 shown.');
    await expect(results(page)).toHaveCount(50);

    await page.getByRole('button', { name: 'Show 50 more' }).press('Enter');
    await expect(results(page)).toHaveCount(60);
    await expect(results(page).nth(50)).toBeFocused();
    await expect(status(page)).toHaveText('60 words. 60 shown.');

    const opened = results(page).nth(55);
    const href = await opened.getAttribute('href');
    await opened.press('Enter');
    await expect(page).toHaveURL(href!);
    await expect(h1(page)).toBeFocused();
    await expect(h1(page)).toHaveCount(1);
    // On a wide screen, the list is beside the word.
    if (viewport === DESKTOP) await expect(opened).toHaveAttribute('aria-current', 'true');
    else await expect(field(page)).toBeHidden();

    await page.goBack();
    await expect(field(page)).toHaveValue('padam');
    await expect(results(page)).toHaveCount(60);
    await expect(results(page).nth(55)).toBeFocused();
  });
}

test('on an entry page of a phone, the place "Dictionary" gives the field', async ({ page }) => {
  await page.setViewportSize(PHONE);
  await openCourse(page);
  await page.goto('/dictionary/te-akka');
  await expect(h1(page)).toHaveText('అక్క');

  // By the keyboard only. The place bar comes after the page.
  for (let i = 0; i < 40; i++) {
    await page.keyboard.press('Tab');
    if (await dictionaryPlace(page).evaluate((link) => link === document.activeElement)) break;
  }
  await expect(dictionaryPlace(page)).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(field(page)).toBeFocused();
  await page.keyboard.type('amma');
  await expect(result(page, 'అమ్మ')).toHaveCount(1);
});

for (const [layout, viewport] of [
  ['phone', PHONE],
  ['desktop', DESKTOP],
] as const) {
  test(`with no pack, "Try again" on an entry page of a ${layout} downloads the words`, async ({
    page,
  }) => {
    await page.setViewportSize(viewport);
    await page.route('**/packs/te-core/**', (route) => route.abort());
    await page.goto('/dictionary/te-amma');
    const again = page.getByRole('main').getByRole('button', { name: 'Try again' });
    // On a wide screen, the list beside the entry has its own button.
    await expect(again).toHaveCount(viewport === DESKTOP ? 2 : 1);
    // On a phone, the list is hidden: the entry page has the status region.
    if (viewport === PHONE) {
      await expect(page.locator('main .contents').getByRole('status')).toHaveText(
        'The dictionary needs a first download. Connect to the internet, then try again.',
      );
    }

    await page.unroute('**/packs/te-core/**');
    await serveCourse(page);
    await again.last().press('Enter');
    await expect(h1(page)).toHaveText('అమ్మ');
    await expect(h1(page)).toBeFocused();
    await expect(again).toHaveCount(0);
    if (viewport === DESKTOP) await expect(field(page)).toBeVisible();
  });
}

test('when the device storage fails, "Try again" reads the words again', async ({ page }) => {
  await page.setViewportSize(DESKTOP);
  await openCourse(page);
  await page.addInitScript(() => {
    const get = IDBObjectStore.prototype.get;
    IDBObjectStore.prototype.get = function (query) {
      if (this.name === 'activePacks' && !sessionStorage.getItem('works')) {
        throw new DOMException('test', 'UnknownError');
      }
      return get.call(this, query);
    };
  });
  await page.goto('/dictionary/te-amma');
  const main = page.getByRole('main');
  await expect(main.getByText('Search did not start.')).toBeVisible();
  await expect(main.getByText('The word did not load. Try again.')).toBeVisible();
  await expect(main.getByRole('button', { name: 'Report a problem' })).toBeVisible();

  await page.evaluate(() => sessionStorage.setItem('works', 'yes'));
  await main.getByRole('button', { name: 'Try again' }).first().click();
  await expect(h1(page)).toHaveText('అమ్మ');
  await expect(h1(page)).toBeFocused();
  await expect(field(page)).toBeVisible();
});

test('the status region keeps its text while the learner types, and empties before the next', async ({
  page,
}) => {
  await openCourse(page);
  await dictionaryPlace(page).click();
  await field(page).fill('amma');
  await expect(status(page)).toHaveText('1 word.');
  await status(page).evaluate((region) => {
    const texts: string[] = [];
    new MutationObserver(() => texts.push(region.textContent ?? '')).observe(region, {
      childList: true,
      characterData: true,
      subtree: true,
    });
    Object.assign(window, { texts });
  });
  await field(page).fill('akka');
  // Right after the key, the old text is still there: the results do not move at each key.
  expect(await status(page).textContent()).toBe('1 word.');
  await expect(status(page)).toHaveText('1 word.');
  // The same message again: the region was empty between the two.
  await expect
    .poll(() => page.evaluate(() => (window as unknown as { texts: string[] }).texts))
    .toEqual(['', '1 word.']);
});

test('a change to the wide layout keeps the focus of the place "Dictionary"', async ({ page }) => {
  await page.setViewportSize(PHONE);
  await openCourse(page);
  await dictionaryPlace(page).focus();
  await page.setViewportSize(DESKTOP);
  await expect(dictionaryPlace(page)).toBeFocused();

  // Also on an entry page.
  await page.setViewportSize(PHONE);
  await page.goto('/dictionary/te-akka');
  await expect(h1(page)).toHaveText('అక్క');
  await dictionaryPlace(page).focus();
  await page.setViewportSize(DESKTOP);
  await expect(dictionaryPlace(page)).toBeFocused();
});

test('on a wide screen, "Back to search" of an unknown word stays in the app', async ({ page }) => {
  await page.setViewportSize(DESKTOP);
  await openCourse(page);
  await page.goto('/dictionary/te-nothing');
  await expect(h1(page)).toHaveText('Word not found');
  await page.evaluate(() => Object.assign(window, { sameDocument: true }));
  await page.getByRole('link', { name: 'Back to search' }).click();
  await expect(page).toHaveURL('/dictionary');
  await expect(h1(page)).toHaveText('Dictionary');
  expect(await page.evaluate(() => 'sameDocument' in window)).toBe(true);
});

for (const [name, file, path, heading, title] of [
  [
    'the dictionary screens',
    '**/assets/screen-*.js',
    '/dictionary',
    'Dictionary',
    'Dictionary - Other Tongue',
  ],
  [
    'an account page',
    '**/assets/EmailScreen-*.js',
    '/email',
    'We could not load this page.',
    'We could not load this page - Other Tongue',
  ],
] as const) {
  test.describe(`when the file of ${name} does not load`, () => {
    test.use({ serviceWorkers: 'block' });

    test('the page says so', async ({ page }) => {
      await openCourse(page);
      await page.route(file, (route) => route.abort());
      await page.goto(path);
      await expect(page.getByRole('alert')).toContainText('Connect to the internet');
      await expect(h1(page)).toHaveText(heading);
      await expect(page).toHaveTitle(title);
    });
  });
}

test('an akshara and an unknown word are "not found"', async ({ page }) => {
  await openCourse(page);
  for (const id of ['te-a', 'te-nothing']) {
    await page.goto(`/dictionary/${id}`);
    await expect(h1(page)).toHaveText('Word not found');
  }
});

test('with no pack, the dictionary asks for a first download', async ({ page }) => {
  await page.route('**/packs/te-core/**', (route) => route.abort());
  await page.goto('/settings');
  await page.waitForLoadState('networkidle');
  await dictionaryPlace(page).click();

  await expect(status(page)).toHaveText('The dictionary needs a first download.');
  await expect(field(page)).toHaveCount(0);
  await expect(h1(page)).toBeFocused();
  await expect(page.getByRole('button', { name: 'Report a problem' })).toBeVisible();
  expect(await axe(page)).toEqual([]);

  await page.unroute('**/packs/te-core/**');
  await serveCourse(page);
  await page.getByRole('button', { name: 'Try again' }).click();
  await expect(field(page)).toBeVisible();
});

for (const colorScheme of ['light', 'dark'] as const) {
  test(`the dictionary has no axe violations in the ${colorScheme} theme`, async ({ page }) => {
    await page.emulateMedia({ colorScheme });
    for (const viewport of [PHONE, DESKTOP]) {
      await page.setViewportSize(viewport);
      await openCourse(page);
      await dictionaryPlace(page).click();
      expect(await axe(page)).toEqual([]);
      await field(page).fill('t');
      await expect(result(page, 'తమ్ముడు')).toHaveCount(1);
      expect(await axe(page)).toEqual([]);
      await field(page).fill('తమ్');
      await expect(results(page)).toHaveCount(1);
      expect(await axe(page)).toEqual([]);
      await results(page).click();
      await expect(h1(page)).toHaveText('తమ్ముడు');
      expect(await axe(page)).toEqual([]);
    }
  });
}

/**
 * OtherTongue-79ya: in CI, the search field sometimes did not appear, and the log did not say why.
 * This puts the page state in the error. The message is only certain in Firefox: in Chromium, the
 * 60 s test limit can end before this 45 s wait does.
 */
async function waitForField(page: Page, log: string[], pending: Set<Request>) {
  try {
    await field(page).waitFor({ timeout: 45_000 });
  } catch (cause) {
    const unfinished = [...pending].map((request) => request.url());
    // With a time limit for each read, so that a page that hangs does not hide the message.
    const read = (selector: string) =>
      page
        .locator(selector)
        .innerText({ timeout: 3_000 })
        .catch((error: unknown) => `not read: ${String(error)}`);
    throw new Error(
      [
        'The search field did not appear.',
        `Viewport width: ${page.viewportSize()?.width}`,
        `URL: ${page.url()}`,
        `Title: ${await read('title')}`,
        `Body text:\n${await read('body')}`,
        `Console messages, page errors and failed requests:\n${log.join('\n') || 'none'}`,
        `Requests not finished:\n${unfinished.join('\n') || 'none'}`,
      ].join('\n'),
      { cause },
    );
  }
}

test.describe('only learned words', () => {
  test('hides a word not learned, shows it with "Show all words", and keeps the choice offline', async ({
    page,
    context,
  }) => {
    await page.setViewportSize(PHONE);
    await openCourse(page, words(), '/', true);
    // tammudu: a wrong answer counts. The form card of kannu counts for kannu.
    await addEvents(page, [answered('te-tammudu', 'wrong'), answered('te-kallu-plural')]);
    await page.waitForLoadState('networkidle');
    await waitForServiceWorker(page);
    await page.unroute('**/packs/te-core/**');
    await context.setOffline(true);
    await page.reload();
    await waitForDictionaryPreload(page);

    await openSearchAfterReload(page);
    await expect(onlyLearned(page)).toBeChecked();
    await field(page).fill('son');
    await expect(result(page, 'తమ్ముడు')).toHaveCount(1);
    await expect(result(page, 'కొడుకు')).toHaveCount(0);
    await expect(status(page)).toHaveText('1 word. 1 more word matches that you have not learned.');

    // A form that was learned shows its word.
    await field(page).fill('eye');
    await expect(result(page, 'కన్ను')).toHaveCount(1);

    await field(page).fill('son');
    await expect(status(page)).toContainText('1 more word matches');
    await showAll(page).click();
    await expect(onlyLearned(page)).not.toBeChecked();
    await expect(results(page)).toHaveCount(2);
    await expect(results(page).first()).toBeFocused();
    await expect(status(page)).toHaveText('2 words.');
    await expect(showAll(page)).toHaveCount(0);
    // A learned row says so in words. A word not learned does not.
    await expect(result(page, 'తమ్ముడు')).toContainText('Learned');
    await expect(result(page, 'కొడుకు')).not.toContainText('Learned');

    // The choice stays after a reload, with no network.
    await page.reload();
    await expect(onlyLearned(page)).not.toBeChecked();
    await field(page).fill('son');
    await expect(results(page)).toHaveCount(2);

    await onlyLearned(page).check();
    await expect(results(page)).toHaveCount(1);
  });

  test('a tap on "Show all words" counts when the message arrives during it', async ({ page }) => {
    await page.setViewportSize(PHONE);
    await openCourse(page, words(), '/', true);
    await page.clock.install();
    await dictionaryPlace(page).click();
    // The words are ready.
    await expect(field(page)).toBeVisible();
    await expect(page.locator('.skeleton')).toHaveCount(0);
    await expect(status(page)).toHaveText('');
    // The message waits for the test: its timer does not run.
    await page.clock.pauseAt(Date.now() + 60_000);
    await field(page).fill('brother');
    await showAll(page).hover();
    await page.mouse.down();
    await expect(status(page)).toHaveText('');
    await page.clock.runFor(1000);
    await expect(status(page)).toContainText('1 word matches');
    await page.mouse.up();
    await expect(onlyLearned(page)).not.toBeChecked();
    await expect(results(page)).toHaveCount(1);
  });

  test('with no learned word, the screen says so and offers all words', async ({ page }) => {
    await openCourse(page, words(), '/', true);
    await dictionaryPlace(page).click();
    await field(page).fill('amma');
    await expect(status(page)).toHaveText('You have not learned words yet. 1 word matches.');
    await expect(results(page)).toHaveCount(0);
    await field(page).fill('qqqq');
    await expect(status(page)).toContainText('No words found.');
    await expect(showAll(page)).toHaveCount(0);

    await field(page).fill('amma');
    await showAll(page).click();
    await expect(results(page)).toHaveCount(1);
    await expect(onlyLearned(page)).not.toBeChecked();
    // A later search shows all words too.
    await field(page).fill('akka');
    await expect(results(page)).toHaveCount(1);
  });

  test.describe('while the words load', () => {
    // A service worker would answer for the code that the test holds back.
    test.use({ serviceWorkers: 'block' });

    test('a choice of the learner wins over the saved state', async ({ page }) => {
      await openCourse(page, words(), '/', true);
      let release = () => {};
      const held = new Promise<void>((resolve) => (release = resolve));
      // The words are not ready before the index code arrives.
      await page.route(`**${indexCodePath()}`, async (route) => {
        await held;
        await route.continue();
      });
      await page.goto('/dictionary', { waitUntil: 'commit' });
      await field(page).fill('amma');
      await onlyLearned(page).uncheck();
      await expect(page.locator('.skeleton').first()).toBeVisible();
      release();

      await expect(results(page)).toHaveCount(1);
      await expect(onlyLearned(page)).not.toBeChecked();
    });
  });

  test('an akshara never shows, also when it is learned', async ({ page }) => {
    await openCourse(page, words(), '/', true);
    await addEvents(page, [answered('te-a'), answered('te-amma')]);
    await openSearchAfterReload(page);
    for (const filter of [true, false]) {
      if ((await onlyLearned(page).isChecked()) !== filter) {
        await onlyLearned(page).setChecked(filter);
      }
      await field(page).fill('short a');
      await expect(status(page)).toContainText('No words found.');
      await field(page).fill('అ');
      await expect(results(page)).toHaveCount(filter ? 1 : 2);
      await expect(results(page).filter({ hasText: 'short a' })).toHaveCount(0);
      await expect(results(page).filter({ hasText: 'అమ్మ' })).toHaveCount(1);
    }
  });

  test('the keyboard reaches the toggle and "Show all words"', async ({ page }) => {
    await openCourse(page, words(), '/', true);
    await dictionaryPlace(page).press('Enter');
    await expect(field(page)).toBeFocused();
    await page.keyboard.type('amma');
    await page.keyboard.press('Tab');
    await expect(onlyLearned(page)).toBeFocused();
    await expect(onlyLearned(page)).toBeChecked();
    await page.keyboard.press('Space');
    await expect(onlyLearned(page)).not.toBeChecked();
    await expect(results(page)).toHaveCount(1);
    await page.keyboard.press('Space');
    await expect(onlyLearned(page)).toBeChecked();
    await expect(status(page)).toContainText('You have not learned words yet.');
    await page.keyboard.press('Tab');
    await expect(showAll(page)).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(results(page).first()).toBeFocused();
    await expect(results(page).first().locator('[lang="te"]').first()).toHaveText('అమ్మ');
  });

  for (const colorScheme of ['light', 'dark'] as const) {
    test(`the filter has no axe violations in the ${colorScheme} theme`, async ({ page }) => {
      const log: string[] = [];
      page.on('console', (message) => log.push(`console.${message.type()}: ${message.text()}`));
      page.on('pageerror', (error) => log.push(`page error: ${error.stack ?? error.message}`));
      // App.svelte drops the error of the lazy dictionary chunk, so the requests are the evidence.
      const pending = new Set<Request>();
      page.on('request', (request) => pending.add(request));
      page.on('requestfinished', (request) => pending.delete(request));
      page.on('requestfailed', (request) => {
        pending.delete(request);
        log.push(`request failed: ${request.url()} ${request.failure()?.errorText}`);
      });
      await page.emulateMedia({ colorScheme });
      for (const viewport of [PHONE, DESKTOP]) {
        await page.setViewportSize(viewport);
        await openCourse(page, words(), '/', true);
        await addEvents(page, [answered('te-amma')]);
        await openSearchAfterReload(page);
        await waitForField(page, log, pending);
        await field(page).fill('brother');
        await expect(showAll(page)).toBeVisible();
        expect(await axe(page)).toEqual([]);
        await showAll(page).click();
        await expect(results(page)).toHaveCount(1);
        await field(page).fill('amma');
        await expect(result(page, 'అమ్మ')).toContainText('Learned');
        expect(await axe(page)).toEqual([]);
        await expect(result(page, 'అమ్మ').locator('[lang="te"]').first()).toBeVisible();
      }
    });
  }
});
