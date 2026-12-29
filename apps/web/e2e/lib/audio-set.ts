/**
 * A made-up audio set for the tests of the audio card of /review (ADR-0019). The clips are
 * silence, made here. It is not a real batch and no voice made it.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Page } from '@playwright/test';
import type { AudioItem, ReviewItems } from '../../src/lib/api/client';
import { setQueue, SET_ID } from './review-set';

const id = (at: number) => `00000000-0000-4000-8000-0000000000${String(at).padStart(2, '0')}`;
const GROUP = '10000000-0000-4000-8000-000000000001';

/** Silence as 8 kHz mono 8-bit WAV. */
function wav(seconds: number): Buffer {
  const samples = Math.round(8000 * seconds);
  const file = Buffer.alloc(44 + samples, 128);
  file.write('RIFF', 0);
  file.writeUInt32LE(36 + samples, 4);
  file.write('WAVEfmt ', 8);
  file.writeUInt32LE(16, 16);
  file.writeUInt16LE(1, 20);
  file.writeUInt16LE(1, 22);
  file.writeUInt32LE(8000, 24);
  file.writeUInt32LE(8000, 28);
  file.writeUInt16LE(1, 32);
  file.writeUInt16LE(8, 34);
  file.write('data', 36);
  file.writeUInt32LE(samples, 40);
  return file;
}

const clip = (position: number, text: string, group_id: string | null = null): AudioItem => ({
  item_id: id(position),
  position,
  group_id,
  text,
  state: 'not_answered',
  client_answer_id: null,
});

/** Card 1 and card 3 have one clip, card 2 has a group of 3. */
export const audioItems = (): AudioItem[] => [
  clip(1, 'తమ్ముడు'),
  clip(2, 'అక్క', GROUP),
  clip(3, 'అక్క', GROUP),
  clip(4, 'అక్క', GROUP),
  clip(5, 'అమ్మ'),
];

export const audioSet = (items = audioItems(), closed = false): ReviewItems => ({
  assignment_id: SET_ID,
  batch_number: 'A900',
  title: 'Audio clips, batch A900',
  language: 'te',
  intro: [],
  closed,
  items: [],
  audio: { bars: { correct_sounds: 4, natural: 3 }, items },
});

/** The CSP of the app, as the proxy sends it (infra/caddy/Caddyfile). */
export function appCsp(): string {
  const caddyfile = readFileSync(join(process.cwd(), '../../infra/caddy/Caddyfile'), 'utf8');
  return /Content-Security-Policy "([^"]+)"/.exec(caddyfile)![1]!;
}

export interface AudioStub {
  set: ReviewItems;
  /** The bodies of the answers, in the order that they came. */
  sent: Record<string, unknown>[];
  /** The number of each clip that the app read. */
  read: number[];
  /** Answers the next clip reads with this, before the clip. */
  clipRefusals: { status: number; error: string; retryAfter?: number }[];
}

/**
 * The review routes of one audio set. With `csp`, the page has the CSP of the app, so a clip that
 * the policy blocks does not play.
 */
export async function audioApi(
  page: Page,
  { set = audioSet(), csp = false, seconds = 0.2 } = {},
): Promise<AudioStub> {
  const stub: AudioStub = { set, sent: [], read: [], clipRefusals: [] };
  if (csp) {
    const policy = appCsp();
    await page.route(
      (url) => url.pathname === '/review',
      async (route) => {
        const response = await route.fetch();
        await route.fulfill({
          response,
          headers: { ...response.headers(), 'content-security-policy': policy },
        });
      },
    );
  }
  await page.route('**/api/v1/review/queue', (route) => {
    const queue = setQueue();
    queue.assignments[0]!.batch_number = 'A900';
    return route.fulfill({ json: queue });
  });
  await page.route('**/api/v1/review/assignments/*/items', (route) =>
    route.fulfill({ json: stub.set }),
  );
  await page.route('**/api/v1/review/assignments/*/items/*/audio', (route) => {
    const item = route.request().url().split('/').at(-2)!;
    stub.read.push(Number(item.slice(-2)));
    const refusal = stub.clipRefusals.shift();
    if (refusal) {
      return route.fulfill({
        status: refusal.status,
        json: { error: refusal.error },
        headers: refusal.retryAfter ? { 'Retry-After': String(refusal.retryAfter) } : {},
      });
    }
    return route.fulfill({
      body: wav(seconds),
      contentType: 'audio/wav',
      headers: { 'Cache-Control': 'no-store' },
    });
  });
  await page.route('**/api/v1/review/answers/*', (route) => {
    const body = route.request().postDataJSON() as Record<string, unknown>;
    stub.sent.push(body);
    const key = route.request().url().split('/').pop()!;
    return route.fulfill({
      status: 201,
      json: { client_answer_id: key, item_id: body.item_id, latest: true },
    });
  });
  return stub;
}
