import { describe, expect, it } from 'vitest';
import { formError, offlineText, waitText } from './messages';

describe('formError', () => {
  it.each([
    ['invalid_invite', 'invite_code'],
    ['username_taken', 'username'],
    ['invalid_username', 'username'],
    ['weak_password', 'password'],
    ['invalid_email', 'email'],
    ['invalid_credentials', null],
    ['rate_limited', null],
    ['busy', null],
    ['update_required', null],
    ['network', null],
    ['sign_in_needed', null],
    ['storage', null],
    ['invalid_recovery', null],
    ['invalid_token', null],
    ['email_unavailable', null],
    ['internal', null],
  ])('has words for %s', (code, field) => {
    const error = formError({ code }, 'signUp', true);
    expect(error.field).toBe(field);
    expect(error.text).toMatch(/^[A-Z].*\.$/);
  });

  // The answer of a sign-up can get lost. The next try then finds the name taken, by the learner.
  it.each(['username_taken', 'sign_in_needed'])(
    'offers a sign-in with the name after %s at sign-up only',
    (code) => {
      expect(formError({ code }, 'signUp', true, ' Asha ').signInAs).toBe('Asha');
      expect(formError({ code }, 'signIn', true, 'Asha').signInAs).toBeUndefined();
    },
  );

  it('tells that the taken name can be the learner’s own', () => {
    const error = formError({ code: 'username_taken' }, 'signUp', true, 'Asha');
    expect(error.text).toContain('If you just made this account, sign in.');
    expect(formError({ code: 'busy' }, 'signUp', true, 'Asha').signInAs).toBeUndefined();
  });

  it('says how long to wait', () => {
    expect(formError({ code: 'rate_limited', retryAfter: 30 }, 'signIn', true).text).toBe(
      'Too many tries. Wait 30 seconds, then try again.',
    );
    expect([1, 59, 60, 61, 900].map(waitText)).toEqual([
      '1 second',
      '59 seconds',
      '1 minute',
      '2 minutes',
      '15 minutes',
    ]);
  });

  it('says hours for the wait of a daily limit', () => {
    expect([7199, 7200, 86_400].map(waitText)).toEqual(['120 minutes', '2 hours', '24 hours']);
  });

  // The server replaces the codes before it answers (docs/specs/auth.md section 5.6).
  it.each(['network', 'unknown', 'internal'])(
    'says that the old codes can be gone after "%s" on the new codes screen',
    (code) => {
      for (const online of [true, false]) {
        const { text } = formError({ code }, 'newCodes', online);
        expect(text).toContain('Your old codes may not work now.');
      }
    },
  );

  it.each([
    'unauthenticated',
    'rate_limited',
    'busy',
    'update_required',
    'step_up_failed',
    'stale',
  ])('does not say it after "%s", which keeps the old codes', (code) => {
    expect(formError({ code }, 'newCodes', true).text).not.toContain('old codes');
  });

  it('tells offline from an unreachable server', () => {
    expect(formError({ code: 'network' }, 'signIn', false).text).toBe(offlineText('signIn'));
    expect(formError({ code: 'network' }, 'signIn', true).text).toContain('could not reach');
    expect(offlineText('signUp')).toContain('create an account');
    expect(offlineText('recover')).toContain('use a recovery code');
    expect(offlineText('forgot')).toContain('ask for a reset email');
    expect(offlineText('reset')).toContain('set a new password');
  });
});

// Each error code of the email routes (docs/specs/auth.md sections 5.8, 5.9 and 8).
describe('the email screens', () => {
  const text = (code: string, screen: 'email' | 'verify') => formError({ code }, screen, true).text;

  it.each([
    [
      'invalid_email',
      'email',
      'Check the email address. Only English letters, numbers and symbols work.',
    ],
    ['step_up_failed', 'password', 'That password is not correct. Check it and try again.'],
  ])('marks a field for %s', (code, field, words) => {
    expect(formError({ code }, 'email', true)).toMatchObject({ field, text: words });
  });

  it.each([
    ['unauthenticated', 'Your session ended. Sign in again to continue.'],
    ['email_unavailable', 'We cannot send email now. Try again later.'],
    ['busy', 'The server is busy. Try again in a moment.'],
  ])('has words for %s', (code, words) => {
    expect(formError({ code }, 'email', true)).toMatchObject({ field: null, text: words });
  });

  it('says how long to wait after too many tries', () => {
    expect(formError({ code: 'rate_limited', retryAfter: 90 }, 'email', true).text).toBe(
      'Too many tries. Wait 2 minutes, then try again.',
    );
  });

  it('does not offer a new link in the words for a bad link', () => {
    expect(text('invalid_token', 'verify')).toBe(
      'This link does not work. It was used, it is older than 30 minutes, or a newer email replaced it.',
    );
  });

  it('sends the learner back to the mail after an update', () => {
    expect(text('update_required', 'verify')).toContain('open the link in your email again');
    expect(text('update_required', 'email')).toContain('then try again');
  });

  it('says what needs the network', () => {
    expect(formError({ code: 'network' }, 'verify', false).text).toBe(
      'You are offline. Connect to the internet to verify your email address.',
    );
    expect(offlineText('email')).toContain('add or change your email address');
  });
});
