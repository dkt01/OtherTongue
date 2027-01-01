import { afterEach, describe, expect, it, vi } from 'vitest';
import { needsLearner, rejectedWords, syncState, syncTime, syncWords } from './words';

const base = {
  updateNeeded: false,
  expired: false,
  online: true,
  syncing: false,
  pending: 0,
  lastSuccessAt: '2026-12-13T10:00:00.000Z',
};

describe('syncState', () => {
  it('shows the first state that applies, in the order of the design', () => {
    const all = { updateNeeded: true, expired: true, online: false, syncing: true, pending: 2 };
    expect(syncState({ ...base, ...all })).toBe('update');
    expect(syncState({ ...base, ...all, updateNeeded: false })).toBe('signIn');
    expect(syncState({ ...base, ...all, updateNeeded: false, expired: false })).toBe('offline');
    expect(syncState({ ...base, syncing: true, pending: 2 })).toBe('syncing');
    expect(syncState({ ...base, pending: 2 })).toBe('waiting');
    expect(syncState(base)).toBe('synced');
  });

  it('is not "synced" before the first sync', () => {
    expect(syncState({ ...base, lastSuccessAt: null })).toBe('waiting');
  });
});

describe('needsLearner', () => {
  it('is true only when the learner must sign in again or update the app', () => {
    const states = ['update', 'signIn', 'offline', 'syncing', 'waiting', 'synced'] as const;
    expect(states.filter(needsLearner)).toEqual(['update', 'signIn']);
  });
});

describe('syncWords', () => {
  const at = new Date(2026, 11, 13, 14, 5);
  const words = (state: Parameters<typeof syncWords>[0], pending: number) =>
    syncWords(state, pending, at.toISOString(), at);

  it('says the time of the last sync', () => {
    expect(words('synced', 0).line).toBe('All synced at 2:05 PM');
    expect(syncTime(at.toISOString(), new Date(2026, 11, 14))).toBe('Dec 13, 2:05 PM');
  });

  it('uses the singular for one change', () => {
    expect(words('waiting', 1)).toMatchObject({
      short: '1 waiting',
      line: '1 change waiting to sync',
    });
    expect(words('offline', 3).line).toBe('Offline. 3 changes waiting');
    expect(words('signIn', 1).detail).toBe('Your session ended. 1 change is saved on this device.');
    expect(words('update', 1).detail).toBe(
      'This version of the app is too old to sync. 1 change stays on this device.',
    );
  });

  it('leaves out the changes when nothing waits', () => {
    expect(words('offline', 0).line).toBe('Offline. Saved on this device');
    expect(words('signIn', 0).detail).toBe('Your session ended.');
    expect(words('update', 0).detail).toBe('This version of the app is too old to sync.');
    expect(words('waiting', 0).line).toBe('Not synced yet');
  });
});

describe('rejectedWords', () => {
  it('has a singular and a plural', () => {
    expect(rejectedWords(1).after).toBe(
      '1 change could not sync. It does not count in your progress.',
    );
    expect(rejectedWords(2)).toMatchObject({
      title: '2 changes could not sync',
      after: '2 changes could not sync. They do not count in your progress.',
    });
  });
});

describe('the line of the synced state', () => {
  afterEach(() => vi.restoreAllMocks());

  it('formats the time only when a screen reads it', () => {
    const format = vi.spyOn(Intl, 'DateTimeFormat');
    const words = syncWords('synced', 0, '2026-12-13T10:00:00.000Z');
    expect(words.short).toBe('Synced');
    expect(format).not.toHaveBeenCalled();
    expect(words.line).toContain('All synced at');
    expect(format).toHaveBeenCalled();
  });
});
