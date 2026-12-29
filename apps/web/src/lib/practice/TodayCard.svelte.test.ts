// The "Today" card of Learn on desktop, with the real practice store, the real top bar and the
// real event log on a pretend IndexedDB (docs/design-standard/components/learning.md, '"Today"
// card' and "States of the day counts"; docs/specs/practice-days.md, sections 3 and 5). A real
// browser checks the layout and the motion (e2e/practice-days.spec.ts).
import 'fake-indexeddb/auto';
import { flushSync, mount, unmount } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createEventLog, type EventLog } from '../events/log';
import type { UserEvent } from '../events/types';
import { LAST_SUCCESS_KEY } from '../sync/engine';
import { answers, jan, janDay, lesson, NOW, setting, UTC } from '../../test/practice-fixtures';
import { pageView } from './bar.svelte';
import { createPracticeStore, type PracticeStore } from './store.svelte';
import TodayCard from './TodayCard.svelte';
import TopChips from './TopChips.svelte';

const page = vi.hoisted(() => ({ store: undefined as unknown, reduced: false }));
vi.mock('./store.svelte', async (original) => ({
  ...(await original<typeof import('./store.svelte')>()),
  getPractice: () => page.store,
}));

let run = 0;
let log: EventLog;
let store: PracticeStore;
const cleanups: (() => void)[] = [];

beforeEach(() => {
  run++;
  log = createEventLog(`card-${run}`);
  store = createPracticeStore({
    userId: () => `card-${run}`,
    signedUpHere: () => false,
    log: () => log,
    now: () => NOW,
    dayOf: UTC,
    offsetOf: () => 0,
  });
  page.store = store;
  page.reduced = false;
  vi.stubGlobal('matchMedia', () => ({ matches: page.reduced }));
});

afterEach(async () => {
  for (const cleanup of cleanups.splice(0).reverse()) cleanup();
  vi.unstubAllGlobals();
  await store.saved();
  await log.close();
});

/** Events that a pull stored, on a device that synced before. */
async function pulled(events: UserEvent[]) {
  const db = await log.database();
  await db.events.bulkPut(events);
  await db.kv.put({ key: LAST_SUCCESS_KEY, value: '2027-01-01T00:00:00.000Z' });
}

const seenOn = async (place: 'card' | 'bar') =>
  (await (await log.database()).kv.get(`streakSeen:${place}`))?.value as object | undefined;

/** The card showed 5 in a row from 5 January. */
const sawFive = async (start = janDay(5)) =>
  (await log.database()).kv.put({ key: 'streakSeen:card', value: { count: 5, start } });

/** 7 practice days in December, then 6 to 10 January: 12 days, and 5 in a row. */
const twelveDays = () => [
  ...[-20, -18, -16, -14, -12, -10, -8].map((date) => lesson(jan(date))),
  ...[6, 7, 8, 9, 10].map((date) => lesson(jan(date))),
];
const sixInARow = () => [5, 6, 7, 8, 9, 10].map((date) => lesson(jan(date)));

function attach(remove: () => void, target: Element) {
  cleanups.push(() => {
    remove();
    target.remove();
  });
}

/** The top bar of Learn: its page view starts now, and it is at its start until a microtask runs. */
function renderBar() {
  const target = document.body.appendChild(document.createElement('header'));
  const state = $state({ place: 'learn', content: true, loads: false, waited: false });
  const app = mount(TopChips, { target, props: state });
  flushSync();
  attach(() => void unmount(app), target);
  return { target, state };
}

/** The card, in the side column of Learn. */
function renderCard(props = { inReview: 44, done: 21, total: 127 }) {
  const target = document.body.appendChild(document.createElement('div'));
  const app = mount(TodayCard, { target, props });
  flushSync();
  attach(() => void unmount(app), target);
  return target;
}

/**
 * The top bar and the card come into the page with no microtask between them, as a page view of
 * Learn starts.
 */
function renderLearn(props?: Parameters<typeof renderCard>[0]) {
  const bar = renderBar();
  return { bar: bar.target, state: bar.state, card: renderCard(props) };
}

/** What a screen reader reads: the text with no hidden part. */
function words(element: Element | null): string | null {
  if (!element) return null;
  const copy = element.cloneNode(true) as Element;
  for (const hidden of copy.querySelectorAll('[aria-hidden="true"]')) hidden.remove();
  return copy.textContent!.replace(/\s+/g, ' ').trim();
}

const day = (target: Element) => target.querySelector('.row.day');
const goal = (target: Element) => target.querySelector('.row.goal');
const last = (target: Element) => target.querySelector('.last');

/** The end of the motion: the new number moves longest. */
function endMotion(target: Element) {
  target.querySelector('.in')!.dispatchEvent(new Event('animationend', { bubbles: true }));
  flushSync();
}

