// The state of the motion of the streak in one place, and the end of that motion
// (docs/specs/practice-days.md, section 5). The store is a pretend one. bar.test.ts and
// card.test.ts have the rules of the 2 places.
import { describe, expect, it } from 'vitest';
import type { Streak } from './counts';
import type { Place, StreakChange } from './streak';
import { createStreakMotion, restAfter } from './streak-motion.svelte';

const STREAK: Streak = { count: 5, start: 100 };
const RISE: StreakChange = { kind: 'rise', from: 4 };

/** A store that lists the places of its calls. */
function pretendStore() {
  const state = { streak: STREAK as Streak | null, places: [] as Place[] };
  const store = {
    showStreak: (place: Place): StreakChange => {
      state.places.push(place);
      return state.streak ? RISE : { kind: 'none' };
    },
    get view() {
      return { streak: state.streak };
    },
  } as Parameters<typeof createStreakMotion>[0];
  return { state, store };
}

const moves = () => false;

describe('the motion of the streak in a place', () => {
  it('has no motion before the place shows the streak, and saves nothing', () => {
    const { state, store } = pretendStore();
    expect(createStreakMotion(store, 'bar', moves).change).toEqual({ kind: 'none' });
    expect(state.places).toEqual([]);
  });

  it('plays the change of its own place, and saves the streak as seen for that place', () => {
    for (const place of ['bar', 'card'] as const) {
      const { state, store } = pretendStore();
      const motion = createStreakMotion(store, place, moves);
      motion.show(true);
      expect(motion.change).toEqual(RISE);
      expect(state.places).toEqual([place]);
    }
  });

  it('saves the streak as seen with no motion, and does not ask the device then', () => {
    const { state, store } = pretendStore();
    const motion = createStreakMotion(store, 'card', () => {
      throw new Error('the place plays no motion');
    });
    motion.show(false);
    expect(motion.change).toEqual({ kind: 'none' });
    expect(state.places).toEqual(['card']);
  });

  it('with reduced motion, saves the streak as seen and plays no motion', () => {
    const { state, store } = pretendStore();
    const motion = createStreakMotion(store, 'bar', () => true);
    motion.show(true);
    expect(motion.change).toEqual({ kind: 'none' });
    expect(state.places).toEqual(['bar']);
  });

  it('is at rest after the end of the motion', () => {
    const { store } = pretendStore();
    const motion = createStreakMotion(store, 'bar', moves);
    motion.show(true);
    motion.rest();
    expect(motion.change).toEqual({ kind: 'none' });
  });

  it('shows a streak that changes in view with no motion, and saves it one time', () => {
    const { state, store } = pretendStore();
    const motion = createStreakMotion(store, 'card', moves);
    motion.show(true);
    // The same streak in view: nothing changes.
    motion.inView({ ...STREAK });
    expect(motion.change).toEqual(RISE);
    expect(state.places).toEqual(['card']);

    state.streak = { count: 6, start: 100 };
    motion.inView(state.streak);
    motion.inView(state.streak);
    expect(motion.change).toEqual({ kind: 'none' });
    expect(state.places).toEqual(['card', 'card']);
  });
});

describe('the end of the motion', () => {
  function row() {
    const element = document.createElement('p');
    const last = element.appendChild(document.createElement('span'));
    last.className = 'new';
    const other = element.appendChild(document.createElement('span'));
    other.className = 'old';
    let rests = 0;
    const remove = restAfter('new', () => rests++)(element);
    const send = (part: Element, type: string) =>
      part.dispatchEvent(new Event(type, { bubbles: true }));
    return { last, other, send, remove, rests: () => rests };
  }

  it('is the end of the motion of the last part, and not of another part', () => {
    const { last, other, send, rests } = row();
    send(other, 'animationend');
    expect(rests()).toBe(0);
    send(last, 'animationend');
    expect(rests()).toBe(1);
  });

  it('is also a motion of the last part that the browser cancels', () => {
    const { last, other, send, rests } = row();
    send(other, 'animationcancel');
    expect(rests()).toBe(0);
    send(last, 'animationcancel');
    expect(rests()).toBe(1);
  });

  it('does not call after the row goes away', () => {
    const { last, send, remove, rests } = row();
    remove();
    send(last, 'animationend');
    send(last, 'animationcancel');
    expect(rests()).toBe(0);
  });
});
