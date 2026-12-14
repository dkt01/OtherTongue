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
    ['/verify-email', 'verify'],
    ['/email', 'signIn'],
    ['constructor', 'signIn'],
  ])('with nobody signed in, shows for %s the form %s', (path, screen) => {
    expect(accountScreen(path, 'signedOut', false)).toBe(screen);
  });

  it.each(['/', '/sign-in', '/sign-up', '/recover'])(
    'leaves %s to the app for a signed-in person',
    (path) => {
      expect(accountScreen(path, 'signedIn', false)).toBeNull();
    },
  );

  it.each([
    ['/reset-password', 'reset'],
    ['/forgot-password', 'forgot'],
    ['/verify-email', 'verify'],
  ])('shows %s also to a signed-in person', (path, screen) => {
    expect(accountScreen(path, 'signedIn', false)).toBe(screen);
  });

  it('lets a person with an ended session sign in or reset the password', () => {
    const shown = ['/sign-in', '/recover', '/forgot-password', '/sign-up', '/'].map((path) =>
      accountScreen(path, 'signedIn', true),
    );
    expect(shown).toEqual(['signIn', 'recover', 'forgot', null, null]);
  });

  // /review is online only, and it comes back after the sign-in: the address does not change.
  it('asks for a sign-in at /review, signed out or with an ended session', () => {
    expect(accountScreen('/review', 'signedOut', false)).toBe('signIn');
    expect(accountScreen('/review', 'signedIn', true)).toBe('signIn');
    expect(accountScreen('/review', 'signedIn', false)).toBeNull();
  });

  it('asks for a sign-in at /email only after the session ended', () => {
    expect(accountScreen('/email', 'signedIn', false)).toBeNull();
    expect(accountScreen('/email', 'signedIn', true)).toBe('signIn');
    expect(accountScreen('/verify-email', 'signedIn', true)).toBe('verify');
    expect(isAccountPath('/email')).toBe(false);
  });

  it('shows the privacy note to everyone, in place of a form', () => {
    for (const path of ['/privacy', '/privacy/']) {
      expect(accountScreen(path, 'signedOut', false)).toBeNull();
      expect(accountScreen(path, 'signedIn', false)).toBeNull();
      expect(accountScreen(path, 'signedIn', true)).toBeNull();
    }
  });

  it('asks for a sign-in at /recovery-codes only after the session ended', () => {
    expect(accountScreen('/recovery-codes', 'signedIn', false)).toBeNull();
    expect(accountScreen('/recovery-codes', 'signedIn', true)).toBe('signIn');
    expect(accountScreen('/recovery-codes', 'signedOut', false)).toBe('signIn');
    expect(isAccountPath('/recovery-codes')).toBe(false);
  });

  it('knows the paths of the forms', () => {
    expect(isAccountPath('/recover')).toBe(true);
    expect(isAccountPath('/settings')).toBe(false);
    expect(isAccountPath('toString')).toBe(false);
  });
});