const BOTH = () => [
  ...twelveDays(),
  ...answers(14, jan(10, 9)),
  setting(jan(1), { dailyGoal: 20 }),
];

describe('the card', () => {
  it('has the title, the goal row, the day row and the last line, in this order', async () => {
    await pulled(BOTH());
    await store.read();
    const { card } = renderLearn();
    const section = card.querySelector('section')!;
    expect([...section.children].map((part) => words(part))).toEqual([
      'Today',
      '14 of 20 answers today',
      '12 days practiced, 5 in a row',
      '44 items in review, 21 of 127 lessons done',
    ]);
    // The accessible name of the card is its title.
    const title = section.querySelector('h2')!;
    expect(section.getAttribute('aria-labelledby')).toBe(title.id);
    expect(title.id).not.toBe('');
  });

  it('shows the numbers of the chips (rule 2)', async () => {
    await pulled(BOTH());
    await store.read();
    const { bar, card } = renderLearn();
    expect(words(day(card))).toBe(words(bar.querySelector('.day')));
    expect(words(goal(card))).toBe(words(bar.querySelector('.goal')));
  });

  it('has no control, no name of its own and no live region', async () => {
    await pulled(BOTH());
    await store.read();
    const { card } = renderLearn();
    expect(
      card.querySelector('a, button, [tabindex], [role], [aria-label], [aria-live], [title]'),
    ).toBeNull();
    // The ring and the flower are decorations.
    for (const drawing of card.querySelectorAll('svg')) {
      expect(drawing.getAttribute('aria-hidden')).toBe('true');
    }
    expect(card.querySelectorAll('svg')).toHaveLength(2);
  });

  it('has a comma that is not in view between the 2 facts, with no space before it', async () => {
    await pulled(twelveDays());
    await store.read();
    const { card } = renderLearn();
    expect(day(card)!.textContent).toMatch(/practiced,/);
    expect(day(card)!.querySelector('.comma')!.textContent).toBe(',');
    // The streak is the third line of the day row, and it is not a row.
    expect(card.querySelectorAll('.row')).toHaveLength(1);
    expect(day(card)!.querySelector('.k')!.textContent!.replace(/\s+/g, ' ').trim()).toBe(
      '5 in a row',
    );
  });

  it('has the singular for 1 day, and "1 in a row" on the first day', async () => {
    await pulled([lesson(jan(10))]);
    await store.read();
    const { card } = renderLearn({ inReview: 1, done: 1, total: 127 });
    expect(words(day(card))).toBe('1 day practiced, 1 in a row');
    expect(words(last(card))).toBe('1 item in review, 1 of 127 lessons done');
  });

  it('has 2 lines in the day row before the next practice: no zero and no other text (row 5)', async () => {
    await pulled([lesson(jan(7)), lesson(jan(8))]);
    await store.read();
    const { card } = renderLearn({ inReview: 3, done: 2, total: 127 });
    expect(words(day(card))).toBe('2 days practiced');
    expect(day(card)!.querySelector('.k, .comma')).toBeNull();
    expect(day(card)!.textContent).not.toMatch(/row|0/);
    expect(await seenOn('card')).toBeUndefined();
  });

  it('does not limit the answers to the goal, and the ring is full then (row 78)', async () => {
    await pulled([...answers(22, jan(10, 9)), setting(jan(1), { dailyGoal: 20 })]);
    await store.read();
    const { card } = renderLearn();
    expect(words(goal(card))).toBe('22 of 20 answers today');
    const [fill, full] = card.querySelector('.fill')!.getAttribute('stroke-dasharray')!.split(' ');
    expect(fill).toBe(full);
  });
});

describe('a row that does not show', () => {
  it('with the goal Off, the card has only the day row', async () => {
    await pulled([...twelveDays(), ...answers(14, jan(10, 9))]);
    await store.read();
    const { card } = renderLearn();
    expect(goal(card)).toBeNull();
    expect(card.querySelector('.ring')).toBeNull();
    expect(words(day(card))).toBe('12 days practiced, 5 in a row');
  });

  it('with 0 answers today, the card has no goal row and no empty ring (row 79)', async () => {
    await pulled([lesson(jan(9)), setting(jan(1), { dailyGoal: 20 })]);
    await store.read();
    const { card } = renderLearn();
    expect(goal(card)).toBeNull();
    expect(card.querySelector('.ring')).toBeNull();
    expect(card.textContent).not.toMatch(/\b0\b/);
  });

  it('with "Show the day count" off, the card has only the goal row', async () => {
    await pulled(BOTH());
    await store.read();
    const { card } = renderLearn();
    void store.setShowDayCount(false);
    flushSync();
    expect(day(card)).toBeNull();
    expect(card.querySelector('.day-flower')).toBeNull();
    expect(words(goal(card))).toBe('14 of 20 answers today');
  });

  it('with each part off, there is no card and no empty box', async () => {
    await pulled(BOTH());
    await store.read();
    const { card } = renderLearn();
    void store.setShowDayCount(false);
    void store.setDailyGoal(0);
    flushSync();
    expect(card.children).toHaveLength(0);
    expect(card.textContent!.trim()).toBe('');
  });

  it('for a new learner, there is no card and nothing is saved (row 1)', async () => {
    await pulled([]);
    await store.read();
    const { card } = renderLearn({ inReview: 0, done: 0, total: 127 });
    expect(card.children).toHaveLength(0);
    expect(await seenOn('card')).toBeUndefined();
  });
});

