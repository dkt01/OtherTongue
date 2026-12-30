// CI checks 4, 5 and 6 of ADR-0003 for the primary Telugu font and the five lesson fonts:
//   4. Each subset keeps name records 0 (copyright), 7 (trademark), 13 (licence description)
//      and 14 (licence URL). A lesson font needs record 7 only if its source font has it.
//   5. The SHA-256 of each source font matches the recorded value.
//   6. The WOFF2 size of each subset is in its budget (ADR-0003, Q4).
// The source fonts are not in the repository, so the script downloads each one from the pinned
// google/fonts commit. It needs the network, but no build and no Python.
// Run: node scripts/check-font-files.mjs
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { readWoff2Table } from './check-font-glyphs.mjs';

// The measured primary subset (76,176 bytes) plus 10 % (bead OtherTongue-uei.12).
export const PRIMARY_BUDGET = 83_793;
// 180 KB for each real-world lesson font.
export const LESSON_BUDGET = 180_000;

const NAME_RECORDS = [0, 7, 13, 14];
const TRADEMARK = 7;
const ATTEMPTS = 5;

/** The IDs of the name records that have text, from the bytes of a `name` table. */
export function nameIds(table) {
  const ids = new Set();
  for (let i = 0; i < table.readUInt16BE(2); i++) {
    const at = 6 + i * 12;
    if (table.readUInt16BE(at + 8) > 0) ids.add(table.readUInt16BE(at + 6));
  }
  return ids;
}

/** The bytes of the `name` table of a TTF file. */
export function readTtfNameTable(buffer) {
  for (let i = 0; i < buffer.readUInt16BE(4); i++) {
    const at = 12 + i * 16;
    if (buffer.toString('latin1', at, at + 4) === 'name') {
      const offset = buffer.readUInt32BE(at + 8);
      return buffer.subarray(offset, offset + buffer.readUInt32BE(at + 12));
    }
  }
  throw new Error('The font has no name table.');
}

/**
 * Downloads a file. Tries again after a network error or a bad status.
 * The wait before the next attempt starts at `delay` ms and doubles each time.
 */
export async function download(url, { fetch = globalThis.fetch, delay = 4000 } = {}) {
  for (let attempt = 1; ; attempt++) {
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(60_000) });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      return Buffer.from(await response.arrayBuffer());
    } catch (error) {
      if (attempt === ATTEMPTS) {
        throw new Error(`Cannot download ${url}: ${error.message}`, { cause: error });
      }
      await new Promise((resolve) => setTimeout(resolve, delay * 2 ** (attempt - 1)));
    }
  }
}

/**
 * The problems of one font. `font` has `label`, `subset` (the WOFF2 bytes), `budget`,
 * `trademarkRequired` and `source` (`url`, `sha256`).
 */
export async function checkFont(font, options) {
  const { label, subset, budget, trademarkRequired, source } = font;
  const problems = [];
  if (subset.length > budget) {
    problems.push(`${label}: the subset has ${subset.length} bytes. The budget is ${budget}.`);
  }

  let sourceIds = new Set();
  try {
    const data = await download(source.url, options);
    const actual = createHash('sha256').update(data).digest('hex');
    if (actual === source.sha256) {
      sourceIds = nameIds(readTtfNameTable(data));
    } else {
      problems.push(
        `${label}: the SHA-256 of the source font is ${actual}. The record has ${source.sha256}.`,
      );
    }
  } catch (error) {
    problems.push(`${label}: ${error.message}`);
  }

  try {
    const kept = nameIds(readWoff2Table(subset, 'name'));
    const missing = NAME_RECORDS.filter(
      (id) => !kept.has(id) && (id !== TRADEMARK || trademarkRequired || sourceIds.has(id)),
    );
    if (missing.length) {
      problems.push(`${label}: the subset lacks name record ${missing.join(', ')}.`);
    }
  } catch (error) {
    problems.push(`${label}: cannot read the name records of the subset: ${error.message}`);
  }
  return problems;
}

/** The six fonts of the repository, from their source records. */
export function repositoryFonts(root = new URL('../', import.meta.url)) {
  const read = (path) => readFileSync(new URL(path, root));
  const json = (path) => JSON.parse(read(path).toString('utf8'));

  const primary = json('scripts/fonts/noto-sans-telugu.source.json');
  const fonts = [
    {
      label: primary.family,
      subset: read(primary.output.path),
      budget: PRIMARY_BUDGET,
      trademarkRequired: true,
      source: primary.font,
    },
  ];

  const folder = 'packages/content-tools/assets/lesson-fonts/';
  const lessons = json(`${folder}sources.json`);
  // A font folder with no record would get no check.
  for (const entry of readdirSync(new URL(folder, root), { withFileTypes: true })) {
    if (entry.isDirectory() && !Object.hasOwn(lessons.fonts, entry.name)) {
      throw new Error(`${folder}${entry.name} has no record in sources.json.`);
    }
  }
  const raw = `${lessons.repository.replace('github.com', 'raw.githubusercontent.com')}/${lessons.commit}/`;
  for (const [id, record] of Object.entries(lessons.fonts)) {
    fonts.push({
      label: id,
      subset: read(`${folder}${id}/${id}.woff2`),
      budget: LESSON_BUDGET,
      trademarkRequired: false,
      source: { url: raw + record.font, sha256: record.fontSha256 },
    });
  }
  return fonts;
}

/** Checks the fonts, prints the result and returns the exit status of the command. */
export async function runChecks(fonts, options) {
  const problems = (await Promise.all(fonts.map((font) => checkFont(font, options)))).flat();
  if (problems.length) {
    for (const problem of problems) console.error(problem);
    console.error('See docs/building.md, "Font checks".');
    return 1;
  }
  console.log(`All ${fonts.length} fonts pass the size, name record and source checks.`);
  return 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  let fonts;
  try {
    fonts = repositoryFonts();
  } catch (error) {
    console.error(`Cannot read the fonts: ${error.message}`);
    process.exit(1);
  }
  process.exitCode = await runChecks(fonts);
}
