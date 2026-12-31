// The group "Motivation" of Settings, with the real practice store and the real event log on a
// pretend IndexedDB (docs/design-standard/components/content.md, "Settings group", rule 9;
// docs/specs/practice-days.md, section 7). A real browser checks the keyboard, the layout and the 3
// places that a control hides (e2e/practice-days.spec.ts).
import 'fake-indexeddb/auto';
import { flushSync, mount, unmount } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createEventLog, type EventLog } from '../events/log';
import type { UserEvent } from '../events/types';
import { createBar } from '../practice/bar.svelte';
import { createPracticeStore, type PracticeStore } from '../practice/store.svelte';
import { DAILY_GOAL_HINT, SHOW_DAY_COUNT_HINT } from '../practice/texts';
import { LAST_SUCCESS_KEY } from '../sync/engine';
import { syncStore } from '../sync/store.svelte';
import { answers, jan, lesson, NOW, setting, UTC } from '../../test/practice-fixtures';
import MotivationGroup from './MotivationGroup.svelte';

const page = vi.hoisted(() => ({ store: undefined as unknown }));
vi.mock('../practice/store.svelte', async (original) => ({
  ...(await original<typeof import('../practice/store.svelte')>()),
  getPractice: () => page.store,
}));

let run = 0;
let log: EventLog;
let store: PracticeStore;
let cleanup = () => {};

beforeEach(() => {
  run++;
  log = createEventLog(`motivation-${run}`);
  store = createPracticeStore({
    userId: () => `motivation-${run}`,
    dataHere: () => false,
    // The log of the page now: a test can give the user a new one.
    log: () => log,
    now: () => NOW,
    dayOf: UTC,
    offsetOf: () => 0,
  });
  page.store = store;
});

afterEach(async () => {
  cleanup();
  cleanup = () => {};
  vi.restoreAllMocks();
  await store.saved();
  await log.close();
});

/** Events that a pull stored. `synced`: a sync of the account ran to its end on this device. */
async function pulled(events: UserEvent[], synced = true) {
  const db = await log.database();
  await db.events.bulkPut(events);
  if (synced) await db.kv.put({ key: LAST_SUCCESS_KEY, value: '2027-01-01T00:00:00.000Z' });
}

/** The payloads of the `setting.changed` events that this device wrote, in the order of the log. */
const written = async () =>
  (await log.events())
    .filter((event) => event.type === 'setting.changed' && event.deviceId !== 'd1')
    .map((event) => event.payload);

function render(props: { renewed?: number } = {}) {
  const target = document.body.appendChild(document.createElement('main'));
  const state = $state({ renewed: 0, ...props });
  const app = mount(MotivationGroup, { target, props: state });
  flushSync();
  cleanup = () => {
    void unmount(app);
    target.remove();
  };
  return { target, state };
}

const radios = (target: Element) => [
  ...target.querySelectorAll<HTMLInputElement>('input[type="radio"]'),
];
const radio = (target: Element, goal: number) =>
  target.querySelector<HTMLInputElement>(`input[type="radio"][value="${goal}"]`)!;
const box = (target: Element) => target.querySelector<HTMLInputElement>('input[type="checkbox"]')!;
/** The goal that the group shows as the choice. Null: no choice shows. */
const chosen = (target: Element) => radios(target).find((input) => input.checked)?.value ?? null;

/** The group has the settings of the store. */
async function loaded(target: Element) {
  await vi.waitFor(() => {
    flushSync();
    expect(box(target).disabled).toBe(false);
  });
}

/** A group in the page, with these events in the log, after its first read. */
async function open(events: UserEvent[] = [], synced = true) {
  await pulled(events, synced);
  const view = render();
  await loaded(view.target);
  return view;
}

/** The text that `aria-describedby` of an element names. */
const description = (element: Element) =>
  document.getElementById(element.getAttribute('aria-describedby')!)!.textContent!.trim();

describe('the structure of the group', () => {
  it('is a section with the heading "Motivation", and it has the 2 settings in their order', async () => {
    const { target } = await open();
    const section = target.querySelector('section.group')!;
    const title = section.querySelector('h2')!;
    expect(title.textContent).toBe('Motivation');
    expect(section.getAttribute('aria-labelledby')).toBe(title.id);
    // The radio group, then the check box. The streak has no control of its own.
    const controls = [...section.querySelectorAll('input')].map((input) => input.type);
    expect(controls).toEqual(['radio', 'radio', 'radio', 'radio', 'checkbox']);
  });

  it('"Daily goal" is a radio group in a fieldset, with its name as the legend and its 4 choices', async () => {
    const { target } = await open();
    const group = target.querySelector('fieldset')!;
    expect(group.querySelector('legend')!.textContent).toBe('Daily goal');
    const labels = [...group.querySelectorAll('label')].map((label) => label.textContent!.trim());
    expect(labels).toEqual(['Off', '10 answers', '20 answers', '30 answers']);
    expect(new Set(radios(target).map((input) => input.name)).size).toBe(1);
    // The hint is the description of the group, and it is below the name.
    expect(description(group)).toBe(DAILY_GOAL_HINT);
    const parts = [...group.children].map((part) => part.tagName);
    expect(parts).toEqual(['LEGEND', 'SPAN', 'DIV']);
  });

  it('"Show the day count" is a check box with its name as its label and its hint as its description', async () => {
    const { target } = await open();
    const control = box(target);
    expect(control.closest('label')!.textContent!.trim()).toBe('Show the day count');
    expect(description(control)).toBe(SHOW_DAY_COUNT_HINT);
  });

  it('has no live region, no button "Save" and no text about a streak', async () => {
    const { target } = await open();
    expect(target.querySelector('[aria-live], [role="status"], [role="alert"], button')).toBeNull();
    expect(target.textContent).not.toMatch(/streak/i);
  });
});

