// Size numbers for the spike report. Run: node spikes/stroke-order/size.mjs
import { readFileSync } from 'node:fs';
import { brotliCompressSync, gzipSync } from 'node:zlib';

const data = JSON.parse(readFileSync(new URL('./strokes.json', import.meta.url), 'utf8'));
const bytes = (s) => Buffer.byteLength(s, 'utf8');
const MiB = 2 * 1024 * 1024;

// Re-encode a path of this spike (M x y, then c groups of 6 relative numbers).
function absolute(d, digits = 0, scale = 1) {
  const nums = d.match(/-?\d+(\.\d+)?/g).map(Number);
  let [x, y] = [nums[0], nums[1]];
  // digits = 1 shows the cost of 0.1-unit precision (the points here are whole units).
  const f = (v) => (v * scale).toFixed(digits);
  let out = `M${f(x)} ${f(y)}`;
  for (let i = 2; i < nums.length; i += 6) {
    const c = [];
    for (let k = 0; k < 6; k += 2) c.push(f(x + nums[i + k]), f(y + nums[i + k + 1]));
    out += 'C' + c.join(' ');
    x += nums[i + 4];
    y += nums[i + 5];
  }
  return out;
}

const rows = [];
for (const l of data.letters) {
  const rec = JSON.stringify(l);
  rows.push({
    id: l.id,
    strokes: l.strokes.length,
    'record bytes': bytes(rec),
    'path bytes (relative, integer)': l.strokes.reduce((n, d) => n + bytes(d), 0),
    'path bytes (absolute, integer)': l.strokes.reduce((n, d) => n + bytes(absolute(d)), 0),
    'path bytes (absolute, 1 decimal)': l.strokes.reduce((n, d) => n + bytes(absolute(d, 1)), 0),
  });
}
console.table(rows);

const all = JSON.stringify(data.letters);
const avg = bytes(all) / data.letters.length;
const gz = gzipSync(all, { level: 9 }).length;
const br = brotliCompressSync(all).length;
console.log(`3 letters: ${bytes(all)} B raw, ${gz} B gzip, ${br} B brotli; mean ${avg.toFixed(0)} B raw per letter`);

const est = (n) => ({ raw: Math.round(n * avg), gzip: Math.round((n * gz) / data.letters.length) });
const sets = [
  ['first set (6 letters: ఎ ఏ బ భ ల ళ)', 6],
  ['vowels and consonants (14 + 35 = 49)', 49],
  ['guninthalu, precomposed (35 x 15 = 525), at 1.4x a letter', 525 * 1.4],
  ['everything above (49 + 525 x 1.4)', 49 + 525 * 1.4],
];
for (const [name, n] of sets) {
  const e = est(n);
  console.log(`${name}: about ${(e.raw / 1024).toFixed(1)} KiB raw, ${(e.gzip / 1024).toFixed(1)} KiB gzip; ${((e.raw / MiB) * 100).toFixed(2)} % of the 2 MiB pack file limit`);
}
