import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { describe, it } from 'node:test';
import type { Entry } from '../src/audio/tool.ts';
import type { Example, Lexeme } from '../src/records.ts';
import {
  buildAudioSet,
  type AudioSet,
  type AudioSetInput,
  type AudioSetResult,
} from '../src/review/audio-set.ts';
import { serialize } from '../src/review/set.ts';
import { random } from './audio-format-helpers.ts';
import { APPROVE, batchFile, makeClip, pairRows, rowId, type Row } from './audio-helpers.ts';
import type { Clip } from './audio-helpers.ts';
import { git } from './base-helpers.ts';
import { tempFolder } from './helpers.ts';

const ROOT = resolve(import.meta.dirname, '../../..');
const CLI = resolve(import.meta.dirname, '../src/review/set-cli.ts');
const schemaFile = (name: string) =>
  JSON.parse(readFileSync(join(ROOT, 'content/schema/review/v1', name), 'utf8')) as object;
const setSchema = schemaFile('review-set.json');
const schema = schemaFile('review-audio-set.json');
const NAME = '2026-12-15-audio-batch-1';
const PATH = `content/review/${NAME}.md`;

const TEXTS = ['అమ్మ', 'నాన్న', 'అక్క', 'అన్న', 'తాత', 'చెల్లి'];
/** A distinct text for each number. */
const word = (i: number) => `${TEXTS[i % TEXTS.length]}${'అ'.repeat(Math.floor(i / TEXTS.length))}`;

const entriesOf = (rows: Row[]): Entry[] => [
  ...new Map(rows.map((r) => [r.clip.id, r.clip.entry as unknown as Entry])).values(),
];

/** A batch: repeat pairs, groups of alternatives (by size) and single clips. */
function batchRows(pairs = 3, groups: number[] = [2], singles = 2): Row[] {
  let next = 0;
  const clip = () => makeClip(word(next++));
  const rows: Row[] = pairRows('A1', Array.from({ length: pairs }, clip));
  const add = (c: Clip, choices?: string) =>
    rows.push({ id: rowId('A1', rows.length + 1), clip: c, choices });
  for (const size of groups) {
    const text = word(next++);
    // The second clip of each group differs only by a joiner.
    for (let seed = 0; seed < size; seed++)
      add(makeClip(seed === 1 ? `${text}\u200C` : text, { seed }), 'pick / reject');
  }
  for (let i = 0; i < singles; i++) add(clip());
  return rows;
}

function build(rows: Row[], more: Partial<AudioSetInput> = {}): AudioSetResult {
  return buildAudioSet({
    path: PATH,
    text: batchFile('A1', rows),
    sha256: 'a'.repeat(64),
    commit: 'b'.repeat(40),
    entries: entriesOf(rows),
    lexemes: [],
    examples: [],
    setSchema,
    schema,
    random: random(1),
    ...more,
  });
}
function built(rows: Row[], more?: Partial<AudioSetInput>): AudioSet {
  const r = build(rows, more);
  assert.ok('set' in r, 'refusal' in r ? r.refusal : '');
  return r.set;
}
function refused(rows: Row[], pattern: RegExp, more?: Partial<AudioSetInput>): void {
  const r = build(rows, more);
  assert.ok('refusal' in r, 'expected a refusal');
  assert.match(r.refusal, pattern);
}

/** The review load rules of spec section 13.4. */
function checkLoadRules(set: AudioSet): void {
  const n = set.clips.length;
  assert.deepEqual(
    set.clips.map((c) => c.position),
    Array.from({ length: n }, (_, i) => i + 1),
  );
  assert.equal(new Set(set.clips.map((c) => c.row_id)).size, n);
  const bare = (text: string) => text.replace(/[\u200C\u200D]/g, '');
  const group = (of: (c: AudioSet['clips'][number]) => string | number | null) => {
    const out = new Map<string | number, AudioSet['clips']>();
    for (const clip of set.clips) {
      const key = of(clip);
      if (key !== null) out.set(key, [...(out.get(key) ?? []), clip]);
    }
    return [...out.values()];
  };
  for (const members of group((c) => c.group)) {
    assert.ok(members.length >= 2, 'a group has two or more clips');
    assert.equal(members.at(-1)!.position - members[0]!.position, members.length - 1);
    assert.equal(new Set(members.map((c) => bare(c.text))).size, 1);
  }
  for (const [first, second, third] of group((c) => c.rendition_sha256)) {
    assert.equal(third, undefined, 'a rendition is at most twice in the set');
    if (!second) continue;
    assert.ok(second.position - first!.position >= Math.min(15, Math.floor(n / 2)), 'pair gap');
    assert.equal(bare(first!.text), bare(second.text));
  }
}

