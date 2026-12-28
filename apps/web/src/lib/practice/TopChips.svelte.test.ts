// The chips of the top bar, with the real practice store and the real event log on a pretend
// IndexedDB (docs/design-standard/components/learning.md, "Day chip", "Goal chip" and "States of
// the day counts"; docs/specs/practice-days.md, sections 3, 5 and 8). A real browser checks the
// layout and the motion (e2e/practice-days.spec.ts).
import 'fake-indexeddb/auto';
import { flushSync, mount, unmount } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createEventLog, type EventLog } from '../events/log';
import type { UserEvent } from '../events/types';
import { LAST_SUCCESS_KEY } from '../sync/engine';
import { syncStore } from '../sync/store.svelte';
import { answers, jan, janDay, lesson, NOW, setting, UTC } from '../../test/practice-fixtures';
import { noteView } from './bar.svelte';
import { createPracticeStore, type PracticeStore } from './store.svelte';
import TopChips from './TopChips.svelte';

const page = vi.hoisted(() => ({ store: undefined as unknown, reduced: false }));
vi.mock('./store.svelte', async (original) => ({
  ...(await original<typeof import('./store.svelte')>()),
  getPractice: () => page.store,
}));

let run = 0;
let log: EventLog;
let store: PracticeStore;
let cleanup = () => {};

