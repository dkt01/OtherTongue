/**
 * Helpers for the lesson player tests. The lesson is the engine fixture, with English text added.
 * It is test data, not course content.
 */
import { createHash } from 'node:crypto';
import AxeBuilder from '@axe-core/playwright';
import { expect, type Page } from '@playwright/test';
import { DOUBLE_PRESS_MS } from '../../src/lib/player/press';
import type { Lesson } from '../../src/lib/lesson/types';
import type { LoadedLesson, PlayerRecord } from '../../src/lib/player/types';
import { lesson, records } from '../../src/test/lesson-fixtures';
import { motionEnd } from './motion';
import { fakeSpeech, type SpeechMode } from './speech';
import { E2E_USER_DB } from './signed-in';

const MEANINGS: Record<string, string> = {
  'te-amma': 'mother',
  'te-akka': 'older sister',
  'te-anna': 'older brother',
  'te-kaalu': 'leg',
  'te-kannu': 'eye',
  'te-akshara-a': 'the letter a',
};

export const LESSON_ID = lesson.id;

export const fixture: LoadedLesson = {
  lesson,
  records: records.map((record): PlayerRecord =>
    record.type === 'note'
      ? { ...record, text_en: 'Family words. This note is test text.' }
      : { ...record, gloss_en: [MEANINGS[record.id]!] },
  ),
};

/** Longer than the double-press guard of the player. */
export const PAUSE_MS = DOUBLE_PRESS_MS + 20;

// Higher than any real pack, so that an update from the preview server cannot replace it. Each
// install takes the next number, because the app skips a version that it already has.
let packVersion = 1_000_000;

/** The lesson as `pack.json` has it: no `type` and no `language`. */
const packLesson = ({ id, strand, title_en, new_items, steps }: Lesson, draft: boolean) => ({
  id,
  strand,
  title_en,
  new_items,
  steps,
  draft,
});

/** A pack as the server has it. `files` are base64, because a script of a page takes only JSON. */
interface ServedPack {
  version: number;
  manifest: string;
  pack: string;
  files: Record<string, string>;
}

/**
 * Runs in the page: `fetch` answers the pack requests itself. A route of Playwright does not do
 * this job. In WebKit it does not see the requests of a page that a service worker controls, and
 * the worker of the app takes control at any time of a first visit (bead OtherTongue-gm6r).
 * `serveCourse` (course.ts) uses it too. With no network (`navigator.onLine` is false), the request
 * goes to the real `fetch`, so an offline test gets no pack from here.
 */
export function servePack({ version, manifest, pack, files }: ServedPack) {
  const network = window.fetch.bind(window);
  window.fetch = async (input, init) => {
    const url = new URL(input instanceof Request ? input.url : input, location.href);
    if (!navigator.onLine || !url.pathname.startsWith('/packs/te-core/')) {
      return network(input, init);
    }
    const file = Object.keys(files).find((path) => url.pathname.endsWith(`/${version}/${path}`));
    if (!file) return new Response(url.pathname.endsWith('manifest.json') ? manifest : pack);
    const bytes = Uint8Array.from(atob(files[file]!), (c) => c.charCodeAt(0));
    return new Response(bytes, { headers: { 'Content-Type': 'audio/wav' } });
  };
}

/**
 * Serves `data` as a content pack, and lets the app install it in a tab of its own. `earlier` are
 * more lessons of the pack, with the same draft flag.
 */