describe('the last line', () => {
  it('has no fact for a count of 0', async () => {
    await pulled(twelveDays());
    await store.read();
    const { card } = renderLearn({ inReview: 0, done: 21, total: 127 });
    expect(words(last(card))).toBe('21 of 127 lessons done');
    expect(last(card)!.textContent).not.toMatch(/·|,/);
  });

  it('is not there if each of its counts is 0', async () => {
    await pulled(twelveDays());
    await store.read();
    const { card } = renderLearn({ inReview: 0, done: 0, total: 127 });
    expect(last(card)).toBeNull();
    expect(card.querySelector('section')!.children).toHaveLength(2);
  });

  it('has a middle dot in view that a screen reader does not read', async () => {
    await pulled(twelveDays());
    await store.read();
    const { card } = renderLearn();
    const dot = last(card)!.querySelector('[aria-hidden="true"]')!;
    expect(dot.textContent).toBe('·');
    // The dot stays with the first fact when the line breaks.
    expect(dot.closest('.fact')!.textContent).toMatch(/^\s*44 items in review/);
  });
});

describe('the page view of the top bar', () => {
  it('is live with ready counts, and not live before the first sync ends (row 96)', async () => {
    const db = await log.database();
    await db.events.bulkPut([lesson(jan(10))]);
    await store.read();
    renderBar();
    // Home.svelte shows no card in a page view that is not live (`todayCardNow` of load.ts).
    expect(pageView.live).toBe(false);
    expect(store.view.card).toBe(false);
  });

  it('is not live if the code of the chips came after the content, so that page view has no card', async () => {
    await pulled(twelveDays());
    await store.read();
    const target = document.body.appendChild(document.createElement('header'));
    const app = mount(TopChips, {
      target,
      props: { place: 'learn', content: true, loads: true, waited: true },
    });
    flushSync();
    attach(() => void unmount(app), target);
    expect(pageView.live).toBe(false);
    expect(store.view.card).toBe(true);
  });
});

