// Dictionary search (docs/specs/dictionary.md, design/OtherTongue-6l7.34 option A).
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Locator, type Page, type Request } from '@playwright/test';
import { addEvents, DESKTOP, h1, openHome, PHONE, rows, serveCourse, type Row } from './lib/course';
import { atRest } from './lib/motion';
import { FIRST_RELEASE } from './lib/releases';
import { teluguWords } from './lib/script-words';
import { waitForServiceWorker } from './lib/service-worker';
import { festivalFiles, festivalRows } from './lib/festival-data';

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
/**
 * The place "Dictionary" of the bar or the rail. From another page, it opens the landing page with
 * the focus on the title. On the landing page, it gives the search field (spec section 11.3, rule
 * 7, decision H21).
 */
const dictionaryPlace = (page: Page) =>
  page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Dictionary' });
/**
 * Moves the focus to the search field with the keyboard, from a page of another place. The first
 * Enter on the place opens the landing page. The second Enter gives the field.
 */
async function openField(page: Page) {
  await dictionaryPlace(page).press('Enter');
  await expect(h1(page)).toHaveText('Dictionary');
  await expect(h1(page)).toBeFocused();
  await dictionaryPlace(page).press('Enter');
  await expect(field(page)).toBeFocused();
}
/**
 * Opens the landing page soon after a reload. Not with a click: Firefox can lose the `mousedown` of a
 * Playwright click, then no `click` event fires (microsoft/playwright#44265). Other tests in this
 * file still click the link.
 */
const openDictionaryAfterReload = (page: Page) => dictionaryPlace(page).press('Enter');
const results = (page: Page) => page.locator('.results a');
const result = (page: Page, script: string) => results(page).filter({ hasText: script });
const wordList = (page: Page) => page.locator('.word-list');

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

/** The address path of a lazy chunk of this build. */
function chunkPath(source: string): string {
  const manifest = JSON.parse(
    readFileSync(join(FIRST_RELEASE, '.vite', 'manifest.json'), 'utf8'),
  ) as Record<string, { file: string }>;
  return `/${manifest[source]!.file}`;
}

/**
 * The address path of the index code of this build. The sync code also has a chunk with the name
 * `engine-*.js`, which the app loads at start, so the name does not identify the index code.
 */
function indexCodePath(): string {
  return chunkPath('src/lib/dictionary/engine.ts');
}

/**
 * Waits for the idle preload of the dictionary screens (spec dictionary.md 11.3, rule 7). A tap on
 * the place "Dictionary" before it shows the loading page first, which has no search field. The
 * signal is the request for the index code: only the screen chunk makes it, when it runs. This does
 * not navigate, so the test fails if the preload does not run.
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

  await openDictionaryAfterReload(page);
  await expect(page).toHaveURL('/dictionary');
  await expect(page).toHaveTitle('Dictionary - Other Tongue');
  // On arrival, the title has the focus, so no keyboard covers the word list.
  await expect(h1(page)).toBeFocused();
  // A second press on the place gives the field. No other search control is there.
  await dictionaryPlace(page).press('Enter');
  await expect(field(page)).toBeFocused();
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

test('a tap on the place "Dictionary" moves the focus before the tap handler returns', async ({
  page,
}) => {
  await openCourse(page);
  /** What has the focus when the handler returns, and if the field is in the page then. */
  const tap = () =>
    page.evaluate(() => {
      document.querySelector<HTMLElement>('[data-focus="place-dictionary"]')!.click();
      return [document.activeElement?.id, !!document.getElementById('dictionary-search')];
    });
  // From Learn: the title of the landing page. The field is in the page, without the focus.
  expect(await tap()).toEqual(['dictionary-title', true]);
  // On the landing page: the field, inside the tap. Only then does iOS open the keyboard.
  expect(await tap()).toEqual(['dictionary-search', true]);
  await expect(page).toHaveURL('/dictionary');
});

for (const [from, viewport, path] of [
  ['Learn', PHONE, '/'],
  ['an entry page of a phone', PHONE, '/dictionary/te-akka'],
  ['an entry page of desktop', DESKTOP, '/dictionary/te-akka'],
] as const) {
  test(`from ${from}, the place "Dictionary" opens the landing page with the focus on the title`, async ({
    page,
  }) => {
    await page.setViewportSize(viewport);
    await openCourse(page);
    if (path !== '/') {
      await page.goto(path);
      await expect(h1(page)).toHaveText('అక్క');
      // On desktop, the list and its field are beside the word.
      await expect(field(page)).toBeVisible({ visible: viewport === DESKTOP });
    }
    const entries = await page.evaluate(() => history.length);

    await dictionaryPlace(page).click();
    await expect(page).toHaveURL('/dictionary');
    await expect(page).toHaveTitle('Dictionary - Other Tongue');
    await expect(h1(page)).toHaveText('Dictionary');
    await expect(h1(page)).toBeFocused();
    // The field does not have the focus, so no keyboard covers the word list. It is empty, and the
    // list starts at its first letter.
    await expect(field(page)).toBeVisible();
    await expect(field(page)).not.toBeFocused();
    await expect(field(page)).toHaveValue('');
    await expect(wordList(page).getByRole('heading', { level: 2 }).first()).toBeInViewport();
    expect(await page.evaluate(() => history.length)).toBe(entries + 1);
    // The focus stays on the title after the words load.
    await expect(status(page)).toHaveText(/^\d+ words, A to Z\.$/);
    await expect(h1(page)).toBeFocused();

    // On the landing page, the place gives the field, and the history gets no entry.
    await dictionaryPlace(page).click();
    await expect(field(page)).toBeFocused();
    await expect(page).toHaveURL('/dictionary');
    expect(await page.evaluate(() => history.length)).toBe(entries + 1);

    await page.goBack();
    await expect(page).toHaveURL(path);
  });
}

