// Fail if the service worker precaches a content pack file. App code fetches packs and keeps them
// in IndexedDB and its own caches (ADR-0002, "Service worker caching").
// Run after `npm run build`.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const file = join('apps', 'web', 'dist', 'sw.js');

let source;
try {
  source = readFileSync(file, 'utf8');
} catch {
  console.error(`No ${file}. Run "npm run build" first.`);
  process.exit(1);
}

const found = source.match(/["'`]\/?packs\/[^"'`]*/g);
if (found) {
  console.error(
    `FAIL the service worker precaches pack files: ${found.map((f) => f.slice(1)).join(', ')}`,
  );
  process.exit(1);
}
console.log('OK   no content pack file in the precache list');