describe('the motion of the streak on the card', () => {
  it('shows the old number of a rise only while it moves, hidden from a screen reader (row 87)', async () => {
    await pulled(sixInARow());
    await sawFive();
    await store.read();
    const { card } = renderLearn();
    const old = card.querySelector('.out')!;
    expect(old.textContent).toBe('5');
    expect(old.getAttribute('aria-hidden')).toBe('true');
    expect(card.querySelector('.in')!.textContent).toBe('6');
    expect(day(card)!.classList.contains('rise')).toBe(true);
    // The text for a screen reader has the new count from the first paint.
    expect(words(day(card))).toBe('6 days practiced, 6 in a row');
    // The card saves the streak at once, for its own place. It does not wait for the motion.
    await store.saved();
    expect(await seenOn('card')).toEqual({ count: 6, start: janDay(5) });

    endMotion(card);
    expect(card.querySelector('.out, .in, .box')).toBeNull();
    expect(card.textContent).not.toContain('5');
    expect(day(card)!.classList.contains('rise')).toBe(false);
    expect(words(day(card))).toBe('6 days practiced, 6 in a row');
  });

  it('takes the old number away when the browser cancels the motion, on the card and in the top bar', async () => {
    await pulled(sixInARow());
    await sawFive();
    await (
      await log.database()
    ).kv.put({ key: 'streakSeen:bar', value: { count: 5, start: janDay(5) } });
    await store.read();
    const { bar, card } = renderLearn();
    expect(card.querySelector('.out')!.textContent).toBe('5');
    expect(bar.querySelector('.old')!.textContent).toBe('5');

    // The device starts to ask for reduced motion while the numbers move. The browser then
    // cancels each motion, and no motion gets its end.
    for (const part of [card.querySelector('.in')!, bar.querySelector('.small-flower')!]) {
      part.dispatchEvent(new Event('animationcancel', { bubbles: true }));
    }
    flushSync();
    expect(card.querySelector('.out, .in, .box')).toBeNull();
    expect(bar.querySelector('.old, .new, .box')).toBeNull();
    expect(card.textContent).not.toContain('5');
    expect(bar.textContent).not.toContain('5');
    expect(words(day(card))).toBe('6 days practiced, 6 in a row');
    expect(words(bar.querySelector('.day'))).toBe('6 days practiced, 6 in a row');
  });

  it('plays in its own place: the top bar showed this count before, and the card did not', async () => {
    await pulled(sixInARow());
    await sawFive();
    await (
      await log.database()
    ).kv.put({ key: 'streakSeen:bar', value: { count: 6, start: janDay(5) } });
    await store.read();
    const { bar, card } = renderLearn();
    expect(bar.querySelector('.old, .box')).toBeNull();
    expect(day(card)!.classList.contains('rise')).toBe(true);
  });

  it('with reduced motion, never has the old number in the markup (rows 62 and 88)', async () => {
    page.reduced = true;
    await pulled(sixInARow());
    await sawFive();
    await store.read();
    const { card } = renderLearn();
    expect(card.querySelector('.out, .in, .box')).toBeNull();
    expect(card.textContent).not.toContain('5');
    expect(day(card)!.className).not.toMatch(/rise|enter/);
    expect(words(day(card))).toBe('6 days practiced, 6 in a row');
    // The count is saved as shown, so the motion does not play later.
    await store.saved();
    expect(await seenOn('card')).toEqual({ count: 6, start: janDay(5) });
  });

  it('after a break, only the 1 comes in: no element has the old count (row 52)', async () => {
    // 5 in a row from 3 January, then no practice on 8 and 9 January.
    await pulled([3, 4, 5, 6, 7, 10].map((date) => lesson(jan(date))));
    await sawFive(janDay(3));
    await store.read();
    const { card } = renderLearn({ inReview: 0, done: 0, total: 127 });
    expect(day(card)!.classList.contains('enter')).toBe(true);
    expect(card.querySelector('.out')).toBeNull();
    expect(card.querySelector('.in')!.textContent).toBe('1');
    expect(words(day(card))).toBe('6 days practiced, 1 in a row');
    // Not in view, not in the markup, not in a name and not in a live region.
    expect(card.textContent).not.toContain('5');
    // The petals of the flower have angles with the digit 5, and the ID of the title has a
    // number. So the test takes them away.
    const copy = card.cloneNode(true) as Element;
    copy.querySelector('.day-flower')!.remove();
    copy.querySelector('section')!.removeAttribute('aria-labelledby');
    copy.querySelector('h2')!.removeAttribute('id');
    expect(copy.innerHTML).not.toMatch(/\b5\b/);
    expect(card.querySelector('[aria-label], [title], [aria-live], [role]')).toBeNull();
  });

  it('plays one time: the next page view shows the count with no motion (row 60)', async () => {
    await pulled(sixInARow());
    await sawFive();
    await store.read();
    renderLearn();
    for (const cleanup of cleanups.splice(0).reverse()) cleanup();
    const { card } = renderLearn();
    expect(card.querySelector('.out, .in, .box')).toBeNull();
    expect(day(card)!.className).not.toMatch(/rise|enter/);
    expect(words(day(card))).toBe('6 days practiced, 6 in a row');
  });

  it('does not play for a card that comes later in its page view, and the count is saved as seen', async () => {
    await pulled(sixInARow());
    await sawFive();
    await store.read();
    renderBar();
    // A later microtask: the window got wide, so the side column is new in this page view.
    await Promise.resolve();
    const card = renderCard();
    expect(words(day(card))).toBe('6 days practiced, 6 in a row');
    expect(card.querySelector('.out, .in, .box')).toBeNull();
    expect(day(card)!.className).not.toMatch(/rise|enter/);
    await store.saved();
    expect(await seenOn('card')).toEqual({ count: 6, start: janDay(5) });
  });

  it('shows a count that changes in view with no motion, and saves it as seen (row 61)', async () => {
    await pulled([8, 9, 10].map((date) => lesson(jan(date))));
    await store.read();
    const { card } = renderLearn();
    endMotion(card);
    expect(words(day(card))).toBe('3 days practiced, 3 in a row');

    // A sync brought practice on 7 January, and the store read the events again.
    await pulled([lesson(jan(7))]);
    await store.read();
    flushSync();
    expect(words(day(card))).toBe('4 days practiced, 4 in a row');
    expect(card.querySelector('.out, .in, .box')).toBeNull();
    expect(day(card)!.className).not.toMatch(/rise|enter/);
    await store.saved();
    expect(await seenOn('card')).toEqual({ count: 4, start: janDay(7) });
  });
});