describe('audio set', () => {
  it('has the header fields and one clip for each row', () => {
    const rows = batchRows();
    const set = built(rows);
    const { clips, ...head } = set;
    assert.deepEqual(head, {
      format: 'othertongue-review-audio-set',
      version: 1,
      language: 'te',
      batch: NAME,
      batch_number: 'A1',
      reviewer: 'ns-1',
      source: { path: PATH, sha256: 'a'.repeat(64), commit: 'b'.repeat(40) },
      bars: { correct_sounds: 4, natural: 3 },
    });
    assert.deepEqual(clips.map((c) => c.row_id).sort(), rows.map((r) => r.id).sort());
    for (const clip of clips) {
      const row = rows.find((r) => r.id === clip.row_id)!;
      const entry = row.clip.entry as unknown as Entry;
      assert.deepEqual(clip, {
        row_id: row.id,
        position: clip.position,
        group: row.choices === 'pick / reject' ? 1 : null,
        text: entry.recipe.text,
        rendition_sha256: entry.renditions[0]!.sha256,
        extension: 'webm',
      });
    }
  });

  it('keeps every load rule with many random sources and batch sizes', () => {
    const shapes = [
      batchRows(3, [], 0),
      batchRows(),
      batchRows(3, [2, 3], 1),
      batchRows(3, [5, 4, 2], 0),
      batchRows(8, [2, 2], 30),
    ];
    for (const rows of shapes)
      for (let seed = 0; seed < 200; seed++) checkLoadRules(built(rows, { random: random(seed) }));
    // A source that does not mix gives the fixed fallback order of listeningOrder.
    for (const rows of shapes) checkLoadRules(built(rows, { random: () => 0 }));
  });

  it('numbers each group of one text, and no other row', () => {
    const set = built(batchRows(3, [2, 3, 2], 2));
    const sizes = new Map<number | null, number>();
    for (const c of set.clips) sizes.set(c.group, (sizes.get(c.group) ?? 0) + 1);
    assert.equal(sizes.get(null), 8);
    assert.deepEqual([...sizes.keys()].filter((g) => g !== null).sort(), [1, 2, 3]);
  });

  it('gives the same bytes with the same random source, and canonical text', () => {
    const rows = batchRows();
    const bytes = serialize(built(rows));
    assert.equal(serialize(built(rows)), bytes);
    assert.notEqual(serialize(built(rows, { random: random(2) })), bytes);
    assert.ok(bytes.startsWith('{\n  "format"') && bytes.endsWith('}\n') && !bytes.includes('\r'));
    assert.ok(bytes.includes('అమ్మ') && !bytes.includes('\\u0c'));
  });

  it('applies NFC to the text', () => {
    const rows = batchRows(3, [], 1);
    // makeClip refuses text that is not NFC, so change the entry after it.
    const last = rows.at(-1)!.clip;
    last.entry.recipe = { ...(last.entry.recipe as object), text: 'café'.normalize('NFD') };
    assert.ok(built(rows).clips.some((c) => c.text === 'café'.normalize('NFC')));
  });
});

