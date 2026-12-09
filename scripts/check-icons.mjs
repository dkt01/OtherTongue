// Fail if the built app lacks the PWA icons: manifest entries, PNG files with the declared size,
// and the iOS touch icon. Run after `npm run build`.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const dist = join('apps', 'web', 'dist');
const errors = [];

function read(name, encoding) {
  try {
    return readFileSync(join(dist, name), encoding);
  } catch {
    console.error(`No ${join(dist, name)}. Run "npm run build" first.`);
    process.exit(1);
  }
}

function pngSize(path) {
  const buf = readFileSync(path);
  if (
    buf.length < 24 ||
    buf.toString('latin1', 1, 4) !== 'PNG' ||
    buf.toString('latin1', 12, 16) !== 'IHDR'
  ) {
    return null;
  }
  return `${buf.readUInt32BE(16)}x${buf.readUInt32BE(20)}`;
}

function checkFile(src, sizes) {
  const path = join(dist, src.replace(/^\//, ''));
  if (!existsSync(path)) return errors.push(`${src} is not in dist`);
  const actual = pngSize(path);
  if (actual === null) return errors.push(`${src} is not a PNG file`);
  if (sizes && actual !== sizes) errors.push(`${src} is ${actual}, manifest says ${sizes}`);
}

const manifest = JSON.parse(read('manifest.webmanifest', 'utf8'));
const pngs = (manifest.icons ?? []).filter((i) => i.type === 'image/png' || /\.png$/.test(i.src));
for (const size of ['192x192', '512x512']) {
  if (!pngs.some((i) => i.sizes === size && !/maskable/.test(i.purpose ?? ''))) {
    errors.push(`manifest has no ${size} PNG icon`);
  }
}
if (!pngs.some((i) => /maskable/.test(i.purpose ?? '')))
  errors.push('manifest has no maskable PNG icon');
for (const icon of pngs) checkFile(icon.src, icon.sizes);

const html = read('index.html', 'utf8');
const touch = html.match(/<link[^>]*rel=["']apple-touch-icon["'][^>]*>/);
const href = touch?.[0].match(/href=["']([^"']+)["']/)?.[1];
if (!href) errors.push('index.html has no apple-touch-icon link');
else checkFile(href);

if (errors.length) {
  for (const e of errors) console.error(`FAIL ${e}`);
  process.exit(1);
}
console.log('OK   manifest icons and touch icon are present with the declared sizes');
