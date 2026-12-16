import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import { parseBatch } from '../src/audio/batch.ts';
import { listeningOrder, makeBundle } from '../src/audio/bundle.ts';
import type { BundleOptions, OrderRow } from '../src/audio/bundle.ts';
import { checkBatchChanges } from '../src/audio/check-batch-changes.ts';
import { checkBatches, loadAudioBatches } from '../src/audio/check-batches.ts';
import type { Manifest } from '../src/audio/manifest.ts';
import { AudioTool } from '../src/audio/tool.ts';
import { loadBatches } from '../src/batches.ts';
import { sha256 } from '../src/hash.ts';
import { Report } from '../src/report.ts';
import { tempFolder } from './helpers.ts';

const TEXTS = ['అమ్మ', 'నాన్న', 'అక్క', 'అన్న', 'చెల్లి'];

/** A content folder and a store. Each spec is one entry: its text and status. */
function fixture(specs: { text: string; status?: string }[]) {
  const root = tempFolder();
  const store = tempFolder();
  const put = (path: string, value: unknown) => {
    const file = join(root, path);
    mkdirSync(join(file, '..'), { recursive: true });
    writeFileSync(file, JSON.stringify(value, null, 2) + '\n');
  };
  put('reviewers.json', { reviewers: [{ id: 'ns-1', kind: 'native-speaker', languages: ['te'] }] });
  mkdirSync(join(store, 'release-1'));
  const keys = specs.map(({ text, status = 'screened' }, i) => {
    const key = sha256(`key ${i}`);
    const audio = Buffer.from(`audio ${i}`);
    writeFileSync(join(store, 'release-1', `${sha256(audio)}.webm`), audio);
    put(`audio/te/entries/${key.slice(0, 2)}/${key}.json`, {
      id: key,
      recipe: { language_id: 'te', text, tts_text: null, seed: i, voice: { preset: 'v' } },
      master: { sha256: sha256(`master ${i}`) },
      renditions: [{ sha256: sha256(audio) }],
      status,
      superseded_by: null,
      reviews: [],
    });
    return key;
  });
  const out = join(tempFolder(), 'bundle');
  const options = (extra: Partial<BundleOptions> = {}): BundleOptions => ({
    root,
    language: 'te',
    keys,
    store,
    outFor: () => out,
    date: '2026-12-09',
    ...extra,
  });
  return { root, store, out, keys, options };
}

const plain = () => fixture(TEXTS.map((text) => ({ text })));

const cellsOf = (markdown: string) =>
  markdown
    .split('\n')
    .filter((line) => /^\| A\d+-\d{3} \|/.test(line))
    .map((line) =>
      line
        .slice(1, -1)
        .split('|')
        .map((c) => c.trim()),
    );

/** The private map as position -> row ID, text and the two verdict words. */
const mapOf = (out: string) =>
  readFileSync(join(out, 'private-map.md'), 'utf8')
    .split('\n')
    .filter((line) => /^\| \d+ \|/.test(line))
    .map((line) => {
      const [position, row, text, yes, no] = line
        .slice(1, -1)
        .split('|')
        .map((c) => c.trim());
      return { position: Number(position), row: row!, text: text!, yes: yes!, no: no! };
    });

/** Do what the human does: write the answer for each clip into its row. */
function answer(
  batchFile: string,
  out: string,
  choose: (clip: ReturnType<typeof mapOf>[number]) => string,
): void {
  let source = readFileSync(batchFile, 'utf8');
  for (const clip of mapOf(out)) {
    const empty = new RegExp(`^(\\| ${clip.row} \\|.*)\\| \\| \\| \\| \\|$`, 'm');
    assert.match(source, empty);
    source = source.replace(empty, `$1${choose(clip)}`);
  }
  writeFileSync(batchFile, source);
}

