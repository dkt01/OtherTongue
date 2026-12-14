import { describe, expect, it, vi } from 'vitest';
import { takeLinkToken } from './link-token';

const take = (hash: string, pathname = '/reset-password') => {
  const replaceState = vi.fn();
  const token = takeLinkToken({ hash, pathname, search: '' }, { replaceState, state: null });
  return { token, replaceState };
};

describe('the mailed link', () => {
  it.each(['/reset-password', '/verify-email'])(
    'gives the token and takes it off the address %s',
    (path) => {
      const { token, replaceState } = take('#token=abc-DEF_123', path);
      expect(token).toBe('abc-DEF_123');
      expect(replaceState).toHaveBeenCalledExactlyOnceWith(null, '', path);
    },
  );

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
