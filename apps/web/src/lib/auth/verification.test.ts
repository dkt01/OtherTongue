import { describe, expect, it, vi } from 'vitest';
import { failed, type Result } from './api';
import { canRetry, createVerification } from './verification.svelte';

const ok: Result<true> = { ok: true, value: true };

function setup(...answers: Result<true>[]) {
  const send = vi.fn(async () => answers.shift() ?? ok);
  const verified = vi.fn();
  return { send, verified, check: createVerification('abc', verified, send) };
}

describe('the verification of a mailed link', () => {
  it('sends the token once', async () => {
    const { check, send, verified } = setup();
    expect(check.state).toEqual({ kind: 'ready' });
    const first = check.run();
    expect(check.state).toEqual({ kind: 'sending' });
    await Promise.all([first, check.run()]);
    await check.run();
    expect(check.state).toEqual({ kind: 'done' });
    expect(send).toHaveBeenCalledExactlyOnceWith('abc');
    expect(verified).toHaveBeenCalledOnce();
  });

  it.each(['network', 'rate_limited', 'update_required', 'unknown'])(
    'can send the token again after %s',
    async (code) => {
      const { check, send, verified } = setup(failed(code));
      await check.run();
      expect(canRetry(check.state)).toBe(true);
      expect(verified).not.toHaveBeenCalled();
      await check.run();
      expect(check.state).toEqual({ kind: 'done' });
      expect(send).toHaveBeenCalledTimes(2);
    },
  );

  it('does not send a token again that the server refused', async () => {
    const { check, send, verified } = setup(failed('invalid_token'));
    await check.run();
    expect(canRetry(check.state)).toBe(false);
    await check.run();
    expect(send).toHaveBeenCalledOnce();
    expect(verified).not.toHaveBeenCalled();
  });
});