async function installLesson(
  page: Page,
  { lesson, records, draft = false }: Omit<LoadedLesson, 'dueReviews'>,
  earlier: Lesson[],
  files: Record<string, Buffer>,
) {
  // `pack.json` has no `type` on tracks, units, lessons and notes.
  const items = records.filter((record) => record.type !== 'note');
  const version = ++packVersion;
  const pack = JSON.stringify({
    packId: 'te-core',
    version,
    schemaVersion: 1,
    items,
    tracks: [{ id: 'te-track-core', title_en: 'Core', units: ['te-unit-test'] }],
    units: [
      { id: 'te-unit-test', title_en: 'Unit', lessons: [...earlier, lesson].map((l) => l.id) },
    ],
    lessons: [...earlier, lesson].map((each) => packLesson(each, draft)),
    notes: records.filter((record) => record.type === 'note'),
  });
  const manifest = JSON.stringify({
    packId: 'te-core',
    version,
    schemaVersion: 1,
    minAppVersion: '0.1.0',
    byteLength: Buffer.byteLength(pack),
    sha256: createHash('sha256').update(pack).digest('hex'),
    itemCount: items.length,
    files: Object.entries(files).map(([path, body]) => ({
      path,
      byteLength: body.length,
      sha256: createHash('sha256').update(body).digest('hex'),
    })),
  });
  const tab = await page.context().newPage();
  await tab.addInitScript(servePack, {
    version,
    manifest,
    pack,
    files: Object.fromEntries(
      Object.entries(files).map(([path, body]) => [path, body.toString('base64')]),
    ),
  });
  await tab.goto('/');
  // Wait for the installer itself, not for its result under a time limit: a failed install gives
  // its own error here. The app tries only one time at its start, so a poll after that try could
  // never pass. The install of the app start takes the same lock, so one of the two does the work.
  await tab.evaluate(async () => (await window.otPacks!()).installLatestPack('te-core'));
  expect(await activeVersion(tab)).toBe(version);
  await tab.close();
}

/**
 * Reads one object store with plain IndexedDB: the row of `key`, or all rows with no key. The read
 * waits for a write that is in progress.
 */
function readStore<T>(page: Page, database: string, store: string, key?: string) {
  return page.evaluate(
    async ({ database, store, key }) => {
      const wait = <R>(request: IDBRequest<R>) =>
        new Promise<R>((resolve, reject) => {
          request.onsuccess = () => resolve(request.result);
          request.onerror = () => reject(request.error);
        });
      const db = await wait(indexedDB.open(database));
      const rows = db.transaction(store).objectStore(store);
      const result: unknown = await wait(key === undefined ? rows.getAll() : rows.get(key));
      db.close();
      return result;
    },
    { database, store, key },
  ) as Promise<T>;
}

/** The version that the active-pack pointer names. */
async function activeVersion(page: Page) {
  // The hook resolves after the app made its pack database.
  await page.evaluate(async () => void (await window.otPacks!()));
  const row = await readStore<{ version: number } | undefined>(
    page,
    'ot-content',
    'activePacks',
    'te-core',
  );
  return row?.version;
}

/** Writes settings with plain IndexedDB. Dexie version 1 is IndexedDB version 10. */
export async function writeSettings(page: Page, settings: Record<string, unknown>) {
  const tab = await page.context().newPage();
  await tab.goto('/');
  await tab.evaluate(async (settings) => {
    const request = indexedDB.open('ot-settings', 10);
    request.onupgradeneeded = () => {
      request.result.createObjectStore('kv', { keyPath: 'key' });
    };
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const write = db.transaction('kv', 'readwrite');
    for (const [name, value] of Object.entries(settings)) {
      write.objectStore('kv').put({ key: `setting:${name}`, value });
    }
    await new Promise((resolve) => (write.oncomplete = resolve));
    db.close();
  }, settings);
  await tab.close();
}

/**
 * Installs the fixture lesson and opens it. `files` are the pack files by path. `voice` says if the pretend device has a Telugu voice,
 * and `speech` how it speaks. `checked: false` leaves the voice check to do. `notice: true`
 * leaves the letter-names notice to answer. `data` replaces the fixture, under the same ID.
 * `earlier` adds more lessons to the pack.
 */
