import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import {
  REQUIRED,
  mappedCodePoints,
  missingCodePoints,
  readCmapTable,
} from './check-font-glyphs.mjs';

const record = JSON.parse(readFileSync('scripts/fonts/noto-sans-telugu.source.json', 'utf8'));
const font = readFileSync(record.output.path);

test('the committed subset maps the three required code points', () => {
  assert.deepEqual(missingCodePoints(font), []);
});

test('the reader sees Telugu letters and does not invent code points', () => {
  const mapped = mappedCodePoints(readCmapTable(font));
  for (const code of [0x41, 0xc15, 0xc3f, 0xc41, 0xc48, 0xc4d]) assert.ok(mapped.has(code), code);
  // CJK is not in the subset. Private use is not either.
  assert.ok(!mapped.has(0x4e00));
  assert.ok(!mapped.has(0xe000));
});

test('a code point that the subset lacks is reported', () => {
  const missing = missingCodePoints(font, [...REQUIRED, [0x4e00, 'CJK']]);
  assert.deepEqual(
    missing.map(([code]) => code),
    [0x4e00],
  );
});

test('a format 4 table is read with its delta and its range offset', () => {
  const u16 = (...values) =>
    Buffer.concat(values.map((v) => Buffer.from([(v >> 8) & 255, v & 255])));
  // Segment 0: U+200C-200D through the glyph array. Segment 1: U+25CC through a delta.
  const subtable = u16(
    ...[4, 0, 0, 6, 0, 0, 0], // format, length, language, segCountX2, search values
    ...[0x200d, 0x25cc, 0xffff], // end codes
    0, // reserved
    ...[0x200c, 0x25cc, 0xffff], // start codes
    ...[0, 3 - 0x25cc, 1], // deltas
    ...[6, 0, 0], // range offsets: segment 0 starts 6 bytes on, in the glyph array
    ...[5, 0], // glyph array: U+200C is glyph 5, U+200D is glyph 0 (not mapped)
  );
  const cmap = Buffer.concat([u16(0, 1, 3, 1), Buffer.from([0, 0, 0, 12]), subtable]);
  assert.deepEqual([...mappedCodePoints(cmap)].sort(), [0x200c, 0x25cc]);
});

test('the command passes on the committed font and fails on a file that is not a font', () => {
  const ok = spawnSync('node', ['scripts/check-font-glyphs.mjs'], { encoding: 'utf8' });
  assert.equal(ok.status, 0, ok.stderr);
  const bad = spawnSync('node', ['scripts/check-font-glyphs.mjs', 'package.json'], {
    encoding: 'utf8',
  });
  assert.equal(bad.status, 1);
  assert.match(bad.stderr, /not a WOFF2 font/);
});
