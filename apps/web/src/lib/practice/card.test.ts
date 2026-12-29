// The motion of the streak on the "Today" card, and what the card saves as seen
// (docs/specs/practice-days.md, section 5). The store is a pretend one.
// TodayCard.svelte.test.ts has the real store.
import { describe, expect, it } from 'vitest';
import { createCard } from './card.svelte';
import type { Streak } from './counts';
import type { PracticeStore } from './store.svelte';
import type { Place, StreakChange } from './streak';

const STREAK: Streak = { count: 5, start: 100 };

/** A store that counts its calls. */
function pretendStore(kind: StreakChange = { kind: 'rise', from: 4 }) {
  const state = {
    streak: STREAK as Streak | null,
    kind,
    places: [] as Place[],
  };
  const store = {
    showStreak: (place: Place) => {
      state.places.push(place);
      return state.streak ? state.kind : { kind: 'none' };
    },
    get view() {
      return { streak: state.streak };
    },
  } as unknown as PracticeStore;
  return { state, store };
}

const motion = () => false;

describe('a card that comes with its page view', () => {
  it('plays the motion of the change, and saves the streak as seen for the place `card`', () => {
    const { state, store } = pretendStore();
    const card = createCard({ store, fresh: true, reducedMotion: motion });
    expect(card.change).toEqual({ kind: 'rise', from: 4 });
    expect(state.places).toEqual(['card']);
  });

  it('plays the motion of a start at 1 and of a change by more than 1', () => {
    for (const kind of ['start', 'other'] as const) {
      const { store } = pretendStore({ kind });
      expect(createCard({ store, fresh: true, reducedMotion: motion }).change).toEqual({ kind });
    }
  });

  it('with reduced motion, saves the streak as seen and plays no motion (row 62)', () => {
    const { state, store } = pretendStore();
    const card = createCard({ store, fresh: true, reducedMotion: () => true });
    expect(card.change).toEqual({ kind: 'none' });
    expect(state.places).toEqual(['card']);
  });

  it('takes the old number away when the motion ends', () => {
    const { store } = pretendStore();
    const card = createCard({ store, fresh: true, reducedMotion: motion });
    card.rest();
    expect(card.change).toEqual({ kind: 'none' });
  });

  it('plays no motion with no streak in view', () => {
    const { state, store } = pretendStore();
    state.streak = null;
    const card = createCard({ store, fresh: true, reducedMotion: motion });
    expect(card.change).toEqual({ kind: 'none' });
  });
});

describe('a card that comes later in its page view', () => {
  it('shows the count with no motion, and saves it as seen', () => {
    const { state, store } = pretendStore();
    const card = createCard({ store, fresh: false, reducedMotion: motion });
    expect(card.change).toEqual({ kind: 'none' });
    expect(state.places).toEqual(['card']);
  });
});

describe('a change in view', () => {
  it('shows a new count with no motion, and saves it as seen (row 61)', () => {
    const { state, store } = pretendStore();
    const card = createCard({ store, fresh: true, reducedMotion: motion });
    // The streak of the first paint.
    card.inView(STREAK);
    expect(card.change).toEqual({ kind: 'rise', from: 4 });
    expect(state.places).toHaveLength(1);

    state.streak = { count: 6, start: 100 };
    card.inView(state.streak);
    expect(card.change).toEqual({ kind: 'none' });
    expect(state.places).toEqual(['card', 'card']);
  });

  it('plays no motion when the streak goes away or comes back', () => {
    const { state, store } = pretendStore();
    const card = createCard({ store, fresh: true, reducedMotion: motion });
    state.streak = null;
    card.inView(null);
    expect(card.change).toEqual({ kind: 'none' });
    state.streak = STREAK;
    card.inView(STREAK);
    expect(card.change).toEqual({ kind: 'none' });
  });
});