describe('the values', () => {
  it('a new learner has the goal Off and the day count on', async () => {
    const { target } = await open();
    expect(chosen(target)).toBe('0');
    expect(box(target).checked).toBe(true);
    expect(await written()).toEqual([]);
  });

  it('a learner with practice and no choice has the goal Off and the day count on', async () => {
    const { target } = await open([lesson(jan(8)), lesson(jan(9)), ...answers(14, jan(10, 9))]);
    expect(chosen(target)).toBe('0');
    expect(box(target).checked).toBe(true);
  });

  it('shows the choices of the events', async () => {
    const { target } = await open([
      setting(jan(8), { dailyGoal: 20 }),
      setting(jan(8), { showDayCount: false }),
    ]);
    expect(chosen(target)).toBe('20');
    expect(box(target).checked).toBe(false);
  });

  it('before the read ends, the goal shows no choice and no control is available', async () => {
    await pulled([setting(jan(8), { dailyGoal: 20 }), setting(jan(8), { showDayCount: false })]);
    const { target } = render();
    // The defaults are not the choices of the learner.
    expect(chosen(target)).toBeNull();
    expect(radios(target).every((input) => input.disabled)).toBe(true);
    expect(box(target).disabled).toBe(true);
    // A check box has no state "no choice": it shows its default.
    expect(box(target).checked).toBe(true);
    await loaded(target);
    expect(radios(target).some((input) => input.disabled)).toBe(false);
    expect(chosen(target)).toBe('20');
    expect(box(target).checked).toBe(false);
  });

  it('shows the settings at once if the store has them, and reads one time for each sync version', async () => {
    await pulled([setting(jan(8), { dailyGoal: 30 })]);
    await store.read();
    const read = vi.spyOn(store, 'read');
    const first = render();
    expect(chosen(first.target)).toBe('30');
    expect(box(first.target).disabled).toBe(false);
    // The group does not know the sync version of those settings, so it reads.
    expect(read).toHaveBeenCalledTimes(1);
    await Promise.all(read.mock.results.map((result) => result.value));
    cleanup();
    // The group comes into the page again, and no sync ran: its read has the events of now.
    const second = render();
    expect(chosen(second.target)).toBe('30');
    expect(read).toHaveBeenCalledTimes(1);
  });

  it('does not wait for the first sync of the account', async () => {
    const { target } = await open([setting(jan(8), { dailyGoal: 10 })], false);
    expect(store.counts).toBeNull();
    expect(chosen(target)).toBe('10');
    expect(radios(target).some((input) => input.disabled)).toBe(false);
  });

  it('after a read that failed, the defaults show and the controls work', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    await pulled([setting(jan(8), { dailyGoal: 20 })]);
    vi.spyOn(log, 'events').mockRejectedValueOnce(new Error('cannot read'));
    const { target } = render();
    await loaded(target);
    expect(chosen(target)).toBe('0');
    radio(target, 10).click();
    flushSync();
    expect(chosen(target)).toBe('10');
  });
});