beforeEach(() => {
  run++;
  log = createEventLog(`chips-${run}`);
  store = createPracticeStore({
    userId: () => `chips-${run}`,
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
  cleanup();
  cleanup = () => {};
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

const seenInBar = async () =>
  (await (await log.database()).kv.get('streakSeen:bar'))?.value as object | undefined;

/** 7 practice days in December, then 6 to 10 January: 12 days, and 5 in a row. */
const twelveDays = () => [
  ...[-20, -18, -16, -14, -12, -10, -8].map((date) => lesson(jan(date))),
  ...[6, 7, 8, 9, 10].map((date) => lesson(jan(date))),
];

type Props = { content?: boolean; loads?: boolean; place?: string; waited?: boolean };

function render(props: Props = {}) {
  const target = document.body.appendChild(document.createElement('header'));
  const state = $state({ place: 'learn', content: true, loads: false, waited: false, ...props });
  const app = mount(TopChips, { target, props: state });
  flushSync();
  cleanup = () => {
    void unmount(app);
    target.remove();
  };
  return { target, state };
}

/** What a screen reader reads: the text with no hidden part. */
function words(element: Element | null): string | null {
  if (!element) return null;
  const copy = element.cloneNode(true) as Element;
  for (const hidden of copy.querySelectorAll('[aria-hidden="true"]')) hidden.remove();
  return copy.textContent!.replace(/\s+/g, ' ').trim();
}

const day = (target: Element) => target.querySelector('.day');
const goal = (target: Element) => target.querySelector('.goal');

/** The end of the motion: the flower moves longest. */
function endMotion(target: Element) {
  target
    .querySelector('.small-flower')!
    .dispatchEvent(new Event('animationend', { bubbles: true }));
  flushSync();
}

describe('the day chip', () => {
  it('has the days practiced and then the streak, as text', async () => {
    await pulled(twelveDays());
    await store.read();
    const { target } = render();
    expect(words(day(target))).toBe('12 days practiced, 5 in a row');
    // No space is before the comma, and the comma is not in view.
    expect(day(target)!.textContent).toMatch(/practiced,/);
    expect(day(target)!.querySelector('.comma')!.textContent).toBe(',');
    // The middle dot of the desktop form is not for a screen reader.
    expect(day(target)!.querySelector('.sep')!.getAttribute('aria-hidden')).toBe('true');
    expect(goal(target)).toBeNull();
  });

  it('is not a control, has no name of its own and is in no live region', async () => {
    await pulled([...twelveDays(), ...answers(3, jan(10, 9)), setting(jan(1), { dailyGoal: 10 })]);
    await store.read();
    const { target } = render();
    expect(target.querySelectorAll('.stat')).toHaveLength(2);
    expect(target.querySelector('a, button, [tabindex], [role], [aria-label], [aria-live]')).toBe(
      null,
    );
  });

  it('has the singular for 1 day, and "1 in a row" on the first day', async () => {
    await pulled([lesson(jan(10))]);
    await store.read();
    expect(words(day(render().target))).toBe('1 day practiced, 1 in a row');
  });

  it('has one fact before the next practice: no zero and no other text (row 5)', async () => {
    await pulled([lesson(jan(7)), lesson(jan(8))]);
    await store.read();
    const { target } = render();
    expect(words(day(target))).toBe('2 days practiced');
    expect(day(target)!.classList.contains('two')).toBe(false);
    expect(target.textContent).not.toMatch(/row|0/);
  });

  it('does not show for a new learner, and leaves no empty group (row 1)', async () => {
    await pulled([]);
    await store.read();
    const { target } = render();
    expect(target.children).toHaveLength(0);
    expect(await seenInBar()).toBeUndefined();
  });

  it('goes away when the learner turns "Show the day count" off, and the goal stays', async () => {
    await pulled([...twelveDays(), ...answers(3, jan(10, 9)), setting(jan(1), { dailyGoal: 10 })]);
    await store.read();
    const { target } = render();
    void store.setShowDayCount(false);
    flushSync();
    expect(day(target)).toBeNull();
    expect(words(goal(target))).toBe('3 of 10 answers today');
  });
});

describe('the goal chip', () => {
  const withGoal = (count: number, of = 20) => [
    lesson(jan(9)),
    ...answers(count, jan(10, 9)),
    setting(jan(1), { dailyGoal: of }),
  ];

  it('has the answers of today and the goal, with the word "today" (row 77)', async () => {
    await pulled(withGoal(14));
    await store.read();
    const { target } = render();
    expect(words(goal(target))).toBe('14 of 20 answers today');
    expect(goal(target)!.querySelector('svg')!.getAttribute('aria-hidden')).toBe('true');
  });

  it('does not limit the count to the goal (row 78)', async () => {
    await pulled(withGoal(22));
    await store.read();
    const { target } = render();
    expect(words(goal(target))).toBe('22 of 20 answers today');
    // The ring is full.
    const [fill, full] = target
      .querySelector('.fill')!
      .getAttribute('stroke-dasharray')!
      .split(' ');
    expect(fill).toBe(full);
  });

  it('does not show with 0 answers today (row 79)', async () => {
    await pulled(withGoal(0));
    await store.read();
    const { target } = render();
    expect(goal(target)).toBeNull();
    expect(words(day(target))).toBe('1 day practiced, 1 in a row');
  });

  it('does not show with the goal Off, which is the default', async () => {
    await pulled(answers(5, jan(10, 9)));
    await store.read();
    const { target } = render();
    expect(goal(target)).toBeNull();
    expect(target.querySelectorAll('.stat')).toHaveLength(1);
  });

  it('shows at once when the learner turns the goal on, with ready counts', async () => {
    await pulled([lesson(jan(9)), ...answers(14, jan(10, 9))]);
    await store.read();
    const { target } = render();
    expect(goal(target)).toBeNull();
    void store.setDailyGoal(20);
    flushSync();
    expect(words(goal(target))).toBe('14 of 20 answers today');
  });
});

describe('a page view with counts that are not ready', () => {
  it('shows no chip, also when the read ends and a setting changes (rows 91 and 92)', async () => {
    await pulled([lesson(jan(9)), ...answers(14, jan(10, 9)), setting(jan(1), { dailyGoal: 10 })]);
    const { target, state } = render();
    expect(target.children).toHaveLength(0);
    // The chips read for the next page view.
    await vi.waitFor(() => expect(store.counts).not.toBeNull());
    void store.setDailyGoal(20);
    flushSync();
    expect(target.children).toHaveLength(0);
    expect(await seenInBar()).toBeUndefined();

    // The next page view has the chips, with the new goal.
    state.place = 'script';
    flushSync();
    expect(words(goal(target))).toBe('14 of 20 answers today');
    expect(words(day(target))).toBe('2 days practiced, 2 in a row');
  });

  it('shows no chip while the page has no content, and shows them with the content', async () => {
    await pulled(twelveDays());
    await store.read();
    const { target, state } = render({ content: false, loads: true });
    expect(target.children).toHaveLength(0);
    state.content = true;
    flushSync();
    expect(words(day(target))).toBe('12 days practiced, 5 in a row');
  });

  it('shows no chip if its code came after the content, until the next page view (row 91)', async () => {
    await pulled(twelveDays());
    await store.read();
    // The page shell waited for this code, and its content is in view now.
    const { target, state } = render({ waited: true });
    expect(target.children).toHaveLength(0);
    expect(await seenInBar()).toBeUndefined();
    state.place = 'you';
    flushSync();
    expect(words(day(target))).toBe('12 days practiced, 5 in a row');
  });

  it('shows the chips with the content if its code came before the content (row 90)', async () => {
    await pulled(twelveDays());
    await store.read();
    const { target, state } = render({ waited: true, content: false });
    expect(target.children).toHaveLength(0);
    state.content = true;
    flushSync();
    expect(words(day(target))).toBe('12 days practiced, 5 in a row');
  });

  it('shows no chip before the first sync ends, and saves nothing (row 96)', async () => {
    const db = await log.database();
    await db.events.bulkPut([lesson(jan(10))]);
    await store.read();
    const { target } = render();
    expect(target.children).toHaveLength(0);
    expect(await seenInBar()).toBeUndefined();
  });
});

describe('the motion of the streak', () => {
  /** The bar showed 5 in a row from 5 January. */
  const sawFive = async (start = janDay(5)) =>
    (await log.database()).kv.put({ key: 'streakSeen:bar', value: { count: 5, start } });

  const sixInARow = () => [5, 6, 7, 8, 9, 10].map((date) => lesson(jan(date)));

  it('shows the old number of a rise only while it moves, hidden from a screen reader (row 87)', async () => {
    await pulled(sixInARow());
    await sawFive();
    await store.read();
    const { target } = render();
    const old = target.querySelector('.old')!;
    expect(old.textContent).toBe('5');
    expect(old.getAttribute('aria-hidden')).toBe('true');
    expect(target.querySelector('.new')!.textContent).toBe('6');
    expect(day(target)!.classList.contains('rise')).toBe(true);
    // The text for a screen reader has the new count from the first paint.
    expect(words(day(target))).toBe('6 days practiced, 6 in a row');
    // The bar saves the streak at once. It does not wait for the end of the motion.
    await store.saved();
    expect(await seenInBar()).toEqual({ count: 6, start: janDay(5) });

    endMotion(target);
    expect(target.querySelector('.old')).toBeNull();
    expect(target.textContent).not.toContain('5');
    expect(day(target)!.classList.contains('rise')).toBe(false);
    expect(words(day(target))).toBe('6 days practiced, 6 in a row');
  });

  it('with reduced motion, never has the old number in the markup (row 88)', async () => {
    page.reduced = true;
    await pulled(sixInARow());
    await sawFive();
    await store.read();
    const { target } = render();
    expect(target.querySelector('.old, .new, .box')).toBeNull();
    expect(target.textContent).not.toContain('5');
    expect(words(day(target))).toBe('6 days practiced, 6 in a row');
    // The count is saved as shown, so the motion does not play later (row 62).
    await store.saved();
    expect(await seenInBar()).toEqual({ count: 6, start: janDay(5) });
  });

  it('after a break, only the 1 comes in: no element has the old count (row 52)', async () => {
    // 5 in a row from 3 January, then no practice on 8 and 9 January.
    await pulled([3, 4, 5, 6, 7, 10].map((date) => lesson(jan(date))));
    await sawFive(janDay(3));
    await store.read();
    const { target } = render();
    expect(day(target)!.classList.contains('enter')).toBe(true);
    expect(target.querySelector('.old')).toBeNull();
    expect(target.querySelector('.new')!.textContent).toBe('1');
    expect(words(day(target))).toBe('6 days practiced, 1 in a row');
    // Not in view, not in the markup and not in a name.
    expect(target.textContent).not.toContain('5');
    expect(target.querySelector('[aria-label], [title], [aria-live], [role]')).toBeNull();
  });

  it('plays one time: the next page view shows the count with no motion (row 60)', async () => {
    await pulled(sixInARow());
    await sawFive();
    await store.read();
    render();
    cleanup();
    const { target } = render();
    expect(target.querySelector('.old, .box')).toBeNull();
    expect(day(target)!.classList.contains('rise')).toBe(false);
    expect(words(day(target))).toBe('6 days practiced, 6 in a row');
  });

  it('shows a count that a sync changes in view with no motion (rows 11 and 61)', async () => {
    await pulled([8, 9, 10].map((date) => lesson(jan(date))));
    await store.read();
    const { target } = render();
    endMotion(target);
    expect(words(day(target))).toBe('3 days practiced, 3 in a row');

    await pulled([lesson(jan(7))]);
    syncStore.dataChanged();
    flushSync();
    await vi.waitFor(() => expect(words(day(target))).toBe('4 days practiced, 4 in a row'));
    expect(target.querySelector('.old, .box')).toBeNull();
    expect(day(target)!.className).not.toMatch(/rise|enter/);
    await store.saved();
    expect(await seenInBar()).toEqual({ count: 4, start: janDay(7) });
  });

  it('in the page view with the note, the chip comes in as one part', async () => {
    await pulled(sixInARow());
    await sawFive();
    await store.read();
    const { target, state } = render();
    // The top bar of Learn has the day chip, so the note is due. The chip waits for the note.
    expect(noteView).toEqual({ due: true, entered: false });
    expect(day(target)!.classList.contains('fresh')).toBe(false);
    // DayNote.svelte rendered.
    noteView.entered = true;
    flushSync();
    expect(day(target)!.classList.contains('fresh')).toBe(true);
    expect(target.querySelector('.old, .box')).toBeNull();
    expect(day(target)!.className).not.toMatch(/rise|enter/);

    // The next page view: the note is stored as seen, and the chip is at rest.
    await store.noteShown();
    state.place = 'script';
    flushSync();
    expect(noteView).toEqual({ due: false, entered: false });
    expect(day(target)!.className).not.toMatch(/fresh|rise|enter/);
  });
});

describe('the note "New: days practiced"', () => {
  it('is not due in a page view with no chip, and is due in the next one', async () => {
    await pulled(twelveDays());
    await store.read();
    // The code of the chips came after the content of Learn.
    const { target, state } = render({ waited: true, loads: true });
    expect(target.children).toHaveLength(0);
    expect(noteView.due).toBe(false);
    state.place = 'script';
    flushSync();
    expect(words(day(target))).toBe('12 days practiced, 5 in a row');
    expect(noteView.due).toBe(true);
  });

  it('is not due on another main page, and for a learner who saw it', async () => {
    await pulled(twelveDays());
    await store.read();
    const { state } = render({ place: 'dictionary' });
    expect(noteView.due).toBe(false);
    await store.noteShown();
    state.place = 'learn';
    flushSync();
    expect(noteView.due).toBe(false);
  });

  it('goes away with the top bar', async () => {
    await pulled(twelveDays());
    await store.read();
    render();
    expect(noteView.due).toBe(true);
    cleanup();
    expect(noteView.due).toBe(false);
  });
});

describe('a return into view', () => {
  it('reads when the local day changed, and the goal chip of the day before goes away (row 30)', async () => {
    let now = jan(9, 23, 50);
    store = createPracticeStore({
      userId: () => `chips-${run}`,
      signedUpHere: () => false,
      log: () => log,
      now: () => now,
      dayOf: UTC,
      offsetOf: () => 0,
    });
    page.store = store;
    await pulled([...answers(14, jan(9, 20)), setting(jan(1), { dailyGoal: 20 })]);
    await store.read();
    const { target } = render();
    expect(words(goal(target))).toBe('14 of 20 answers today');

    // Midnight passes, and nothing occurs: the page keeps its counts (row 31).
    now = jan(10, 0, 10);
    flushSync();
    expect(words(goal(target))).toBe('14 of 20 answers today');

    document.dispatchEvent(new Event('visibilitychange'));
    await vi.waitFor(() => expect(goal(target)).toBeNull());
    expect(words(day(target))).toBe('1 day practiced, 1 in a row');
  });
});