test('on desktop, the place "Dictionary" shows the start of the list after a scroll far down', async ({
  page,
}) => {
  await page.setViewportSize(DESKTOP);
  await openCourse(page, many());
  await dictionaryPlace(page).press('Enter');
  await expect(status(page)).toHaveText(/^\d+ words, A to Z\.$/);
  const listRows = wordList(page).locator('a.result');
  // The rows come in steps, so wait for the last one.
  await expect(listRows).toHaveCount(Number.parseInt((await status(page).textContent())!, 10));
  const firstLetter = wordList(page).getByRole('heading', { level: 2 }).first();

  // Far down the list, the title and the first letter are out of view.
  const last = listRows.last();
  await last.scrollIntoViewIfNeeded();
  await expect(h1(page)).not.toBeInViewport();
  await expect(firstLetter).not.toBeInViewport();
  const href = await last.getAttribute('href');
  await last.click();
  await expect(page).toHaveURL(href!);
  // The entry is beside the list, and the list stays far down.
  await expect(h1(page)).toBeFocused();
  await expect(firstLetter).not.toBeInViewport();

  // Only `main` scrolls, so the rail is in view and the click moves no page.
  await dictionaryPlace(page).click();
  await expect(page).toHaveURL('/dictionary');
  await expect(h1(page)).toHaveText('Dictionary');
  await expect(h1(page)).toBeFocused();
  await expect(h1(page)).toBeInViewport({ ratio: 1 });
  await expect(firstLetter).toBeInViewport({ ratio: 1 });
  await expect(field(page)).toHaveValue('');

  // The field is the next stop of the Tab key after the title. This pack has no festival, so the
  // control of the 2 views is not before the field.
  await page.keyboard.press('Tab');
  await expect(field(page)).toBeFocused();
});

