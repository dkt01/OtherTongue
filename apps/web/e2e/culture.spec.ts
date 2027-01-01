// The culture notes of the Dictionary (docs/specs/festivals.md sections 8, 11 and 14): the list at
// /dictionary/culture, the page of one festival, the link from the word and the row in Settings.
// The festivals are test data (lib/festival-data.ts). The case of 2 festivals on one day, the
// notice and the decorations are bead OtherTongue-cdta.36.
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { DESKTOP, h1, openHome, PHONE, rows, type Row } from './lib/course';
import { courseWords, greetingWords, widestFirst } from './lib/course-words';
import {
  BOATS,
  festivalFiles,
  festivalRows,
  HARVEST,
  HARVEST_DAY,
  LAMPS,
  LOOK,
  QUIET_DAY,
  SKIN,
  SPRING,
  SPRING_DAY,
} from './lib/festival-data';
import { writeSettings } from './lib/lesson';
import { atRest } from './lib/motion';
import { expectWholeWords, LARGE_TEXT, teluguWords } from './lib/script-words';
import { waitForServiceWorker } from './lib/service-worker';
import { expectWayBack } from './lib/way-back';

const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];
const LIST = '/dictionary/culture';
const note = (festivalId: string) => `${LIST}/${festivalId}`;

const PARTS = [
  'What it is',
  'What people say',
  'Words for the festival',
  'Why the app looks different',
  'Read it again',
];
const NOTE_UNVERIFIED = 'A native speaker has not checked this note yet.';
const OFF_TEXT =
  'Festival decorations are off on this device. The app does not change on the days of this festival.';
const PLAY_1 = 'Play పండుగ శుభాకాంక్షలు (panduga shubhaakaankshalu)';
const PLAY_2 = 'Play శుభం (shubham)';

interface Options {
  /** The day of the device. */
  day?: Date;
  records?: Row[];
  /** The app has the skin of the festival `HARVEST`. Only the test build can get one this way. */
  skin?: boolean;
}

/** Installs the pack on the home page, then opens `path` on the given day. */
async function open(
  page: Page,
  path: string,
  { day = QUIET_DAY, records = festivalRows(), skin = false }: Options = {},
) {
  await page.clock.setFixedTime(day);
  if (skin) {
    await page.addInitScript(
      (skins) => localStorage.setItem('otE2eSkins', skins),
      JSON.stringify([SKIN]),
    );
  }
  await openHome(page, '/', records, festivalFiles());
  await page.waitForLoadState('networkidle');
  if (path !== '/') await page.goto(path);
}

const main = (page: Page) => page.getByRole('main');
const views = (page: Page) =>
  page.getByRole('navigation', { name: 'Dictionary views', exact: true });
const listRows = (page: Page) => main(page).locator('ul.results a.result');
const row = (page: Page, nameEn: string) => listRows(page).filter({ hasText: `${nameEn}.` });
const parts = (page: Page) => main(page).getByRole('heading', { level: 2 });
const section = (page: Page, name: string) =>
  main(page)
    .locator('section')
    .filter({ has: page.getByRole('heading', { level: 2, name, exact: true }) });
const button = (page: Page, name: string) => main(page).getByRole('button', { name, exact: true });
const link = (page: Page, name: string) => main(page).getByRole('link', { name, exact: true });
const drawing = (page: Page) => main(page).locator('.drawing');

async function violations(page: Page) {
  const found = await new AxeBuilder({ page: await atRest(page) }).withTags(TAGS).analyze();
  return found.violations.flatMap((v) => v.nodes.map((n) => `${v.id}: ${n.target.join(' ')}`));
}

/**
 * The parts that make the page scroll to the side: each element that ends after the right edge
 * of the window. Empty if the page does not scroll to the side.
 */
const sideways = (page: Page) =>
  page.evaluate(() => {
    const width = document.documentElement.clientWidth;
    if (document.documentElement.scrollWidth <= width) return [];
    const wide = [...document.querySelectorAll('body *')].flatMap((element) => {
      const { right } = element.getBoundingClientRect();
      return right > width + 0.5
        ? [
            `${element.tagName.toLowerCase()}.${element.getAttribute('class')}: ${Math.round(right)}`,
          ]
        : [];
    });
    return wide.length > 0 ? wide : [`the page: ${document.documentElement.scrollWidth}`];
  });