describe('audio set refusals', () => {
  const lexeme = (more: Partial<Lexeme>) =>
    ({
      id: 'te-v',
      type: 'lexeme',
      language: 'te',
      script: 'కొత్త',
      register: 'neutral',
      ...more,
    }) as Lexeme;
  const example = (more: Partial<Example>) =>
    ({ id: 'te-ex-v', language: 'te', script: 'కొత్త', register: 'neutral', ...more }) as Example;
  const rows = batchRows();
  const last = rows.at(-1)!;
  const script = (last.clip.entry.recipe as { text: string }).text;
  const vulgar = { script, register: 'vulgar' };
  const names = (id: string) => new RegExp(`row ${last.id}: .*${id}.*vulgar`);
  const form = (more: object) => ({ id: 'te-v-f', kind: 'plural', script, ...more });

  it('refuses the text group of a vulgar lexeme or example', () => {
    refused(rows, names('te-v,'), { lexemes: [lexeme(vulgar)] });
    refused(rows, names('te-v,'), {
      lexemes: [lexeme({ ...vulgar, script: `${script}\u200D` })],
    });
    refused(rows, names('te-ex-v'), { examples: [example(vulgar)] });
  });

  it('gives a form with no register the vulgar register of its lexeme', () => {
    const forms = (more: object) => ({ forms: [form(more)] }) as unknown as Partial<Lexeme>;
    refused(rows, names('te-v'), { lexemes: [lexeme({ register: 'vulgar', ...forms({}) })] });
    refused(rows, names('te-v-f'), { lexemes: [lexeme(forms({ register: 'vulgar' }))] });
    built(rows, {
      lexemes: [lexeme({ register: 'vulgar', ...forms({ register: 'neutral' }) })],
    });
  });

  it('refuses a key that only the audio of a vulgar holder with other text has', () => {
    const audio = [last.clip.id];
    refused(rows, names('te-v,'), { lexemes: [lexeme({ register: 'vulgar', audio })] });
    refused(rows, names('te-ex-v'), { examples: [example({ register: 'vulgar', audio })] });
  });

  it('takes a holder that is not vulgar, or a vulgar holder of another language', () => {
    built(rows, { lexemes: [lexeme({ script, audio: [last.clip.id] })] });
    built(rows, { lexemes: [lexeme({ ...vulgar, language: 'hi' })] });
  });

  it('refuses a master with no entry, two entries or another rendition', () => {
    const entries = entriesOf(rows);
    const others = entries.filter((e) => e.id !== last.clip.id);
    const entry = last.clip.entry as unknown as Entry;
    refused(rows, new RegExp(`row ${last.id}: no audio entry`), { entries: others });
    refused(rows, /more than one audio entry/, { entries: [...entries, entry] });
    refused(rows, new RegExp(`row ${last.id}: .*does not list the rendition`), {
      entries: [...others, { ...entry, renditions: [{ sha256: 'f'.repeat(64) }] }],
    });
  });

  it('refuses entries of two languages', () => {
    const hindi = makeClip('माँ', { language: 'hi' });
    refused(
      [...rows, { id: rowId('A1', rows.length + 1), clip: hindi }],
      /language hi, but row A1-001 has te/,
    );
  });

  it('refuses a filled cell, and a batch with no open row', () => {
    const answered = rows.map((r, i) => (i === 1 ? { ...r, answer: APPROVE } : r));
    refused(answered, /row A1-002 has a filled answer cell/);
    refused(
      rows.map((r) => ({ ...r, answer: APPROVE })),
      /no open row/,
    );
  });

  it('refuses a batch file that fails its checks', () => {
    refused(rows, /fails the checks[\s\S]*reviewer/, {
      text: batchFile('A1', rows).replace('**Reviewer:** ns-1\n', ''),
    });
    refused(batchRows(2, [], 2), /Pair floor not met/);
  });

  it('refuses a set that review load would refuse', () => {
    refused(batchRows(3, [1], 0), /only "pick \/ reject" row of its text/);
    const copy = makeClip(word(40));
    copy.entry.renditions = last.clip.entry.renditions;
    refused([...rows, { id: rowId('A1', rows.length + 1), clip: copy }], /not a repeat pair/);
  });

  it('refuses a set that fails the schema, and names the row', () => {
    const long = { id: rowId('A1', rows.length + 1), clip: makeClip('అ'.repeat(301)) };
    refused([...rows, long], new RegExp(`fails its schema[\\s\\S]*row ${long.id}`));
  });
});

/** A repository with the batch file, its entries and the given records committed. */
function repo(rows: Row[], records: Record<string, unknown> = {}) {
  const dir = tempFolder();
  git(dir, 'init', '-q', '--template=');
  const write = (path: string, content: string) => {
    mkdirSync(dirname(join(dir, path)), { recursive: true });
    writeFileSync(join(dir, path), content);
  };
  const text = batchFile('A1', rows);
  write(PATH, text);
  for (const { clip } of rows) write(`content/${clip.path}`, JSON.stringify(clip.entry));
  write('content/te/language.json', '{}');
  for (const [path, record] of Object.entries(records)) write(path, JSON.stringify(record));
  git(dir, 'add', '.');
  git(dir, 'commit', '-q', '-m', 'batch');
  return { dir, text, write, file: join(dir, PATH) };
}

const run = (file: string) => spawnSync(process.execPath, [CLI, file], { encoding: 'utf8' });
const outOf = (dir: string) => join(dir, `review-email-out/${NAME}-set.json`);