test.describe('when the place "Dictionary" is pressed before the file of the screens loads', () => {
  // A service worker would answer the requests for the 2 files, and `hold` would not get them. So
  // these tests block service workers.
  test.use({ serviceWorkers: 'block' });

  /**
   * Opens the loading page, which has the title and no field. It returns 2 functions. The first
   * one lets the file of the screens arrive. The second one lets the index code arrive. The words
   * load until then.
   */
  async function openLoadingPage(page: Page) {
    await page.setViewportSize(PHONE);
    // The idle preload asks for the file, and it does not arrive.
    const screens = await hold(page, chunkPath('src/lib/dictionary/screen.ts'));
    const index = await hold(page, indexCodePath());
    await openHome(page, '/', words());
    await setFilter(page, false);
    await dictionaryPlace(page).click();
    await expect(page).toHaveURL('/dictionary');
    await expect(h1(page)).toHaveText('Dictionary');
    await expect(h1(page)).toBeFocused();
    await expect(field(page)).toHaveCount(0);
    return [screens, index] as const;
  }

  test('the title has the focus again when the screens and the words come', async ({ page }) => {
    const [screens, index] = await openLoadingPage(page);
    screens();
    // The screens show a new title, and the words still load.
    await expect(field(page)).toBeVisible();
    index();
    await expect(status(page)).toHaveText(/^\d+ words, A to Z\.$/);
    await expect(h1(page)).toBeFocused();
    await expect(field(page)).not.toBeFocused();
  });

  test('the title does not take the focus from a control that the learner went to', async ({
    page,
  }) => {
    const [screens, index] = await openLoadingPage(page);
    screens();
    // The learner goes to the check box while the words load.
    await onlyLearned(page).focus();
    index();
    await expect(status(page)).toHaveText(/^\d+ words, A to Z\.$/);
    await expect(onlyLearned(page)).toBeFocused();
  });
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
  await openField(page);

  // A query of punctuation only counts as an empty field, so the word list shows.
  await page.keyboard.type('30');
  await expect(status(page)).toHaveText('Type the number as a word, for example "thirty".');
  await expect(wordList(page)).toHaveCount(0);
  await field(page).fill('-');
  await expect(status(page)).toHaveText(/^\d+ words, A to Z\.$/);
  await expect(wordList(page)).toBeVisible();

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
    await openField(page);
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

test('on an entry page of a phone, the place "Dictionary" opens the landing page, then gives the field', async ({
  page,
}) => {
  await page.setViewportSize(PHONE);
  await openCourse(page);
  await page.goto('/dictionary/te-akka');
  await expect(h1(page)).toHaveText('అక్క');

  // By the keyboard only. The place bar comes after the page, so after each word of the list.
  const toPlace = async () => {
    for (let i = 0; i < 80; i++) {
      await page.keyboard.press('Tab');
      if (await dictionaryPlace(page).evaluate((link) => link === document.activeElement)) break;
    }
    await expect(dictionaryPlace(page)).toBeFocused();
  };
  await toPlace();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL('/dictionary');
  await expect(h1(page)).toHaveText('Dictionary');
  await expect(h1(page)).toBeFocused();
  await expect(field(page)).not.toBeFocused();

  // The second Enter on the place gives the field.
  await toPlace();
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

    await openDictionaryAfterReload(page);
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
    // The empty state of the word list. The next message keeps this text until it is due.
    const none = 'You have no learned words yet. Words that you learn in a lesson come here.';
    await expect(status(page)).toHaveText(none);
    // The message waits for the test: its timer does not run.
    await page.clock.pauseAt(Date.now() + 60_000);
    await field(page).fill('brother');
    await showAll(page).hover();
    await page.mouse.down();
    await expect(status(page)).toHaveText(none);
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
    await openDictionaryAfterReload(page);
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
    await openField(page);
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
        await openDictionaryAfterReload(page);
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

/**
 * The word list of the landing page (spec dictionary.md section 16). The words of `long` are made
 * up: 60 words in 6 letters, so the list is much longer than the screen.
 */
test.describe('word list', () => {
  const long = () => [
    ...words(),
    ...Array.from({ length: 60 }, (_, i) =>
      word(`te-long-${i}`, 'పదం', `${'bdfgpv'[i % 6]}${String(i).padStart(2, '0')}`, ['sample'], {
        verification: 'agent-checked',
      }),
    ),
  ];
  const listRows = (page: Page) => wordList(page).locator('a.result');
  /** The top of an element in the window. */
  const top = (locator: Locator) =>
    locator.evaluate((element) => element.getBoundingClientRect().top);
  /**
   * The top of an element after 10 frames with no change. After a scroll, a letter part gets its
   * real height in a later frame.
   */
  const restingTop = (locator: Locator) =>
    locator.evaluate(
      (element) =>
        new Promise<number>((done) => {
          let last = NaN;
          let same = 0;
          const look = () => {
            const { top } = element.getBoundingClientRect();
            same = top === last ? same + 1 : 0;
            last = top;
            if (same === 10) done(top);
            else requestAnimationFrame(look);
          };
          look();
        }),
    );
  const eventCount = (page: Page) =>
    page.evaluate(async () => (await window.otEventLog!.events()).length);
  const storedFilter = (page: Page) =>
    page.evaluate(async () => {
      const db = await window.otEventLog!.database();
      return (await db.kv.get('dictionaryOnlyLearned'))?.value;
    });

  async function openList(page: Page, items = long(), learnedOnly = false) {
    await openCourse(page, items, '/', learnedOnly);
    await dictionaryPlace(page).press('Enter');
    // Section 16.6, rule 1: on arrival, the title has the focus, and the field does not.
    await expect(h1(page)).toBeFocused();
    await expect(field(page)).toBeVisible();
  }

  for (const [layout, viewport] of [
    ['phone', PHONE],
    ['desktop', DESKTOP],
  ] as const) {
    test(`on a ${layout} with no network, scrolls to the last word and opens it`, async ({
      page,
      context,
    }) => {
      await page.setViewportSize(viewport);
      await openCourse(page, long());
      await waitForServiceWorker(page);
      await page.unroute('**/packs/te-core/**');
      await context.setOffline(true);
      await page.reload();
      await waitForDictionaryPreload(page);
      await openDictionaryAfterReload(page);

      await expect(status(page)).toHaveText(/^\d+ words, A to Z\.$/);
      const count = Number.parseInt((await status(page).textContent())!, 10);
      await expect(listRows(page)).toHaveCount(count);
      await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);
      // Each letter is a heading of level 2, and its name has the word "Letter" and the count.
      const headings = wordList(page).getByRole('heading', { level: 2 });
      await expect(
        wordList(page).getByRole('heading', { level: 2, name: /^Letter [A-Z], \d+ words?$/ }),
      ).toHaveCount(await headings.count());
      await expect(
        wordList(page).getByRole('heading', { level: 2, name: 'Letter D, 10 words', exact: true }),
      ).toHaveCount(1);
      const letters = await wordList(page).locator('h2 .letter').allTextContents();
      expect(letters).toEqual([...letters].sort());

      const events = await eventCount(page);
      const last = listRows(page).last();
      await last.scrollIntoViewIfNeeded();
      await expect(last).toBeInViewport();
      const href = await last.getAttribute('href');
      // The click would scroll a row that is only partly in view, so the pointer goes there first.
      // Then measure that row: a row far above can move when a letter part gets its real height.
      await last.hover();
      const rowTop = await top(last);
      await last.click();
      await expect(page).toHaveURL(href!);
      await expect(h1(page)).toBeFocused();
      await expect(h1(page)).toBeInViewport();
      // No quiz and no new event, so the review schedule does not change (H22).
      expect(await eventCount(page)).toBe(events);
      if (viewport === DESKTOP) {
        // The list did not move, the entry is in view beside it, and the row is current.
        expect(Math.abs((await top(listRows(page).last())) - rowTop)).toBeLessThanOrEqual(1);
        await expect(listRows(page).last()).toHaveAttribute('aria-current', 'true');
        await listRows(page)
          .nth(Math.floor(count / 2))
          .scrollIntoViewIfNeeded();
        await expect(h1(page)).toBeInViewport();
      } else {
        await page.getByRole('button', { name: 'Back to results' }).click();
        await expect(listRows(page).last()).toBeFocused();
        await expect(listRows(page).last()).toBeInViewport();
      }
    });
  }

  test('shows the learned words, then all words with "Show all words"', async ({ page }) => {
    await page.setViewportSize(PHONE);
    await openCourse(page, long(), '/', true);
    await addEvents(page, [answered('te-kallu-plural')]);
    await openDictionaryAfterReload(page);

    await expect(status(page)).toHaveText('1 learned word, A to Z.');
    await expect(listRows(page)).toHaveCount(1);
    await expect(listRows(page)).toContainText('కన్ను');
    await expect(listRows(page)).not.toContainText('Learned');
    await expect(wordList(page)).toContainText('Words that you learn in a lesson come here.');

    await showAll(page).press('Enter');
    await expect(onlyLearned(page)).not.toBeChecked();
    await expect.poll(() => storedFilter(page)).toBe(false);
    await expect(listRows(page).first()).toBeFocused();
    await expect(status(page)).toHaveText(/^\d+ words, A to Z\.$/);
    const learned = listRows(page).filter({ hasText: 'కన్ను' });
    // The tags come after the meaning, also in the name of the link.
    await expect(learned).toHaveAccessibleName(/^కన్ను kannu eye Learned$/);
    await onlyLearned(page).check();
    await expect(listRows(page)).toHaveCount(1);
  });

  test('a search replaces the list, and a change does not move the control', async ({ page }) => {
    await page.setViewportSize(PHONE);
    await openList(page);
    await expect(listRows(page).first()).toBeVisible();
    // A little down, with the field and the check box in view.
    await page.locator('main').evaluate((main) => (main.scrollTop = 60));
    const scrolled = await top(field(page));

    await field(page).fill('amma');
    await expect(wordList(page)).toHaveCount(0);
    await expect(results(page)).toHaveCount(1);
    expect(await top(field(page))).toBe(scrolled);
    await field(page).fill('');
    // The message of the list comes at once, with the list.
    await expect(status(page)).toHaveText(/words, A to Z\.$/, { timeout: 500 });
    await expect(listRows(page).first()).toContainText('అక్క');
    expect(await top(field(page))).toBe(scrolled);

    await onlyLearned(page).focus();
    const box = await top(onlyLearned(page));
    await onlyLearned(page).press('Space');
    await expect(wordList(page)).toHaveCount(0);
    expect(await top(onlyLearned(page))).toBe(box);
    await onlyLearned(page).press('Space');
    await expect(listRows(page).first()).toBeVisible();
    await expect(onlyLearned(page)).toBeFocused();
    expect(await top(onlyLearned(page))).toBe(box);
  });

  test('the status message moves no row', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 640 });
    // The entrance moves the first rows. This test is about the message.
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.addInitScript(() => {
      const tops = new Set<number>();
      Object.assign(window, { otTops: tops });
      const look = () => {
        const row = document.querySelector('.word-list a.result');
        if (row) tops.add(Math.round(row.getBoundingClientRect().top));
        requestAnimationFrame(look);
      };
      requestAnimationFrame(look);
    });
    await openCourse(page, long());
    await page.goto('/dictionary');
    await expect(status(page)).toHaveText(/words, A to Z\.$/);
    // No event says that no more messages will come. So wait longer than the 1 s message delay.
    await page.waitForTimeout(1200);
    expect(
      await page.evaluate(() => [...(window as unknown as { otTops: Set<number> }).otTops]),
    ).toHaveLength(1);
  });

  test('a word learned during a visit does not move the row in view or the focus', async ({
    page,
  }) => {
    await page.setViewportSize(PHONE);
    await openCourse(page, long(), '/', true);
    await addEvents(
      page,
      Array.from({ length: 30 }, (_, i) => answered(`te-long-${i + 10}`)),
    );
    await openDictionaryAfterReload(page);
    await expect(listRows(page)).toHaveCount(30);
    // Without scroll anchoring of the browser, only the list can hold the row.
    await page.addStyleTag({ content: '* { overflow-anchor: none !important; }' });
    const held = listRows(page).nth(20);
    await held.focus();
    const before = await restingTop(held);
    const href = await held.getAttribute('href');

    // A word of the letter B: above the row in view.
    await page.evaluate(async (event) => {
      await window.otEventLog!.appendEvent({
        type: event.type,
        payload: event.payload,
      } as Parameters<NonNullable<typeof window.otEventLog>['appendEvent']>[0]);
    }, answered('te-long-0'));
    await expect(listRows(page)).toHaveCount(31);
    await expect(status(page)).toHaveText('31 learned words, A to Z.');
    const same = wordList(page).locator(`a[href="${href}"]`);
    await expect(same).toBeFocused();
    expect(Math.abs((await restingTop(same)) - before)).toBeLessThanOrEqual(1);

    // With the focus in the field, but the field out of view, the row in view still stays.
    await field(page).evaluate((input) => (input as HTMLElement).focus({ preventScroll: true }));
    await same.evaluate((row) => row.scrollIntoView({ block: 'start' }));
    await expect(field(page)).not.toBeInViewport();
    const seen = await restingTop(same);
    await page.evaluate(async (event) => {
      await window.otEventLog!.appendEvent({
        type: event.type,
        payload: event.payload,
      } as Parameters<NonNullable<typeof window.otEventLog>['appendEvent']>[0]);
    }, answered('te-long-6'));
    await expect(listRows(page)).toHaveCount(32);
    expect(Math.abs((await restingTop(same)) - seen)).toBeLessThanOrEqual(1);
  });

  /** The entry column, and how far it starts below the top of the 2 columns. */
  const column = (page: Page) => page.locator('.entry-page');
  const offset = (page: Page) =>
    column(page).evaluate(
      (element) =>
        element.getBoundingClientRect().top - element.parentElement!.getBoundingClientRect().top,
    );
  const meanings = Array.from({ length: 60 }, (_, i) => `meaning ${i}`);
  /** The list with one entry that is higher than the window. Its word is the last one. */
  const withHigh = () => [...long(), word('te-high', 'పదం', 'zz', meanings)];

  /** The rows come in steps: this waits until the last word of `withHigh` is there. */
  const openHighList = async (page: Page) => {
    await openList(page, withHigh());
    await expect(listRows(page).last()).toHaveAttribute('href', '/dictionary/te-high');
  };

  for (const how of ['a click', 'Enter']) {
    test(`beside the list, ${how} opens a high entry with its start in view`, async ({ page }) => {
      await page.setViewportSize(DESKTOP);
      await openHighList(page);
      /** Opens a row far down the list and checks that the list does not move. */
      const openStill = async (row: Locator) => {
        await row.scrollIntoViewIfNeeded();
        // A click would scroll a row that is only partly in view, so the pointer goes there first.
        await row.hover();
        const before = await restingTop(row);
        if (how === 'Enter') await row.press('Enter');
        else await row.click();
        await expect(row).toHaveAttribute('aria-current', 'true');
        await expect(h1(page)).toBeFocused();
        await expect(h1(page)).toBeInViewport({ ratio: 1 });
        expect(Math.abs((await restingTop(row)) - before)).toBeLessThanOrEqual(1);
      };

      await openStill(listRows(page).last());
      await expect(column(page)).not.toHaveClass(/stays/);
      // The column is not a second box that scrolls, and the page reaches its end.
      expect(
        await column(page).evaluate((element) => element.scrollHeight - element.clientHeight),
      ).toBeLessThanOrEqual(1);
      const end = column(page).locator('section').last();
      await end.scrollIntoViewIfNeeded();
      await expect(end).toBeInViewport();

      // A shorter entry after it does not move the list either.
      await openStill(listRows(page).nth((await listRows(page).count()) - 2));
      await expect(column(page)).toHaveClass(/stays/);
    });
  }

  test('beside the list, a high entry leaves no blank column after a change', async ({ page }) => {
    await page.setViewportSize(DESKTOP);
    await openHighList(page);
    // With no offset, the column starts where it starts with no entry.
    const none = (await offset(page)) + 1;
    const openLast = async () => {
      await expect(listRows(page).last()).toHaveAttribute('href', '/dictionary/te-high');
      await listRows(page).last().click();
      await expect(column(page)).not.toHaveClass(/stays/);
      await expect(h1(page)).toBeInViewport({ ratio: 1 });
      await expect.poll(() => offset(page)).toBeGreaterThan(DESKTOP.height);
    };

    // A scroll up takes the entry up with the page.
    await openLast();
    await page.locator('main').hover();
    const scroll = () => page.locator('main').evaluate((main) => main.scrollTop);
    const from = await scroll();
    await page.mouse.wheel(0, -600);
    await expect.poll(scroll).toBeLessThan(from);
    await expect.poll(async () => (await restingTop(h1(page))) >= 0).toBe(true);
    await expect(h1(page)).toBeInViewport({ ratio: 1 });
    // The entry that comes up does not move the page a second time.
    expect(Math.abs(from - (await scroll()) - 600)).toBeLessThan(100);
    await page.mouse.wheel(0, -100_000);
    await expect.poll(() => offset(page)).toBeLessThanOrEqual(none);

    // A change of the check box, also when it is out of view and the page does not scroll.
    await openLast();
    await onlyLearned(page).evaluate((box) => (box as HTMLElement).focus({ preventScroll: true }));
    await page.keyboard.press('Space');
    await expect(onlyLearned(page)).toBeChecked();
    await expect.poll(() => offset(page)).toBeLessThanOrEqual(none);
    await onlyLearned(page).uncheck();

    // Typing.
    await openLast();
    await field(page).fill('amma');
    await expect(results(page)).toHaveCount(1);
    await expect.poll(() => offset(page)).toBeLessThanOrEqual(none);
    await field(page).fill('');
    await expect(listRows(page).last()).toBeAttached();

    // 1 column has no offset. Back at 2 columns, the start of the entry is in view.
    await openLast();
    await page.setViewportSize({ width: 800, height: DESKTOP.height });
    await expect(column(page)).toHaveCSS('margin-top', '0px');
    await page.setViewportSize(DESKTOP);
    await expect(page.locator('.panes')).toBeVisible();
    await expect.poll(async () => (await restingTop(h1(page))) >= 0).toBe(true);
    await expect(h1(page)).toBeInViewport({ ratio: 1 });

    // A direct link.
    await page.goto('/dictionary/te-high');
    await expect(column(page)).not.toHaveClass(/stays/);
    await expect(h1(page)).toBeInViewport({ ratio: 1 });
    expect(await offset(page)).toBeLessThanOrEqual(none);
  });

  test('beside the list, a scroll down keeps the entry in view and the report button free', async ({
    page,
  }) => {
    await page.setViewportSize(DESKTOP);
    // The high word is in the middle of the list.
    await openList(page, [...long(), word('te-high', 'పదం', 'f99', meanings)]);
    const high = wordList(page).locator('a[href="/dictionary/te-high"]');
    const last = wordList(page).locator('a[href="/dictionary/te-long-59"]');
    await expect(last).toBeAttached();
    const report = page.getByRole('button', { name: 'Report a problem' });
    const scrollToEnd = async () => {
      await report.scrollIntoViewIfNeeded();
      await restingTop(report);
    };

    // A short entry stays in view while the list scrolls to its end.
    const middle = listRows(page).filter({ hasText: 'f26' });
    await middle.click();
    await expect(column(page)).toHaveClass(/stays/);
    await last.scrollIntoViewIfNeeded();
    await restingTop(last);
    await expect(h1(page)).toBeInViewport({ ratio: 1 });

    // A high entry does not go below the 2 columns: the button is below the list and the entry.
    await high.click();
    await expect(column(page)).not.toHaveClass(/stays/);
    await scrollToEnd();
    const bottom = (locator: Locator) =>
      locator.evaluate((element) => element.getBoundingClientRect().bottom);
    const free = await top(report);
    expect(free).toBeGreaterThanOrEqual(await bottom(column(page)));
    expect(free).toBeGreaterThanOrEqual(await bottom(wordList(page)));
    await report.click();
    await expect(page.getByRole('dialog')).toBeVisible();
  });

  test('"Skip the word list" goes to the first control after the last word', async ({ page }) => {
    await openCourse(page, words(), '/', true);
    await addEvents(page, [answered('te-amma')]);
    await openDictionaryAfterReload(page);
    const skip = page.getByRole('link', { name: 'Skip the word list' });
    await expect(listRows(page)).toHaveCount(1);
    await onlyLearned(page).focus();
    await page.keyboard.press('Tab');
    await expect(skip).toBeFocused();
    await expect(skip).toBeInViewport();
    // On focus, the link is on top of the start of the list: the list does not move.
    const heading = wordList(page).getByRole('heading', { level: 2 }).first();
    const focused = await top(heading);
    await skip.blur();
    expect(await top(heading)).toBe(focused);
    await skip.focus();
    expect(await top(skip)).toBe(await top(wordList(page)));
    await page.keyboard.press('Enter');
    await expect(showAll(page)).toBeFocused();

    await onlyLearned(page).uncheck();
    await skip.press('Enter');
    await expect(page.getByRole('button', { name: 'Report a problem' })).toBeFocused();
  });

  test.describe('when the file of the list does not load', () => {
    // With a service worker, the route below does not get the request.
    test.use({ serviceWorkers: 'block' });

    test('search still works, and "Try again" loads the list', async ({ page }) => {
      let fail = true;
      await page.route('**/assets/WordList-*.js', (route) =>
        fail ? route.abort() : route.continue(),
      );
      await openCourse(page);
      await page.goto('/dictionary');
      // The alert is the text only. The button is not part of it.
      await expect(page.getByRole('alert')).toHaveText(
        'The word list did not load. You can still search.',
      );
      await expect(page.getByRole('alert').getByRole('button')).toHaveCount(0);
      await expect(status(page)).toHaveText('');
      await field(page).fill('amma');
      await expect(results(page)).toHaveCount(1);
      await field(page).fill('');

      fail = false;
      await page.getByRole('button', { name: 'Try again' }).press('Enter');
      await expect(listRows(page).first()).toBeVisible();
      await expect(h1(page)).toBeFocused();
      await expect(status(page)).toHaveText(/words, A to Z\.$/);
    });
  });

  test('shows the tags at the end of line 1, or below a word that leaves no room', async ({
    page,
  }) => {
    const draft = { verification: 'agent-checked' };
    await openCourse(
      page,
      [
        ...words(),
        word('te-short', 'ఆట', 'aata', ['game'], draft),
        word('te-wide', 'ఎనిమిదొందలు', 'enimidondalu', ['800'], draft),
      ],
      '/',
    );
    // A learned word in the list of all words has 2 tags.
    await addEvents(page, [answered('te-wide')]);
    await openDictionaryAfterReload(page);
    const boxes = async (roman: string) => {
      const row = listRows(page).filter({ hasText: roman });
      await row.scrollIntoViewIfNeeded();
      const box = async (selector: string) => (await row.locator(selector).boundingBox())!;
      return { word: await box('.mid'), tags: await box('.tags'), line: await box('.line') };
    };

    await page.setViewportSize(PHONE);
    const short = await boxes('aata');
    expect(short.tags.x).toBeGreaterThanOrEqual(short.word.x + short.word.width);
    const middle = short.tags.y + short.tags.height / 2;
    expect(middle).toBeGreaterThan(short.word.y);
    expect(middle).toBeLessThan(short.word.y + short.word.height);
    expect(short.line.y).toBeGreaterThanOrEqual(short.word.y + short.word.height - 1);
    // A screen reader still says the tags after the meaning.
    await expect(listRows(page).filter({ hasText: 'aata' })).toHaveAccessibleName(
      /game.*Unverified/,
    );

    for (const [width, size] of [
      [320, '100%'],
      [360, '200%'],
    ] as const) {
      await page.setViewportSize({ width, height: 640 });
      await page.addStyleTag({ content: `html { font-size: ${size} !important; }` });
      const wide = await boxes('enimidondalu');
      expect(wide.tags.y).toBeGreaterThanOrEqual(wide.word.y + wide.word.height - 1);
      expect(wide.line.y).toBeGreaterThanOrEqual(wide.tags.y + wide.tags.height - 1);
      expect((await teluguWords(page, '.word-list')).split).toEqual([]);
    }
  });

  test('has no sideways scroll and no split word with large or spaced text', async ({ page }) => {
    // The widest word of the course.
    await openList(page, [...words(), word('te-wide', 'ఎనిమిదొందలు', 'enimidondalu', ['800'])]);
    const wide = listRows(page).filter({ hasText: 'enimidondalu' });
    const check = async () => {
      await wide.scrollIntoViewIfNeeded();
      expect(
        await page.evaluate(() =>
          [document.documentElement, document.querySelector('main')!].map(
            (box) => box.scrollWidth - box.clientWidth,
          ),
        ),
      ).toEqual([0, 0]);
      expect((await teluguWords(page, '.word-list')).split).toEqual([]);
    };
    await page.setViewportSize({ width: 320, height: 640 });
    await check();
    const spacing = await page.addStyleTag({
      content:
        '* { line-height: 1.5 !important; letter-spacing: 0.12em !important; word-spacing: 0.16em !important; }',
    });
    await check();
    // Each rule is its own case: the text spacing goes before the large text.
    await spacing.evaluate((style) => (style as Element).remove());
    await page.setViewportSize(PHONE);
    await page.addStyleTag({ content: 'html { font-size: 200% !important; }' });
    await check();
  });

  for (const colorScheme of ['light', 'dark'] as const) {
    test(`has no axe violations in the ${colorScheme} theme`, async ({ page }) => {
      await page.emulateMedia({ colorScheme });
      for (const viewport of [PHONE, DESKTOP]) {
        await page.setViewportSize(viewport);
        await openList(page, words());
        await expect(listRows(page).first()).toBeVisible();
        expect(await axe(page)).toEqual([]);
      }
    });
  }
});

