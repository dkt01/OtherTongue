// Fail if the PWA's initial load or the chunk of /review exceeds its budget (gzip, KiB).
// "Initial" = the entry chunk and its static imports, from Vite's manifest.
// Lazy chunks (dynamic imports) are not counted, so code-splitting is never punished.
// Budgets guard low-end phones; architect-frontend owns the numbers.
// The chunk of /review is `assets/review-<hash>.js` (apps/web/vite.config.ts). Exactly one file
// must have that name, and the service worker must not precache it.
// It also fails if the Telugu font or its licence files are not in the precache,
// or if the precache entry of the font has a revision.
// Run after `npm run build`.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';

const BUDGET = { js: 60, css: 20, review: 25 }; // KiB, gzip
const dist = join('apps', 'web', 'dist');

let manifest;
try {
  manifest = JSON.parse(readFileSync(join(dist, '.vite', 'manifest.json'), 'utf8'));
} catch {
  console.error(`No Vite manifest in ${dist}/.vite. Run "npm run build" first.`);
  process.exit(1);
}

const seen = new Set();
const files = { js: new Set(), css: new Set() };
function walk(key) {
  if (seen.has(key)) return;
  seen.add(key);
  const chunk = manifest[key];
  if (!chunk) return;
  files.js.add(chunk.file);
  for (const css of chunk.css ?? []) files.css.add(css);
  for (const imp of chunk.imports ?? []) walk(imp); // static imports only
}
for (const [key, chunk] of Object.entries(manifest)) if (chunk.isEntry) walk(key);

const gzKiB = (set) =>
  [...set].reduce((sum, f) => sum + gzipSync(readFileSync(join(dist, f))).length, 0) / 1024;

let failed = false;
for (const kind of ['js', 'css']) {
  const size = gzKiB(files[kind]);
  const over = size > BUDGET[kind];
  failed ||= over;
  console.log(
    `${over ? 'FAIL' : 'OK  '} initial ${kind.toUpperCase()} (gzip): ${size.toFixed(1)} KiB of ${BUDGET[kind]} KiB (${files[kind].size} files)`,
  );
}
const reviewChunks = readdirSync(join(dist, 'assets')).filter((f) => /^review-[\w-]+\.js$/.test(f));
if (reviewChunks.length !== 1) {
  console.error(
    `FAIL ${reviewChunks.length} files have the name assets/review-<hash>.js. One must have it.`,
  );
  console.error('Check "chunkFileNames" in apps/web/vite.config.ts, then build again.');
  process.exit(1);
}
const review = `assets/${reviewChunks[0]}`;
const reviewSize = gzKiB(new Set([review]));
const reviewOver = reviewSize > BUDGET.review;
failed ||= reviewOver;
console.log(
  `${reviewOver ? 'FAIL' : 'OK  '} review chunk (gzip): ${reviewSize.toFixed(1)} KiB of ${BUDGET.review} KiB`,
);

// The Telugu font and its licence files must work offline, so they must be in the precache.
const fontRecord = JSON.parse(
  readFileSync(join('scripts', 'fonts', 'noto-sans-telugu.source.json'), 'utf8'),
);
const fontUrl = fontRecord.output.path.replace('apps/web/public/', '');
const folder = fontUrl.slice(0, fontUrl.lastIndexOf('/'));
const serviceWorker = readFileSync(join(dist, 'sw.js'), 'utf8');
const missing = [fontUrl, `${folder}/OFL.txt`, `${folder}/NOTICE.txt`].filter(
  (url) => !serviceWorker.includes(`"${url}"`),
);
if (missing.length > 0) {
  console.error(`FAIL not in the service worker precache: ${missing.join(', ')}`);
  console.error('Check "globPatterns" in apps/web/src/lib/pwa/workbox.ts, then build again.');
  process.exit(1);
}
// With a revision, the service worker downloads the font again on the first visit.
if (!serviceWorker.includes(`url:"${fontUrl}",revision:null`)) {
  console.error(`FAIL the precache entry of ${fontUrl} does not have "revision:null".`);
  console.error('Check "dontCacheBustURLsMatching" in apps/web/src/lib/pwa/workbox.ts.');
  process.exit(1);
}
console.log('OK   the Telugu font and its licence files are in the precache');
// A learner must never download the chunk of /review.
if (serviceWorker.includes(review)) {
  console.error(`FAIL the service worker precaches ${review}.`);
  console.error('Check "globIgnores" in apps/web/src/lib/pwa/workbox.ts.');
  process.exit(1);
}
console.log('OK   the review chunk is not in the precache');

if (failed) {
  console.error(
    'Budget exceeded. Reduce the load, or ask architect-frontend to change the budget.',
  );
  process.exit(1);
}
