/**
 * The page of a component test of the day counts: the real practice store and the real event log
 * on a pretend IndexedDB, the components in the document, and the text that a screen reader
 * reads. Test code only, for TopChips.svelte.test.ts and TodayCard.svelte.test.ts.
 *
 * The test file imports 'fake-indexeddb/auto', and it gives the store of `startPage` to
 * `getPractice` with a `vi.mock`: a mock must be in the test file.
 */
import { flushSync, mount, unmount } from 'svelte';
import { vi } from 'vitest';
import { createEventLog, type EventLog } from '../lib/events/log';
import type { UserEvent } from '../lib/events/types';
import { createPracticeStore, type PracticeStore } from '../lib/practice/store.svelte';
import { seenKey, type Place } from '../lib/practice/streak';
import TopChips from '../lib/practice/TopChips.svelte';
import { LAST_SUCCESS_KEY } from '../lib/sync/engine';
import { jan, janDay, lesson, NOW, UTC } from './practice-fixtures';

/** The device of the test. `reduced`: it asks for reduced motion. */
export const device = { reduced: false };

let run = 0;
let user: string;
let log: EventLog;
let store: PracticeStore;
const cleanups: (() => void)[] = [];

/** A store on the event log of this test. It replaces the store of `startPage`. */
export function pageStore(now: () => number = () => NOW): PracticeStore {
  store = createPracticeStore({
    userId: () => user,
    dataHere: () => false,
    log: () => log,
    now,
    dayOf: UTC,
    offsetOf: () => 0,
  });
  return store;
}

/** Before each test: a new event log with a name of its own, and its store. */
export function startPage(name: string): PracticeStore {
  user = `${name}-${++run}`;
  log = createEventLog(user);
  device.reduced = false;
  vi.stubGlobal('matchMedia', () => ({ matches: device.reduced }));
  return pageStore();
}

/** Takes each component out of the page, the newest first. */
export function clear() {
  for (const cleanup of cleanups.splice(0).reverse()) cleanup();
}

/** After each test. */
export async function endPage() {
  clear();
  vi.unstubAllGlobals();
  await store.saved();
  await log.close();
}

/** Events that a pull stored, on a device that synced before. */
export async function pulled(events: UserEvent[]) {
  const db = await log.database();
  await db.events.bulkPut(events);
  await db.kv.put({ key: LAST_SUCCESS_KEY, value: '2027-01-01T00:00:00.000Z' });
}

/** The events of a device that did not end its first sync. */
export const stored = async (events: UserEvent[]) => (await log.database()).events.bulkPut(events);

/** The streak that a place saved as seen. */
export const seenOn = async (place: Place) =>
  (await (await log.database()).kv.get(seenKey(place)))?.value as object | undefined;

/** The place showed this streak before. The start is 5 January if the test gives no other. */
export const saw = async (place: Place, count: number, start = janDay(5)) =>
  (await log.database()).kv.put({ key: seenKey(place), value: { count, start } });

/** 7 practice days in December, then 6 to 10 January: 12 days, and 5 in a row. */
export const twelveDays = () => [
  ...[-20, -18, -16, -14, -12, -10, -8].map((date) => lesson(jan(date))),
  ...[6, 7, 8, 9, 10].map((date) => lesson(jan(date))),
];

/** 5 to 10 January: 6 days, and 6 in a row. */
export const sixInARow = () => [5, 6, 7, 8, 9, 10].map((date) => lesson(jan(date)));

/**
 * A new element of the page, with the component that `render` mounts in it. `clear` and `endPage`
 * take the two away.
 */
export function inPage(tag: string, render: (target: HTMLElement) => Record<string, unknown>) {
  const target = document.body.appendChild(document.createElement(tag));
  const app = render(target);
  flushSync();
  cleanups.push(() => {
    void unmount(app);
    target.remove();
  });
  return target;
}

export type ChipsProps = { content?: boolean; loads?: boolean; place?: string; waited?: boolean };

/**
 * The chips in the top bar of Learn. Its page view starts now, and it is at its start until a
 * microtask runs. `state` has the props: a test changes them.
 */
export function showChips(props: ChipsProps = {}) {
  const state = $state({ place: 'learn', content: true, loads: false, waited: false, ...props });
  const target = inPage('header', (header) => mount(TopChips, { target: header, props: state }));
  return { target, state };
}

/** What a screen reader reads: the text with no hidden part. */
export function words(element: Element | null): string | null {
  if (!element) return null;
  const copy = element.cloneNode(true) as Element;
  for (const hidden of copy.querySelectorAll('[aria-hidden="true"]')) hidden.remove();
  return copy.textContent!.replace(/\s+/g, ' ').trim();
}
