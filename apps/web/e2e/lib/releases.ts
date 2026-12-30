/**
 * Two releases of the app on one origin, for the update tests. Release 1 is the build of the
 * Playwright server (dist-e2e). Release 2 is a second real build: its files have other names, and
 * its index.html has a mark. `deploy()` swaps the files that the server has, as a release does.
 */
import type { Page } from '@playwright/test';
import { readFile, stat } from 'node:fs/promises';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'vite';
import { LATE_PRESS_MS } from '../../src/lib/whats-new/sheet';

const app = fileURLToPath(new URL('../..', import.meta.url));
export const FIRST_RELEASE = join(app, 'dist-e2e');
export const MARK = 'meta[name="ot-test-release"]';

/** Waits until the popup "What's new" takes a press of a pointer: it ignores an early one. */
export const pastLatePress = (page: Page) => page.waitForTimeout(LATE_PRESS_MS + 200);

/** `texts` are the release texts of "What's new" in the build. The e2e build has none. */
export async function buildSecondRelease(
  outDir: string,
  texts?: { version: string; items: string[] }[],
): Promise<void> {
  await build({
    root: app,
    configFile: join(app, 'vite.config.ts'),
    mode: 'e2e',
    logLevel: 'error',
    // These win over the values of the config file.
    define: texts && {
      __RELEASE_TEXTS__: JSON.stringify(texts),
      __NEWEST_RELEASE__: JSON.stringify(texts[0]?.version ?? null),
    },
    build: {
      outDir,
      emptyOutDir: true,
      rolldownOptions: {
        output: {
          entryFileNames: 'assets/v2-[name]-[hash].js',
          chunkFileNames: 'assets/v2-[name]-[hash].js',
        },
      },
    },
    plugins: [
      {
        name: 'ot-test-release',
        transformIndexHtml: () => [
          { tag: 'meta', attrs: { name: 'ot-test-release', content: '2' }, injectTo: 'head' },
        ],
      },
    ],
  });
}

const TYPES: Record<string, string> = {
  '.css': 'text/css',
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.json': 'application/json',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.webmanifest': 'application/manifest+json',
  '.woff2': 'font/woff2',
};

/**
 * A static server on a free port. A path with no extension gets index.html. `hold` leaves the
 * requests for a path with no answer.
 */
export async function serveReleases(second: string) {
  let root = FIRST_RELEASE;
  const held = new Map<string, () => void>();
  const server = createServer(async (request, response) => {
    const path = new URL(request.url!, 'http://localhost').pathname;
    const arrived = held.get(path);
    if (arrived) return arrived();
    // `normalize` of a path that starts at "/" cannot go above it.
    const file = join(root, normalize(extname(path) ? path : '/index.html'));
    try {
      await stat(file);
      response.writeHead(200, {
        'Content-Type': TYPES[extname(file)] ?? 'application/octet-stream',
        'Cache-Control': 'no-cache',
      });
      response.end(await readFile(file));
    } catch {
      response.writeHead(404).end();
    }
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  return {
    url: `http://localhost:${(server.address() as AddressInfo).port}`,
    deploy: () => void (root = second),
    /** Never answers a request for this path. The promise resolves when one arrives. */
    hold: (path: string) => new Promise<void>((resolve) => held.set(path, resolve)),
    close: () =>
      new Promise<void>((resolve) => {
        server.closeAllConnections();
        server.close(() => resolve());
      }),
  };
}