/** The batch checks of the validator, with each audio batch file of the folder as a new file. */
function validate(root: string, keys: string[]) {
  const report = new Report();
  const manifest = {
    entries: new Map(keys.map((key) => [key, { file: key, entry: entry(root, key) }])),
    broken: new Set<string>(),
    requests: [],
  } as unknown as Manifest;
  const roles = [{ id: 'ns-1', kind: 'native-speaker', languages: ['te'] }];
  const batches = loadBatches(root).set;
  const { parsed, texts } = loadAudioBatches(root, batches, manifest, report);
  checkBatches(parsed, manifest, roles as Parameters<typeof checkBatches>[2], report);
  const corpus = { lexemes: [], examples: [], kinRules: [], notes: [], roles };
  const base = {
    records: new Map(),
    batches: { files: new Map() },
    batchTexts: new Map(),
    audio: new Map(),
  };
  checkBatchChanges(
    { texts, parsed, manifest, corpus, base, batches } as unknown as Parameters<
      typeof checkBatchChanges
    >[0],
    report,
  );
  return { errors: report.errors, parsed: parsed.length };
}

/** A repeatable random source (mulberry32). */
function seeded(seed: number): (n: number) => number {
  let a = seed;
  return (n) => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return Math.floor((((t ^ (t >>> 14)) >>> 0) / 4294967296) * n);
  };
}

/** Three pairs, some single rows and some sets, in batch file order. */
function orderRows(singles: number, sets: number[]): OrderRow[] {
  const rows: OrderRow[] = [];
  const add = (repeat: string, choices: string, group: string) =>
    rows.push({ id: String(rows.length).padStart(3, '0'), repeat, clip: { choices, group } });
  for (let i = 0; i < 3; i++) {
    const [first, second] = [rows.length, rows.length + 1].map((n) => String(n).padStart(3, '0'));
    add(second!, 'approve / reject', `pair ${i}`);
    add(first!, 'approve / reject', `pair ${i}`);
  }
  for (let i = 0; i < singles; i++) add('', 'approve / reject', `single ${i}`);
  sets.forEach((size, i) => {
    for (let n = 0; n < size; n++) add('', 'pick / reject', `set ${i}`);
  });
  return rows;
}

function checkOrder(rows: OrderRow[], order: OrderRow[], label: string): void {
  assert.deepEqual(order.map((r) => r.id).sort(), rows.map((r) => r.id).sort(), label);
  const gap = Math.min(15, Math.floor(rows.length / 2));
  order.forEach((row, i) => {
    if (row.repeat === '') return;
    const other = order.findIndex((r) => r.id === row.repeat);
    assert.ok(Math.abs(other - i) >= gap, `${label}: ${Math.abs(other - i)} < ${gap}`);
  });
  const groups = order.filter((r) => r.clip.choices === 'pick / reject').map((r) => r.clip.group);
  for (const group of new Set(groups)) {
    const at = order.flatMap((r, i) => (r.clip.group === group ? [i] : []));
    assert.equal(at.at(-1)! - at[0]!, at.length - 1, `${label}: ${group} is not together`);
  }
}

const SHAPES: [number, number[]][] = [
  ...Array.from({ length: 60 }, (_, singles): [number, number[]] => [singles, []]),
  [0, [2]],
  [0, [30]],
  [1, [40]],
  [0, [20, 20, 20]],
  [200, [100, 3]],
  [0, Array.from({ length: 30 }, () => 2)],
];

test('the two copies of a pair are far apart for each list size', () => {
  for (const [singles, sets] of SHAPES) {
    const rows = orderRows(singles, sets);
    for (let seed = 1; seed <= 5; seed++)
      checkOrder(rows, listeningOrder(rows, seeded(seed)), `${singles} ${sets} seed ${seed}`);
  }
});

test('the order is still good when the random tries do not find one', () => {
  // n - 1 makes each shuffle keep the order, so each try has the copies next to each other.
  for (const [singles, sets] of SHAPES) {
    const rows = orderRows(singles, sets);
    checkOrder(
      rows,
      listeningOrder(rows, (n) => n - 1),
      `${singles} ${sets}`,
    );
  }
});

