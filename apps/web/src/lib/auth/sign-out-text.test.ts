import { describe, expect, it } from 'vitest';
import { signOutQuestion, syncBlock } from './sign-out-text';

describe('the sign-out question', () => {
  it('uses the order of the sync states', () => {
    const state = { online: false, expired: true, updateNeeded: true };
    expect(syncBlock(state)).toBe('update');
    expect(syncBlock({ ...state, updateNeeded: false })).toBe('signIn');
    expect(syncBlock({ ...state, updateNeeded: false, expired: false })).toBe('offline');
    expect(syncBlock({ online: true, expired: false, updateNeeded: false })).toBe('none');
  });

  it('names the number of changes that are lost', () => {
    expect(signOutQuestion(3, 'offline')).toEqual({
      title: 'Sign out and lose 3 changes?',
      lose: '3 changes on this device are not synced yet. If you sign out now, you lose them.',
      keep: 'To keep them, press Cancel and connect to the internet. Sign out later, after they sync.',
      confirm: 'Sign out and lose them',
    });
  });

  it('uses the singular for one change', () => {
    expect(signOutQuestion(1, 'none')).toEqual({
      title: 'Sign out and lose 1 change?',
      lose: '1 change on this device is not synced yet. If you sign out now, you lose it.',
      keep: 'To keep it, press Cancel. Sign out later, after it syncs.',
      confirm: 'Sign out and lose it',
    });
  });

  it('still asks when the number is not known', () => {
    expect(signOutQuestion(null, 'none').title).toBe('Sign out and lose changes?');
  });
});
