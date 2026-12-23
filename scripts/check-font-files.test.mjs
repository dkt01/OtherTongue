import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, sep } from 'node:path';
import { test } from 'node:test';
import { pathToFileURL } from 'node:url';
import { brotliCompressSync } from 'node:zlib';
import {
  LESSON_BUDGET,
  PRIMARY_BUDGET,
  checkFont,
  download,
  nameIds,
  readTtfNameTable,
  repositoryFonts,
  runChecks,
} from './check-font-files.mjs';

const u16 = (...values) => Buffer.concat(values.map((v) => Buffer.from([(v >> 8) & 255, v & 255])));
const u32 = (value) => u16(value >>> 16, value & 0xffff);

// A name table with one Windows record for each ID. Each record has 2 bytes of text.
const nameTable = (ids) =>
  Buffer.concat([
    u16(0, ids.length, 6 + ids.length * 12),
    ...ids.map((id) => u16(3, 1, 0x409, id, 2, 0)),
    u16(0x41),
  ]);

// The smallest TTF and WOFF2 files that hold only a name table.
const ttf = (ids) => {
  const table = nameTable(ids);
  return Buffer.concat([
    u32(0x10000),
    u16(1, 16, 0, 0),
    Buffer.from('name'),
    u32(0),
    u32(28),
    u32(table.length),
    table,
  ]);
};
const woff2 = (ids) => {
  const table = nameTable(ids);
  assert.ok(table.length < 128);
  const data = brotliCompressSync(table);
  const header = Buffer.alloc(48);
  header.write('wOF2');
  header.writeUInt16BE(1, 12);
  header.writeUInt32BE(data.length, 20);
  // Flags 5 is the known tag "name". One byte is enough for the length.
  return Buffer.concat([header, Buffer.from([5, table.length]), data]);
};

const serve =
  (data, status = 200) =>
  async () =>
    new Response(data, { status });

function font({ kept = [0, 7, 13, 14], source = [0, 7, 13, 14], ...rest } = {}) {
  const data = ttf(source);
  return {
    data,
    font: {
      label: 'test',
      subset: woff2(kept),
      budget: 1000,
      trademarkRequired: true,
      source: { url: 'https://example.test/a.ttf', sha256: sha256(data) },
      ...rest,
    },
  };
}
const sha256 = (data) => createHash('sha256').update(data).digest('hex');
const run = ({ data, font }) => checkFont(font, { fetch: serve(data), delay: 0 });

test('the budgets are those of ADR-0003 Q4', () => {
  assert.equal(PRIMARY_BUDGET, Math.floor(76_176 * 1.1));
  assert.equal(LESSON_BUDGET, 180_000);
});

test('a correct font has no problem', async () => {
  assert.deepEqual(await run(font()), []);
});

test('a subset over the budget fails, and one at the budget passes', async () => {
  const size = woff2([0, 7, 13, 14]).length;
  assert.deepEqual(await run(font({ budget: size })), []);
  const [problem, ...others] = await run(font({ budget: size - 1 }));
  assert.match(problem, /budget/);
  assert.deepEqual(others, []);
});

test('each missing name record fails', async () => {
  for (const id of [0, 7, 13, 14]) {
    const kept = [0, 7, 13, 14].filter((other) => other !== id);
    assert.deepEqual(await run(font({ kept })), [`test: the subset lacks name record ${id}.`]);
  }
});

test('record 7 is necessary for a lesson font only if its source has it', async () => {
  const lesson = { kept: [0, 13, 14], trademarkRequired: false };
  assert.deepEqual(await run(font({ ...lesson, source: [0, 13, 14] })), []);
  assert.deepEqual(await run(font({ ...lesson })), ['test: the subset lacks name record 7.']);
});

test('a source that differs from the record fails', async () => {
  const { font: changed } = font();
  const [problem] = await checkFont(changed, { fetch: serve(ttf([0])), delay: 0 });
  assert.match(problem, /SHA-256 of the source font is/);
});