const entry = (root: string, key: string) =>
  JSON.parse(
    readFileSync(join(root, `audio/te/entries/${key.slice(0, 2)}/${key}.json`), 'utf8'),
  ) as { status: string; reviews: unknown[] };

test('makes a batch file with the header values and three repeat pairs', () => {
  const f = plain();
  const bundle = makeBundle(f.options());
  assert.equal(bundle.name, '2026-12-09-audio-batch-1');
  assert.equal(bundle.rows, 8);
  assert.equal(bundle.pairs, 3);
  const source = readFileSync(bundle.batchFile, 'utf8');
  assert.ok(
    source.includes(
      '**Batch:** A1\n**Reviewer:** ns-1\n**Bars:** correct=4 natural=3\n**Pair floor:** 3\n**Noise:** 2/3\n',
    ),
  );
  const rows = cellsOf(source);
  assert.equal(rows.length, 8);
  assert.equal(rows.filter((r) => r[3]).length, 6);
  for (const r of rows.filter((x) => x[3])) {
    const other = rows.find((x) => x[0] === r[3])!;
    assert.deepEqual([other[3], other[1], other[2], other[4]], [r[0], r[1], r[2], r[4]]);
  }
  const { set, errors } = loadBatches(f.root);
  assert.deepEqual(errors, []);
  assert.equal(set.files.get(bundle.name)?.rows.size, 8);
  // The parser of the validator accepts the file.
  assert.equal(parseBatch(source, (master) => master).rows.length, 8);
});

