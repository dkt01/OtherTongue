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
    ['internal', null],
  ])('has words for %s', (code, field) => {
    const error = formError({ code }, 'signUp', true);
    expect(error.field).toBe(field);
    expect(error.text).toMatch(/^[A-Z].*\.$/);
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
  });
});
