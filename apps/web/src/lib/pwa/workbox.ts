/**
 * Service worker rules (ADR-0002, "Service worker caching"). `vite.config.ts` gives them to
 * vite-plugin-pwa. The rules name no runtime cache and no expiry plugin: the service worker
 * writes only the precache. App code owns the pack caches (prefix `ot-pack-`), and an expiry
 * plugin there would delete audio that a learner needs offline. The service worker only reads
 * the pack audio.
 */
import type { VitePWAOptions } from 'vite-plugin-pwa';

export const workboxOptions = {
  // App shell and primary font (ADR-0003). The font licence and notice ship with it.
  // Content packs in public/packs/ stay out: app code (lib/packs/) installs them, with the items
  // in IndexedDB and the files in `ot-pack-` caches.
  globPatterns: ['**/*.{js,css,html,svg,woff2}', 'fonts/**/*.txt'],
  // Without `packs/**`, a pack font would match the pattern above. The JS and CSS of /review stay
  // out, so a learner never downloads them (docs/specs/review-portal.md section 8, rule 1).
  globIgnores: ['**/node_modules/**/*', 'packs/**', '**/review-*.{js,css}'],
  // These file names have a content hash. With no cache-busting, the precache can reuse the
  // browser's HTTP cache and does not download the font a second time on the first visit.
  dontCacheBustURLsMatching: /^assets\/|\.[0-9a-f]{8}\.woff2$/,
  // The worker of a first visit takes the open page at once, so that a lesson also opens if the
  // network goes away. A later version waits for the "Reload" button (update.svelte.ts), so
  // `skipWaiting` is not set.
  clientsClaim: true,
  // A navigation to any app path gets the app shell, also with no network.
  navigateFallback: 'index.html',
  // The API is not the app: a navigation there must reach the server. Matched against path + query.
  // This pattern and the `urlPattern` below must match the same paths: workbox.test.ts checks it.
  navigateFallbackDenylist: [/^\/api([/?]|$)/],
  runtimeCaching: [
    {
      // Must match the same paths as `navigateFallbackDenylist` above.
      // User data never goes into a cache. Workbox copies this function into sw.js as text,
      // so it must not use anything from outside its body.
      urlPattern: ({ sameOrigin, url }) => sameOrigin && /^\/api(\/|$)/.test(url.pathname),
      handler: 'NetworkOnly',
    },
    {
      // Pack audio: cache first, from the cache of the version in the URL. Only the requests of an
      // audio element: the pack installer must get its files from the network. A clip that the
      // cache does not hold comes from the network, and only the installer writes it.
      // Workbox's RangeRequestsPlugin needs one fixed cache name, so this handler answers the
      // `Range` header of a media element itself (Safari needs a 206). Both functions are copied
      // into sw.js as text.
      urlPattern: ({ request, sameOrigin, url }) =>
        sameOrigin &&
        request.destination === 'audio' &&
        /^\/packs\/[a-z0-9-]+\/\d+\/audio\//.test(url.pathname),
      handler: async ({ request, url }) => {
        const [, , pack, version] = url.pathname.split('/');
        const hit = await caches.match(url.href, { cacheName: `ot-pack-${pack}-v${version}` });
        if (!hit) return fetch(request);
        const range = /^bytes=(\d*)-(\d*)$/.exec(request.headers.get('range') ?? '');
        if (!range || (!range[1] && !range[2])) return hit;
        const blob = await hit.blob();
        // `bytes=-n` is the last n bytes.
        const start = range[1] ? Number(range[1]) : Math.max(blob.size - Number(range[2]), 0);
        const end =
          range[1] && range[2] ? Math.min(Number(range[2]), blob.size - 1) : blob.size - 1;
        const headers = new Headers(hit.headers);
        if (start > end) {
          headers.set('Content-Range', `bytes */${blob.size}`);
          headers.set('Content-Length', '0');
          return new Response(null, { status: 416, headers });
        }
        headers.set('Content-Range', `bytes ${start}-${end}/${blob.size}`);
        headers.set('Content-Length', String(end - start + 1));
        return new Response(blob.slice(start, end + 1), { status: 206, headers });
      },
    },
  ],
} satisfies VitePWAOptions['workbox'];
