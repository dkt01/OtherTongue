// The auth routes through the generated client: one result shape for each failure.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { updateNeeded } from '../pwa/update-needed.svelte';
import { authApi } from './api';

const SESSION = {
  user_id: '0b9f6c3e-6f1d-4a43-9c55-2f1f0f6f7b10',
  username: 'Asha',
  roles: ['student'],
  recovery_codes_left: 10,
  deletion_notice: true,
};

const json = (status: number, body: unknown, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', ...headers },
  });

function answer(respond: () => Response | Promise<never>) {
  const requests: Request[] = [];
  vi.stubGlobal('fetch', async (request: Request) => {
    requests.push(request);
    return respond();
  });
  return requests;
}

afterEach(() => {
  vi.unstubAllGlobals();
  updateNeeded.reset();
});

describe('authApi', () => {
  it('sends the current password for new codes, and gives the codes', async () => {
    const codes = ['AAAA-BBBB-CCCC-DDDD'];
    const requests = answer(() => json(200, { recovery_codes: codes }));
    expect(await authApi.renewCodes('secret words')).toEqual({ ok: true, value: codes });
    expect(requests[0]!.method).toBe('POST');
    expect(new URL(requests[0]!.url).pathname).toBe('/api/v1/auth/recovery-codes');
    expect(await requests[0]!.json()).toEqual({ current_password: 'secret words' });
  });

  it.each([{}, { recovery_codes: [] }, { recovery_codes: [1] }])(
    'gives "unknown" for new codes that the body %o does not have',
    async (body) => {
      answer(() => json(200, body));
      expect(await authApi.renewCodes('pw')).toEqual({
        ok: false,
        failure: { code: 'unknown' },
      });
    },
  );

  it('sends the sign-in to the API with the build number', async () => {
    const requests = answer(() => json(200, SESSION));
    expect(await authApi.login('Asha', 'secret words')).toEqual({ ok: true, value: SESSION });
    expect(requests[0]!.method).toBe('POST');
    expect(new URL(requests[0]!.url).pathname).toBe('/api/v1/auth/login');
    expect(requests[0]!.headers.get('OT-App-Build')).toMatch(/^\d+$/);
    expect(await requests[0]!.json()).toEqual({ username: 'Asha', password: 'secret words' });
  });

  it('gives the code and the Retry-After of a refusal', async () => {
    answer(() => json(429, { error: 'rate_limited' }, { 'Retry-After': '90' }));
    expect(await authApi.login('a', 'b')).toEqual({
      ok: false,
      failure: { code: 'rate_limited', retryAfter: 90 },
    });
  });

  it('gives "unknown" for an error with no code', async () => {
    answer(() => new Response('<h1>Bad gateway</h1>', { status: 502 }));
    expect(await authApi.session()).toEqual({ ok: false, failure: { code: 'unknown' } });
  });

  it('gives "network" when no answer arrives', async () => {
    answer(() => Promise.reject(new TypeError('Failed to fetch')));
    expect(await authApi.session()).toEqual({ ok: false, failure: { code: 'network' } });
  });

  it('gives "update_required" for the refusal of the build, also after it', async () => {
    const requests = answer(() => json(400, { error: 'update_required' }));
    const refused = { ok: false, failure: { code: 'update_required' } };
    expect(await authApi.session()).toMatchObject(refused);
    // guardedFetch sends no more requests.
    expect(await authApi.session()).toMatchObject(refused);
    expect(requests).toHaveLength(1);
  });

  it.each([
    ['text', new Response('live 1', { headers: { 'Content-Type': 'text/plain' } })],
    ['no user ID', json(200, { username: 'Asha' })],
    ['an odd user ID', json(200, { ...SESSION, user_id: '../x' })],
  ])('does not take a 200 with %s as a session', async (_name, response) => {
    answer(() => response);
    expect(await authApi.session()).toEqual({ ok: false, failure: { code: 'unknown' } });
  });

  it('gives the recovery codes of a new account', async () => {
    const codes = ['AAAA-BBBB-CCCC-DDDD'];
    answer(() => json(201, { session: SESSION, recovery_codes: codes }));
    expect(await authApi.signup({ invite_code: 'x', username: 'Asha', password: 'pw' })).toEqual({
      ok: true,
      value: codes,
    });
  });

  it.each([{}, { recovery_codes: [1] }])(
    'makes the account with no codes from the body %o',
    async (body) => {
      answer(() => json(201, body));
      expect(await authApi.signup({ invite_code: 'x', username: 'A', password: 'pw' })).toEqual({
        ok: true,
        value: [],
      });
    },
  );

  it('sends the reset routes and the recovery code', async () => {
    const requests = answer(() => json(200, SESSION));
    await authApi.recover({ username: 'Asha', code: 'c', new_password: 'n' });
    await authApi.resetConfirm({ token: 't', new_password: 'n' });
    expect(requests.map((request) => new URL(request.url).pathname)).toEqual([
      '/api/v1/auth/recover',
      '/api/v1/auth/reset/confirm',
    ]);
    // The API refuses `Origin: null`, which other modes can send from these pages.
    expect(requests.map((request) => request.mode)).toEqual(['cors', 'cors']);
    expect(await requests[1]!.json()).toEqual({ token: 't', new_password: 'n' });
  });

  it('takes 202 as a reset request', async () => {
    const requests = answer(() => new Response(null, { status: 202 }));
    expect(await authApi.resetRequest({ username: 'Asha' })).toEqual({ ok: true, value: true });
    expect(new URL(requests[0]!.url).pathname).toBe('/api/v1/auth/reset/request');
    expect(await requests[0]!.json()).toEqual({ username: 'Asha' });
  });

  it('sends the address with the current password, and takes 202', async () => {
    const requests = answer(() => new Response(null, { status: 202 }));
    const body = { email: 'asha@example.test', current_password: 'pw' };
    expect(await authApi.setEmail(body)).toEqual({ ok: true, value: true });
    expect(new URL(requests[0]!.url).pathname).toBe('/api/v1/auth/email');
    expect(await requests[0]!.json()).toEqual(body);
  });

  it('sends the token of a verification link, and takes 204', async () => {
    const requests = answer(() => new Response(null, { status: 204 }));
    expect(await authApi.verifyEmail('t')).toEqual({ ok: true, value: true });
    expect(new URL(requests[0]!.url).pathname).toBe('/api/v1/auth/email/verify');
    expect(requests[0]!.mode).toBe('cors');
    expect(await requests[0]!.json()).toEqual({ token: 't' });
  });

  it('takes 204 as a sign-out', async () => {
    answer(() => new Response(null, { status: 204 }));
    expect(await authApi.logout()).toEqual({ ok: true, value: true });
  });
});
