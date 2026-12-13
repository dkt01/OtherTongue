import { describe, expect, it, vi } from 'vitest';
import { resetRequestBody, takeResetToken } from './reset';

const take = (hash: string) => {
  const replaceState = vi.fn();
  const token = takeResetToken(
    { hash, pathname: '/reset-password', search: '' },
    { replaceState, state: null },
  );
  return { token, replaceState };
};

describe('the mailed link', () => {
  it('gives the token and takes it off the address', () => {
    const { token, replaceState } = take('#token=abc-DEF_123');
    expect(token).toBe('abc-DEF_123');
    expect(replaceState).toHaveBeenCalledExactlyOnceWith(null, '', '/reset-password');
  });

  it.each(['#token=', '#other=1', '#abc'])('removes %s, which has no token', (hash) => {
    const { token, replaceState } = take(hash);
    expect(token).toBeNull();
    expect(replaceState).toHaveBeenCalledOnce();
  });

  it('leaves an address with no fragment', () => {
    const { token, replaceState } = take('');
    expect(token).toBeNull();
    expect(replaceState).not.toHaveBeenCalled();
  });
});

describe('the reset request', () => {
  it.each([
    [' Asha ', { username: 'Asha' }],
    ['రవి', { username: 'రవి' }],
    ['asha@example.test', { email: 'asha@example.test' }],
    ['  ', null],
    ['', null],
  ])('sends exactly one field for %j', (input, body) => {
    expect(resetRequestBody(input)).toEqual(body);
  });
});
