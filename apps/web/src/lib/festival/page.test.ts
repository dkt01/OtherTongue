import { describe, expect, it } from 'vitest';
import type { Status } from '../auth/auth.svelte';
import { CULTURE_PATH, homePath, isDictionaryPath, LESSON_PATH, lessonPath } from '../path/routes';
import { pageKind } from './page.svelte';

const auth = (status: Status, more: { newAccount?: unknown; expired?: boolean } = {}) => ({
  status,
  newAccount: null,
  expired: false,
  ...more,
});
const IN = auth('signedIn');

// Spec section 6, rules 1, 2 and 8: which festival parts a page can have.
describe('the kind of a page', () => {
  it('is a Home page for Learn and for Script, also with a chosen lesson', () => {
    for (const path of [
      '/',
      homePath({ tab: 'lessons', selected: null }),
      homePath({ tab: 'script', selected: null }),
      homePath({ tab: 'lessons', selected: 'te-lesson-1' }),
      homePath({ tab: 'script', selected: 'te-script-1' }),
    ])
      expect(pageKind(path, IN), path).toBe('home');
    expect(pageKind('/', auth('guest'))).toBe('home');
  });

  it('has only the badge on each other page with the logo tile', () => {
    for (const path of [
      '/dictionary',
      '/dictionary/word/te-amma',
      CULTURE_PATH,
      `${CULTURE_PATH}/te-fest-harvest`,
      '/settings',
      '/you',
      '/progress',
      '/help',
      '/welcome',
      '/privacy',
      '/privacy/',
    ])
      expect(pageKind(path, IN), path).toBe('badge');
  });

  it('has no festival part on a task page and in the review portal', () => {
    for (const path of [lessonPath('te-lesson-1'), '/lesson/te-lesson-1/', '/review', '/review/'])
      expect(pageKind(path, IN), path).toBe('plain');
  });

  it('has no festival part on a form', () => {
    for (const path of ['/sign-in', '/sign-up', '/recover', '/forgot-password', '/reset-password'])
      expect(pageKind(path, auth('signedOut')), path).toBe('plain');
    // The recovery codes of a new account, on each path.
    expect(pageKind('/', auth('signedIn', { newAccount: {} }))).toBe('plain');
    expect(pageKind('/settings', auth('signedIn', { newAccount: {} }))).toBe('plain');
  });

  it('has no festival part while the session loads, and after it failed', () => {
    for (const status of ['loading', 'error'] as const) {
      expect(pageKind('/', auth(status))).toBe('plain');
      expect(pageKind('/privacy', auth(status))).toBe('plain');
    }
  });

  it('has the badge on the privacy note of a visitor with no session', () => {
    expect(pageKind('/privacy', auth('signedOut'))).toBe('badge');
  });

  // `page.svelte.ts` has copies of 2 path rules of App.svelte (../path/routes.ts).
  it('gives the answers of the path rules of the app for a lesson and for the Dictionary', () => {
    const paths = [
      '/lesson/te-lesson-1',
      '/lesson/te-lesson-1/',
      '/lesson/',
      '/lesson/UPPER',
      '/lesson/a/b',
      `/lesson/${'a'.repeat(64)}`,
      `/lesson/${'a'.repeat(65)}`,
      '/lessons/te-lesson-1',
      '/dictionary',
      '/dictionary/',
      '/dictionary/te-amma',
      '/dictionary/culture/te-fest-harvest',
      '/dictionaries',
      '/dictionary-old',
      '/',
      '/script',
    ];
    for (const path of paths) {
      const kind = pageKind(path, IN);
      expect(kind === 'plain', `a lesson: ${path}`).toBe(LESSON_PATH.test(path));
      expect(kind === 'badge', `the Dictionary: ${path}`).toBe(isDictionaryPath(path));
    }
  });
});
