import { describe, expect, it } from 'vitest';
import type { UserDb } from '../events/db';
import { hasSynced, tourDue, type TourFacts } from './decide';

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