test('the speaker files have no hash, row ID or repeat mark', () => {
  const f = plain();
  makeBundle(f.options());
  const send = join(f.out, 'send');
  const clips = readdirSync(join(send, 'clips')).sort();
  assert.deepEqual(
    clips,
    Array.from({ length: 8 }, (_, i) => `00${i + 1}.webm`),
  );
  assert.deepEqual(readdirSync(send).sort(), [
    'clips',
    'listening-list.html',
    'listening-list.txt',
  ]);
  for (const name of ['listening-list.html', 'listening-list.txt']) {
    // The audio bytes are inside the page as base64. They are not text that she reads.
    const text = readFileSync(join(send, name), 'utf8').replace(/base64,[^"]*/g, '');
    assert.doesNotMatch(text, /[a-f0-9]{16}/i, name);
    assert.doesNotMatch(text, /\bA\d+-\d{3}\b/, name);
    assert.doesNotMatch(text, /repeat|withdraw|reject|\bpick\b/i, name);
    for (let n = 1; n <= 8; n++) assert.match(text, new RegExp(`Clip ${n}\\b`));
  }
  const html = readFileSync(join(send, 'listening-list.html'), 'utf8');
  assert.equal(html.match(/<audio /g)?.length, 8);
  assert.equal(html.match(/<p lang="te"/g)?.length, 8);
});

test('the private map joins each position to the row and file of the same clip', () => {
  const f = plain();
  const bundle = makeBundle(f.options());
  const rows = cellsOf(readFileSync(bundle.batchFile, 'utf8'));
  const map = mapOf(f.out);
  assert.deepEqual(
    map.map((m) => m.position),
    [1, 2, 3, 4, 5, 6, 7, 8],
  );
  assert.deepEqual(map.map((m) => m.row).sort(), rows.map((r) => r[0]).sort());
  for (const m of map) {
    const rendition = rows.find((r) => r[0] === m.row)![2];
    const file = join(f.out, 'send/clips', `00${m.position}.webm`);
    assert.equal(sha256(readFileSync(file)), rendition);
  }
});

test('the list of a bundle keeps the two copies of a text far apart', () => {
  // Three clips give six rows, all in pairs: the hardest case.
  for (let seed = 1; seed <= 10; seed++) {
    const f = fixture(TEXTS.slice(0, 3).map((text) => ({ text })));
    makeBundle(f.options({ random: seeded(seed) }));
    const texts = mapOf(f.out).map((m) => m.text);
    for (const text of texts)
      assert.ok(texts.lastIndexOf(text) - texts.indexOf(text) >= 3, `seed ${seed}`);
  }
});

test('the validator accepts the batch file of a new bundle', () => {
  for (const f of [
    plain(),
    fixture([...TEXTS.slice(0, 3), 'తాత', 'తాత'].map((text) => ({ text }))),
  ]) {
    makeBundle(f.options());
    assert.deepEqual(validate(f.root, f.keys), { errors: [], parsed: 1 });
  }
});

test('answers written through the map are recorded by the key tool', () => {
  const f = plain();
  const bundle = makeBundle(f.options());
  const bad = TEXTS[4]!;
  answer(bundle.batchFile, f.out, (clip) =>
    clip.text === bad ? `| - | - | - | ${clip.no} |` : `| 5 | 4 | no | ${clip.yes} |`,
  );
  const tool = new AudioTool(f.root, 'te', { recipe: {}, default_preset: '', presets: {} });
  tool.record(bundle.name, '2026-12-10');
  tool.save();
  f.keys.forEach((key, i) => {
    assert.equal(entry(f.root, key).status, TEXTS[i] === bad ? 'rejected' : 'approved');
    assert.equal(entry(f.root, key).reviews.length, 1);
  });
});

test('keys of one text make a set that stays together and has no pair', () => {
  const f = fixture([...TEXTS.slice(0, 3), 'తాత', 'తాత', 'తాత'].map((text) => ({ text })));
  const bundle = makeBundle(f.options());
  assert.equal(bundle.sets, 1);
  assert.equal(bundle.rows, 9);
  const rows = cellsOf(readFileSync(bundle.batchFile, 'utf8'));
  const set = rows.filter((r) => r[4] === 'pick / reject');
  assert.equal(set.length, 3);
  assert.ok(set.every((r) => r[3] === ''));
  const positions = mapOf(f.out)
    .filter((m) => m.yes === 'pick')
    .map((m) => m.position);
  assert.equal(positions.at(-1)! - positions[0]!, 2);
  const note = `Clips ${positions.join(', ')}: approve at most one`;
  assert.ok(readFileSync(join(f.out, 'send/listening-list.txt'), 'utf8').includes(note));
  assert.ok(readFileSync(join(f.out, 'send/listening-list.html'), 'utf8').includes(note));

  let picked = false;
  answer(bundle.batchFile, f.out, (clip) => {
    if (clip.yes !== 'pick') return `| 5 | 5 | no | ${clip.yes} |`;
    const verdict = picked ? clip.no : clip.yes;
    picked = true;
    return `| 5 | 5 | no | ${verdict} |`;
  });
  const tool = new AudioTool(f.root, 'te', { recipe: {}, default_preset: '', presets: {} });
  tool.record(bundle.name, '2026-12-10');
  tool.save();
  assert.deepEqual(
    f.keys
      .slice(3)
      .map((k) => entry(f.root, k).status)
      .sort(),
    ['approved', 'rejected', 'rejected'],
  );
});

test('a batch of approved clips only has withdraw choices and no pair', () => {
  const f = fixture([{ text: TEXTS[0]!, status: 'approved' }]);
  const bundle = makeBundle(f.options());
  assert.equal(bundle.pairs, 0);
  assert.equal(cellsOf(readFileSync(bundle.batchFile, 'utf8'))[0]![4], 'approve / withdraw');
});

test('the next batch gets the next number, and a waiting text is not asked again', () => {
  const f = fixture([...TEXTS, ...['తాత', 'అవ్వ', 'ఇల్లు']].map((text) => ({ text })));
  makeBundle(f.options({ keys: f.keys.slice(0, 5) }));
  const second = tempFolder();
  assert.throws(
    () => makeBundle(f.options({ keys: f.keys.slice(0, 5), outFor: () => second })),
    /already has an open question/,
  );
  const bundle = makeBundle(f.options({ keys: f.keys.slice(5), outFor: () => second }));
  assert.equal(bundle.name, '2026-12-09-audio-batch-2');
  assert.match(readFileSync(bundle.batchFile, 'utf8'), /\| A2-001 \|/);
});

test('a skipped or an answered batch lets the text be asked again', () => {
  for (const cells of ['| - | - | - | - |', '| - | - | - | reject |']) {
    const f = plain();
    const first = makeBundle(f.options());
    answer(first.batchFile, f.out, () => cells);
    const second = tempFolder();
    const bundle = makeBundle(f.options({ outFor: () => second }));
    assert.equal(bundle.name, '2026-12-09-audio-batch-2');
  }
});

test('the group sentence is only in a list with a group', () => {
  for (const [texts, grouped] of [
    [TEXTS, false],
    [[...TEXTS.slice(0, 3), 'తాత', 'తాత'], true],
  ] as const) {
    const f = fixture(texts.map((text) => ({ text })));
    makeBundle(f.options());
    for (const name of ['listening-list.html', 'listening-list.txt']) {
      const page = readFileSync(join(f.out, 'send', name), 'utf8');
      assert.equal(page.includes('approve at most one'), grouped, name);
      assert.match(page, /001\.webm/, name);
    }
  }
});

test('a batch file with an error stops the tool before it writes', () => {
  const f = plain();
  mkdirSync(join(f.root, 'review'));
  writeFileSync(join(f.root, 'review', 'broken.md'), 'no header lines\n');
  assert.throws(() => makeBundle(f.options()), /Fix the batch files first/);
  assert.equal(existsSync(f.out), false);
});

test('a failed write leaves no bundle folder', () => {
  const f = plain();
  // A file where the review folder must be: the batch file, written last, fails.
  writeFileSync(join(f.root, 'review'), '');
  assert.throws(() => makeBundle(f.options()));
  assert.equal(existsSync(f.out), false);
});

test('refuses bad input and writes nothing', () => {
  const cases: [string, ReturnType<typeof fixture>, Partial<BundleOptions>, RegExp][] = [];
  const few = fixture(TEXTS.slice(0, 2).map((text) => ({ text })));
  cases.push(['too few clips to repeat', few, {}, /needs 3 repeat pairs/]);
  const closed = fixture([{ text: TEXTS[0]!, status: 'rejected' }]);
  cases.push(['closed entry', closed, {}, /rejected entry cannot be reviewed/]);
  const both = fixture([{ text: TEXTS[0]!, status: 'approved' }, { text: TEXTS[0]! }]);
  cases.push(['approved with a candidate', both, {}, /approved clip cannot be in a batch/]);
  const f = plain();
  cases.push(['unknown key', f, { keys: ['0'.repeat(64)] }, /No audio entry/]);
  cases.push(['not a key', f, { keys: ['abc'] }, /Not an audio key/]);
  cases.push(['same key twice', f, { keys: [f.keys[0]!, f.keys[0]!] }, /twice/]);
  cases.push(['empty store', f, { store: tempFolder() }, /Not in the store/]);
  cases.push(['no store', f, { store: join(f.store, 'none') }, /No store folder/]);
  cases.push(['unknown reviewer', f, { reviewer: 'linguist' }, /Not a native speaker/]);
  for (const [name, fx, extra, error] of cases) {
    assert.throws(() => makeBundle(fx.options(extra)), error, name);
    assert.equal(existsSync(fx.out), false, name);
    assert.equal(existsSync(join(fx.root, 'review')), false, name);
  }
});

test('refuses a changed store file and a used output folder', () => {
  const f = plain();
  mkdirSync(f.out);
  writeFileSync(join(f.out, 'private-map.md'), 'old map');
  assert.throws(() => makeBundle(f.options()), /not empty/);
  assert.equal(readFileSync(join(f.out, 'private-map.md'), 'utf8'), 'old map');
  assert.equal(existsSync(join(f.root, 'review')), false);
  const folder = join(f.store, 'release-1');
  writeFileSync(join(folder, readdirSync(folder)[0]!), 'changed');
  assert.throws(() => makeBundle(f.options()), /does not match its SHA-256/);
});

test('the command reads keys from a file and keeps the bundle out of content', () => {
  const f = plain();
  const cli = fileURLToPath(new URL('../src/audio/bundle-cli.ts', import.meta.url));
  const keysFile = join(tempFolder(), 'keys.txt');
  writeFileSync(keysFile, f.keys.join('\n') + '\n');
  const args = [cli, '--language', 'te', '--root', f.root, '--store', f.store];
  const refused = spawnSync(
    process.execPath,
    [...args, '--keys-file', keysFile, '--out', join(f.root, 'x')],
    { encoding: 'utf8' },
  );
  assert.equal(refused.status, 1);
  assert.match(refused.stderr, /Do not write the bundle into the content folder/);
  const tracked = fileURLToPath(new URL('../../../docs/bundle-test', import.meta.url));
  const inRepo = spawnSync(process.execPath, [...args, '--keys-file', keysFile, '--out', tracked], {
    encoding: 'utf8',
  });
  assert.equal(inRepo.status, 1);
  assert.match(inRepo.stderr, /write the bundle only under/);
  assert.equal(existsSync(tracked), false);
  const noKeys = spawnSync(process.execPath, [...args, '--keys-file', join(f.root, 'none')], {
    encoding: 'utf8',
  });
  assert.equal(noKeys.status, 1);
  assert.match(noKeys.stderr, /No keys file/);
  const output = execFileSync(
    process.execPath,
    [...args, '--keys-file', keysFile, '--out', f.out],
    {
      encoding: 'utf8',
    },
  );
  assert.match(output, /Clips to hear: 8\. Repeat pairs: 3\. Sets: 0\./);
  assert.ok(existsSync(join(f.out, 'private-map.md')));
  const unknown = spawnSync(process.execPath, [cli, '--bogus'], { encoding: 'utf8' });
  assert.equal(unknown.status, 1);
  assert.match(unknown.stderr, /Usage/);
});

test('a text with an approved clip takes a new clip only as a replacement candidate', () => {
  const f = fixture([...TEXTS.map((text) => ({ text })), { text: TEXTS[0]!, status: 'approved' }]);
  const [candidate, ...others] = f.keys.slice(0, -1) as [string, ...string[]];
  const approved = f.keys.at(-1)!;
  const keys = [candidate, ...others];
  assert.throws(() => makeBundle(f.options({ keys })), /already has an approved clip/);
  assert.equal(existsSync(join(f.root, 'review')), false);
  for (const [replacements, message] of [
    [[others[0]!], /Not a replacement candidate/],
    [[approved], /not in the key list/],
    [[sha256('none')], /not in the key list/],
  ] as const)
    assert.throws(() => makeBundle(f.options({ keys, replacements: [...replacements] })), message);
  const made = makeBundle(f.options({ keys, replacements: [candidate] }));
  assert.equal(made.rows, 8);
});

test('the command adds a replacement candidate with its option', () => {
  const f = fixture([...TEXTS.map((text) => ({ text })), { text: TEXTS[0]!, status: 'approved' }]);
  const cli = fileURLToPath(new URL('../src/audio/bundle-cli.ts', import.meta.url));
  const [candidate, ...others] = f.keys.slice(0, -1) as [string, ...string[]];
  const args = [cli, '--language', 'te', '--root', f.root, '--store', f.store, '--out', f.out];
  const refused = spawnSync(process.execPath, [...args, candidate, ...others], {
    encoding: 'utf8',
  });
  assert.equal(refused.status, 1);
  assert.match(refused.stderr, /--replacement/);
  const output = execFileSync(process.execPath, [...args, ...others, '--replacement', candidate], {
    encoding: 'utf8',
  });
  assert.match(output, /Clips to hear: 8\./);
});
