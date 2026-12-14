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

describe('the question with unsent review answers', () => {
  const none = { answers: 0, comments: 0 };

  it('does not change with none', () => {
    expect(signOutQuestion(2, 'none', none)).toEqual(signOutQuestion(2, 'none'));
  });

  it.each([
    [{ answers: 1, comments: 0 }, '1 answer'],
    [{ answers: 3, comments: 0 }, '3 answers'],
    [{ answers: 0, comments: 2 }, '2 comments'],
    [{ answers: 2, comments: 1 }, '2 answers and 1 comment'],
  ])('gives the count of %o', (review, what) => {
    expect(signOutQuestion(0, 'none', review).title).toBe(`Sign out and lose ${what}?`);
  });

  it('says how to keep one answer', () => {
    expect(signOutQuestion(0, 'offline', { answers: 1, comments: 0 })).toEqual({
      title: 'Sign out and lose 1 answer?',
      lose: '1 answer from Review is not sent yet. If you sign out now, you lose it.',
      keep: 'To keep it, press Cancel. Do not close or reload the app. Connect to the internet. Then press Sign out again. The app tries to send it first.',
      confirm: 'Sign out and lose it',
    });
  });

  it('says that an old version cannot keep them', () => {
    expect(signOutQuestion(0, 'update', { answers: 2, comments: 0 }).keep).toBe(
      'This version of the app cannot send them any more, and the new version cannot keep them.',
    );
  });

  it('names both the changes of the lessons and the answers', () => {
    const both = signOutQuestion(1, 'signIn', { answers: 1, comments: 0 });
    expect(both.title).toBe('Sign out and lose changes?');
    expect(both.lose).toBe(
      '1 change on this device is not synced yet. 1 answer from Review is not sent yet. If you sign out now, you lose them.',
    );
    expect(both.keep).toBe(
      'To keep them, press Cancel. Do not close or reload the app. Connect to the internet and sign in again. The app then sends them. Sign out after that.',
    );
    expect(both.confirm).toBe('Sign out and lose them');
  });

  it('says that the new version loses what Review did not send', () => {
    const both = signOutQuestion(null, 'update', { answers: 0, comments: 2 });
    expect(both.lose).toBe(
      'We could not check for changes that are not synced. 2 comments from Review are not sent yet. If you sign out now, you lose them.',
    );
    expect(both.keep).toContain('That loses what Review did not send.');
  });
});