test('a download is tried 5 times, then it fails the check', async () => {
  let calls = 0;
  const flaky = async () => new Response('x', { status: ++calls < 5 ? 503 : 200 });
  assert.equal((await download('u', { fetch: flaky, delay: 0 })).toString(), 'x');

  calls = 0;
  const down = async () => {
    calls++;
    throw new Error('offline');
  };
  const [problem] = await checkFont(font().font, { fetch: down, delay: 0 });
  assert.equal(calls, 5);
  assert.match(problem, /Cannot download .*offline/);
});

test('the wait between download attempts starts at 4 s and doubles', async (t) => {
  const waits = [];
  t.mock.method(globalThis, 'setTimeout', (done, ms) => {
    waits.push(ms);
    done();
  });
  await assert.rejects(download('u', { fetch: serve('', 503) }), /HTTP 503/);
  assert.deepEqual(waits, [4000, 8000, 16000, 32000]);
});

test('a file that is not a WOFF2 font fails', async () => {
  const [problem] = await run(font({ subset: Buffer.from('not a font') }));
  assert.match(problem, /cannot read the name records/);
});

test('a name record with no text does not count', () => {
  const table = Buffer.concat([u16(0, 1, 18), u16(3, 1, 0x409, 7, 0, 0)]);
  assert.deepEqual([...nameIds(table)], []);
});

test('a TTF file with no name table is refused', () => {
  assert.throws(() => readTtfNameTable(Buffer.alloc(12)), /no name table/);
});

test('the exit status is 1 for a failing font and 0 for a passing font', async (t) => {
  const errors = t.mock.method(console, 'error', () => {});
  const logs = t.mock.method(console, 'log', () => {});
  const passing = font();
  const options = { fetch: serve(passing.data), delay: 0 };
  assert.equal(await runChecks([passing.font], options), 0);
  assert.equal(errors.mock.callCount(), 0);
  assert.equal(logs.mock.callCount(), 1);

  const failing = font({ budget: 1 });
  assert.equal(await runChecks([passing.font, failing.font], options), 1);
  assert.equal(logs.mock.callCount(), 1);
  assert.equal(errors.mock.calls.at(-1).arguments[0], 'See docs/building.md, "Font checks".');
});

test('a lesson font folder with no record in sources.json is refused', (t) => {
  const root = mkdtempSync(join(tmpdir(), 'ot-fonts-'));
  t.after(() => rmSync(root, { recursive: true }));
  const lessons = join(root, 'packages/content-tools/assets/lesson-fonts');
  mkdirSync(join(lessons, 'unrecorded'), { recursive: true });
  writeFileSync(join(lessons, 'sources.json'), JSON.stringify({ fonts: {} }));
  mkdirSync(join(root, 'scripts/fonts'), { recursive: true });
  writeFileSync(
    join(root, 'scripts/fonts/noto-sans-telugu.source.json'),
    JSON.stringify({ family: 'Primary', output: { path: 'primary.woff2' }, font: {} }),
  );
  writeFileSync(join(root, 'primary.woff2'), '');
  assert.throws(
    () => repositoryFonts(pathToFileURL(root + sep)),
    /lesson-fonts\/unrecorded has no record in sources\.json/,
  );
});

test('the committed subsets are in budget and keep records 0, 13 and 14', async () => {
  const fonts = repositoryFonts();
  assert.equal(fonts.length, 6);
  for (const committed of fonts) {
    assert.match(committed.source.url, /^https:\/\/raw\.githubusercontent\.com\/google\/fonts\//);
    // With no network, only the source check reports a problem.
    const offline = async () => new Response('', { status: 404 });
    const problems = await checkFont(committed, { fetch: offline, delay: 0 });
    assert.equal(problems.length, 1, problems.join('\n'));
    assert.match(problems[0], /Cannot download/);
  }
});