describe('a choice', () => {
  it('of a goal applies at once and writes one event', async () => {
    const { target } = await open();
    // A click on a radio button gives `click`, and then `change`.
    radio(target, 20).click();
    flushSync();
    expect(chosen(target)).toBe('20');
    expect(store.settings.dailyGoal).toBe(20);
    await store.saved();
    expect(await written()).toEqual([{ dailyGoal: 20 }]);
  });

  it('of the goal that shows now writes nothing when the data of the account is ready', async () => {
    const { target } = await open([setting(jan(8), { dailyGoal: 20 })]);
    radio(target, 20).click();
    flushSync();
    await store.saved();
    expect(chosen(target)).toBe('20');
    expect(await written()).toEqual([]);
  });

  it('of the goal that shows now is saved before the first sync ends (row 106)', async () => {
    // The device has no event, so the control shows Off. The account can have another goal.
    const { target } = await open([], false);
    expect(chosen(target)).toBe('0');
    radio(target, 0).click();
    flushSync();
    await store.saved();
    expect(chosen(target)).toBe('0');
    expect(await written()).toEqual([{ dailyGoal: 0 }]);
  });

  /** The Space key goes up on a radio button. It gives the event, for a check of its default. */
  function spaceUp(control: HTMLInputElement) {
    const event = new KeyboardEvent('keyup', { key: ' ', bubbles: true, cancelable: true });
    control.dispatchEvent(event);
    flushSync();
    return event;
  }

  it('with the Space key on the goal that shows now is saved before the first sync ends (row 106)', async () => {
    const { target } = await open([], false);
    // Chromium and WebKit give no `click` for this key. Firefox gives one, if nothing stops it.
    const event = spaceUp(radio(target, 0));
    expect(event.defaultPrevented).toBe(true);
    await store.saved();
    expect(await written()).toEqual([{ dailyGoal: 0 }]);
  });

  it('with the Space key on another goal waits for the `click` of the browser: one event', async () => {
    const { target } = await open([], false);
    const control = radio(target, 20);
    // The button is not checked when the key goes up. The browser then gives the `click`.
    const event = spaceUp(control);
    expect(event.defaultPrevented).toBe(false);
    await store.saved();
    expect(await written()).toEqual([]);
    control.click();
    flushSync();
    await store.saved();
    expect(await written()).toEqual([{ dailyGoal: 20 }]);
  });

  it('with another key writes nothing: the focus and a key are not a choice', async () => {
    const { target } = await open([], false);
    const control = radio(target, 0);
    control.focus();
    control.dispatchEvent(new KeyboardEvent('keyup', { key: 'Tab', bubbles: true }));
    control.dispatchEvent(new KeyboardEvent('keyup', { key: 'ArrowDown', bubbles: true }));
    flushSync();
    await store.saved();
    expect(await written()).toEqual([]);
  });

  it('of "Show the day count" applies at once and writes one event', async () => {
    const { target } = await open();
    box(target).click();
    flushSync();
    expect(box(target).checked).toBe(false);
    expect(store.settings.showDayCount).toBe(false);
    await store.saved();
    box(target).click();
    flushSync();
    await store.saved();
    expect(box(target).checked).toBe(true);
    expect(await written()).toEqual([{ showDayCount: false }, { showDayCount: true }]);
  });

  it('stays when a read ends after it', async () => {
    const { target } = await open([setting(jan(8), { dailyGoal: 10 })]);
    // A read that started before the choice, for example after a sync.
    const start = await store.begin();
    const events = await log.events();
    radio(target, 30).click();
    box(target).click();
    store.finish(start, events);
    flushSync();
    expect(chosen(target)).toBe('30');
    expect(box(target).checked).toBe(false);
    await store.saved();
    await store.read();
    flushSync();
    expect(chosen(target)).toBe('30');
    expect(box(target).checked).toBe(false);
  });

  it('stays in view when its write fails, and no text says that it is not saved', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const { target } = await open();
    const before = target.textContent;
    vi.spyOn(log, 'append').mockRejectedValue(new Error('QuotaExceededError'));
    radio(target, 20).click();
    flushSync();
    await store.saved();
    flushSync();
    expect(store.persistent).toBe(false);
    expect(chosen(target)).toBe('20');
    expect(target.textContent).toBe(before);
  });
});

describe('a new value from another place', () => {
  it('a sync that brings a choice of another device shows it', async () => {
    const { target } = await open([], false);
    expect(chosen(target)).toBe('0');
    await pulled([setting(jan(9), { dailyGoal: 20 }), setting(jan(9), { showDayCount: false })]);
    syncStore.dataChanged();
    flushSync();
    await vi.waitFor(() => {
      flushSync();
      expect(chosen(target)).toBe('20');
    });
    expect(box(target).checked).toBe(false);
    // The controls stay available during that read.
    expect(radios(target).some((input) => input.disabled)).toBe(false);
  });

  it('a sync version that a top bar with a load step saw and did not read shows its choice', async () => {
    // The group was in the page before, so a read of this sync version ran.
    const first = await open([setting(jan(8), { dailyGoal: 30 })]);
    expect(chosen(first.target)).toBe('30');
    cleanup();
    // On "You", a pull stores the choice of another device. The top bar of that page has a load
    // step: it sees the new version and does not read. The page did not read yet.
    await pulled([setting(jan(9), { dailyGoal: 10 })]);
    syncStore.dataChanged();
    createBar({ store, loads: true }).sync(syncStore.version, false);
    expect(store.settings.dailyGoal).toBe(30);
    // The learner opens Settings. The store has settings, so only the version can start the read.
    const { target } = render();
    expect(box(target).disabled).toBe(false);
    await vi.waitFor(() => {
      flushSync();
      expect(chosen(target)).toBe('10');
    });
  });

  it('after a sign-out that failed, the group reads the settings of the new event log', async () => {
    const { target, state } = await open([setting(jan(8), { showDayCount: false })]);
    expect(box(target).checked).toBe(false);
    // The app made a new log for the same user, with no page load.
    await log.close();
    log = createEventLog(`motivation-${run}`);
    state.renewed += 1;
    flushSync();
    await loaded(target);
    expect(store.loaded).toBe(true);
    expect(box(target).checked).toBe(false);
    expect(chosen(target)).toBe('0');
    // A choice then keeps the other setting.
    radio(target, 10).click();
    flushSync();
    expect(store.settings).toMatchObject({ dailyGoal: 10, showDayCount: false });
  });
});
