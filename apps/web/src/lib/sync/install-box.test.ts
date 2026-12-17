import { describe, expect, it } from 'vitest';
import { BOX_START, boxWords, stepBox, type BoxInput, type BoxMemory } from './install-box';

const idle: BoxInput = {
  pending: 3,
  rejected: 0,
  rejectedSeen: 0,
  syncing: false,
  online: true,
  blocked: false,
  shortRetry: false,
};

function run(steps: Partial<BoxInput>[]) {
  let memory: BoxMemory = BOX_START;
  let state = stepBox(memory, idle).state;
  for (const step of steps) {
    const next = stepBox(memory, { ...idle, ...step });
    memory = next.memory;
    state = next.state;
  }
  return state;
}

describe('install sync box', () => {
  it('says syncing before and during a run', () => {
    expect(run([])).toBe('syncing');
    expect(run([{ syncing: true }])).toBe('syncing');
  });
  it('says refused, not synced, when the server refused changes that the learner did not see', () => {
    expect(run([{ pending: 0, rejected: 2 }])).toBe('refused');
    expect(run([{ pending: 0, rejected: 2, rejectedSeen: 1 }])).toBe('refused');
  });
  it('says synced when the refused changes were seen', () => {
    expect(run([{ pending: 0, rejected: 2, rejectedSeen: 2 }])).toBe('synced');
  });
  it('still waits when changes wait and some were refused', () => {
    expect(run([{ pending: 1, rejected: 2 }])).toBe('syncing');
  });
  it('says synced when the outbox is empty', () => {
    expect(run([{ syncing: true }, { syncing: false, pending: 0 }])).toBe('synced');
  });
  it('says did not finish when a run ends with changes waiting', () => {
    expect(run([{ syncing: true }, { syncing: false }])).toBe('unfinished');
  });
  it('does not end the run on a 429 with a Retry-After of 1 s or less', () => {
    expect(run([{ syncing: true }, { syncing: false, shortRetry: true }])).toBe('syncing');
  });
  it('does not go back to syncing on a retry, and goes to synced when the outbox empties', () => {
    expect(run([{ syncing: true }, { syncing: false }, { syncing: true }])).toBe('unfinished');
    expect(
      run([
        { syncing: true },
        { syncing: false },
        { syncing: true },
        { syncing: false, pending: 0 },
      ]),
    ).toBe('synced');
  });
  it('treats a sign-in or an update as not finished, and offline as offline', () => {
    expect(run([{ blocked: true }])).toBe('unfinished');
    expect(run([{ online: false }])).toBe('offline');
  });
  it('waits while the database is not read', () => {
    expect(run([{ pending: null }])).toBe('syncing');
  });
});

describe('boxWords', () => {
  it('warns except when synced', () => {
    expect(boxWords('synced', 0)).toEqual({
      text: 'Your changes synced. You can add the app now.',
      warn: false,
    });
    expect(boxWords('syncing', 2).warn).toBe(true);
  });
  it('says that refused changes stay on this device, and does not say add the app', () => {
    const { text, warn } = boxWords('refused', 0);
    expect(warn).toBe(true);
    expect(text).toMatch(/refused/);
    expect(text).toMatch(/only on this device/);
    expect(text).not.toMatch(/You can add the app now/);
  });
  it('does not blame only the connection', () => {
    const { text } = boxWords('unfinished', 2);
    expect(text).toMatch(/sign in/);
    expect(text).toMatch(/update/);
  });
  it('counts the waiting changes offline', () => {
    expect(boxWords('offline', 1).text).toMatch(/1 change is waiting/);
    expect(boxWords('offline', 3).text).toMatch(/3 changes are waiting/);
  });
});
