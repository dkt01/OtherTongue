// Fail if the PWA's initial load exceeds its budgets (gzip, KiB).
// "Initial" = the entry chunk and its static imports, from Vite's manifest.
// Lazy chunks (dynamic imports) are not counted, so code-splitting is never punished.
// Budgets guard low-end phones; architect-frontend owns the numbers.
// Run after `npm run build`.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';

const BUDGET = { js: 60, css: 20 }; // KiB, gzip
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
if (failed) {
  console.error(
    'Budget exceeded. Reduce the initial load, or ask architect-frontend to change the budget.',
  );
  process.exit(1);
}