describe('review:set command for an audio batch', () => {
  it('writes the audio set of the committed file', () => {
    const rows = batchRows();
    const { dir, file, text, write } = repo(rows);
    const commit = String(git(dir, 'rev-parse', 'HEAD')).trim();
    git(dir, 'commit', '-q', '--allow-empty', '-m', 'unrelated');
    const r = run(file);
    assert.equal(r.status, 0, r.stderr);
    assert.match(r.stdout, new RegExp(`${rows.length} clip\\(s\\) for ns-1`));
    const bytes = readFileSync(outOf(dir));
    assert.equal(bytes[0], '{'.charCodeAt(0), 'no byte order mark');
    const set = JSON.parse(bytes.toString('utf8')) as AudioSet;
    assert.equal(serialize(set), bytes.toString('utf8'));
    assert.deepEqual(set.source, {
      path: PATH,
      sha256: createHash('sha256').update(text).digest('hex'),
      commit,
    });
    checkLoadRules(set);
    write('content/te/language.json', '{ }');
    assert.match(run(file).stderr, /the audio entries and the records come from the files on disk/);
  });

  const refusal = (name: string, pattern: RegExp, make: () => { dir: string; file: string }) =>
    it(`exits 2 and writes nothing for ${name}`, () => {
      const { dir, file } = make();
      const r = run(file);
      assert.equal(r.status, 2, r.stderr);
      assert.match(r.stderr, pattern);
      assert.ok(!existsSync(outOf(dir)));
    });

  const rows = batchRows();
  const first = rows[0]!;
  const script = (first.clip.entry.recipe as { text: string }).text;
  const record = { id: 'te-v', language: 'te', script, register: 'vulgar' };

  refusal('an uncommitted change', /uncommitted changes/, () => {
    const made = repo(rows);
    made.write(PATH, `${made.text}\nMore.\n`);
    return made;
  });
  refusal('a file that is not in HEAD', /not in HEAD/, () => {
    const made = repo(rows);
    const other = 'content/review/2026-12-16-audio-batch-2.md';
    made.write(other, made.text);
    return { dir: made.dir, file: join(made.dir, other) };
  });
  refusal('a file outside content/review', /not a batch file/, () => {
    const made = repo(rows, {});
    made.write('notes/batch.md', made.text);
    return { dir: made.dir, file: join(made.dir, 'notes/batch.md') };
  });
  refusal('a filled answer cell', /filled answer cell/, () =>
    repo(rows.map((r, i) => (i === 0 ? { ...r, answer: APPROVE } : r))),
  );
  refusal('a batch with no open row', /no open row/, () =>
    repo(rows.map((r) => ({ ...r, answer: APPROVE }))),
  );
  refusal('a master with no entry', /no audio entry/, () => {
    const made = repo(rows);
    // Another master in the entry: the row then has no entry.
    made.write(
      `content/${first.clip.path}`,
      JSON.stringify({ ...first.clip.entry, master: { sha256: 'f'.repeat(64) } }),
    );
    return made;
  });
  refusal('a rendition that the entry does not list', /does not list/, () => {
    const made = repo(rows);
    made.write(
      `content/${first.clip.path}`,
      JSON.stringify({ ...first.clip.entry, renditions: [] }),
    );
    return made;
  });
  const added = rowId('A1', rows.length + 1);
  refusal(
    'entries of two languages',
    new RegExp(`row ${added}: its audio entry has the language hi, but row A1-001 has te`),
    () => repo([...rows, { id: added, clip: makeClip('माँ', { language: 'hi' }) }]),
  );
  refusal(
    'an audio entry that is not JSON',
    new RegExp(
      `cannot read the audio entry .*${basename(first.clip.path).replaceAll('.', '\\.')}: `,
    ),
    () => {
      const made = repo(rows);
      made.write(`content/${first.clip.path}`, '{');
      return made;
    },
  );
  refusal('a set that fails the schema', /fails its schema/, () =>
    repo([...rows, { id: rowId('A1', rows.length + 1), clip: makeClip('అ'.repeat(301)) }]),
  );
  refusal('a vulgar lexeme', /A1-001: .*te-v.*vulgar/, () =>
    repo(rows, { 'content/te/lexemes/te-v.json': record }),
  );
  refusal('a vulgar example', /A1-001: .*te-v.*vulgar/, () =>
    repo(rows, { 'content/te/examples/te-v.json': record }),
  );
});
