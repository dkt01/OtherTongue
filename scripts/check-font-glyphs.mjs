// Fail if the self-hosted Telugu font subset lacks a code point that the keyboard needs
// (keyboard spec section 15, KB-9): the dotted circle U+25CC (it carries a lone vowel sign),
// ZWNJ U+200C and ZWJ U+200D. The script reads the character map (cmap table) of the WOFF2 file.
// It needs no build, no Python and no network.
// Run: node scripts/check-font-glyphs.mjs [path-to-font.woff2]
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { brotliDecompressSync } from 'node:zlib';

export const REQUIRED = [
  [0x25cc, 'dotted circle'],
  [0x200c, 'zero width non-joiner (ZWNJ)'],
  [0x200d, 'zero width joiner (ZWJ)'],
];

// Tags that a WOFF2 table directory can name with a 6-bit index (WOFF2 spec, section 5.1).
const KNOWN_TAGS = [
  'cmap',
  'head',
  'hhea',
  'hmtx',
  'maxp',
  'name',
  'OS/2',
  'post',
  'cvt_',
  'fpgm',
  'glyf',
  'loca',
  'prep',
  'CFF_',
  'VORG',
  'EBDT',
  'EBLC',
  'gasp',
  'hdmx',
  'kern',
  'LTSH',
  'PCLT',
  'VDMX',
  'vhea',
  'vmtx',
  'BASE',
  'GDEF',
  'GPOS',
  'GSUB',
  'EBSC',
  'JSTF',
  'MATH',
  'CBDT',
  'CBLC',
  'COLR',
  'CPAL',
  'SVG_',
  'sbix',
  'acnt',
  'avar',
  'bdat',
  'bloc',
  'bsln',
  'cvar',
  'fdsc',
  'feat',
  'fmtx',
  'fvar',
  'gvar',
  'hsty',
  'just',
  'lcar',
  'mort',
  'morx',
  'opbd',
  'prop',
  'trak',
  'Zapf',
  'Silf',
  'Glat',
  'Gloc',
  'Feat',
  'Sill',
];

// Returns the bytes of one table of a WOFF2 file. Do not use it for glyf or loca.
export function readWoff2Table(buffer, wanted) {
  if (buffer.length < 48 || buffer.toString('latin1', 0, 4) !== 'wOF2') {
    throw new Error('The file is not a WOFF2 font (no wOF2 signature).');
  }
  const tableCount = buffer.readUInt16BE(12);
  const compressedSize = buffer.readUInt32BE(20);
  let position = 48;
  const base128 = () => {
    let value = 0;
    for (let i = 0; i < 5; i++) {
      const byte = buffer[position++];
      value = value * 128 + (byte & 0x7f);
      if (!(byte & 0x80)) return value;
    }
    throw new Error('The WOFF2 table directory has a bad length value.');
  };
  const tables = [];
  for (let i = 0; i < tableCount; i++) {
    const flags = buffer[position++];
    const index = flags & 0x3f;
    let tag;
    if (index === 63) {
      tag = buffer.toString('latin1', position, position + 4);
      position += 4;
    } else {
      tag = KNOWN_TAGS[index];
    }
    const version = flags >> 6;
    const length = base128();
    // glyf and loca are transformed with version 0. Every other table with version 0 is not.
    const transformed = tag === 'glyf' || tag === 'loca' ? version === 0 : version !== 0;
    tables.push({ tag, size: transformed ? base128() : length });
  }
  const data = brotliDecompressSync(buffer.subarray(position, position + compressedSize));
  let offset = 0;
  for (const { tag, size } of tables) {
    if (tag === wanted) return data.subarray(offset, offset + size);
    offset += size;
  }
  throw new Error(`The font has no ${wanted} table.`);
}

// Returns the bytes of the cmap table of a WOFF2 file.
export function readCmapTable(buffer) {
  return readWoff2Table(buffer, 'cmap');
}

// Returns the Set of code points that map to a glyph other than .notdef (glyph 0).
export function mappedCodePoints(cmap) {
  const mapped = new Set();
  const records = cmap.readUInt16BE(2);
  const done = new Set();
  for (let i = 0; i < records; i++) {
    const platform = cmap.readUInt16BE(4 + i * 8);
    const subtable = cmap.readUInt32BE(8 + i * 8);
    // Unicode (platform 0), or Windows Unicode (platform 3). Skip a subtable read already.
    if ((platform !== 0 && platform !== 3) || done.has(subtable)) continue;
    done.add(subtable);
    const format = cmap.readUInt16BE(subtable);
    if (format === 4) {
      const segments = cmap.readUInt16BE(subtable + 6) / 2;
      const ends = subtable + 14;
      const starts = ends + segments * 2 + 2;
      const deltas = starts + segments * 2;
      const rangeOffsets = deltas + segments * 2;
      for (let s = 0; s < segments; s++) {
        const end = cmap.readUInt16BE(ends + s * 2);
        const start = cmap.readUInt16BE(starts + s * 2);
        const delta = cmap.readInt16BE(deltas + s * 2);
        const rangeOffset = cmap.readUInt16BE(rangeOffsets + s * 2);
        for (let code = start; code <= end && code !== 0xffff; code++) {
          let glyph;
          if (rangeOffset === 0) {
            glyph = (code + delta) & 0xffff;
          } else {
            const at = rangeOffsets + s * 2 + rangeOffset + (code - start) * 2;
            glyph = cmap.readUInt16BE(at);
            if (glyph !== 0) glyph = (glyph + delta) & 0xffff;
          }
          if (glyph !== 0) mapped.add(code);
        }
      }
    } else if (format === 12) {
      const groups = cmap.readUInt32BE(subtable + 12);
      for (let g = 0; g < groups; g++) {
        const at = subtable + 16 + g * 12;
        const start = cmap.readUInt32BE(at);
        const end = cmap.readUInt32BE(at + 4);
        const glyph = cmap.readUInt32BE(at + 8);
        for (let code = start; code <= end; code++)
          if (glyph + (code - start) !== 0) mapped.add(code);
      }
    }
  }
  return mapped;
}

// Returns the required code points that the font does not map.
export function missingCodePoints(buffer, required = REQUIRED) {
  const mapped = mappedCodePoints(readCmapTable(buffer));
  if (mapped.size === 0) throw new Error('The cmap table has no usable Unicode subtable.');
  return required.filter(([code]) => !mapped.has(code));
}

const hex = (code) => `U+${code.toString(16).toUpperCase().padStart(4, '0')}`;

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const record = JSON.parse(
    readFileSync(new URL('./fonts/noto-sans-telugu.source.json', import.meta.url), 'utf8'),
  );
  const path = process.argv[2] ?? new URL(`../${record.output.path}`, import.meta.url);
  let missing;
  try {
    missing = missingCodePoints(readFileSync(path));
  } catch (error) {
    console.error(`Cannot read the character map of the font: ${error.message}`);
    process.exit(1);
  }
  if (missing.length) {
    for (const [code, name] of missing) {
      console.error(`The Telugu font subset has no glyph for ${hex(code)} (${name}).`);
    }
    console.error(
      'Add the code point to the subset list and rebuild (docs/building.md, "Telugu font subset").',
    );
    process.exit(1);
  }
  console.log(`The Telugu font subset has all ${REQUIRED.length} required code points.`);
}
