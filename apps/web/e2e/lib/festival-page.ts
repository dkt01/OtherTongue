// What festival.spec.ts and festival-pages.spec.ts share: how a test opens a page on a festival
// day, and how it reads the festival parts of a page (docs/specs/festivals.md sections 6 and 7).
// The festivals are test data (festival-data.ts), and their skins are test skins. culture.spec.ts
// uses the 2 checks of a page that are not about a festival day: `violations` and `sideways`.
import AxeBuilder from '@axe-core/playwright';
import { expect, type BrowserContext, type Locator, type Page } from '@playwright/test';
import { h1, openHome, type Row } from './course';
import { festivalFiles, HARVEST_DAY, SKIN, skinnedRows } from './festival-data';
import { atRest } from './motion';

const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

export const root = (page: Page) => page.locator('html');
/** The festival notice: a region with the name of the festival. */
export const notice = (page: Page) => page.locator('section.fnotice');
export const lastLine = (page: Page) => page.locator('p.festline');
/** The badge on the logo tile that shows. A page can have a second logo tile that is hidden. */
export const badge = (page: Page) => page.locator('.tile svg').locator('visible=true');
export const cardDrawing = (page: Page) => page.locator('.ncard-art svg');
/** The letter of the language skin on the next-lesson card. A festival drawing takes its place. */
export const cardLetter = (page: Page) => page.locator('.ncard-art > span');
export const noticeDrawing = (page: Page) => notice(page).locator('svg.f-drawing');

export interface Options {
  /** The day of the device. */
  day?: Date;
  records?: Row[];
}

/** Installs the pack on the home page, then opens `path` on the given day. */
export async function open(
  page: Page,
  path = '/',
  { day = HARVEST_DAY, records = skinnedRows() }: Options = {},
) {
  await page.clock.setFixedTime(day);
  await openHome(page, '/', records, festivalFiles());
  await page.waitForLoadState('networkidle');
  if (path === '/') return;
  await page.goto(path);
  await expect(h1(page)).toBeVisible();
}

/**
 * Holds the drawing file of the test skin `SKIN` until `release` is called. A test that uses it
 * must block the service workers: `page.route` sees no request that a service worker answers.
 */
export async function holdDrawingFile(page: Page) {
  const file = `**/assets/${SKIN}-*.js`;
  let release!: () => void;
  const held = new Promise<void>((done) => (release = done));
  const state = { asked: 0 };
  await page.route(file, async (route) => {
    state.asked += 1;
    await held;
    await route.fallback();
  });
  return {
    /** How many times the page asked for the file. */
    asked: () => state.asked,
    /** Lets the file come, and waits for it. */
    async release() {
      const loaded = page.waitForResponse(file);
      release();
      await loaded;
    },
  };
}

/**
 * The drawing of a slot shows its symbol: the page has 1 such slot, and its symbol is in the page
 * and has a size. The check repeats until it passes, because one read is not sufficient. A change
 * of layout puts a new logo tile into the page. A read at that time can get the tile that left the
 * page, and a symbol that is not in the page has no size.
 */
export const expectDrawn = (slot: Locator, name = 'the drawing') =>
  expect
    .poll(
      () =>
        slot.locator('use').evaluateAll(
          (uses: SVGUseElement[]) =>
            uses.length === 1 &&
            uses.every((use) => {
              const box = use.getBBox();
              return box.width > 0 && box.height > 0;
            }),
        ),
      { message: name },
    )
    .toBe(true);

/** The value of a festival token on an element: empty with no festival skin. */
export const token = (at: Locator, name: string) =>
  at.evaluate((element, name) => getComputedStyle(element).getPropertyValue(name).trim(), name);

/**
 * The app comes back into view: the event that a browser sends when the learner opens the tab or
 * the app again. A test cannot hide a page, so it sends the event.
 */
export const comeBack = (page: Page, how: 'visibilitychange' | 'pageshow' = 'visibilitychange') =>
  page.evaluate((how) => {
    if (how === 'pageshow') window.dispatchEvent(new PageTransitionEvent(how, { persisted: true }));
    else document.dispatchEvent(new Event(how));
  }, how);

export interface First {
  /** `data-festival` of the root element. */
  festival: string | null;
  notices: number;
  lines: number;
  /** How many of the 3 symbols the page has, with a shape in each. */
  symbols: number;
  /** The top edge of the part, and of the notice, in CSS pixels. */
  top: number;
  noticeTop: number | null;
}

/**
 * Records what the page has in the first frame that shows a part. `parts` gives a selector for
 * each name. A part with `text` must have that text: the `h1` of a page, for example. The record
 * is made in the animation frame after the part comes: it is what the first paint of the part
 * shows. Each load of a page starts a new record.
 */
