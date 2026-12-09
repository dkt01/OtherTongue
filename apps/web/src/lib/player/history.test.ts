import { describe, expect, it, vi } from 'vitest';

import { createLessonHistory, type LessonHistoryPlace } from './history';

/** A small browser history. `go` reports the new entry in the same turn. */
function fakeHistory() {
  const entries: unknown[] = [null];
  let index = 0;
  let popped: (state: unknown) => void = () => {};
  const browser = {
    pushState(state: unknown) {
      entries.splice(index + 1, entries.length, state);
      index += 1;
    },
    replaceState(state: unknown) {
      entries[index] = state;
    },
    go(delta = 0) {
      const to = index + delta;
      if (to < 0 || to >= entries.length) return;
      index = to;
      popped(entries[index]);
    },
  };
  return {
    browser,
    listen: (fn: (state: unknown) => void) => (popped = fn),
    gesture: (delta = -1) => browser.go(delta),
    get index() {
      return index;
    },
  };
}

function setup() {
  const fake = fakeHistory();
  const screen = { dialog: false, ended: false };
  const place: LessonHistoryPlace = {
    dialogOpen: () => screen.dialog,
    closeDialog: vi.fn(() => (screen.dialog = false)),
    ended: () => screen.ended,
    showStep: vi.fn(),
    askToLeave: vi.fn(() => (screen.dialog = true)),
    left: vi.fn(),
  };
  const history = createLessonHistory(fake.browser, place);
  fake.listen((state) => history.popped(state));
  return { fake, history, place, screen };
}

describe('lesson history', () => {
  it('goes one step back for a back gesture and for "Back"', () => {
    const { fake, history, place } = setup();
    history.reached(0);
    history.reached(2);
    expect(fake.index).toBe(3);
    fake.gesture();
    expect(place.showStep).toHaveBeenLastCalledWith(1);
    history.back();
    expect(place.showStep).toHaveBeenLastCalledWith(0);
  });

  it('asks before it leaves from step 1, and stays on step 1', () => {
    const { fake, history, place } = setup();
    history.reached(0);
    fake.gesture();
    expect(place.askToLeave).toHaveBeenCalledOnce();
    expect(place.showStep).not.toHaveBeenCalled();
    expect(fake.index).toBe(1);
  });

  it('only closes an open dialog', () => {
    const { fake, history, place, screen } = setup();
    history.reached(2);
    screen.dialog = true;
    fake.gesture();
    expect(place.closeDialog).toHaveBeenCalledOnce();
    expect(place.showStep).not.toHaveBeenCalled();
    expect(fake.index).toBe(3);
  });

  it('leaves from the end screen', () => {
    const { fake, history, place, screen } = setup();
    history.reached(2);
    screen.ended = true;
    fake.gesture();
    expect(place.left).toHaveBeenCalledOnce();
    expect(fake.index).toBe(0);
  });

  it('leaves from any step, and from the start screen', () => {
    const inLesson = setup();
    inLesson.history.reached(3);
    inLesson.history.leave();
    expect(inLesson.fake.index).toBe(0);
    expect(inLesson.place.left).toHaveBeenCalledOnce();

    const atStart = setup();
    atStart.history.leave();
    expect(atStart.place.left).toHaveBeenCalledOnce();
  });

  it('goes to step 1 for a new run', () => {
    const { fake, history, place } = setup();
    history.reached(3);
    history.restart();
    expect(fake.index).toBe(1);
    expect(place.showStep).not.toHaveBeenCalled();
  });

  it.each([1, 2])('stays on step 1 for a forward gesture of %i after a new run', (delta) => {
    const { fake, history, place } = setup();
    history.reached(2);
    history.restart();
    fake.gesture(delta);
    expect(fake.index).toBe(1);
    expect(place.showStep).not.toHaveBeenCalled();
  });

  it('shows the later step after a forward gesture', () => {
    const { fake, history, place } = setup();
    history.reached(2);
    fake.gesture();
    fake.gesture(1);
    expect(place.showStep).toHaveBeenLastCalledWith(2);
  });
});
