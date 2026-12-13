import { describe, expect, it } from 'vitest';
import { accountScreen, isAccountPath } from './screens';

describe('accountScreen', () => {
  it.each([
    ['/', 'signIn'],
    ['/lesson/te-lesson-1', 'signIn'],
    ['/sign-in', 'signIn'],
    ['/sign-up', 'signUp'],
    ['/recover', 'recover'],
    ['/forgot-password', 'forgot'],
    ['/reset-password', 'reset'],
    ['constructor', 'signIn'],
  ])('with nobody signed in, shows for %s the form %s', (path, screen) => {
    expect(accountScreen(path, 'signedOut', false)).toBe(screen);
  });

  it.each(['/', '/sign-in', '/sign-up', '/recover', '/forgot-password'])(
    'leaves %s to the app for a signed-in person',
    (path) => {
      expect(accountScreen(path, 'signedIn', false)).toBeNull();
    },
  );

  it('always shows the mailed link', () => {
    expect(accountScreen('/reset-password', 'signedIn', false)).toBe('reset');
  });

  it('lets a person with an ended session sign in or reset the password', () => {
    const shown = ['/sign-in', '/recover', '/forgot-password', '/sign-up', '/'].map((path) =>
      accountScreen(path, 'signedIn', true),
    );
    expect(shown).toEqual(['signIn', 'recover', 'forgot', null, null]);
  });

  it('knows the paths of the forms', () => {
    expect(isAccountPath('/recover')).toBe(true);
    expect(isAccountPath('/settings')).toBe(false);
    expect(isAccountPath('toString')).toBe(false);
  });
});
