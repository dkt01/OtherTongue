// Renders the PNG app icons in apps/web/public from the artwork in icon.svg.
// Run by hand after the artwork changes: node scripts/make-pwa-icons.mjs
// The root package supplies `sharp` as a devDependency. The PNG files are committed, so the build does not need it.
import { readFile, writeFile } from 'node:fs/promises';
import sharp from 'sharp';

const dir = new URL('../apps/web/public/', import.meta.url);
const source = await readFile(new URL('icon.svg', dir), 'utf8');

// Artwork without the rounded background: the glyph elements of icon.svg.
const glyph = source.replace(/[\s\S]*?<rect[^>]*\/>/, '').replace('</svg>', '');
if (glyph.trim() === '' || glyph.includes('<rect')) {
  throw new Error(
    'icon.svg: could not extract the glyph. Expected a background <rect .../> followed by the glyph elements.',
  );
}
const svg = (body) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">${body}</svg>`;
const bg = '<rect width="512" height="512" fill="#1f2937"/>';

// Full-bleed square for the platform to mask. The glyph shrinks to 70% so it stays inside the
// 80% safe circle that the maskable spec requires.
const MASKABLE_SCALE = 0.7;
const offset = (512 * (1 - MASKABLE_SCALE)) / 2;
const maskable = svg(
  `${bg}<g transform="translate(${offset} ${offset}) scale(${MASKABLE_SCALE})">${glyph}</g>`,
);
// iOS rounds the corners itself, so the square must be opaque and full-bleed.
const touch = svg(`${bg}${glyph}`);

const jobs = [
  ['icon-192.png', source, 192],
  ['icon-512.png', source, 512],
  ['icon-maskable-512.png', maskable, 512, true],
  ['apple-touch-icon.png', touch, 180, true],
];
for (const [name, markup, size, opaque] of jobs) {
  let image = sharp(Buffer.from(markup), { density: 384 }).resize(size, size);
  if (opaque) image = image.flatten({ background: '#1f2937' });
  const png = await image.png({ compressionLevel: 9 }).toBuffer();
  await writeFile(new URL(name, dir), png);
  console.log(`${name} ${size}x${size} ${png.length} bytes`);
}