/** Holds back a file until the returned function runs. */
async function hold(page: Page, path: string): Promise<() => void> {
  let release = () => {};
  const held = new Promise<void>((resolve) => (release = resolve));
  await page.route(`**${path}`, async (route) => {
    await held;
    await route.continue();
  });
  return () => release();
}

test.describe('word list: loading, entrance and empty state', () => {
  const listRows = (page: Page) => page.locator('.word-list a.result');
  const blocks = (page: Page) => page.locator('.list-blocks .skeleton');
  const box = async (locator: Locator) => {
    const { x, y, width, height } = (await locator.boundingBox())!;
    return [x, y, width, height].map(Math.round);
  };
  /** A pack with a festival, as the real pack has: the 2 views keep their place. */
  const openFestivalCourse = async (page: Page, learnedOnly = false) => {
    await openHome(page, '/', festivalRows(), festivalFiles());
    await page.waitForLoadState('networkidle');
    await waitForDictionaryPreload(page);
    await setFilter(page, learnedOnly);
  };
  /** Records each start of a motion on a part of the word list. */
  const watchEntrance = (page: Page) =>
    page.addInitScript(() => {
      const starts: string[] = [];
      Object.assign(window, { otStarts: starts });
      addEventListener(
        'animationstart',
        (event) => {
          const part = event.target as HTMLElement;
          if (part.closest('.word-list')) starts.push(part.localName);
        },
        true,
      );
    });
  const starts = (page: Page) =>
    page.evaluate(() => (window as unknown as { otStarts: string[] }).otStarts.length);

  test.describe('while the code and the words load', () => {
    // With a service worker, the routes below do not get the requests.
    test.use({ serviceWorkers: 'block' });

    for (const [layout, viewport, reducedMotion] of [
      ['phone', PHONE, 'no-preference'],
      ['desktop', DESKTOP, 'no-preference'],
      ['phone', PHONE, 'reduce'],
      ['desktop', DESKTOP, 'reduce'],
    ] as const) {
      const name = `on a ${layout} with motion "${reducedMotion}", has one loading look`;
      test(name, async ({ page }) => {
        await page.setViewportSize(viewport);
        await page.emulateMedia({ reducedMotion });
        await openFestivalCourse(page);
        const screens = await hold(page, chunkPath('src/lib/dictionary/screen.ts'));
        const index = await hold(page, indexCodePath());
        await page.addInitScript(() => {
          const seen = { shift: 0, blank: false, early: false };
          Object.assign(window, { otSeen: seen });
          new PerformanceObserver((list) => {
            for (const entry of list.getEntries()) {
              seen.shift += (entry as PerformanceEntry & { value: number }).value;
            }
          }).observe({ type: 'layout-shift', buffered: true });
          let loading = false;
          const look = () => {
            const blocks = document.querySelector('.list-blocks');
            const list = document.querySelector('.word-list');
            loading ||= !!blocks;
            seen.blank ||= loading && !blocks && !list;
            seen.early ||= !list && !!document.querySelector('main .results, .list-end');
            if (!list) requestAnimationFrame(look);
          };
          requestAnimationFrame(look);
        });
        await page.goto('/dictionary', { waitUntil: 'commit' });
        const title = page.getByRole('heading', { level: 1, name: 'Dictionary' });
        const text = status(page);
        await expect(text).toHaveText('Loading the dictionary…');
        await expect(blocks(page)).toHaveCount(3);
        await expect(field(page)).toHaveCount(0);
        await atRest(page);
        const before = [await box(title), await box(text), await box(blocks(page).first())];
        // From here, the page and the mark of the place stay at rest: no second page motion.
        await page.evaluate(() => {
          const moved: string[] = [];
          Object.assign(window, { otMoved: moved });
          const look = () => {
            for (const part of document.querySelectorAll(
              'main > .contents > :first-child, .place[aria-current="page"]',
            )) {
              const { opacity, transform } = getComputedStyle(part);
              const still = transform === 'none' || transform === 'matrix(1, 0, 0, 1, 0, 0)';
              if (opacity !== '1' || !still) moved.push(`${opacity} ${transform}`);
            }
          };
          const frame = () => {
            look();
            if (!document.querySelector('.word-list')) requestAnimationFrame(frame);
          };
          addEventListener('animationstart', look, true);
          frame();
        });
        const moved = () =>
          page.evaluate(() => (window as unknown as { otMoved: string[] }).otMoved);

        screens();
        await expect(field(page)).toBeVisible();
        await expect(blocks(page)).toHaveCount(3);
        await expect(text).toHaveText('Loading the dictionary…');
        expect([await box(title), await box(text), await box(blocks(page).first())]).toEqual(
          before,
        );
        expect(await moved()).toEqual([]);
        // The fade of the blocks goes on from the loading page. It does not start again.
        if (reducedMotion === 'no-preference') {
          const delay = await blocks(page)
            .first()
            .evaluate((block) => parseFloat(getComputedStyle(block).animationDelay));
          expect(delay).toBeLessThan(0);
        } else {
          // With no mark, the fade of the screens does not start again.
          // Read 2 frames later, with no retry: a retry would wait for the end of a new fade. An
          // opacity is no measure: in Firefox the old fade can still have some of its time left.
          const restarted = await page.evaluate(async () => {
            const since = Number(document.timeline.currentTime);
            delete document.documentElement.dataset.waited;
            for (let frame = 0; frame < 2; frame++) await new Promise(requestAnimationFrame);
            return document
              .querySelector('main > .contents > :first-child')!
              .getAnimations()
              .filter((fade) => fade.startTime === null || Number(fade.startTime) >= since).length;
          });
          expect(restarted).toBe(0);
        }
        const controls = [await box(field(page)), await box(onlyLearned(page))];
        const first = await box(blocks(page).first());

        index();
        await expect(listRows(page).first()).toBeVisible();
        await atRest(page);
        expect([await box(field(page)), await box(onlyLearned(page))]).toEqual(controls);
        expect(await box(title)).toEqual(before[0]);
        // The first row has the place and the height of the first block.
        const row = await box(listRows(page).first());
        expect(Math.abs(row[1]! - first[1]!)).toBeLessThanOrEqual(2);
        expect(Math.abs(row[3]! - first[3]!)).toBeLessThanOrEqual(2);
        const seen = await page.evaluate(
          () => (window as unknown as { otSeen: Record<string, unknown> }).otSeen,
        );
        expect(seen.blank).toBe(false);
        expect(seen.early).toBe(false);
        expect(seen.shift).toBeLessThanOrEqual(0.05);
      });
    }

    for (const path of ['/dictionary/culture', '/dictionary/te-akka']) {
      test(`the loading page of ${path} does not ask for a word`, async ({ page }) => {
        await page.setViewportSize(DESKTOP);
        await openFestivalCourse(page);
        const screens = await hold(page, chunkPath('src/lib/dictionary/screen.ts'));
        await page.goto(path, { waitUntil: 'commit' });
        await expect(status(page)).toHaveText('Loading the dictionary…');
        await expect(page.getByText('Choose a word')).toHaveCount(0);
        const culture = path.endsWith('culture');
        await expect(page.locator('.list-head')).toHaveCount(culture ? 0 : 1);
        await expect(page.locator('main .panes')).toHaveCount(culture ? 0 : 1);
        screens();
      });
    }
  });

  test('plays the entrance one time, and a row takes the focus and a tap while it moves', async ({
    page,
  }) => {
    await page.setViewportSize(PHONE);
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await watchEntrance(page);
    await openFestivalCourse(page);
    // The list is stopped in the middle of its motion.
    await page.evaluate(() => {
      new MutationObserver((_, observer) => {
        if (!document.querySelector('.word-list .enter')) return;
        observer.disconnect();
        requestAnimationFrame(() => {
          for (const motion of document.getAnimations()) {
            motion.pause();
            motion.currentTime = 100;
          }
        });
      }).observe(document.body, { childList: true, subtree: true, attributes: true });
    });
    await dictionaryPlace(page).press('Enter');
    // The first 8 parts, without those below the window or `main`: nobody sees them.
    const entering = page.locator('.word-list .enter');
    await expect(entering.first()).toBeVisible();
    const tops = await entering.evaluateAll((parts) =>
      parts.map((part) => part.getBoundingClientRect().top),
    );
    expect(tops.length).toBeGreaterThan(3);
    expect(tops.length).toBeLessThanOrEqual(8);
    const { y, height } = (await page.getByRole('main').boundingBox())!;
    expect(Math.max(...tops)).toBeLessThan(Math.min(PHONE.height, y + height));
    const moving = await page
      .locator('.word-list .enter')
      .evaluateAll((parts) =>
        parts.flatMap((part) =>
          part
            .getAnimations()
            .flatMap((motion) =>
              (motion.effect as KeyframeEffect)
                .getKeyframes()
                .flatMap((frame) => Object.keys(frame)),
            ),
        ),
      );
    const notMoved = ['offset', 'computedOffset', 'easing', 'composite', 'opacity', 'transform'];
    expect(moving.filter((name) => !notMoved.includes(name))).toEqual([]);

    const row = listRows(page).first();
    await row.focus();
    await expect(row).toBeFocused();
    await row.click({ force: true });
    await expect(h1(page)).toBeFocused();
    await page.getByRole('button', { name: 'Back to results' }).click();
    await expect(row).toBeFocused();
    // The parts that started before the press. The press ended the motion.
    const played = await starts(page);
    expect(played).toBeGreaterThan(0);
    await onlyLearned(page).check();
    await onlyLearned(page).uncheck();
    await field(page).fill('a');
    await expect(listRows(page)).toHaveCount(0);
    await field(page).fill('');
    await expect(row).toBeVisible();
    // To another place and "Back": the list shows with no motion. A new arrival has it again.
    const places = page.getByRole('navigation', { name: 'Main' });
    await places.getByRole('link', { name: 'You' }).click();
    await expect(h1(page)).toHaveText('You');
    await page.goBack();
    await expect(row).toBeVisible();
    await expect(page.locator('.word-list .enter')).toHaveCount(0);
    expect(await starts(page)).toBe(played);
    await places.getByRole('link', { name: 'You' }).click();
    await expect(h1(page)).toHaveText('You');
    await dictionaryPlace(page).click();
    await expect.poll(() => starts(page)).toBe(played + tops.length);
  });

  test('shows no loading block when the words are in memory', async ({ page }) => {
    await openFestivalCourse(page);
    await dictionaryPlace(page).press('Enter');
    await expect(listRows(page).first()).toBeVisible();
    await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'You' }).click();
    await expect(h1(page)).toHaveText('You');
    await page.evaluate(() => {
      const seen = { blocks: false };
      Object.assign(window, { otSeen: seen });
      new MutationObserver(() => {
        seen.blocks ||= !!document.querySelector('.list-blocks');
      }).observe(document.body, { childList: true, subtree: true });
    });
    await dictionaryPlace(page).click();
    await expect(listRows(page).first()).toBeVisible();
    expect(await page.evaluate(() => (window as unknown as { otSeen: object }).otSeen)).toEqual({
      blocks: false,
    });
  });

  test('with reduced motion, the list shows at once', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await watchEntrance(page);
    await openFestivalCourse(page);
    await dictionaryPlace(page).press('Enter');
    await expect(listRows(page).first()).toBeVisible();
    await expect(listRows(page).first().locator('..')).toHaveCSS('opacity', '1');
    await expect(listRows(page).first().locator('..')).toHaveCSS('animation-name', 'none');
    expect(await starts(page)).toBe(0);
  });

  test('with no network and no learned word, says so and offers all words', async ({
    page,
    context,
  }) => {
    await page.setViewportSize(PHONE);
    await openCourse(page, words(), '/', true);
    await waitForServiceWorker(page);
    await page.unroute('**/packs/te-core/**');
    await context.setOffline(true);
    await page.reload();
    await waitForDictionaryPreload(page);
    await openDictionaryAfterReload(page);

    const none = 'You have no learned words yet. Words that you learn in a lesson come here.';
    await expect(status(page)).toHaveText(none);
    await expect(page.locator('.word-list, .letter-part, .results')).toHaveCount(0);
    // No zero.
    expect(await page.locator('main .contents').innerText()).not.toMatch(/\b0\b/);
    for (const colorScheme of ['light', 'dark'] as const) {
      await page.emulateMedia({ colorScheme });
      expect(await axe(page)).toEqual([]);
    }
    await onlyLearned(page).focus();
    await page.keyboard.press('Tab');
    await expect(showAll(page)).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(onlyLearned(page)).not.toBeChecked();
    await expect(listRows(page).first()).toBeFocused();
    await expect(status(page)).toHaveText(/^\d+ words, A to Z\.$/);
  });
});