export async function watchFirst(
  target: Page | BrowserContext,
  parts: Record<string, { selector: string; text?: string }>,
) {
  await target.addInitScript((parts) => {
    const marks: Record<string, unknown> = {};
    (window as unknown as { otFirst: typeof marks }).otFirst = marks;
    const wanted = new Set(Object.keys(parts));
    (window as unknown as { otWatch: (name: string) => void }).otWatch = (name) => {
      delete marks[name];
      wanted.add(name);
    };
    const watch = new MutationObserver(() => {
      for (const name of wanted) {
        const { selector, text } = parts[name]!;
        const part = [...document.querySelectorAll(selector)].find(
          (element) => text === undefined || element.textContent?.trim() === text,
        );
        if (!part) continue;
        wanted.delete(name);
        requestAnimationFrame(() => {
          marks[name] = {
            festival: document.documentElement.dataset.festival ?? null,
            notices: document.querySelectorAll('section.fnotice').length,
            lines: document.querySelectorAll('p.festline').length,
            symbols: ['card', 'badge', 'tile'].filter(
              (slot) => document.getElementById(`f-motif-${slot}`)?.childElementCount,
            ).length,
            top: part.getBoundingClientRect().top,
            noticeTop:
              document.querySelector('section.fnotice')?.getBoundingClientRect().top ?? null,
          };
        });
      }
    });
    watch.observe(document, { childList: true, subtree: true, characterData: true });
  }, parts);
}

/**
 * Starts the record of a part of `watchFirst` again, with no load of the page: for a part that
 * went away and comes back after a change of route. Call it while the part is not in the page.
 */
export const watchAgain = (page: Page, name: string) =>
  page.evaluate(
    (name) => (window as unknown as { otWatch: (name: string) => void }).otWatch(name),
    name,
  );

/** The record of a part, after the part showed. */
export async function first(page: Page, name: string): Promise<First> {
  await page.waitForFunction(
    (name) => (window as unknown as { otFirst?: Record<string, unknown> }).otFirst?.[name],
    name,
  );
  return page.evaluate(
    (name) => (window as unknown as { otFirst: Record<string, First> }).otFirst[name]!,
    name,
  );
}

/** Records each value that `data-festival` of the root element gets. `null`: the attribute went. */
export async function watchRoot(page: Page) {
  await page.addInitScript(() => {
    const values: (string | null)[] = [];
    (window as unknown as { otFestival: typeof values }).otFestival = values;
    // The script runs before the page has its root element, so it watches the document.
    new MutationObserver((changes) => {
      if (changes.some((change) => change.target === document.documentElement))
        values.push(document.documentElement.dataset.festival ?? null);
    }).observe(document, { attributes: true, attributeFilter: ['data-festival'], subtree: true });
  });
}

export const rootValues = (page: Page) =>
  page.evaluate(() => (window as unknown as { otFestival: (string | null)[] }).otFestival);

/**
 * The place of each heading and each control that shows, by its name. `skip` is a selector of
 * parts that the test does not compare. 2 items with one name get a number.
 *
 * The name of the place "You" has the sync state, and a sync changes it for a short time: "You,
 * Syncing". A test compares 2 reads, so a read in that time gives a name that the other read does
 * not have. On a busy machine the sync is not over when the page is ready. Thus the read repeats
 * until no sync runs. The check is on the same read, so no sync can start between them.
 */
export async function places(page: Page, skip = '.no-such-part') {
  let found: Record<string, string> = {};
  await expect(async () => {
    found = await read(page, skip);
    expect(Object.keys(found).filter((name) => name.startsWith('a You, Syncing'))).toEqual([]);
  }).toPass({ timeout: 15_000 });
  return found;
}

const read = (page: Page, skip: string) =>
  page.evaluate((skip) => {
    const found: Record<string, string> = {};
    const items = document.querySelectorAll<HTMLElement>(
      'h1, h2, a[href], button, input, select, .tile',
    );
    for (const item of items) {
      if (!item.checkVisibility() || item.closest(skip)) continue;
      const box = item.getBoundingClientRect();
      if (box.width === 0 || box.height === 0) continue;
      const label =
        item.getAttribute('aria-label') ??
        (item.innerText || item.getAttribute('name') || item.className).replace(/\s+/g, ' ').trim();
      let name = `${item.tagName.toLowerCase()} ${label}`;
      for (let count = 2; name in found; count++)
        name = `${item.tagName.toLowerCase()} ${label} ${count}`;
      found[name] = [box.x, box.y, box.width, box.height]
        .map((n) => Math.round(n * 2) / 2)
        .join(' ');
    }
    return found;
  }, skip);

/** The axe violations of the page, each with its rule and its element. */
export async function violations(page: Page) {
  const found = await new AxeBuilder({ page: await atRest(page) }).withTags(TAGS).analyze();
  return found.violations.flatMap((v) => v.nodes.map((n) => `${v.id}: ${n.target.join(' ')}`));
}

/**
 * The parts that make the page scroll to the side: each element that ends after the right edge
 * of the window. Empty if the page does not scroll to the side.
 */
export const sideways = (page: Page) =>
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

/** A short wait in the page, for a check that nothing changes. A fixed day does not stop timers. */
export const pause = (page: Page, ms = 400) =>
  page.evaluate((ms) => new Promise((done) => setTimeout(done, ms)), ms);