export async function openLesson(
  page: Page,
  {
    voice = true,
    data = fixture,
    speech = 'works',
    checked = true,
    earlier = [],
    notice = false,
    files = {},
  }: {
    voice?: boolean;
    data?: LoadedLesson;
    speech?: SpeechMode;
    checked?: boolean;
    earlier?: Lesson[];
    notice?: boolean;
    files?: Record<string, Buffer>;
  } = {},
) {
  await installLesson(page, data, earlier, files);
  const settings = {
    ...(checked && { voiceCheck: { voiceURI: 'test', answer: 'yes' } }),
    ...(!notice && { letterNamesNoticeSeen: true }),
  };
  if (Object.keys(settings).length > 0) await writeSettings(page, settings);
  await fakeSpeech(page, voice ? 'te-IN' : 'en-US', speech);
  await page.goto(`/lesson/${LESSON_ID}`);
}

export const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });

export async function press(page: Page, name: string) {
  await page.waitForTimeout(PAUSE_MS);
  await button(page, name).click();
}

export const heading = (page: Page) => page.getByRole('heading', { level: 1 });

/** The heading of the result, in the action bar. The player moves the focus to it. */
export const resultHeading = (page: Page) =>
  page.locator('.abar').getByRole('heading', { level: 2 });

/**
 * The box of each line of the words of the result heading, in the viewport. A box has only the
 * text of the heading: the round mark and the small flower are not in it.
 */
export const resultWords = (page: Page) =>
  resultHeading(page).evaluate((title) => {
    const lines: { left: number; top: number; right: number; bottom: number }[] = [];
    const texts = document.createTreeWalker(title, NodeFilter.SHOW_TEXT);
    const range = document.createRange();
    // Each text node that has words: the last word can be in its own span.
    for (let text = texts.nextNode(); text; text = texts.nextNode()) {
      if (!text.textContent?.trim()) continue;
      range.selectNodeContents(text);
      for (const part of range.getClientRects()) {
        if (part.width <= 0) continue;
        const line = lines.at(-1);
        const middle = (part.top + part.bottom) / 2;
        if (line && middle > line.top && middle < line.bottom) {
          line.left = Math.min(line.left, part.left);
          line.top = Math.min(line.top, part.top);
          line.right = Math.max(line.right, part.right);
          line.bottom = Math.max(line.bottom, part.bottom);
        } else {
          lines.push({ left: part.left, top: part.top, right: part.right, bottom: part.bottom });
        }
      }
    }
    if (lines.length === 0) throw new Error('The result heading has no words.');
    return lines.map(({ left, top, right, bottom }) => ({
      x: left,
      y: top,
      width: right - left,
      height: bottom - top,
    }));
  });

export const radio = (page: Page, name: string) => page.getByRole('radio', { name, exact: true });

/**
 * On the matching step of the fixture lesson (step 5): selects the meaning of each Telugu word.
 * After "Check", each pair is then right on the first try.
 */
export async function matchPairs(page: Page) {
  const pairs = { అమ్మ: 'mother', అక్క: 'older sister', అన్న: 'older brother' };
  for (const [word, meaning] of Object.entries(pairs)) {
    await page.getByRole('combobox', { name: word, exact: true }).selectOption({ label: meaning });
  }
}

/** The result list of a pick step, and one line of it. */
export const choices = (page: Page) => page.getByRole('list', { name: 'Choices' });
export const choice = (page: Page, text: string) =>
  choices(page).getByRole('listitem').filter({ hasText: text });

const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

/**
 * Fails on an axe violation. `screen` names the screen in the message. `disabled` are rules that
 * this run does not check: the caller says why.
 */
export async function scan(page: Page, screen: string, disabled: string[] = []) {
  // A part that fades in has less contrast than at rest.
  await motionEnd(page);
  const results = await new AxeBuilder({ page }).withTags(TAGS).disableRules(disabled).analyze();
  const violations = results.violations.flatMap((v) =>
    v.nodes.map((node) => `${screen}: ${v.id}: ${node.target.join(' ')} (${v.helpUrl})`),
  );
  expect(violations).toEqual([]);
}

