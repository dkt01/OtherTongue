// The result of each answer of the sync routes, through the generated client.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { updateNeeded } from '../pwa/update-needed.svelte';
import { syncApi, TIMEOUT_MS } from './api';

const signal = () => new AbortController().signal;
const answer = (status: number, body: unknown, headers: Record<string, string> = {}) =>
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => Response.json(body, { status, headers })),
  );

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
  updateNeeded.reset();
});

const PUSHED = { accepted: ['a'], duplicates: [], rejected: [] };

describe('syncApi', () => {
  it('gives the answer of a push and of a pull, with the build header', async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(async () => Response.json(PUSHED));
    vi.stubGlobal('fetch', fetch);
    expect(await syncApi.push([], signal())).toEqual({ ok: true, value: PUSHED });
    const request = fetch.mock.calls[0]![0] as Request;
    expect(request.headers.get('OT-App-Build')).toBeTruthy();
    expect(request.headers.get('Content-Type')).toBe('application/json');

    const page = { events: [], cursor: 4, hasMore: false };
    answer(200, page);
    expect(await syncApi.pull(4, signal())).toEqual({ ok: true, value: page });
  });

  it.each([
    [401, { error: 'unauthenticated' }, {}, { kind: 'unauthenticated' }],
    [410, { error: 'account_deleted' }, {}, { kind: 'deleted' }],
    // Another 410 must not delete data.
    [410, { error: 'gone' }, {}, { kind: 'retry' }],
    [429, { error: 'rate_limited' }, { 'Retry-After': '1' }, { kind: 'retry', retryAfter: 1 }],
    [503, { error: 'busy' }, { 'Retry-After': '30' }, { kind: 'retry', retryAfter: 30 }],
    [503, {}, {}, { kind: 'retry' }],
    [500, { error: 'internal' }, {}, { kind: 'retry' }],
    [403, { error: 'bad_origin' }, {}, { kind: 'retry' }],
    [400, { error: 'update_required' }, {}, { kind: 'update' }],
    [413, { error: 'payload_too_large' }, {}, { kind: 'retry', tooLarge: true }],
  ])('reads %i %o', async (status, body, headers, stop) => {
    answer(status, body, headers as Record<string, string>);
    expect(await syncApi.push([], signal())).toEqual({ ok: false, stop });
  });

  it('sends nothing more after update_required', async () => {
    answer(400, { error: 'update_required' });
    await syncApi.push([], signal());
    answer(200, PUSHED);
    expect(await syncApi.push([], signal())).toEqual({ ok: false, stop: { kind: 'update' } });
    expect(fetch).not.toHaveBeenCalled();
  });

  it('treats a network error and a body of another shape as a failure', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => Promise.reject(new TypeError('offline'))),
    );
    expect(await syncApi.pull(0, signal())).toEqual({ ok: false, stop: { kind: 'retry' } });
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('<html>')),
    );
    expect(await syncApi.pull(0, signal())).toEqual({ ok: false, stop: { kind: 'retry' } });
  });

  it('refuses a page with an event that lacks what the app reads', async () => {
    answer(200, { events: [{ id: 'a' }], cursor: 1, hasMore: false });
    expect(await syncApi.pull(0, signal())).toEqual({ ok: false, stop: { kind: 'retry' } });
  });

  it('ends a request that hangs, or that the caller aborts', async () => {
    vi.useFakeTimers();
    vi.stubGlobal(
      'fetch',
      vi.fn(
        (request: Request) =>
          new Promise((_resolve, reject) => {
            request.signal.addEventListener('abort', () => reject(new Error('aborted')));
          }),
      ),
    );
    const hung = syncApi.pull(0, signal());
    await vi.advanceTimersByTimeAsync(TIMEOUT_MS);
    expect(await hung).toEqual({ ok: false, stop: { kind: 'retry' } });

    const abort = new AbortController();
    const stopped = syncApi.pull(0, abort.signal);
    await vi.advanceTimersByTimeAsync(1);
    abort.abort();
    expect(await stopped).toEqual({ ok: false, stop: { kind: 'retry' } });
  });
});
