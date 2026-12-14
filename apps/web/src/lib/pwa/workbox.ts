/**
 * Service worker rules (ADR-0002, "Service worker caching"). `vite.config.ts` gives them to
 * vite-plugin-pwa. The rules name no runtime cache and no expiry plugin: the service worker
 * writes only the precache. App code owns the pack caches (prefix `ot-pack-`), and an expiry
 * plugin there would delete audio that a learner needs offline.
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
  ],
} satisfies VitePWAOptions['workbox'];
