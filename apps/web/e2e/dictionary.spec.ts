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
import { expectWayBack } from './lib/way-back';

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

  // The way back is the first item of the entry: a quiet button with the back icon.
  const back = page.getByRole('button', { name: 'Back to results' });
  await expectWayBack(page, back);
  await back.click();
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

  /**
   * Lets the file of the screens arrive. It returns the ID of the element that has the focus when
   * the screens replace the loading page: at the first change of the page that has the search
   * field. The observer runs before the browser does other work, so this is the focus from that
   * moment on.
   */
  async function showScreens(page: Page, screens: () => void) {
    await page.evaluate(() => {
      const seen = { focus: undefined as string | undefined };
      Object.assign(window, { otSwap: seen });
      const observer = new MutationObserver(() => {
        if (!document.getElementById('dictionary-search')) return;
        observer.disconnect();
        seen.focus = document.activeElement?.id || document.activeElement?.localName;
      });
      observer.observe(document.body, { childList: true, subtree: true });
    });
    screens();
    await expect(field(page)).toBeVisible();
    return page.evaluate(() => (window as unknown as { otSwap: { focus?: string } }).otSwap.focus);
  }

  test('the title keeps the focus when the screens come, while the words still load', async ({
    page,
  }) => {
    const [screens] = await openLoadingPage(page);
    // The new title has the focus in the change of the page: the focus is never on `body`.
    expect(await showScreens(page, screens)).toBe('dictionary-title');
    // The index code does not arrive, so the words still load.
    await expect(page.locator('main .contents .skeleton').first()).toBeVisible();
    await expect(h1(page)).toHaveText('Dictionary');
    await expect(h1(page)).toBeFocused();
    await expect(field(page)).not.toBeFocused();
  });

  test('the new title does not take the focus when the learner left the title of the loading page', async ({
    page,
  }) => {
    const [screens] = await openLoadingPage(page);
    // The learner goes to another control before the screens come. The screens bring a new place
    // navigation, so this test does not say where the focus is then: only that the title did not
    // take it.
    await page
      .getByRole('navigation', { name: 'Main' })
      .getByRole('link', { name: 'Learn' })
      .focus();
    expect(await showScreens(page, screens)).not.toBe('dictionary-title');
    await expect(page.locator('main .contents .skeleton').first()).toBeVisible();
    await expect(h1(page)).not.toBeFocused();
  });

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
  /** The text size of the page, as a percentage of the size of the browser. */
  const setTextSize = (page: Page, size: string) =>
    page.addStyleTag({ content: `html { font-size: ${size} !important; }` });
  /** The text spacing of WCAG 1.4.12. */
  const TEXT_SPACING =
    '* { line-height: 1.5 !important; letter-spacing: 0.12em !important; word-spacing: 0.16em !important; }';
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
      // Each letter is a heading of level 2, and its name has the word "Letter" and the count. In a
      // list of 20 words or more, the name goes on with the action of its button.
      const headings = wordList(page).getByRole('heading', { level: 2 });
      await expect(
        wordList(page).getByRole('heading', {
          level: 2,
          name: /^Letter [A-Z], \d+ words?\. Go to a letter$/,
        }),
      ).toHaveCount(await headings.count());
      await expect(
        wordList(page).getByRole('heading', {
          level: 2,
          name: 'Letter D, 10 words. Go to a letter',
          exact: true,
        }),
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

  // Spec section 16.5: the place is one row and its distance from the top of the part in view.
  test.describe('the return to the same place', () => {
    /** The place that the history entry in view keeps. */
    const savedPlace = (page: Page) =>
      page.evaluate(
        () =>
          (history.state as { otListPlace?: { id: string; top: number } } | null)?.otListPlace ??
          null,
      );
    /** True if the history entry has the position that the page has now: the scroll rested. */
    const positionSaved = (page: Page) =>
      page.evaluate(
        () =>
          (history.state as { otScroll?: number } | null)?.otScroll ===
          Math.round(window.scrollY + document.querySelector('main')!.scrollTop),
      );
    /** The saved place, if its row is at the distance of the place now, and the scroll rested. */
    const placeInView = async (page: Page) => {
      const place = await savedPlace(page);
      if (!place || !(await positionSaved(page))) return null;
      const distance = await rowOf(page, place.id).evaluate(
        (row) =>
          row.getBoundingClientRect().top -
          Math.max(0, document.querySelector('main')!.getBoundingClientRect().top),
      );
      return Math.abs(distance - place.top) <= 1 ? place : null;
    };
    const rowOf = (page: Page, id: string) => wordList(page).locator(`[data-focus="row-${id}"]`);
    const height = (locator: Locator) =>
      locator.evaluate((element) => element.getBoundingClientRect().height);
    /** True if no control has the focus: the page moved no focus. */
    const noFocus = (page: Page) => page.evaluate(() => document.activeElement === document.body);
    const scrolled = (page: Page) =>
      page.evaluate(() => window.scrollY + document.querySelector('main')!.scrollTop);
    /** The row is where it was, plus or minus one row (the acceptance limit of the spec). */
    async function expectAt(row: Locator, before: number) {
      await expect(row).toBeInViewport();
      const limit = await height(row);
      await expect.poll(async () => Math.abs((await top(row)) - before)).toBeLessThanOrEqual(limit);
      expect(Math.abs((await restingTop(row)) - before)).toBeLessThanOrEqual(limit);
    }
    /**
     * The learner scrolls the list until a row far down is in view. The test then waits for the
     * place of that part of the list, and gives its row and the top of that row in the window.
     */
    async function scrollFar(page: Page, back = 12) {
      const count = Number.parseInt((await status(page).textContent())!, 10);
      await expect(listRows(page)).toHaveCount(count);
      // A key of the learner ends a return to a position that still goes on: a scroll during
      // that return is not a scroll of the learner, and the app saves no position for it.
      await page.keyboard.press('Shift');
      await listRows(page)
        .nth(count - back)
        .evaluate((element) => element.scrollIntoView({ block: 'center' }));
      // The place of this part of the list: its row is at its distance now. An earlier place is
      // not. A letter part that comes into view gets its real height in a later frame. The page
      // can then move some px, and the app saves a new position and a new place. So the test
      // waits until the row rests and the place is still the same.
      let found: { row: Locator; before: number; place: { id: string; top: number } } | undefined;
      await expect(async () => {
        const place = await placeInView(page);
        expect(place).not.toBeNull();
        const row = rowOf(page, place!.id);
        const before = await restingTop(row);
        expect(await placeInView(page)).toEqual(place);
        found = { row, before, place: place! };
      }).toPass();
      return found!;
    }
    const leaveToYou = async (page: Page) => {
      await page
        .getByRole('navigation', { name: 'Main' })
        .getByRole('link', { name: 'You' })
        .press('Enter');
      await expect(h1(page)).toHaveText('You');
    };

    for (const [layout, viewport] of [
      ['phone', PHONE],
      ['desktop', DESKTOP],
    ] as const) {
      test(`on a ${layout} with no network, "Back" and "Forward" show the opened word at its place, with the focus`, async ({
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

        // A word far down the list, not one of the first 50 words.
        const word = listRows(page).nth(count - 9);
        await word.scrollIntoViewIfNeeded();
        await word.hover();
        const before = await restingTop(word);
        const href = await word.getAttribute('href');
        const id = href!.split('/').at(-1)!;
        // The keyboard opens the word.
        await word.press('Enter');
        await expect(page).toHaveURL(href!);
        await expect(h1(page)).toBeFocused();
        // The history entry of the list has the row of the word as its place.
        const entry = page.locator('.entry-page');

        if (viewport === DESKTOP) {
          // 2 columns: the list did not move, and the row is the current one.
          expect(Math.abs((await restingTop(word)) - before)).toBeLessThanOrEqual(1);
          await expect(word).toHaveAttribute('aria-current', 'true');
          await page.goBack();
        } else {
          await expect(word).toBeHidden();
          // The button of the page, with the keyboard.
          await page.getByRole('button', { name: 'Back to results' }).press('Enter');
        }
        await expect(page).toHaveURL('/dictionary');
        await expect(word).toBeFocused();
        await expectAt(word, before);
        expect((await savedPlace(page))?.id).toBe(id);

        // "Forward" and "Back" of the browser. An entry page gives the focus to its title.
        await page.goForward();
        await expect(page).toHaveURL(href!);
        await expect(entry.getByRole('heading', { level: 1 })).toBeFocused();
        if (viewport === DESKTOP) await expectAt(word, before);
        await page.goBack();
        await expect(page).toHaveURL('/dictionary');
        await expect(word).toBeFocused();
        await expectAt(word, before);

        // The row has the language tags of each row.
        await expect(word.locator('[lang="te"]')).not.toHaveCount(0);
        await expect(word.locator('[lang="te-Latn"]')).toHaveCount(1);
      });

      test(`on a ${layout}, a reload and a return from the place "You" show the same part of the list`, async ({
        page,
      }) => {
        await page.setViewportSize(viewport);
        await openList(page);
        await expect(status(page)).toHaveText(/^\d+ words, A to Z\.$/);
        const { row, before, place } = await scrollFar(page);
        const at = await scrolled(page);
        expect(at).toBeGreaterThan(viewport.height);

        // A reload shows the same part and moves no focus.
        await page.reload();
        await expect(row).toBeInViewport();
        await expectAt(row, before);
        expect(await noFocus(page)).toBe(true);
        expect(await savedPlace(page)).toEqual(place);

        // After the place "You" and "Back", a row in view has the focus.
        await leaveToYou(page);
        await page.goBack();
        await expect(h1(page)).toHaveText('Dictionary');
        await expect(row).toBeFocused();
        await expectAt(row, before);
      });
    }

    // Spec section 11.3, rule 10: in the word list, the row of the place gets the focus.
    test('after a scroll away from an opened word, "Back" gives the focus to the row of the new place, not to the opened word', async ({
      page,
    }) => {
      await page.setViewportSize(PHONE);
      await openList(page);
      await expect(status(page)).toHaveText(/^\d+ words, A to Z\.$/);
      const opened = listRows(page).nth(3);
      const href = await opened.getAttribute('href');
      await opened.click();
      await expect(page).toHaveURL(href!);
      await page.getByRole('button', { name: 'Back to results' }).click();
      await expect(opened).toBeFocused();
      expect((await savedPlace(page))?.id).toBe(href!.split('/').at(-1));

      // The learner scrolls away: the place is now a row far down.
      const { row, before, place } = await scrollFar(page);
      expect(place.id).not.toBe(href!.split('/').at(-1));
      await leaveToYou(page);
      await page.goBack();
      await expect(h1(page)).toHaveText('Dictionary');
      await expect(row).toBeFocused();
      await expectAt(row, before);
    });

    // Spec section 16.5, rule 3: with no place, the title gets the focus. The history entry still
    // has the row that opened a word, and that row does not get it.
    test('after a scroll back to the start of the list, "Back" gives the focus to the title, not to the opened word', async ({
      page,
    }) => {
      await page.setViewportSize(PHONE);
      await openList(page);
      await expect(status(page)).toHaveText(/^\d+ words, A to Z\.$/);
      const opened = listRows(page).nth(3);
      const href = await opened.getAttribute('href');
      await opened.click();
      await expect(page).toHaveURL(href!);
      await page.getByRole('button', { name: 'Back to results' }).click();
      await expect(opened).toBeFocused();
      expect((await savedPlace(page))?.id).toBe(href!.split('/').at(-1));

      // The learner scrolls down and then back to the start: the list has no place now.
      await scrollFar(page);
      await listRows(page)
        .first()
        .evaluate((element) => element.scrollIntoView({ block: 'center' }));
      await expect.poll(() => savedPlace(page)).toBeNull();
      await expect.poll(() => positionSaved(page)).toBe(true);
      // The first row is fully in view, so the list is at its start. The page is some px down.
      const at = await scrolled(page);
      await leaveToYou(page);
      await page.goBack();
      await expect(h1(page)).toHaveText('Dictionary');
      await expect(listRows(page).first()).toBeVisible();
      await expect(h1(page)).toBeFocused();
      // The focus and the start of the list stay in view when the other rows come. The page is at
      // its saved position, or some px above it: a title that shows partly comes fully into view.
      const count = Number.parseInt((await status(page).textContent())!, 10);
      await expect(listRows(page)).toHaveCount(count);
      await expect(h1(page)).toBeFocused();
      await expect(h1(page)).toBeInViewport({ ratio: 1 });
      await expect(listRows(page).first()).toBeInViewport({ ratio: 1 });
      expect(await scrolled(page)).toBeLessThanOrEqual(at);
    });

    // Spec section 16.5, rule 2.1: the app writes the place in the task that saves the position
    // of the page. So the place is not older than the position when the learner leaves before a
    // scroll rests, or at the moment when it rests.
    for (const way of [
      'a press on the place "You" with no wait after a second scroll',
      'a reload at the moment when the position of a second scroll is saved',
    ] as const) {
      test(`after ${way}, the list returns to the part of that scroll`, async ({ page }) => {
        await page.setViewportSize(PHONE);
        await openList(page);
        await expect(status(page)).toHaveText(/^\d+ words, A to Z\.$/);
        // The first scroll rests: the history entry has the place of a part far down.
        const far = await scrollFar(page);
        const count = await listRows(page).count();
        const row = listRows(page).nth(Math.floor(count / 2));
        const focus = await row.getAttribute('data-focus');
        const you = page
          .getByRole('navigation', { name: 'Main' })
          .getByRole('link', { name: 'You' });
        const reload = way.startsWith('a reload');
        const loaded = reload ? page.waitForEvent('load') : null;
        // The learner scrolls to a row in the middle of the list, and leaves.
        // - The press comes in the task of the scroll: no scroll event came, and no timer ran.
        // - A browser drops what a page writes to its history entry while a reload unloads it. So
        //   the reload comes in the first task that sees the saved position of the second scroll.
        //   A place that the app writes later than that position is lost. The page keeps the top
        //   of the row for the test, because the reload ends this task.
        const atPress = await you.evaluate(
          (link, [id, again]) => {
            const main = document.querySelector('main')!;
            const middle = document.querySelector(`.word-list [data-focus="${id}"]`)!;
            middle.scrollIntoView({ block: 'center' });
            const top = () => middle.getBoundingClientRect().top;
            if (!again) {
              const before = top();
              (link as HTMLElement).click();
              return before;
            }
            const timer = setInterval(() => {
              const saved = (history.state as { otScroll?: number } | null)?.otScroll;
              if (saved !== Math.round(window.scrollY + main.scrollTop)) return;
              clearInterval(timer);
              sessionStorage.setItem('otRowTop', String(top()));
              location.reload();
            }, 1);
            return null;
          },
          [focus, reload] as const,
        );
        if (reload) {
          await loaded;
        } else {
          await expect(h1(page)).toHaveText('You');
          await page.goBack();
        }
        await expect(h1(page)).toHaveText('Dictionary');
        const before =
          atPress ?? Number(await page.evaluate(() => sessionStorage.getItem('otRowTop')));
        await expectAt(row, before);
        await expect(far.row).not.toBeInViewport();
        // The place is of the second scroll, not of the first one.
        const place = (await savedPlace(page))!;
        expect(place.id).not.toBe(far.place.id);
        if (reload) expect(await noFocus(page)).toBe(true);
        else await expect(rowOf(page, place.id)).toBeFocused();
      });
    }

    test('a reload with no scroll before it shows the top of the page and moves no focus', async ({
      page,
    }) => {
      await page.setViewportSize(PHONE);
      await openList(page);
      await expect(listRows(page).first()).toBeVisible();
      // The learner takes the focus from the title, so that a reload has no control to go back to.
      await page.evaluate(() => (document.activeElement as HTMLElement).blur());
      await page.reload();
      await expect(listRows(page).first()).toBeVisible();
      await expect(h1(page)).toBeInViewport({ ratio: 1 });
      expect(await scrolled(page)).toBe(0);
      expect(await noFocus(page)).toBe(true);
      expect(await savedPlace(page)).toBeNull();

      // A scroll back to the start of the list removes the place.
      await scrollFar(page);
      await listRows(page)
        .first()
        .evaluate((element) => element.scrollIntoView({ block: 'center' }));
      await expect.poll(() => savedPlace(page)).toBeNull();
    });

    test('a list that comes into the page renders the rows of the place in its first task, and the row does not move when the other rows come', async ({
      page,
    }) => {
      await page.setViewportSize(PHONE);
      await openList(page);
      await expect(status(page)).toHaveText(/^\d+ words, A to Z\.$/);
      const total = Number.parseInt((await status(page).textContent())!, 10);
      await expect(listRows(page)).toHaveCount(total);
      const { row, before } = await scrollFar(page);
      // The rows of one task: from the first word of the letter to 20 rows after the row.
      const expected = await row.evaluate((link) => {
        const item = link.closest('li')!;
        const inPart = [...item.parentElement!.children].indexOf(item) + 1;
        const all = [...document.querySelectorAll('.word-list a.result')];
        const after = all.length - all.indexOf(link) - 1;
        return { rows: inPart + Math.min(20, after) };
      });
      await leaveToYou(page);
      // The number of rows in the list, and in its first letter, after each change of the page.
      await page.evaluate(() => {
        const seen: [rows: number, first: number][] = [];
        (window as unknown as { otSeen: typeof seen }).otSeen = seen;
        new MutationObserver(() => {
          const rows = document.querySelectorAll('.word-list a.result').length;
          const first = document.querySelectorAll('.word-list .letter-part:first-of-type a.result');
          if (rows && seen.at(-1)?.[0] !== rows) seen.push([rows, first.length]);
        }).observe(document.body, { childList: true, subtree: true });
      });
      await page.goBack();
      await expect(row).toBeFocused();
      await expect(listRows(page)).toHaveCount(total);
      const seen = await page.evaluate(
        () => (window as unknown as { otSeen: [number, number][] }).otSeen,
      );
      // The first task has only the rows of the place: no row of the first letter.
      expect(seen[0]).toEqual([expected.rows, 0]);
      expect(seen.at(-1)![0]).toBe(total);
      await expectAt(row, before);
      await expect(row).toBeFocused();
    });

    test('in 2 columns, a scroll of the list beside an entry stays after a reload, and a direct link starts the list at its first letter', async ({
      page,
    }) => {
      await page.setViewportSize(DESKTOP);
      await openList(page);
      await expect(status(page)).toHaveText(/^\d+ words, A to Z\.$/);
      const opened = listRows(page).nth(3);
      const href = await opened.getAttribute('href');
      await opened.click();
      await expect(page).toHaveURL(href!);
      const title = page.locator('.entry-page').getByRole('heading', { level: 1 });
      await expect(title).toBeFocused();

      // The history entry of the entry page gets the place of the list beside it.
      const { row, before } = await scrollFar(page);
      await expect(page).toHaveURL(href!);
      await page.reload();
      await expect(title).toBeVisible();
      await expectAt(row, before);
      await expect(opened).toHaveAttribute('aria-current', 'true');

      // A direct link to another word: a new page with no place.
      await page.goto('/dictionary/te-amma');
      await expect(title).toHaveText('అమ్మ');
      await expect(listRows(page).first()).toBeVisible();
      expect(await savedPlace(page)).toBeNull();
      expect(await scrolled(page)).toBe(0);
      await expect(listRows(page).first()).toBeInViewport({ ratio: 1 });
    });

    test('"Back" to a word that is not in the list any more shows the list from its first letter, with the focus on the title', async ({
      page,
    }) => {
      await page.setViewportSize(PHONE);
      await openCourse(page, long());
      await addEvents(page, [answered('te-amma')]);
      await dictionaryPlace(page).press('Enter');
      await expect(status(page)).toHaveText(/^\d+ words, A to Z\.$/);
      const count = Number.parseInt((await status(page).textContent())!, 10);
      await expect(listRows(page)).toHaveCount(count);
      const word = listRows(page).nth(count - 9);
      await word.scrollIntoViewIfNeeded();
      const href = await word.getAttribute('href');
      await word.click();
      await expect(page).toHaveURL(href!);
      expect(await savedPlace(page)).toBeNull();

      // The list now has only the learned words: the word of the place is not one of them.
      await setFilter(page, true);
      await page.reload();
      await expect(h1(page)).toHaveAttribute('lang', 'te');
      await page.goBack();
      await expect(page).toHaveURL('/dictionary');
      await expect(status(page)).toHaveText('1 learned word, A to Z.');
      await expect(h1(page)).toHaveText('Dictionary');
      await expect(h1(page)).toBeFocused();
      await expect(h1(page)).toBeInViewport({ ratio: 1 });
      await expect(listRows(page).first()).toBeInViewport();
      expect(await scrolled(page)).toBe(0);
    });

    test('a search removes the place, and the cleared field shows the list from its first letter', async ({
      page,
    }) => {
      await page.setViewportSize(PHONE);
      await openList(page);
      await expect(status(page)).toHaveText(/^\d+ words, A to Z\.$/);
      const { row } = await scrollFar(page);
      // The query comes with no focus on the field: a focus scrolls the page to the field.
      const type = (text: string) =>
        field(page).evaluate((input: HTMLInputElement, value) => {
          input.value = value;
          input.dispatchEvent(new Event('input', { bubbles: true }));
        }, text);
      await type('amma');
      await expect(result(page, 'అమ్మ')).toHaveCount(1);
      expect(await savedPlace(page)).toBeNull();
      // The learner goes to the field, which is above the list, and clears it.
      await field(page).fill('');
      await expect(status(page)).toHaveText(/^\d+ words, A to Z\.$/);
      await expect(field(page)).toBeFocused();
      await expect(listRows(page).first()).toBeInViewport();
      await expect(row).not.toBeInViewport();
      expect(await savedPlace(page)).toBeNull();

      // A reload does not go back to the earlier place.
      await expect.poll(() => positionSaved(page)).toBe(true);
      await page.reload();
      await expect(listRows(page).first()).toBeVisible();
      await expect(row).not.toBeInViewport();
      expect(await savedPlace(page)).toBeNull();
    });

    // The scale fixture of spec section 9, definition 4: 5,000 words.
    test('with 5,000 words, "Back" shows the word at its place while the other rows still come', async ({
      page,
      browserName,
    }) => {
      // This test renders the 5,000 rows 2 times, and Firefox needs minutes for that. So it runs
      // in Chromium only. In Firefox, the test "a list that comes into the page renders the rows of
      // the place in its first task" covers a return to a place while the other rows still come.
      test.skip(browserName !== 'chromium', 'The scale fixture runs in Chromium only.');
      test.slow();
      const letters = 'abcdefghijklmnoprstuvy';
      const scale = () => [
        ...words(),
        ...Array.from({ length: 5000 }, (_, i) =>
          word(
            `te-scale-${i}`,
            'పదం',
            `${letters[i % letters.length]}${String(i).padStart(4, '0')}`,
            ['sample'],
          ),
        ),
      ];
      await page.setViewportSize(PHONE);
      await openList(page, scale());
      await expect(status(page)).toHaveText(/^\d+ words, A to Z\.$/);
      const total = Number.parseInt((await status(page).textContent())!, 10);
      expect(total).toBeGreaterThanOrEqual(5000);
      // A word of the letter M, in the middle of the list.
      const target = rowOf(page, 'te-scale-2212');
      await expect(listRows(page)).toHaveCount(total, { timeout: 90_000 });
      await target.scrollIntoViewIfNeeded();
      await target.hover();
      const before = await restingTop(target);
      await target.click();
      await expect(page).toHaveURL('/dictionary/te-scale-2212');
      await expect(h1(page)).toBeFocused();

      // The list stayed in the page, hidden.
      await page.getByRole('button', { name: 'Back to results' }).click();
      await expect(target).toBeFocused();
      await expectAt(target, before);

      // The list comes into the page again: its rows come in steps.
      await leaveToYou(page);
      await page.goBack();
      await expect(target).toBeFocused();
      expect(await listRows(page).count()).toBeLessThan(total);
      await expectAt(target, before);
      await expect(listRows(page)).toHaveCount(total, { timeout: 90_000 });
      await expectAt(target, before);
      await expect(target).toBeFocused();
    });

    for (const colorScheme of ['light', 'dark'] as const) {
      test(`after a return to a place, the list has no axe violations in the ${colorScheme} theme`, async ({
        page,
      }) => {
        await page.emulateMedia({ colorScheme });
        await page.setViewportSize(PHONE);
        await openList(page);
        await expect(status(page)).toHaveText(/^\d+ words, A to Z\.$/);
        const { row } = await scrollFar(page);
        await leaveToYou(page);
        await page.goBack();
        await expect(row).toBeFocused();
        expect(await axe(page)).toEqual([]);
      });
    }
  });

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
  /**
   * The list with one entry that is higher than the window. Its word is the last one. `extra` has
   * more fields for that word.
   */
  const withHigh = (extra = {}) => [...long(), word('te-high', 'పదం', 'zz', meanings, extra)];

  /** The rows come in steps: this waits until the last word of `withHigh` is there. */
  const openHighList = async (page: Page, extra = {}) => {
    await openList(page, withHigh(extra));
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

  // Spec section 16.5, rule 7.8. At 800 px the page has 1 column and the places are a rail. On a
  // phone, the places are a bar too. In the low window, that bar takes much of the height.
  const NARROW = { width: 800, height: DESKTOP.height };
  const LOW = { width: 640, height: 360 };

  test('from 2 columns to 1, the focus of a list control goes to the heading of the entry', async ({
    page,
  }) => {
    await page.setViewportSize(DESKTOP);
    await openList(page);
    await listRows(page).first().click();
    await expect(h1(page)).toBeFocused();
    const letter = wordList(page).getByRole('button', { name: /^Letter B, \d+ words\. Go to/ });
    for (const [control, viewport] of [
      [listRows(page).nth(1), NARROW],
      [field(page), NARROW],
      [onlyLearned(page), PHONE],
      [letter, NARROW],
    ] as const) {
      await control.focus();
      await expect(control).toBeFocused();
      await page.setViewportSize(viewport);
      await expect(wordList(page)).toBeHidden();
      await expect(h1(page)).toBeFocused();
      await expect(h1(page)).toBeInViewport({ ratio: 1 });
      // Back at 2 columns, the heading keeps the focus.
      await page.setViewportSize(DESKTOP);
      await expect(wordList(page)).toBeVisible();
      await expect(h1(page)).toBeFocused();
    }

    // From 1 column to 2, the button that goes back is not there any more.
    await page.setViewportSize(NARROW);
    const back = page.getByRole('button', { name: 'Back to results' });
    await back.focus();
    await expect(back).toBeFocused();
    await page.setViewportSize(DESKTOP);
    await expect(back).toHaveCount(0);
    await expect(h1(page)).toBeFocused();
  });

  /**
   * A hit test at the middle of the control, and near its top and bottom edges, gives the control:
   * no bar is on it.
   */
  const uncovered = (control: Locator) =>
    control.evaluate((element) => {
      const { left, width, top, bottom } = element.getBoundingClientRect();
      return [top + 2, (top + bottom) / 2, bottom - 2].every((y) =>
        element.contains(document.elementFromPoint(left + width / 2, y)),
      );
    });

  // At 200% text in the low window, the bars are not pinned.
  for (const textSize of ['100%', '200%']) {
    test(`at ${textSize} text, a change between 2 columns and 1 keeps a focused control of the entry or of the report form in view`, async ({
      page,
    }) => {
      await page.setViewportSize(DESKTOP);
      // The entry is higher than the window, and its synonym link is its last control.
      await openHighList(page, { synonyms: ['te-amma'] });
      await listRows(page).last().click();
      await expect(h1(page)).toBeFocused();
      await setTextSize(page, textSize);
      const inView = async (control: Locator) => {
        await control.focus();
        await expect(control).toBeInViewport({ ratio: 1 });
        for (const viewport of [NARROW, DESKTOP, PHONE, DESKTOP, LOW, DESKTOP]) {
          await page.setViewportSize(viewport);
          await expect(page.locator('.panes')).toHaveCount(viewport === DESKTOP ? 1 : 0);
          const at = `at ${viewport.width} px`;
          await expect(control, at).toBeFocused();
          await restingTop(control);
          // At 200% text, an edge can be at a part of a px, and a scroll stops at a whole px.
          await expect(control, at).toBeInViewport({ ratio: 0.99 });
          expect(await uncovered(control), at).toBe(true);
        }
      };

      await inView(column(page).getByRole('link', { name: /అమ్మ/ }));
      // The button is below the list and the entry.
      const report = page.getByRole('button', { name: 'Report a problem' });
      await inView(report);
      await report.click();
      await inView(page.getByRole('dialog').getByLabel('What happened?'));
    });
  }

  test('with no entry open, a change between 2 columns and 1 keeps the first word in view', async ({
    page,
  }) => {
    await page.setViewportSize(DESKTOP);
    await openList(page);
    await expect(wordList(page).locator('a[href="/dictionary/te-long-59"]')).toBeAttached();
    const main = page.locator('main');
    /** The first row that is fully in view, below the top of the scroll box. */
    const firstInView = () =>
      listRows(page).evaluateAll((rows) => {
        const box = document.querySelector('main')!.getBoundingClientRect();
        const row = rows.find((element) => {
          const { top, bottom } = element.getBoundingClientRect();
          return top >= Math.max(0, box.top) && bottom <= Math.min(innerHeight, box.bottom);
        });
        return row!.getAttribute('href')!;
      });
    // The learner scrolls the control that has the focus out of view. "Report a problem" is the
    // last control of the page. At 0, the list is at its start.
    for (const [control, place] of [
      [h1(page), 1500],
      [listRows(page).nth(1), 1500],
      [page.getByRole('button', { name: 'Report a problem' }), 0],
    ] as const) {
      await control.focus();
      await main.evaluate((box, top) => (box.scrollTop = top), place);
      await restingTop(control);
      for (const viewport of [NARROW, DESKTOP, PHONE, DESKTOP, LOW, DESKTOP]) {
        const at = `${place} px, at ${viewport.width} px`;
        // The app saves the position, and the place with it, when the scroll rests.
        await expect
          .poll(() =>
            page.evaluate(
              () =>
                (history.state as { otScroll?: number }).otScroll ===
                Math.round(window.scrollY + document.querySelector('main')!.scrollTop),
            ),
          )
          .toBe(true);
        const first = wordList(page).locator(`a[href="${await firstInView()}"]`);
        await page.setViewportSize(viewport);
        await expect(page.locator('.panes')).toHaveCount(viewport === DESKTOP ? 1 : 0);
        await expect(first, at).toBeInViewport({ ratio: 0.99 });
        await restingTop(first);
        await expect(first, at).toBeInViewport({ ratio: 0.99 });
        expect(await uncovered(first), at).toBe(true);
        // The focus stays, and the page does not go to the control.
        await expect(control, at).toBeFocused();
        if (place) await expect(control, at).not.toBeInViewport();
      }
    }
  });

  test('after "Back" from a low row, a change to 1 column keeps the first word in view', async ({
    page,
  }) => {
    await page.setViewportSize(DESKTOP);
    await openList(page);
    await expect(wordList(page).locator('a[href="/dictionary/te-long-59"]')).toBeAttached();
    await page.locator('main').evaluate((box) => (box.scrollTop = 1500));
    await restingTop(h1(page));
    /** The rows that are fully in view, below the top of the scroll box. */
    const inView = await listRows(page).evaluateAll((rows) => {
      const box = document.querySelector('main')!.getBoundingClientRect();
      return rows
        .filter((row) => {
          const { top, bottom } = row.getBoundingClientRect();
          return top >= Math.max(0, box.top) && bottom <= Math.min(innerHeight, box.bottom);
        })
        .map((row) => row.getAttribute('href')!);
    });
    const byHref = (href: string) => wordList(page).locator(`a[href="${href}"]`);
    // The saved place is the row of the opened word, and not the first row in view.
    await byHref(inView.at(-1)!).click();
    await expect(page).toHaveURL(inView.at(-1)!);
    await page.goBack();
    await expect(h1(page)).toHaveText('Dictionary');
    await restingTop(byHref(inView[0]!));
    await page.setViewportSize(LOW);
    await expect(page.locator('.panes')).toHaveCount(0);
    await restingTop(byHref(inView[0]!));
    await expect(byHref(inView[0]!)).toBeInViewport({ ratio: 0.99 });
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
      await setTextSize(page, size);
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
    const spacing = await page.addStyleTag({ content: TEXT_SPACING });
    await check();
    // Each rule is its own case: the text spacing goes before the large text.
    await spacing.evaluate((style) => (style as Element).remove());
    await page.setViewportSize(PHONE);
    await setTextSize(page, '200%');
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

  /**
   * The letter headings and the sheet "Go to a letter" (spec dictionary.md section 16.6;
   * docs/design-standard/components/content.md, "Tests of the word list", tests 2, 3, 6 and 8). The
   * list of `long` has 20 words or more, so each letter heading is a button.
   */
  test.describe('letter headings and the sheet "Go to a letter"', () => {
    const part = (page: Page, letter: string) =>
      wordList(page)
        .locator('.letter-part')
        .filter({ has: page.locator('h2 .letter', { hasText: new RegExp(`^${letter}$`) }) });
    const headButton = (page: Page, letter: string) =>
      wordList(page).getByRole('button', {
        name: new RegExp(`^Letter ${letter}, \\d+ words?\\. Go to a letter$`),
      });
    const sheet = (page: Page) => page.getByRole('dialog', { name: 'Go to a letter' });
    const sheetLetter = (page: Page, letter: string) =>
      sheet(page).getByRole('button', { name: new RegExp(`^Letter ${letter}, \\d+ words?$`) });
    /** How far the page is scrolled: in `main` between pinned bars, or else in the document. */
    const scrolled = (page: Page) =>
      page.evaluate(() => window.scrollY + document.querySelector('main')!.scrollTop);
    /** How far the start of a letter part is below the top of the part that scrolls, in px. */
    const below = (page: Page, letter: string) =>
      part(page, letter).evaluate((element) => {
        const shell = document.querySelector('.shell')!;
        const edge =
          shell.getAttribute('data-pinned') === 'true'
            ? document.querySelector('main')!.getBoundingClientRect().top
            : 0;
        return element.getBoundingClientRect().top - edge;
      });
    /**
     * The faults of the width: a box that scrolls sideways, and a text of a letter button that is
     * cut or is outside its button. No fault gives an empty list.
     */
    const widthFaults = (page: Page) =>
      page.evaluate(() => {
        const faults: string[] = [];
        const boxes = [document.documentElement, ...document.querySelectorAll('main, dialog')];
        for (const box of boxes) {
          if (box.scrollWidth > box.clientWidth) faults.push(`${box.localName} scrolls sideways`);
        }
        const buttons = document.querySelectorAll<HTMLElement>(
          '.word-list h2 button, .word-list dialog button',
        );
        for (const button of buttons) {
          const edge = button.getBoundingClientRect();
          const texts = button.querySelectorAll<HTMLElement>('[aria-hidden]');
          for (const text of texts.length ? texts : [button]) {
            const { left, right, top, bottom } = text.getBoundingClientRect();
            const inside =
              left >= edge.left - 0.5 &&
              right <= edge.right + 0.5 &&
              top >= edge.top - 0.5 &&
              bottom <= edge.bottom + 0.5;
            if (!inside || text.scrollWidth > text.clientWidth) {
              faults.push(`"${text.textContent!.trim()}" does not fit its button`);
            }
          }
        }
        return faults;
      });

    /**
     * The control that has the focus, measured in the page. The focus ring of a row is outside
     * the row: 3 px wide, with a gap of 2 px. The ring of a heading button is inside the button.
     */
    const focused = (page: Page) =>
      page.evaluate(() => {
        const active = document.activeElement as HTMLElement;
        const pinned = document.querySelector('.shell')!.getAttribute('data-pinned') === 'true';
        const view = pinned
          ? document.querySelector('main')!.getBoundingClientRect()
          : { top: 0, bottom: innerHeight };
        const box = active.getBoundingClientRect();
        const ring = active.matches('.result') ? 5 : 0;
        const top = box.top - ring;
        const bottom = box.bottom + ring;
        const headings = [...document.querySelectorAll<HTMLElement>('.letter-part h2')].filter(
          (heading) => getComputedStyle(heading).position === 'sticky',
        );
        const own = active.closest('h2');
        return {
          text: active.textContent!.replace(/\s+/g, ' ').trim(),
          row: active.matches('.result'),
          /** A pinned heading that is not its own heading is on top of the control or its ring. */
          covered: headings.some((heading) => {
            if (heading === own) return false;
            const { top: headTop, bottom: headBottom } = heading.getBoundingClientRect();
            return headBottom > top + 0.5 && headTop < bottom - 0.5;
          }),
          /** The control and its ring are in the part of the page that shows. */
          inView: top >= view.top - 0.5 && bottom <= Math.min(view.bottom, innerHeight) + 0.5,
          /** A hit test at the center of the control gives the control. */
          hit: active.contains(
            document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2),
          ),
          /** The control is a heading button whose heading is away from its place in the list. */
          stuck:
            !!own &&
            headings.includes(own) &&
            own.parentElement!.getBoundingClientRect().top < own.getBoundingClientRect().top - 1,
        };
      });

    test('from 20 words, each letter heading is one button with its name', async ({ page }) => {
      await page.setViewportSize(PHONE);
      await openList(page);
      await expect(listRows(page).first()).toBeVisible();
      const headings = wordList(page).getByRole('heading', { level: 2 });
      const count = await headings.count();
      expect(count).toBeGreaterThan(5);
      // The heading holds one button, and the 2 have the same name.
      await expect(headings.getByRole('button')).toHaveCount(count);
      await expect(
        wordList(page).getByRole('button', {
          name: /^Letter [A-Z], \d+ words?\. Go to a letter$/,
        }),
      ).toHaveCount(count);
      await expect(headButton(page, 'D')).toHaveAccessibleName(
        'Letter D, 10 words. Go to a letter',
      );
      // The name comes from text that is not in view. The texts in view are in it, in their order.
      await expect(wordList(page).locator('h2[aria-label], h2 [aria-label]')).toHaveCount(0);
      await expect(headButton(page, 'D').locator('.letter')).toHaveText('D');
      await expect(headButton(page, 'D').locator('.count')).toHaveText('10 words');
      await expect(headButton(page, 'D').locator('.go')).toHaveText('Go to a letter');
      // The button fills the heading, and the heading is 48 px high at 100% text.
      const heading = (await part(page, 'D').locator('h2').boundingBox())!;
      const button = (await headButton(page, 'D').boundingBox())!;
      expect(button).toEqual(heading);
      expect(heading.height).toBe(48);
    });

    test('with fewer than 20 words, a letter heading is plain text', async ({ page }) => {
      await page.setViewportSize(PHONE);
      await openList(page, words());
      await expect(status(page)).toHaveText(/^1?\d words, A to Z\.$/);
      await expect(listRows(page).first()).toBeVisible();
      const headings = wordList(page).getByRole('heading', { level: 2 });
      await expect(
        wordList(page).getByRole('heading', { level: 2, name: /^Letter [A-Z], \d+ words?$/ }),
      ).toHaveCount(await headings.count());
      await expect(wordList(page).getByRole('button')).toHaveCount(0);
      await expect(wordList(page)).not.toContainText('Go to a letter');
    });

    test('the keyboard goes from a word to its letter, into the sheet and to a far letter', async ({
      page,
    }) => {
      await page.setViewportSize(PHONE);
      await openList(page);
      const address = page.url();
      const entries = await page.evaluate(() => history.length);

      // From a word in the middle of the list, Shift+Tab goes back to the heading of its letter.
      await part(page, 'G').locator('a.result').nth(2).focus();
      for (let press = 0; press < 3; press += 1) await page.keyboard.press('Shift+Tab');
      await expect(headButton(page, 'G')).toBeFocused();
      // F has an estimated height until a later frame. The browser then changes the scroll position,
      // and the G heading can move to its pinned place (bug OtherTongue-2nnk). Read the position
      // after that.
      await restingTop(part(page, 'F'));
      const place = await scrolled(page);
      expect(place).toBeGreaterThan(0);

      /** The sheet is open, with the focus on "Close" and the letter G as the current one. */
      const opened = async () => {
        await expect(sheet(page)).toBeVisible();
        await expect(sheet(page).getByRole('heading', { level: 2 })).toHaveText('Go to a letter');
        await expect(sheet(page).getByRole('button', { name: 'Close' })).toBeFocused();
        await expect(sheet(page).locator('[aria-current="true"]')).toHaveAccessibleName(
          'Letter G, 10 words',
        );
        // The focus ring of "Close" is outside the button: 3 px wide, with a gap of 2 px. The sheet
        // cuts what is above its top edge, so the ring must be below that edge.
        const room = await sheet(page).evaluate((dialog) => {
          const close = dialog.querySelector('.bar button')!.getBoundingClientRect();
          return close.top - (dialog.getBoundingClientRect().top + dialog.clientTop);
        });
        expect(room).toBeGreaterThanOrEqual(5);
      };
      /** The sheet is away, the heading button has the focus again, and the list did not move. */
      const closed = async () => {
        await expect(sheet(page)).toHaveCount(0);
        await expect(headButton(page, 'G')).toBeFocused();
        expect(await scrolled(page)).toBe(place);
      };

      await page.keyboard.press('Enter');
      await opened();
      // One button for each letter that has a word, from A to Z, after "Close".
      const letters = await wordList(page).locator('h2 .letter').allTextContents();
      expect(await sheet(page).locator('li .letter').allTextContents()).toEqual(letters);
      await expect(sheet(page).locator('[aria-label]')).toHaveCount(0);
      await page.keyboard.press('Tab');
      await expect(sheetLetter(page, letters[0]!)).toBeFocused();
      await page.keyboard.press('Escape');
      await closed();

      await page.keyboard.press('Enter');
      await opened();
      await page.keyboard.press('Enter');
      await closed();

      // A press that starts in the sheet and ends on the scrim does not close the sheet. A press
      // that starts on the scrim and ends in the sheet does not close it too.
      await page.keyboard.press('Enter');
      await opened();
      const title = (await sheet(page).getByRole('heading', { level: 2 }).boundingBox())!;
      const scrim = { x: 20, y: 20 };
      for (const { from, to } of [
        { from: title, to: scrim },
        { from: scrim, to: title },
      ]) {
        await page.mouse.move(from.x + 2, from.y + 2);
        await page.mouse.down();
        await page.mouse.move(to.x + 2, to.y + 2);
        await page.mouse.up();
        await expect(sheet(page)).toBeVisible();
      }
      // A press on the scrim closes it.
      await page.mouse.click(20, 20);
      await closed();

      // To a far letter: the sheet closes, and the start of its part is at the top of the part
      // that scrolls. The address and the history do not change.
      await page.keyboard.press('Enter');
      await opened();
      for (let press = 0; press <= letters.indexOf('V'); press += 1) {
        await page.keyboard.press('Tab');
      }
      await expect(sheetLetter(page, 'V')).toBeFocused();
      await page.keyboard.press('Enter');
      await expect(sheet(page)).toHaveCount(0);
      await expect(headButton(page, 'V')).toBeFocused();
      await restingTop(part(page, 'V'));
      expect(Math.abs(await below(page, 'V'))).toBeLessThan(1);
      expect(page.url()).toBe(address);
      expect(await page.evaluate(() => history.length)).toBe(entries);
      await expect(part(page, 'V').locator('a.result')).toHaveCount(10);

      // The first word of the letter is the next stop, below its heading.
      await page.keyboard.press('Tab');
      await expect(part(page, 'V').locator('a.result').first()).toBeFocused();
      expect(await focused(page)).toMatchObject({ covered: false, inView: true, hit: true });
      // Back to an early letter: its part comes down again.
      await page.keyboard.press('Shift+Tab');
      await page.keyboard.press('Enter');
      await sheetLetter(page, 'B').press('Enter');
      await expect(headButton(page, 'B')).toBeFocused();
      await restingTop(part(page, 'B'));
      expect(Math.abs(await below(page, 'B'))).toBeLessThan(1);
    });

    test('a press of a pointer opens the sheet, and a letter shows its part', async ({ page }) => {
      await page.setViewportSize(DESKTOP);
      await openList(page);
      await headButton(page, 'B').click();
      // On desktop the sheet is a panel at the right edge, with the full height.
      const panel = (await sheet(page).boundingBox())!;
      expect(panel.x + panel.width).toBe(DESKTOP.width);
      expect(panel.height).toBe(DESKTOP.height);
      // A press in the panel below the letters is not a press on the scrim.
      await page.mouse.click(panel.x + panel.width / 2, DESKTOP.height - 10);
      await expect(sheet(page)).toBeVisible();
      await sheetLetter(page, 'P').click();
      await expect(sheet(page)).toHaveCount(0);
      await expect(headButton(page, 'P')).toBeFocused();
      await restingTop(part(page, 'P'));
      expect(Math.abs(await below(page, 'P'))).toBeLessThan(1);
      // A press at the left of the panel is a press on the scrim.
      await headButton(page, 'P').click();
      await expect(sheet(page)).toBeVisible();
      await page.mouse.click(40, 400);
      await expect(sheet(page)).toHaveCount(0);
      await expect(headButton(page, 'P')).toBeFocused();
    });

    test('with no network, the sheet opens and goes to a letter', async ({ page, context }) => {
      await page.setViewportSize(PHONE);
      await openCourse(page, long());
      await waitForServiceWorker(page);
      await page.unroute('**/packs/te-core/**');
      await context.setOffline(true);
      await page.reload();
      await waitForDictionaryPreload(page);
      await openDictionaryAfterReload(page);
      await expect(listRows(page).first()).toBeVisible();

      await headButton(page, 'B').press('Enter');
      await expect(sheet(page).getByRole('button', { name: 'Close' })).toBeFocused();
      await sheetLetter(page, 'P').press('Enter');
      await expect(headButton(page, 'P')).toBeFocused();
      await expect(part(page, 'P').locator('a.result').first()).toBeInViewport();
    });

    // Spec dictionary.md section 16.6, rule 4: an open sheet in a list that is not in view would
    // keep the page inert, and no press would work.
    test('on a phone, a move in the history closes the sheet, and the entry page takes a press', async ({
      page,
    }) => {
      await page.setViewportSize(PHONE);
      await openList(page);
      // An entry page, then the list again as a new history entry.
      const row = listRows(page).first();
      const href = (await row.getAttribute('href'))!;
      await row.click();
      await expect(page).toHaveURL(href);
      await expect(h1(page)).toBeFocused();
      await dictionaryPlace(page).click();
      await expect(page).toHaveURL('/dictionary');
      await headButton(page, 'B').press('Enter');
      await expect(sheet(page).getByRole('button', { name: 'Close' })).toBeFocused();

      // Back to the entry page, with the sheet open. The sheet closes, and the heading of the entry
      // takes the focus.
      await page.goBack();
      await expect(page).toHaveURL(href);
      await expect(wordList(page)).toBeHidden();
      await expect(wordList(page).locator('dialog')).toHaveCount(0);
      await expect(h1(page)).toBeFocused();
      await page.getByRole('button', { name: 'Back to results' }).click();
      await expect(page).toHaveURL('/dictionary');
      await expect(row).toBeFocused();

      // Forward to the entry page, with the sheet open again.
      await headButton(page, 'B').press('Enter');
      await expect(sheet(page).getByRole('button', { name: 'Close' })).toBeFocused();
      await page.goForward();
      await expect(page).toHaveURL(href);
      await expect(wordList(page).locator('dialog')).toHaveCount(0);
      await expect(h1(page)).toBeFocused();
      await page.getByRole('button', { name: 'Back to results' }).click();
      await expect(row).toBeFocused();
      // The list takes a press, and the sheet opens again.
      await headButton(page, 'B').click();
      await expect(sheet(page)).toBeVisible();
    });

    test('beside an entry, the sheet closes at a move in the history and when the window gets narrow', async ({
      page,
    }) => {
      await page.setViewportSize(DESKTOP);
      await openList(page);
      const row = listRows(page).first();
      await row.click();
      await expect(h1(page)).toBeFocused();
      await headButton(page, 'B').press('Enter');
      await expect(sheet(page).getByRole('button', { name: 'Close' })).toBeFocused();

      // Back to the list with no entry. The focus goes to the row that opened the entry, as with
      // no sheet. It does not go to the heading button.
      await page.goBack();
      await expect(page).toHaveURL('/dictionary');
      await expect(wordList(page).locator('dialog')).toHaveCount(0);
      await expect(row).toBeFocused();

      // Forward to the entry, with the sheet open: the heading of the entry takes the focus.
      await headButton(page, 'B').press('Enter');
      await expect(sheet(page).getByRole('button', { name: 'Close' })).toBeFocused();
      await page.goForward();
      await expect(wordList(page).locator('dialog')).toHaveCount(0);
      await expect(h1(page)).toBeFocused();

      // The window gets narrow with the sheet open: the page has 1 column, and the list is not in
      // view.
      await headButton(page, 'B').press('Enter');
      await expect(sheet(page).getByRole('button', { name: 'Close' })).toBeFocused();
      await page.setViewportSize(PHONE);
      await expect(wordList(page)).toBeHidden();
      await expect(wordList(page).locator('dialog')).toHaveCount(0);
      // The heading button is not in view, so the heading of the entry takes the focus. The page
      // takes a press.
      await expect(h1(page)).toBeFocused();
      await page.getByRole('button', { name: 'Back to results' }).click();
      await expect(page).toHaveURL('/dictionary');
      await expect(listRows(page).first()).toBeVisible();
    });

    // docs/design-standard/accessibility.md, "Tests for pinned parts", rule 5.
    for (const [run, textSize, viewport] of [
      ['run 1', '100%', { width: 360, height: 553 }],
      ['run 2', '130%', { width: 360, height: 740 }],
      ['run 3', '200%', { width: 360, height: 740 }],
      ['run 4', '100%', { width: 740, height: 360 }],
    ] as const) {
      test(`${run}: at ${textSize} text and ${viewport.width} by ${viewport.height} px, no pinned part covers the focus`, async ({
        page,
      }) => {
        await page.setViewportSize(viewport);
        await openList(page);
        await setTextSize(page, textSize);
        // Into the list: with a word in the middle of a letter in view, a pinned heading is away
        // from its place in the list. The measurement of the pinned parts runs in the frame after
        // a change of a size.
        const middle = part(page, 'D').locator('a.result').nth(5);
        await middle.focus();
        await restingTop(middle);

        const state = await page.evaluate(() => {
          const shell = document.querySelector<HTMLElement>('.shell')!;
          const content = document.querySelector('main')!;
          const height = (element: Element) => element.getBoundingClientRect().height;
          const heading = document.querySelector<HTMLElement>('.letter-part h2')!;
          /** A heading that is away from its place in the list. */
          const pinned = (element: Element | null | undefined) =>
            !!element &&
            getComputedStyle(element).position === 'sticky' &&
            element.parentElement!.getBoundingClientRect().top <
              element.getBoundingClientRect().top - 0.5;
          // A hit test for each px row of the window: a row of the content that no bar and no
          // pinned heading takes.
          let room = 0;
          for (let y = 0; y < innerHeight; y += 1) {
            const hit = document.elementFromPoint(innerWidth / 2, y);
            if (hit && content.contains(hit) && !pinned(hit.closest('.letter-part h2'))) room += 1;
          }
          return {
            bars: shell.getAttribute('data-pinned') === 'true',
            heading: getComputedStyle(heading).position === 'sticky',
            // What the bars and one heading take of the window, if they are pinned.
            parts: height(shell) - height(content) + height(heading),
            // The pinned headings in view. A heading above the window is at the end of its part.
            away: [...document.querySelectorAll('.letter-part h2')].filter(
              (element) => pinned(element) && element.getBoundingClientRect().bottom > 0,
            ).length,
            room,
          };
        });
        expect(state.room, JSON.stringify(state)).toBeGreaterThanOrEqual(viewport.height / 2);
        // The heading stops first: it is never pinned while a bar is not.
        expect(state.heading, JSON.stringify(state)).toBe(
          state.bars && state.parts <= viewport.height / 2,
        );
        expect(state.away, JSON.stringify(state)).toBe(state.heading ? 1 : 0);
        if (run === 'run 1') expect(state).toMatchObject({ bars: true, heading: true });
        if (run === 'run 3') expect(state).toMatchObject({ bars: false, heading: false });

        // Tab and Shift+Tab through the heading buttons and the rows of 2 letters.
        await headButton(page, 'D').focus();
        const stops = 22;
        for (const key of ['Tab', 'Shift+Tab']) {
          for (let press = 0; press < stops; press += 1) {
            const before = await scrolled(page);
            await page.keyboard.press(key);
            const now = await focused(page);
            expect(now, `${key} ${press + 1}: ${now.text}`).toMatchObject({
              covered: false,
              inView: true,
              hit: true,
            });
            // A pinned heading button that gets the focus does not move the list.
            if (now.stuck) {
              expect(await scrolled(page), `${key} ${press + 1}: ${now.text}`).toBe(before);
            }
          }
        }
        await expect(headButton(page, 'D')).toBeFocused();

        // The learner scrolls the list while the first word of a letter has the focus. The
        // heading of the letter is then pinned on top of that word. Shift+Tab gives the focus to
        // the pinned heading button, and the list does not move.
        const first = part(page, 'F').locator('a.result').first();
        await headButton(page, 'F').focus();
        await page.keyboard.press('Tab');
        await expect(first).toBeFocused();
        // The start of the letter part goes 30 px above the top of the part that scrolls.
        await part(page, 'F').evaluate((element) => {
          const content = document.querySelector('main')!;
          const inMain = content.scrollHeight > content.clientHeight;
          const box = inMain ? content : document.scrollingElement!;
          const edge = inMain ? content.getBoundingClientRect().top : 0;
          box.scrollTop += element.getBoundingClientRect().top - edge + 30;
        });
        const before = await scrolled(page);
        await page.keyboard.press('Shift+Tab');
        await expect(headButton(page, 'F')).toBeFocused();
        const now = await focused(page);
        expect(now).toMatchObject({
          covered: false,
          inView: true,
          hit: true,
          stuck: state.heading,
        });
        if (state.heading) expect(await scrolled(page)).toBe(before);
        // Tab goes back to the first word, and it stops below the pinned heading.
        await page.keyboard.press('Tab');
        await expect(first).toBeFocused();
        expect(await focused(page)).toMatchObject({ covered: false, inView: true, hit: true });

        // After a jump, the start of the letter part is at the top of the part that scrolls, also
        // when the heading button has the focus.
        await page.keyboard.press('Shift+Tab');
        await page.keyboard.press('Enter');
        await sheetLetter(page, 'P').press('Enter');
        await expect(headButton(page, 'P')).toBeFocused();
        await restingTop(part(page, 'P'));
        expect(Math.abs(await below(page, 'P'))).toBeLessThan(1);
        expect(await focused(page)).toMatchObject({ covered: false, inView: true, hit: true });
      });
    }

    // The sheet at 200% text. Run 3 is a low sheet: its bar scrolls away with the letters. In Linux
    // the title of the bar has 3 lines at 320 px, so no run assumes the height of the bar.
    for (const [run, viewport] of [
      ['run 1', { width: 360, height: 640 }],
      ['run 2', { width: 320, height: 640 }],
      ['run 3', { width: 740, height: 360 }],
    ] as const) {
      test(`${run}: at ${viewport.width} by ${viewport.height} px with 200% text, each control of the sheet comes into view with the keyboard`, async ({
        page,
      }) => {
        await page.setViewportSize(viewport);
        await openList(page);
        await setTextSize(page, '200%');
        await headButton(page, 'B').scrollIntoViewIfNeeded();
        if (viewport.width <= 360) {
          // The heading has 2 lines: the action is below the letter and the count, with a gap of
          // `--c-space-2`, which is 16 px at 200% text.
          const go = (await headButton(page, 'B').locator('.go').boundingBox())!;
          const count = (await headButton(page, 'B').locator('.count').boundingBox())!;
          const letter = (await headButton(page, 'B').locator('.letter').boundingBox())!;
          expect(go.y).toBeGreaterThanOrEqual(count.y + count.height - 1);
          expect(go.y).toBeGreaterThanOrEqual(letter.y + letter.height + 16 - 1);
        }
        // The example of the design standard: 123 px at 360 px (Pinned parts, rule 9).
        const high = (await headButton(page, 'B').boundingBox())!.height;
        if (viewport.width === 360) expect(Math.abs(high - 123)).toBeLessThanOrEqual(1);
        expect(await widthFaults(page)).toEqual([]);
        await headButton(page, 'B').press('Enter');
        await expect(sheet(page).getByRole('button', { name: 'Close' })).toBeFocused();
        expect(await widthFaults(page)).toEqual([]);
        const letters = sheet(page).locator('li button');
        // 2 columns or more, and no sideways scroll.
        const first = (await letters.nth(0).boundingBox())!;
        const second = (await letters.nth(1).boundingBox())!;
        expect(second.y).toBe(first.y);
        expect(second.x).toBeGreaterThan(first.x + first.width);
        expect(
          await sheet(page).evaluate((dialog) => [
            dialog.scrollWidth - dialog.clientWidth,
            document.documentElement.scrollWidth - document.documentElement.clientWidth,
          ]),
        ).toEqual([0, 0]);

        /** The control that has the focus, and the bar, measured in the part of the sheet that shows. */
        const focusedInSheet = () =>
          page.evaluate(() => {
            const active = document.activeElement as HTMLElement;
            const dialog = active.closest('dialog')!;
            // Without the edge of the sheet: the sheet cuts a focus ring there.
            const top = dialog.getBoundingClientRect().top + dialog.clientTop;
            const bottom = top + dialog.clientHeight;
            const bar = dialog.querySelector('.bar')!.getBoundingClientRect();
            const box = active.getBoundingClientRect();
            const inBar = !!active.closest('.bar');
            // The ring of a button is outside it: 3 px wide, with a gap of 2 px. The edges are not
            // at whole px at 200% text, so each check has a tolerance of 0.5 px.
            return {
              text: active.textContent!.replace(/\s+/g, ' ').trim(),
              inBar,
              inView: box.top - 5 >= top - 0.5 && box.bottom + 5 <= bottom + 0.5,
              covered: !inBar && bar.bottom > box.top - 5 + 0.5 && bar.top < box.bottom + 5 - 0.5,
              hit: active.contains(
                document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2),
              ),
              /** The share of the height of the sheet that the bar takes (rule 6 of the sheet). */
              barShare:
                Math.max(0, Math.min(bar.bottom, bottom) - Math.max(bar.top, top)) /
                dialog.clientHeight,
              /** The bar is away from its place at the start of the sheet: it stays at the top. */
              barStays: bar.top - (top - dialog.scrollTop) > 0.5,
              /** The bar as a whole takes 25% of the sheet or less. */
              barFits: bar.height <= dialog.clientHeight / 4,
            };
          });
        const close = sheet(page).getByRole('button', { name: 'Close' });
        /**
         * Presses a key until a control at the other end of the sheet has the focus. Between the
         * 2 ends, the focus leaves the page, and a browser can give it to the sheet itself.
         */
        const pressTo = async (key: string, control: Locator) => {
          for (let press = 0; press < 3; press += 1) {
            await page.keyboard.press(key);
            if (await control.evaluate((element) => element === document.activeElement)) break;
          }
          await expect(control).toBeFocused();
        };

        // Tab goes from "Close" through each letter. Shift+Tab goes the same way back.
        const stops = await letters.count();
        let away = 0;
        for (const key of ['Tab', 'Shift+Tab']) {
          for (let press = 0; press < stops; press += 1) {
            await page.keyboard.press(key);
            const state = await focusedInSheet();
            const step = `${key} ${press + 1}: ${JSON.stringify(state)}`;
            expect(state, step).toMatchObject({ inView: true, covered: false, hit: true });
            // The bar stays at the top only while it takes 25% of the sheet or less (rule 6 of the
            // sheet). A bar that fits stays as a whole.
            if (state.barStays && !state.inBar) {
              expect(state.barShare, step).toBeLessThanOrEqual(0.25 + 0.002);
            }
            if (state.barFits) expect(state.barShare, step).toBeGreaterThan(0);
            if (state.barShare === 0) away += 1;
          }
          if (key === 'Tab') {
            // After the last letter, the focus leaves the page of the test browser. The next press
            // gives it to "Close", at the other end of the sheet. "Close" is then fully in view,
            // also in a low sheet where the bar went away with the letters.
            await expect(letters.last()).toBeFocused();
            await pressTo('Tab', close);
            expect(await focusedInSheet()).toMatchObject({ inBar: true, inView: true, hit: true });
            // Shift+Tab goes the same way back to the last letter.
            await pressTo('Shift+Tab', letters.last());
            expect(await focusedInSheet()).toMatchObject({
              inView: true,
              covered: false,
              hit: true,
            });
          }
        }
        await expect(close).toBeFocused();
        expect(await focusedInSheet()).toMatchObject({ inBar: true, inView: true, hit: true });
        // In the low sheet of run 3, the bar went away with the letters.
        if (run === 'run 3') expect(away).toBeGreaterThan(0);
      });
    }

    test('at 320 px with the text spacing of WCAG 1.4.12, no text of a heading or of the sheet is cut', async ({
      page,
    }) => {
      await page.setViewportSize({ width: 320, height: 640 });
      await openList(page);
      await page.addStyleTag({ content: TEXT_SPACING });
      await expect(headButton(page, 'B')).toBeVisible();
      expect(await widthFaults(page)).toEqual([]);
      await headButton(page, 'B').press('Enter');
      await expect(sheet(page).getByRole('button', { name: 'Close' })).toBeFocused();
      expect(await widthFaults(page)).toEqual([]);
    });

    test('a jump before all rows are in the page shows the letter, and the letter does not move when the other rows come', async ({
      page,
    }) => {
      await page.setViewportSize(PHONE);
      await openCourse(page, long());
      // The timers wait for the test: only the first step of the list runs.
      await page.clock.install();
      await page.clock.pauseAt(Date.now() + 60_000);
      await dictionaryPlace(page).press('Enter');
      await expect(listRows(page)).toHaveCount(20);
      const rows = (letter: string) => part(page, letter).locator('a.result');
      // A letter in the middle: the list has sufficient words after it, so its part can be at the
      // top.
      await expect(rows('G')).toHaveCount(0);

      await headButton(page, 'B').press('Enter');
      await sheetLetter(page, 'G').press('Enter');
      await expect(headButton(page, 'G')).toBeFocused();
      // One task: the first word of the letter and the 20 rows after it. No part before it got
      // its rows.
      await expect(rows('G')).toHaveCount(10);
      await expect(rows('F')).toHaveCount(0);
      await expect(listRows(page)).toHaveCount(20 + 21);
      expect(Math.abs(await below(page, 'G'))).toBeLessThan(1);
      await expect(rows('G').first()).toBeInViewport();

      // The other steps continue. The letter stays at the top, and each word is in the list once.
      const total = Number((await status(page).textContent())!.match(/^(\d+) words/)![1]);
      await page.clock.runFor(2000);
      await expect(listRows(page)).toHaveCount(total);
      await expect(rows('F')).toHaveCount(10);
      await expect(headButton(page, 'G')).toBeFocused();
      expect(Math.abs(await below(page, 'G'))).toBeLessThan(1);
    });

    test('with forced colors, the sheet has an edge and the current letter keeps its fill', async ({
      page,
    }) => {
      await page.emulateMedia({ forcedColors: 'active' });
      await page.setViewportSize(PHONE);
      await openList(page);
      await headButton(page, 'D').press('Enter');
      await expect(sheet(page).getByRole('button', { name: 'Close' })).toBeFocused();
      // The fill of the sheet does not show, so each side has an edge.
      const edges = await sheet(page).evaluate((dialog) => {
        const style = getComputedStyle(dialog);
        return ['top', 'right', 'bottom', 'left'].map((side) =>
          style.getPropertyValue(`border-${side}-style`) === 'solid'
            ? parseFloat(style.getPropertyValue(`border-${side}-width`))
            : 0,
        );
      });
      for (const edge of edges) expect(edge).toBeGreaterThan(0);
      // The current letter has a fill and an underline. The other letters have none.
      const look = (letter: string) =>
        sheetLetter(page, letter).evaluate((button) => {
          const style = getComputedStyle(button);
          return {
            fill: style.backgroundColor,
            text: style.color,
            line: getComputedStyle(button.querySelector('.letter')!).textDecorationLine,
          };
        });
      const current = await look('D');
      const other = await look('B');
      expect(current.fill).not.toBe(other.fill);
      expect(current.text).not.toBe(current.fill);
      expect(current.line).toBe('underline');
      expect(other.line).toBe('none');
    });

    for (const colorScheme of ['light', 'dark'] as const) {
      test(`the list and the sheet have no axe violations in the ${colorScheme} theme`, async ({
        page,
      }) => {
        await page.emulateMedia({ colorScheme });
        for (const viewport of [PHONE, DESKTOP]) {
          await page.setViewportSize(viewport);
          await openList(page);
          await expect(headButton(page, 'B')).toBeVisible();
          expect(await axe(page)).toEqual([]);
          await headButton(page, 'G').press('Enter');
          await expect(sheet(page).getByRole('button', { name: 'Close' })).toBeFocused();
          expect(await axe(page)).toEqual([]);
        }
      });
    }
  });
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