/** The names of the links and the buttons of the page that 2 or more of them have. */
const repeatedNames = (page: Page) =>
  page.evaluate(() => {
    const seen = new Set<string>();
    const repeated: string[] = [];
    for (const control of document.querySelectorAll<HTMLElement>('a[href], button')) {
      if (!control.checkVisibility()) continue;
      const name = (control.getAttribute('aria-label') ?? control.innerText)
        .replace(/\s+/g, ' ')
        .trim();
      if (seen.has(name)) repeated.push(name);
      seen.add(name);
    }
    return repeated;
  });

/**
 * The texts of `main` with a wrong language tag (spec section 11, rule 7). A text in the script
 * has the tag of the language. A romanization has that tag with `-Latn`. Each other text is
 * English: it has the tag of the page only.
 */
const languageErrors = (page: Page, romanizations: string[]) =>
  page.evaluate((romanizations) => {
    const errors: string[] = [];
    const walker = document.createTreeWalker(document.querySelector('main')!, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const text = (node.nodeValue ?? '').trim();
      if (!text) continue;
      const owner = node.parentElement!.closest('[lang]')!;
      const wanted = /[\u0C00-\u0C7F]/.test(text)
        ? 'te'
        : romanizations.includes(text)
          ? 'te-Latn'
          : null;
      const right = wanted
        ? owner.getAttribute('lang') === wanted
        : owner === document.documentElement;
      if (!right) errors.push(`${text}: ${owner.getAttribute('lang')}`);
    }
    return errors;
  }, romanizations);

/** The main romanization of each test word and greeting. */
const ROMANIZATIONS = festivalRows().flatMap((record) =>
  Array.isArray(record.romanization_casual) ? [String(record.romanization_casual[0])] : [],
);

