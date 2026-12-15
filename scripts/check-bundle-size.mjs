// Fail if the PWA's initial load or the chunk of /review exceeds its budget (gzip, KiB).
// "Initial" = the entry chunk and its static imports, from Vite's manifest.
// Lazy chunks (dynamic imports) are not counted, so code-splitting is never punished.
// Budgets guard low-end phones; architect-frontend owns the numbers.
// The files of /review are `assets/review-<hash>.js` and `.css` (apps/web/vite.config.ts). One
// file of each type must have that name. They share one budget, and the service worker must not
// precache them.
// It also fails if the keyboard panel is not a lazy chunk (keyboard spec section 9, rule 1).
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
const assets = readdirSync(join(dist, 'assets'));
const review = ['js', 'css'].map((type) => {
  const names = assets.filter((f) => new RegExp(`^review-[\\w-]+\\.${type}$`).test(f));
  if (names.length !== 1) {
    console.error(
      `FAIL ${names.length} files have the name assets/review-<hash>.${type}. One must have it.`,
    );
    console.error('Check "chunkFileNames" and "assetFileNames" in apps/web/vite.config.ts.');
    process.exit(1);
  }
  return `assets/${names[0]}`;
});
const reviewSize = gzKiB(new Set(review));
const reviewOver = reviewSize > BUDGET.review;
failed ||= reviewOver;
console.log(
  `${reviewOver ? 'FAIL' : 'OK  '} review chunk, JS and CSS (gzip): ${reviewSize.toFixed(1)} KiB of ${BUDGET.review} KiB`,
);

// The keyboard panel loads on first need: no static import can put it in the initial chunks.
const PANEL = 'src/lib/keyboard/KeyboardPanel.svelte';
if (!manifest[PANEL]?.isDynamicEntry || seen.has(PANEL)) {
  console.error(`FAIL ${PANEL} is not a lazy chunk of its own in the Vite manifest.`);
  console.error('Only KeyboardDock.svelte can import it, with a dynamic import().');
  process.exit(1);
}
console.log('OK   the keyboard panel is not in the initial chunk');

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
// A learner must never download the files of /review.
const cached = review.filter((file) => serviceWorker.includes(file));
if (cached.length > 0) {
  console.error(`FAIL the service worker precaches ${cached.join(', ')}.`);
  console.error('Check "globIgnores" in apps/web/src/lib/pwa/workbox.ts.');
  process.exit(1);
}
console.log('OK   the review files are not in the precache');

if (failed) {
  console.error(
    'Budget exceeded. Reduce the load, or ask architect-frontend to change the budget.',
  );
  process.exit(1);
}
