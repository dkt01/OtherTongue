import { describe, expect, it, vi } from 'vitest';
import type { UserDb } from '../events/db';
import { decideTour, hasSynced, tourDue, type TourFacts, type TourQuestion } from './decide';

const fresh: TourFacts = {
  onboardingDone: false,
  hasProgress: false,
  dataReady: true,
  busyPage: false,
};

describe('tourDue', () => {
  it('shows the tour to a new learner whose data is ready', () => {
    expect(tourDue(fresh)).toBe(true);
  });

  it.each([
    ['the tour was done', { onboardingDone: true }],
    ['the learner has progress', { hasProgress: true }],
    ['the first pull did not end', { dataReady: false }],
    ['the page has a notice', { busyPage: true }],
  ])('shows no tour when %s', (_name, change) => {
    expect(tourDue({ ...fresh, ...change })).toBe(false);
  });
});

describe('hasSynced', () => {
  const dbWith = (value: unknown) =>
    ({
      kv: { get: async () => (value === undefined ? undefined : { value }) },
    }) as unknown as UserDb;

  it('is true after a sync that ran to its end', async () => {
    expect(await hasSynced(dbWith('2026-12-17T10:00:00.000Z'))).toBe(true);
  });

  it('is false before the first sync, and for a bad value', async () => {
    expect(await hasSynced(dbWith(undefined))).toBe(false);
    expect(await hasSynced(dbWith(5))).toBe(false);
  });
});

describe('decideTour', () => {
  const question = (change: Partial<TourQuestion> = {}): TourQuestion => ({
    userId: 'u1',
    hasLessons: true,
    signedUpHere: false,
    synced: async () => true,
    onboardingDone: false,
    hasProgress: false,
    busyPage: () => false,
    shown: [],
    ...change,
  });

  it('is true once for a user, then false', async () => {
    const shown: string[] = [];
    expect(await decideTour(question({ shown }))).toBe(true);
    expect(shown).toEqual(['u1']);
    expect(await decideTour(question({ shown }))).toBe(false);
  });

  it('takes a sign-up on this device as ready, with no sync', async () => {
    const synced = vi.fn(async () => false);
    expect(await decideTour(question({ signedUpHere: true, synced }))).toBe(true);
    expect(synced).not.toHaveBeenCalled();
  });

  it('waits for a sync on a device that did not make the account', async () => {
    const shown: string[] = [];
    expect(await decideTour(question({ shown, synced: async () => false }))).toBe(false);
    // Not recorded: a later visit decides again.
    expect(shown).toEqual([]);
    expect(await decideTour(question({ shown }))).toBe(true);
  });

  it('is false with no user, and with an empty course', async () => {
    expect(await decideTour(question({ userId: undefined }))).toBe(false);
    expect(await decideTour(question({ hasLessons: false }))).toBe(false);
  });

  it('records nothing when the tour is not due', async () => {
    const shown: string[] = [];
    expect(await decideTour(question({ shown, onboardingDone: true }))).toBe(false);
    expect(await decideTour(question({ shown, busyPage: () => true }))).toBe(false);
    expect(shown).toEqual([]);
  });

  it('is false, and records nothing, when the check fails', async () => {
    const shown: string[] = [];
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const synced = async () => {
      throw new Error('no database');
    };
    expect(await decideTour(question({ shown, synced }))).toBe(false);
    expect(shown).toEqual([]);
    warn.mockRestore();
  });
});