test.describe('the list of culture notes', () => {
  test('shows each festival in order, with the tag of a festival that is on', async ({ page }) => {
    await page.setViewportSize(PHONE);
    await open(page, LIST, { day: HARVEST_DAY });

    await expect(page).toHaveTitle('Culture notes - Other Tongue');
    await expect(h1(page)).toHaveCount(1);
    await expect(h1(page)).toHaveText('Dictionary');
    await expect(views(page).getByRole('link', { name: 'Culture notes' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    await expect(views(page).getByRole('link', { name: 'Words' })).not.toHaveAttribute(
      'aria-current',
    );
    await expect(
      main(page).getByText(
        'Short notes about the festivals of Telugu families. Each note is open on any day of the year.',
      ),
    ).toBeVisible();

    // The festival that is on, then the later ones by their start, then the others.
    await expect(listRows(page)).toHaveCount(4);
    await expect(listRows(page).locator('.muted')).toHaveText([
      /^Harvest Days\./,
      /^Spring Day\./,
      /^Boat Day\./,
      /^Lamp Night\./,
    ]);
    // Each row is one link. Its name has the script, the romanization and the English name.
    await expect(row(page, 'Harvest Days')).toHaveAccessibleName(
      /పంట పండుగ.*panta panduga.*Harvest Days\. A test festival with kites and door patterns.*Today.*January/s,
    );
    await expect(row(page, 'Harvest Days')).toHaveAttribute('href', note(HARVEST));
    await expect(main(page).getByText('Today', { exact: true })).toHaveCount(1);
    await expect(main(page).getByText('About now')).toHaveCount(0);
    // A note that no native speaker checked has the label.
    await expect(row(page, 'Lamp Night')).toContainText('Unverified');
    await expect(main(page).getByText('Unverified')).toHaveCount(1);
    expect(await repeatedNames(page)).toEqual([]);
    expect(await languageErrors(page, ROMANIZATIONS)).toEqual([]);

    // A festival with an expected date has the tag "About now".
    await page.clock.setFixedTime(SPRING_DAY);
    await page.reload();
    await expect(listRows(page).locator('.muted')).toHaveText([
      /^Spring Day\./,
      /^Boat Day\./,
      /^Harvest Days\./,
      /^Lamp Night\./,
    ]);
    await expect(row(page, 'Spring Day')).toContainText('About now');
    await expect(main(page).getByText('Today', { exact: true })).toHaveCount(0);

    // On a day with no festival, no row has a tag.
    await page.clock.setFixedTime(QUIET_DAY);
    await page.reload();
    await expect(listRows(page)).toHaveCount(4);
    await expect(main(page).getByText(/^(Today|About now)$/)).toHaveCount(0);
  });

  test('is a view of the Dictionary, and the keyboard opens a note from a row', async ({
    page,
  }) => {
    await page.setViewportSize(DESKTOP);
    await open(page, '/dictionary', { day: HARVEST_DAY });

    // The view "Words" has the control, with "Words" as the current view.
    await expect(page.getByRole('searchbox', { name: 'Search words' })).toBeVisible();
    await expect(views(page).getByRole('link', { name: 'Words' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    await views(page).getByRole('link', { name: 'Culture notes' }).focus();
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(LIST);
    await expect(page).toHaveTitle('Culture notes - Other Tongue');
    // A new route puts the focus on the title. The list has one column, also on a wide screen.
    await expect(h1(page)).toBeFocused();
    await expect(page.getByRole('searchbox')).toHaveCount(0);

    // Enter opens the note from a row. "Back" puts the focus on that row.
    await row(page, 'Spring Day').focus();
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(note(SPRING));
    await expect(h1(page)).toHaveText('Spring Day');
    await expect(h1(page)).toBeFocused();
    await expect(page).toHaveTitle('Spring Day - Other Tongue');
    await page.goBack();
    await expect(page).toHaveURL(LIST);
    await expect(row(page, 'Spring Day')).toBeFocused();

    // The button of the note does the same. It is the way back: a quiet button with the back icon.
    await page.keyboard.press('Enter');
    await expect(h1(page)).toHaveText('Spring Day');
    await expectWayBack(page, button(page, 'Back to culture notes'));
    await button(page, 'Back to culture notes').focus();
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(LIST);
    await expect(row(page, 'Spring Day')).toBeFocused();

    // The other view comes back with its title in focus.
    await views(page).getByRole('link', { name: 'Words' }).click();
    await expect(page).toHaveURL('/dictionary');
    await expect(page).toHaveTitle('Dictionary - Other Tongue');
    await expect(h1(page)).toBeFocused();
    await expect(page.getByRole('searchbox', { name: 'Search words' })).toBeVisible();
  });

  test('is not there for a pack with no festival', async ({ page }) => {
    await page.setViewportSize(PHONE);
    await open(page, '/dictionary', { records: rows() });
    await expect(page.getByRole('searchbox', { name: 'Search words' })).toBeVisible();
    await expect(page.getByRole('checkbox', { name: 'Only learned words' })).toBeVisible();
    await expect(views(page)).toHaveCount(0);

    // The address of the list says so, with a way to the search page.
    await page.goto(LIST);
    await expect(main(page).getByText('The dictionary has no culture notes yet.')).toBeVisible();
    await expect(views(page)).toHaveCount(0);
    await link(page, 'Back to search').click();
    await expect(page).toHaveURL('/dictionary');

    // Settings has no group for the festivals.
    await page.goto('/settings');
    await expect(h1(page)).toHaveText('Settings');
    await expect(main(page).getByRole('heading', { name: 'Account' })).toBeVisible();
    await expect(main(page).getByRole('heading', { name: 'Festivals' })).toHaveCount(0);
  });
});

test.describe('a culture note', () => {
  test('has each part, and the audio of a greeting works with Enter and with Space', async ({
    page,
  }) => {
    await page.setViewportSize(PHONE);
    await open(page, note(HARVEST), { day: HARVEST_DAY, skin: true });

    await expect(page).toHaveTitle('Harvest Days - Other Tongue');
    await expect(h1(page)).toHaveCount(1);
    await expect(h1(page)).toHaveText('Harvest Days');
    await expect(main(page).getByText('Culture note · Festival · January')).toBeVisible();
    const head = main(page).locator('.note-name');
    await expect(head.locator('.script')).toHaveText('పంట పండుగ');
    await expect(head.locator('.script')).toHaveAttribute('lang', 'te');
    await expect(head.locator('.roman')).toHaveText('panta panduga');
    await expect(head.locator('.roman')).toHaveAttribute('lang', 'te-Latn');
    // The slot of the drawing: the app has the skin, and the setting is on.
    await expect(drawing(page)).toHaveAttribute('data-festival', SKIN);
    await expect(drawing(page)).toHaveAttribute('aria-hidden', 'true');
    // A native speaker checked this note and its name.
    await expect(main(page).getByText(NOTE_UNVERIFIED)).toHaveCount(0);

    await expect(parts(page)).toHaveText(PARTS);
    await expect(section(page, 'What it is').locator('p')).toHaveText([
      'Families fly kites from the roof on these days.',
      'They draw patterns at the door before sunrise.',
    ]);

    // Each greeting: the script, the romanization, the English and the audio.
    const greetings = section(page, 'What people say').locator('.saying');
    await expect(greetings).toHaveCount(3);
    // The cards are the items of one list, so a screen reader says their count.
    await expect(
      section(page, 'What people say').getByRole('list').getByRole('listitem'),
    ).toHaveCount(3);
    await expect(greetings.nth(0).locator('p').nth(0)).toHaveText('పండుగ శుభాకాంక్షలు');
    await expect(greetings.nth(0).locator('p').nth(1)).toHaveText('panduga shubhaakaankshalu');
    await expect(greetings.nth(0).locator('p').nth(2)).toHaveText('Festival wishes');
    await expect(greetings.nth(0)).not.toContainText('Unverified');
    await expect(greetings.nth(1)).toContainText('Unverified');
    // 2 greetings have 2 names for their 2 play controls. A greeting with no clip says so.
    await expect(main(page).getByRole('button', { name: /^Play/ })).toHaveCount(2);
    const first = button(page, PLAY_1);
    const second = button(page, PLAY_2);
    await expect(first).toHaveAccessibleDescription('Synthetic voice');
    await expect(second).toHaveAccessibleDescription('Recorded by a native speaker');
    await expect(greetings.nth(2)).toContainText('No audio for this word');
    await expect(greetings.nth(2).getByRole('button')).toHaveCount(0);
    await first.focus();
    await page.keyboard.press('Enter');
    await expect(first).toHaveAttribute('data-playing', 'true');
    await expect(first).toHaveAttribute('aria-pressed', 'true');
    await second.focus();
    await page.keyboard.press('Space');
    await expect(second).toHaveAttribute('data-playing', 'true');
    await expect(main(page).getByText('Audio is not available on this device')).toHaveCount(0);
    await expect(
      main(page).getByRole('button', { name: /^Slow all audio on this page/ }),
    ).toHaveCount(1);

    // The words that the pack has, as dictionary results. An unchecked word has its own label.
    const words = section(page, 'Words for the festival').getByRole('link');
    await expect(words).toHaveCount(2);
    await expect(words.nth(0)).toHaveAccessibleName(/గాలిపటం.*gaalipatam.*kite.*Unverified/s);
    await expect(words.nth(0)).toHaveAttribute('href', '/dictionary/te-gaalipatam');
    await expect(words.nth(1)).toHaveAccessibleName(/ముగ్గు.*muggu.*door pattern/s);
    await expect(words.nth(1)).not.toContainText('Unverified');
    await expect(
      section(page, 'Words for the festival').getByText(
        'Each word opens its page in the dictionary.',
      ),
    ).toBeVisible();

    const why = section(page, 'Why the app looks different');
    await expect(why.locator('p').first()).toHaveText(LOOK);
    await expect(why.getByRole('link')).toHaveText('Turn festival decorations off in Settings');
    await expect(why.getByRole('link')).toHaveAttribute('href', '/settings');

    await expect(section(page, 'Read it again').locator('p').first()).toHaveText(
      'This note stays in the Dictionary, under “Culture notes”. You can read it on any day of the year.',
    );
    await expect(link(page, 'All culture notes')).toHaveAttribute('href', LIST);

    expect(await repeatedNames(page)).toEqual([]);
    expect(await languageErrors(page, ROMANIZATIONS)).toEqual([]);

    // With forced colors, no festival drawing shows.
    await page.emulateMedia({ forcedColors: 'active' });
    await expect(drawing(page)).toBeHidden();
  });

  test('opens a word, the list and Settings by keyboard, and "Back" returns to its place', async ({
    page,
  }) => {
    await page.setViewportSize(PHONE);
    await open(page, LIST, { day: HARVEST_DAY, skin: true });
    await row(page, 'Harvest Days').click();
    await expect(h1(page)).toHaveText('Harvest Days');

    // A word opens its entry. "Back" puts the focus on the row of that word.
    const word = section(page, 'Words for the festival').getByRole('link').first();
    await word.focus();
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL('/dictionary/te-gaalipatam');
    await expect(h1(page)).toHaveText('గాలిపటం');
    await expect(h1(page)).toBeFocused();
    await button(page, 'Back').click();
    await expect(page).toHaveURL(note(HARVEST));
    await expect(h1(page)).toHaveText('Harvest Days');
    await expect(word).toBeFocused();

    // "All culture notes" goes back to the list that opened the note, and to its row.
    await link(page, 'All culture notes').focus();
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(LIST);
    await expect(row(page, 'Harvest Days')).toBeFocused();
    // The mark of the word was for one return: the word does not get the focus again. The note
    // shows the part that it showed before. The title has the focus if a part of it shows there,
    // and `main` has it if not (design standard, accessibility.md, "Focus", rule 12).
    await page.goForward();
    await expect(h1(page)).toHaveText('Harvest Days');
    await expect
      .poll(() =>
        page.evaluate(() => {
          const title = document.querySelector('h1')!;
          const box = document.querySelector('main')!;
          const view = box.getBoundingClientRect();
          const { top, bottom } = title.getBoundingClientRect();
          const shows = bottom > Math.max(view.top, 0) && top < Math.min(view.bottom, innerHeight);
          return document.activeElement === (shows ? title : box);
        }),
      )
      .toBe(true);
    await expect(word).not.toBeFocused();

    // The link to Settings. "Back" puts the focus on that link.
    const toSettings = link(page, 'Turn festival decorations off in Settings');
    await toSettings.focus();
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL('/settings');
    await expect(h1(page)).toHaveText('Settings');
    await page.goBack();
    await expect(page).toHaveURL(note(HARVEST));
    await expect(h1(page)).toHaveText('Harvest Days');
    await expect(toSettings).toBeFocused();

    // A note that no list opened goes to the list, and the list has no row to go back to.
    await page.goto(note(SPRING));
    await expect(h1(page)).toHaveText('Spring Day');
    await button(page, 'Back to culture notes').click();
    await expect(page).toHaveURL(LIST);
    await expect(h1(page)).toHaveText('Dictionary');
    await expect(h1(page)).toBeFocused();
  });

  test('with no greeting, has no part "What people say"', async ({ page }) => {
    await page.setViewportSize(PHONE);
    await open(page, note(LAMPS), { skin: true });

    await expect(h1(page)).toHaveText('Lamp Night');
    await expect(
      main(page).getByText('Culture note · Festival · October or November'),
    ).toBeVisible();
    // No greeting, no word, and the pack does not decorate for this festival.
    await expect(parts(page)).toHaveText(['What it is', 'Read it again']);
    await expect(main(page).getByRole('button', { name: /^(Play|Slow)/ })).toHaveCount(0);
    await expect(drawing(page)).toHaveCount(0);
    // No native speaker checked this note.
    await expect(main(page).getByText('Unverified', { exact: true })).toHaveCount(1);
    await expect(main(page).getByText(NOTE_UNVERIFIED)).toBeVisible();
    expect(await repeatedNames(page)).toEqual([]);
  });

  test('with the setting off, says that the decorations are off, and the list stays', async ({
    page,
  }) => {
    await page.setViewportSize(PHONE);
    await writeSettings(page, { festivalDecorations: false });
    await open(page, LIST, { day: HARVEST_DAY, skin: true });

    // The list and each note are open with the setting off (rule 7).
    await expect(listRows(page)).toHaveCount(4);
    await expect(row(page, 'Harvest Days')).toContainText('Today');
    await row(page, 'Harvest Days').click();
    await expect(h1(page)).toHaveText('Harvest Days');
    await expect(parts(page)).toHaveText(PARTS);

    // The fixed text takes the place of the text of the pack. The link stays.
    const why = section(page, 'Why the app looks different');
    await expect(why.locator('p').first()).toHaveText(OFF_TEXT);
    await expect(main(page).getByText(LOOK)).toHaveCount(0);
    await expect(why.getByRole('link')).toHaveText('Turn festival decorations on in Settings');
    await expect(why.getByRole('link')).toHaveAttribute('href', '/settings');
    await expect(drawing(page)).toHaveCount(0);
  });

  test('with a skin that the app does not have, has no part about the look', async ({ page }) => {
    await page.setViewportSize(PHONE);
    await open(page, note(HARVEST), { day: HARVEST_DAY });

    await expect(h1(page)).toHaveText('Harvest Days');
    await expect(parts(page)).toHaveText(PARTS.filter((part) => !part.startsWith('Why')));
    await expect(main(page).getByText(LOOK)).toHaveCount(0);
    await expect(main(page).getByRole('link', { name: /Settings/ })).toHaveCount(0);
    await expect(drawing(page)).toHaveCount(0);
  });

  test('says "not found" for an ID that the pack does not have', async ({ page }) => {
    await page.setViewportSize(PHONE);
    await open(page, note('te-fest-unknown'));

    await expect(h1(page)).toHaveText('Culture note not found');
    await expect(page).toHaveTitle('Culture note not found - Other Tongue');
    await expect(main(page).getByText('This note is not in the dictionary.')).toBeVisible();
    await link(page, 'Back to culture notes').click();
    await expect(page).toHaveURL(LIST);
    await expect(listRows(page)).toHaveCount(4);

    // The ID of a word is not the ID of a festival.
    await page.goto(note('te-muggu'));
    await expect(h1(page)).toHaveText('Culture note not found');
  });

  test('works with no network: the list, a note and its audio', async ({ page, context }) => {
    await page.setViewportSize(PHONE);
    await open(page, '/', { day: HARVEST_DAY, skin: true });
    await waitForServiceWorker(page);
    await context.setOffline(true);

    // The code of the culture notes is in the precache, and the notes are in the pack.
    await page.goto(LIST);
    await expect(listRows(page)).toHaveCount(4);
    await expect(row(page, 'Harvest Days')).toContainText('Today');
    await row(page, 'Harvest Days').click();
    await expect(h1(page)).toHaveText('Harvest Days');
    await expect(parts(page)).toHaveText(PARTS);

    // A load of the address of a note, and a clip of the pack.
    await page.goto(note(HARVEST));
    await expect(h1(page)).toHaveText('Harvest Days');
    const play = button(page, PLAY_1);
    await play.click();
    await expect(play).toHaveAttribute('data-playing', 'true');
    await expect(main(page).getByText('Audio is not available on this device')).toHaveCount(0);
  });
});

// Contrast differs between the themes, so the scan runs in both (spec section 14).
for (const colorScheme of ['light', 'dark'] as const) {
  for (const [layout, viewport] of [
    ['phone', PHONE],
    ['desktop', DESKTOP],
  ] as const) {
    test(`the list and a note have no axe violations in the ${colorScheme} theme, on a ${layout}`, async ({
      page,
    }) => {
      await page.emulateMedia({ colorScheme });
      await page.setViewportSize(viewport);
      await open(page, LIST, { day: HARVEST_DAY, skin: true });
      await expect(listRows(page)).toHaveCount(4);
      expect(await violations(page)).toEqual([]);

      await row(page, 'Harvest Days').click();
      await expect(h1(page)).toHaveText('Harvest Days');
      // The audio code is in the page before the scan.
      await expect(main(page).getByRole('button', { name: /^Play/ })).toHaveCount(2);
      expect(await violations(page)).toEqual([]);

      // The view "Words" with the control of the 2 views.
      await page.goto('/dictionary');
      await expect(views(page)).toBeVisible();
      expect(await violations(page)).toEqual([]);
    });
  }
}

test.describe('with 200% text at a width of 320 px', () => {
  test.use({ viewport: { width: 320, height: 640 } });

  /** Each word in the place of the text of `part`, with spaces: a word splits only if too wide. */
  async function expectEachWhole(page: Page, part: Locator, words: string[], screen: string) {
    await part.evaluate((element, text) => (element.textContent = text), words.join(' '));
    await expectWholeWords(page, screen, words.length);
    expect(await sideways(page), `${screen}: sideways scroll`).toEqual([]);
  }

  test('the list and a note have no sideways scroll and cut no Telugu word', async ({ page }) => {
    const words = courseWords();
    const greetings = [...new Set([...greetingWords(), ...words])];
    // The 2 widest words of the course are the name of the festival and a word of its note.
    const [first, second] = await widestFirst(page, words);
    const records = festivalRows((record) => {
      if (record.id === `${HARVEST}-name`) record.script = `${first} ${second}`;
      if (record.id === 'te-gaalipatam') record.script = first;
    });
    await open(page, LIST, { day: HARVEST_DAY, records, skin: true });

    await expect(listRows(page)).toHaveCount(4);
    await page.addStyleTag({ content: LARGE_TEXT });
    await expectWholeWords(page, 'the list', 8);
    expect(await sideways(page), 'the list: sideways scroll').toEqual([]);
    await expectEachWhole(page, row(page, 'Harvest Days').locator('.mid'), words, 'a row');

    // A new page load drops the style tag.
    await page.goto(note(HARVEST));
    await expect(h1(page)).toHaveText('Harvest Days');
    await expect(main(page).getByRole('button', { name: /^Play/ })).toHaveCount(2);
    const name = main(page).locator('.note-name .script');
    const size = () => name.evaluate((element) => parseFloat(getComputedStyle(element).fontSize));
    const normal = await size();
    expect(await sideways(page), 'a note: sideways scroll').toEqual([]);
    await expectWholeWords(page, 'a note', 8);

    await page.addStyleTag({ content: LARGE_TEXT });
    // The name is not smaller with 200% text than with 100% text.
    expect(await size()).toBeGreaterThanOrEqual(normal);
    await expectWholeWords(page, 'a note with 200% text', 8);
    expect(await sideways(page), 'a note with 200% text: sideways scroll').toEqual([]);
    // The slot of the drawing covers no text.
    const box = (await drawing(page).boundingBox())!;
    const text = (await main(page).locator('.note-name').boundingBox())!;
    expect(box.y >= text.y + text.height || box.x >= text.x + text.width).toBe(true);

    await expectEachWhole(page, name, words, 'the name of a festival');
    await expectEachWhole(
      page,
      main(page).locator('.saying .mid').first(),
      greetings,
      'a greeting',
    );
    // The name of a play control has the greeting too.
    const played = main(page).locator('.saying .audio .button [lang="te"]').first();
    const playedSize = await played.evaluate((element) =>
      parseFloat(getComputedStyle(element).fontSize),
    );
    // The script in the name is not smaller than the smallest script size with 100% text (22 px).
    expect(playedSize).toBeGreaterThanOrEqual(22);
    await expectEachWhole(page, played, greetings, 'the name of a play control');
    expect((await teluguWords(page, '.saying .audio')).split).toEqual([]);
  });
});

test('the entry of the name of a festival links to its note, and "Back" returns to the link', async ({
  page,
}) => {
  await page.setViewportSize(PHONE);
  await open(page, `/dictionary/${HARVEST}-name`);

  await expect(h1(page)).toHaveText('పంట పండుగ');
  await expect(parts(page)).toHaveText(['Meaning', 'Culture note']);
  const toNote = link(page, 'Read about Harvest Days');
  await expect(toNote).toHaveAttribute('href', note(HARVEST));
  await toNote.focus();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(note(HARVEST));
  await expect(h1(page)).toHaveText('Harvest Days');
  await expect(h1(page)).toBeFocused();

  // The way back names no list: the word opened the note.
  await expectWayBack(page, button(page, 'Back'));
  await button(page, 'Back').click();
  await expect(page).toHaveURL(`/dictionary/${HARVEST}-name`);
  await expect(toNote).toBeFocused();
  // The mark for the focus is for one return.
  await expect.poll(() => page.evaluate(() => history.state.otOpenedNote)).toBe(false);

  // A word that is not the name of a festival has no such part.
  await page.goto('/dictionary/te-muggu');
  await expect(h1(page)).toHaveText('ముగ్గు');
  await expect(parts(page)).toHaveText(['Meaning']);
});

test('Settings has the row "Culture notes", which opens the list', async ({ page }) => {
  await page.setViewportSize(PHONE);
  await open(page, '/settings', { day: QUIET_DAY });

  await expect(h1(page)).toHaveText('Settings');
  const group = main(page)
    .locator('section')
    .filter({ has: page.getByRole('heading', { level: 2, name: 'Festivals', exact: true }) });
  await expect(group.getByText('Culture notes', { exact: true })).toBeVisible();
  await expect(group.getByText('Read about each festival on any day of the year.')).toBeVisible();
  // The group "Festivals" is before the group "Account" (docs/design-standard/festivals.md).
  const groups = await main(page).getByRole('heading', { level: 2 }).allTextContents();
  expect(groups.indexOf('Festivals')).toBe(groups.indexOf('Account') - 1);

  const toList = group.getByRole('link', { name: 'Open culture notes', exact: true });
  await expect(toList).toHaveAttribute('href', LIST);
  await toList.focus();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(LIST);
  await expect(page).toHaveTitle('Culture notes - Other Tongue');
  await expect(listRows(page)).toHaveCount(4);
  await expect(h1(page)).toBeFocused();
  await expect(row(page, 'Boat Day')).toHaveAttribute('href', note(BOATS));
});
