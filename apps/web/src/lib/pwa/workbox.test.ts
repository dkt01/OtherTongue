// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { workboxOptions } from './workbox';

const [apiRule] = workboxOptions.runtimeCaching;

type Match = (options: { sameOrigin: boolean; url: URL }) => boolean;
// The same step as the build: Workbox writes the function into sw.js as text.
const copied = new Function(`return (${String(apiRule!.urlPattern)})`)() as Match;
const matches = (path: string, sameOrigin = true) =>
  copied({ sameOrigin, url: new URL(path, 'https://app.example') });

const denied = (pathAndQuery: string) =>
  workboxOptions.navigateFallbackDenylist.some((pattern) => pattern.test(pathAndQuery));

describe('API requests', () => {
  it('use the network only', () => {
    expect(workboxOptions.runtimeCaching).toHaveLength(1);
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