export async function expectStep(page: Page, number: number, title: string | RegExp) {
  await expect(page.locator('header')).toContainText(`Step ${number} of 7`);
  await expect(heading(page)).toHaveText(title);
}

/** The "New words" step of the fixture lesson shows this many words, one on each screen. */
export const WORDS = 3;

/** The line beside the step dots of a "New words" step, for example "Word 2 of 3". */
export const wordPlace = (page: Page) => page.locator('.wpager');

/**
 * Goes through a "New words" step from its first word, and leaves the step. The step has `count`
 * words, one on each screen. `onWord` runs on each word.
 */
export async function passWords(
  page: Page,
  count = WORDS,
  onWord: () => Promise<void> = async () => {},
) {
  for (let word = 1; word <= count; word += 1) {
    // A step with one word has no dots.
    if (count > 1) await expect(wordPlace(page)).toHaveText(`Word ${word} of ${count}`);
    await onWord();
    await press(page, word < count ? 'Next word' : 'Continue');
  }
}

/** The buttons that leave a typed step with an open retype, with no retype typed. */
export const PASS_RETYPE = ['Check', 'Continue without typing'];

export async function passRetype(page: Page) {
  for (const name of PASS_RETYPE) await press(page, name);
}

/**
 * From the start screen to the end screen, with no answer given.
 * `onScreen` runs on each step, on each word of the "New words" step, and on the end screen.
 */
export async function finishLesson(page: Page, onScreen: () => Promise<void> = async () => {}) {
  const step = async (number: number, title: string) => {
    await expectStep(page, number, title);
    await onScreen();
  };
  await press(page, 'Start lesson');
  await expectStep(page, 1, 'New words');
  await passWords(page, WORDS, onScreen);
  await step(2, 'Note');
  await press(page, 'Continue');
  await step(3, 'Choose the meaning');
  await press(page, 'Show answer');
  await press(page, 'Continue');
  await step(4, 'Listen, then choose the word');
  await press(page, 'Skip this step');
  await step(5, 'Match the pairs');
  await press(page, 'Show answer');
  await press(page, 'Continue');
  await step(6, 'Type the word');
  await press(page, 'Show answer');
  await passRetype(page);
  await step(7, 'Trace the letter a');
  await press(page, 'Done');
  await expect(heading(page)).toHaveText('Lesson complete');
  await onScreen();
}

/** Goes from the start screen to step `number`, by the shortest way. */
export async function goToStep(page: Page, number: number, total = 7) {
  await press(page, 'Start lesson');
  const ways = [
    // The 3 words of the "New words" step.
    ['Next word', 'Next word', 'Continue'],
    ['Continue'],
    ['Show answer', 'Continue'],
    ['Skip this step'],
    ['Show answer', 'Continue'],
    ['Show answer', ...PASS_RETYPE],
  ];
  for (const names of ways.slice(0, number - 1)) {
    for (const name of names) await press(page, name);
  }
  await expect(page.locator('header')).toContainText(`Step ${number} of ${total}`);
}

/** The stored events, read with plain IndexedDB. */
export async function storedEvents(page: Page) {
  const rows = await readStore<{ id: string; type: string; payload: Record<string, string> }[]>(
    page,
    E2E_USER_DB,
    'events',
  );
  // UUIDv7 IDs sort in the order of the appends.
  return rows.sort((a, b) => (a.id < b.id ? -1 : 1));
}

/** A stored setting, read with plain IndexedDB. */
export async function storedSetting(page: Page, name: string) {
  const row = await readStore<{ value: unknown } | undefined>(
    page,
    'ot-settings',
    'kv',
    `setting:${name}`,
  );
  return row?.value;
}

export const reviews = async (page: Page) =>
  (await storedEvents(page))
    .filter((e) => e.type === 'srs.reviewed')
    .map((e) => `${e.payload.quizType} ${e.payload.itemRef} ${e.payload.grade}`);
