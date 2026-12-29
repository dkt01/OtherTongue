import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Answer } from '../auth/api';
import { loadClip, type SendClip } from './clip-load';

const webm = () => new Blob(['x'], { type: 'audio/webm' });
const reply = (status: number, error?: string, headers?: HeadersInit): Answer => ({
  response: new Response(null, { status, headers }),
  ...(status === 200 ? { data: webm() } : { error: { error } }),
});
const load = (send: SendClip, online = true, signal = new AbortController().signal) =>
  loadClip('a', 'i', signal, () => online, send);

afterEach(() => vi.useRealTimers());

describe('loadClip', () => {
  it('gives the bytes of the clip of the item', async () => {
    const send = vi.fn<SendClip>(async () => reply(200));
    expect((await load(send)).kind).toBe('ready');
    expect(send.mock.calls[0]![0].path).toEqual({ assignment_id: 'a', item_id: 'i' });
  });

  it.each([
    [reply(401), 'signIn'],
    [reply(403, 'forbidden'), 'notReviewer'],
    [reply(400, 'update_required'), 'updateNeeded'],
    [reply(404, 'not_found'), 'gone'],
    [reply(404, 'clip_unavailable'), 'failed'],
    [reply(409, 'set_closed'), 'closed'],
    [reply(500, 'internal'), 'failed'],
    // A captive portal answers 200 with a page.
    [{ response: new Response(null), data: new Blob(['<p>'], { type: 'text/html' }) }, 'failed'],
  ])('reads refusal %#', async (answer, kind) => {
    expect((await load(async () => answer)).kind).toBe(kind);
  });

  it('says "offline" with no response and no connection', async () => {
    const send: SendClip = async () => {
      throw new TypeError('Failed to fetch');
    };
    expect((await load(send, false)).kind).toBe('offline');
    expect((await load(send)).kind).toBe('failed');
  });

  it('asks again after the Retry-After of a 429', async () => {
    vi.useFakeTimers();
    const send = vi
      .fn<SendClip>()
      .mockResolvedValueOnce(reply(429, 'rate_limited', { 'Retry-After': '5' }))
      .mockResolvedValue(reply(200));
    const result = load(send);
    await vi.advanceTimersByTimeAsync(4_900);
    expect(send).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(200);
    expect((await result).kind).toBe('ready');
  });

  it('reads at most 4 clips at a time', async () => {
    const done: (() => void)[] = [];
    const send = vi.fn<SendClip>(
      () => new Promise((resolve) => done.push(() => resolve(reply(200)))),
    );
    const all = Array.from({ length: 6 }, () => load(send));
    await vi.waitFor(() => expect(send).toHaveBeenCalledTimes(4));
    done.splice(0).forEach((finish) => finish());
    await vi.waitFor(() => expect(send).toHaveBeenCalledTimes(6));
    done.splice(0).forEach((finish) => finish());
    expect((await Promise.all(all)).map((each) => each.kind)).toEqual(Array(6).fill('ready'));
  });

  it('sends nothing for a card that closed', async () => {
    const send = vi.fn<SendClip>(async () => reply(200));
    const closed = new AbortController();
    closed.abort();
    expect((await load(send, true, closed.signal)).kind).toBe('failed');
    expect(send).not.toHaveBeenCalled();
  });
});

it('the app CSP lets a clip play from a blob URL (ADR-0019 section 3, rule 5)', () => {
  // The path is from apps/web, where Vitest runs.
  const caddyfile = readFileSync('../../infra/caddy/Caddyfile', 'utf8');
  expect(caddyfile).toContain("media-src 'self' blob:;");
});
