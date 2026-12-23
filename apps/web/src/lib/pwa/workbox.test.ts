// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { workboxOptions } from './workbox';

const [apiRule, audioRule] = workboxOptions.runtimeCaching;

type Match = (options: { sameOrigin: boolean; url: URL }) => boolean;
// The same step as the build: Workbox writes the function into sw.js as text.
const copied = new Function(`return (${String(apiRule!.urlPattern)})`)() as Match;
const matches = (path: string, sameOrigin = true) =>
  copied({ sameOrigin, url: new URL(path, 'https://app.example') });

const denied = (pathAndQuery: string) =>
  workboxOptions.navigateFallbackDenylist.some((pattern) => pattern.test(pathAndQuery));

describe('API requests', () => {
  it('use the network only', () => {
    expect(workboxOptions.runtimeCaching).toHaveLength(2);
    expect(apiRule!.handler).toBe('NetworkOnly');
  });

  it.each(['/api', '/api/', '/api/v1/health', '/api/v1/sync/events?after=3', '/api?x=1'])(
    'matches %s, and a navigation there gets no app shell',
    (path) => {
      expect(matches(path)).toBe(true);
      expect(denied(path)).toBe(true);
    },
  );

  it.each(['/', '/apiary', '/lessons/api', '/assets/api.js'])('does not match %s', (path) => {
    expect(matches(path)).toBe(false);
    expect(denied(path)).toBe(false);
  });

  it('does not match another origin', () => {
    expect(matches('/api/v1/health', false)).toBe(false);
  });
});

describe('a new version', () => {
  it('waits for the user, and the first one takes the open page', () => {
    expect(workboxOptions).not.toHaveProperty('skipWaiting');
    expect(workboxOptions.clientsClaim).toBe(true);
  });
});

describe('caches', () => {
  it('writes no runtime cache and uses no expiry plugin', () => {
    for (const rule of workboxOptions.runtimeCaching) {
      expect(Object.keys(rule).sort()).toEqual(['handler', 'urlPattern']);
    }
  });

  it('precaches the app shell and the font, and no content pack', () => {
    expect(workboxOptions.navigateFallback).toBe('index.html');
    expect(workboxOptions.globPatterns).toContain('**/*.{js,css,html,svg,woff2}');
    expect(workboxOptions.globIgnores).toContain('packs/**');
  });

  it('precaches no script and no style of /review', () => {
    expect(workboxOptions.globIgnores).toContain('**/review-*.{js,css}');
  });
});

describe('pack audio', () => {
  type Args = { request: Request; url: URL };
  // The same step as the build: Workbox writes each function into sw.js as text.
  const copy = <F>(source: unknown) => new Function(`return (${String(source)})`)() as F;
  const match = copy<(args: Args & { sameOrigin: boolean }) => boolean>(audioRule!.urlPattern);
  const answer = copy<(args: Args) => Promise<Response>>(audioRule!.handler);
  const PATH = '/packs/te-core/7/audio/abc.webm';

  function args(path = PATH, { destination = 'audio', range = '' } = {}): Args {
    const url = new URL(path, 'https://app.example');
    const headers = new Headers(range ? { range } : {});
    return { url, request: { url: url.href, destination, headers } as unknown as Request };
  }

  const cached = vi.fn();
  const network = vi.fn(async () => new Response('network'));
  beforeEach(() => {
    cached.mockReset().mockImplementation(
      async () =>
        new Response('0123456789', {
          headers: { 'Content-Type': 'video/webm', 'Content-Length': '10' },
        }),
    );
    network.mockClear();
    vi.stubGlobal('caches', { match: cached });
    vi.stubGlobal('fetch', network);
  });
  afterEach(() => vi.unstubAllGlobals());

  it('matches a clip that an audio element asks for', () => {
    expect(match({ ...args(), sameOrigin: true })).toBe(true);
  });

  it.each([
    ['the installer', PATH, '', true],
    ['another origin', PATH, 'audio', false],
    ['the pack file', '/packs/te-core/7/pack.json', 'audio', true],
    ['a lesson font', '/packs/te-core/7/fonts/a/a.woff2', 'audio', true],
    ['the manifest', '/packs/te-core/manifest.json', 'audio', true],
  ])('does not match %s', (_name, path, destination, sameOrigin) => {
    expect(match({ ...args(path, { destination }), sameOrigin })).toBe(false);
  });

  it('answers from the cache of the version in the URL, with no network', async () => {
    const response = await answer(args());
    expect(cached).toHaveBeenCalledWith(`https://app.example${PATH}`, {
      cacheName: 'ot-pack-te-core-v7',
    });
    expect(response.status).toBe(200);
    expect(await response.text()).toBe('0123456789');
    expect(network).not.toHaveBeenCalled();
  });

  it('takes a clip that is not cached from the network', async () => {
    cached.mockResolvedValue(undefined);
    expect(await (await answer(args())).text()).toBe('network');
  });

  it.each([
    ['bytes=0-', '0123456789', 'bytes 0-9/10'],
    ['bytes=2-4', '234', 'bytes 2-4/10'],
    ['bytes=8-99', '89', 'bytes 8-9/10'],
    ['bytes=-3', '789', 'bytes 7-9/10'],
    ['bytes=-99', '0123456789', 'bytes 0-9/10'],
  ])('answers the range %s', async (range, body, contentRange) => {
    const response = await answer(args(PATH, { range }));
    expect(response.status).toBe(206);
    expect(response.headers.get('Content-Range')).toBe(contentRange);
    expect(response.headers.get('Content-Length')).toBe(String(body.length));
    expect(response.headers.get('Content-Type')).toBe('video/webm');
    expect(await response.text()).toBe(body);
  });

  it.each(['bytes=10-', 'bytes=5-2', 'bytes=-0'])('refuses the range %s', async (range) => {
    const response = await answer(args(PATH, { range }));
    expect(response.status).toBe(416);
    expect(response.headers.get('Content-Range')).toBe('bytes */10');
  });

  it.each(['bytes=-', 'bytes=0-1,4-5', 'items=0-1'])(
    'gives the whole clip for the header %s',
    async (range) => {
      expect((await answer(args(PATH, { range }))).status).toBe(200);
    },
  );
});
