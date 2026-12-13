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

  it('tells offline from an unreachable server', () => {
    expect(formError({ code: 'network' }, 'signIn', false).text).toBe(offlineText('signIn'));
    expect(formError({ code: 'network' }, 'signIn', true).text).toContain('could not reach');
    expect(offlineText('signUp')).toContain('create an account');
    expect(offlineText('recover')).toContain('use a recovery code');
    expect(offlineText('forgot')).toContain('ask for a reset email');
    expect(offlineText('reset')).toContain('set a new password');
  });
});
