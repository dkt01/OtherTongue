// The audio part of review:apply (docs/specs/review-portal.md section 13; ADR-0019 sections 5 and
// 6). Each test starts from a batch file of the audio bundle tool, with three repeat pairs and one
// group, and ends with the key tool `--record` on the filled file.
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, it } from 'node:test';
import { parseBatch } from '../src/audio/batch.ts';
import { makeBundle } from '../src/audio/bundle.ts';
import { AudioTool, textGroup, type Entry } from '../src/audio/tool.ts';
import { sha256 } from '../src/hash.ts';
import {
  planAudioSet,
  recordDate,
  type AudioAnswer,
  type AudioExportSet,
  type AudioPlan,
} from '../src/review/apply-audio.ts';
import { readExport } from '../src/review/apply.ts';
import { tempFolder } from './helpers.ts';

const ROOT = resolve(import.meta.dirname, '../../..');
const CLI = resolve(import.meta.dirname, '../src/review/apply-cli.ts');
const json = (p: string) => JSON.parse(readFileSync(join(ROOT, p), 'utf8')) as object;
const schemas = {
  set: json('content/schema/review/v1/review-set.json'),
  export: json('content/schema/review/v1/review-export.json'),
};

/** Four single clips (three of them repeat) and two clips of one text (a group). */
const TEXTS = ['అమ్మ', 'నాన్న', 'అక్క', 'అన్న', 'తాత', 'తాత'];
const GROUP = 'తాత';
const CLOSED_AT = '2026-12-16T18:00:00Z';
const DATE = recordDate(CLOSED_AT);

function world() {
  const repo = tempFolder();
  const root = join(repo, 'content');
  const store = tempFolder();
  const put = (path: string, value: unknown) => {
    const file = join(root, path);
    mkdirSync(join(file, '..'), { recursive: true });
    writeFileSync(file, JSON.stringify(value, null, 2) + '\n');
  };
  put('reviewers.json', { reviewers: [{ id: 'ns-1', kind: 'native-speaker', languages: ['te'] }] });
  const texts = new Map<string, string>();
  const keys = TEXTS.map((text, i) => {
    const key = sha256(`key ${i}`);
    const audio = Buffer.from(`audio ${i}`);
    const master = sha256(`master ${i}`);
    texts.set(master, text);
    writeFileSync(join(store, `${sha256(audio)}.webm`), audio);
    put(`audio/te/entries/${key.slice(0, 2)}/${key}.json`, {
      id: key,
      recipe: { language_id: 'te', text, tts_text: null, seed: i, voice: { preset: 'v' } },
      master: { sha256: master },
      renditions: [{ sha256: sha256(audio) }],
      status: 'screened',
      superseded_by: null,
      reviews: [],
    });
    return key;
  });
  const bundle = makeBundle({
    root,
    language: 'te',
    keys,
    store,
    outFor: () => join(tempFolder(), 'bundle'),
    date: '2026-12-15',
  });
  const text = readFileSync(bundle.batchFile, 'utf8');
  const groupOf = (master: string) => textGroup(texts.get(master)!);
  const rows = parseBatch(text, groupOf).rows;
  const group = rows.filter((r) => r.group === GROUP).map((r) => r.id);
  const pairs = rows.filter((r) => r.repeat !== '' && r.id < r.repeat);
  const singles = rows.filter((r) => r.repeat === '' && r.group !== GROUP).map((r) => r.id);
  assert.deepEqual([group.length, pairs.length, singles.length], [2, 3, 1]);
  const entry = (master: string) => {
    const key = keys.find((_k, i) => sha256(`master ${i}`) === master)!;
    const file = join(root, `audio/te/entries/${key.slice(0, 2)}/${key}.json`);
    return JSON.parse(readFileSync(file, 'utf8')) as Entry;
  };
  return { repo, root, bundle, text, groupOf, rows, group, pairs, singles, entry };
}
type World = ReturnType<typeof world>;
type Pair = World['pairs'][number];

const audio = (row_id: string, more: Partial<AudioAnswer> = {}): AudioAnswer => ({
  row_id,
  position: Number(row_id.split('-')[1]),
  reviewer: 'ns-1',
  kind: 'audio',
  verdict: 'approve',
  correct_sounds: 5,
  natural: 4,
  wrong_sound: false,
  fork: false,
  ...more,
});
const no = (row_id: string, more: Partial<AudioAnswer> = {}) =>
  audio(row_id, {
    verdict: 'not_approve',
    correct_sounds: null,
    natural: null,
    wrong_sound: null,
    ...more,
  });
const none = (row_id: string, kind: 'not_sure' | 'skipped'): AudioAnswer => ({
  ...no(row_id),
  kind,
  verdict: null,
});

const exportSet = (w: World, answers: AudioAnswer[]): AudioExportSet => ({
  batch: w.bundle.name,
  batch_number: 'A1',
  language: 'te',
  source: {
    path: `content/review/${w.bundle.name}.md`,
    sha256: sha256(w.text),
    commit: 'a'.repeat(40),
  },
  closed_at: CLOSED_AT,
  answers,
  comments: [],
});

const exportOf = (set: AudioExportSet) => ({
  format: 'othertongue-review-export',
  version: 1,
  export_id: '7a2d9c41-5b3e-4f8a-8c16-0e9b4d2a7f35',
  created_at: '2026-12-16T18:30:00Z',
  sets: [set],
});

function planned(w: World, answers: AudioAnswer[], current = w.text, base = w.text): AudioPlan {
  const plan = planAudioSet(exportSet(w, answers), current, base, w.groupOf);
  assert.ok(!('refusal' in plan), 'refusal' in plan ? plan.refusal : '');
  return plan;
}

/** Write the filled file and run `--record`, as the human does after `--write`. */
function record(w: World, plan: AudioPlan): string[] {
  writeFileSync(w.bundle.batchFile, plan.after.join(plan.eol));
  const tool = new AudioTool(w.root, 'te', { recipe: {}, default_preset: '', presets: {} });
  const out = tool.record(w.bundle.name, DATE);
  tool.save();
  return out;
}

const reviews = (w: World, rowId: string) =>
  w.entry(w.rows.find((r) => r.id === rowId)!.master).reviews;

describe('planAudioSet', () => {
  it('fills all four cells of every row, and --record takes the file', () => {
    const w = world();
    const [p1, p2, p3] = w.pairs as [Pair, Pair, Pair];
    const [pick, other] = w.group as [string, string];
    const [single] = w.singles as [string];
    const plan = planned(w, [
      audio(p1.id),
      audio(p1.repeat, { natural: 5 }),
      no(p2.id, { correct_sounds: 2, natural: 3, wrong_sound: true }),
      no(p2.repeat),
      audio(p3.id),
      audio(p3.repeat),
      audio(pick),
      none(other, 'skipped'),
      // No answer for the single row.
    ]);
    assert.equal(plan.blocked, undefined);
    assert.equal(plan.fills.size, w.rows.length);
    assert.deepEqual(plan.fills.get(p1.id), ['5', '4', 'no', 'approve']);
    assert.deepEqual(plan.fills.get(p2.id), ['2', '3', 'yes', 'reject']);
    assert.deepEqual(plan.fills.get(p2.repeat), ['-', '-', '-', 'reject']);
    assert.deepEqual(plan.fills.get(pick), ['5', '4', 'no', 'pick']);
    assert.deepEqual(plan.fills.get(other), ['-', '-', '-', '-']);
    assert.deepEqual(plan.fills.get(single), ['-', '-', '-', '-']);
    assert.deepEqual(plan.noAnswer, [single]);
    assert.deepEqual(plan.check, []);

    record(w, plan);
    // One record for each pair, one for the group, none for a row with no answer.
    assert.deepEqual(
      reviews(w, p1.id).map((r) => [r.item, r.verdict, r.date]),
      [[p1.id, 'approve', DATE]],
    );
    assert.deepEqual(
      reviews(w, p2.id).map((r) => r.verdict),
      ['reject'],
    );
    assert.equal(reviews(w, pick).length, 1);
    assert.equal(reviews(w, other).length, 0);
    assert.equal(reviews(w, single).length, 0);
  });

  it('writes "-" for a not sure answer', () => {
    const w = world();
    const [single] = w.singles as [string];
    const plan = planned(w, [none(single, 'not_sure')]);
    assert.deepEqual(plan.fills.get(single), ['-', '-', '-', '-']);
    assert.ok(!plan.noAnswer.includes(single));
  });

  it('writes a forked "not approve", not a forked approve, and lists every fork', () => {
    const w = world();
    const [p1, p2] = w.pairs as [Pair, Pair];
    const [single] = w.singles as [string];
    const plan = planned(w, [
      audio(p1.id, { fork: true }),
      no(p2.id, { fork: true }),
      { ...none(single, 'skipped'), fork: true },
    ]);
    assert.deepEqual(plan.fills.get(p1.id), ['-', '-', '-', '-']);
    assert.deepEqual(plan.fills.get(p2.id), ['-', '-', '-', 'reject']);
    assert.deepEqual(plan.check.map((c) => c.rowId).sort(), [p1.id, p2.id, single].sort());
    record(w, plan);
    assert.equal(reviews(w, p1.id).length, 0);
    assert.deepEqual(
      reviews(w, p2.id).map((r) => r.verdict),
      ['reject'],
    );
  });

  it('lists two approves in one group, which give no approve record', () => {
    const w = world();
    const plan = planned(
      w,
      w.rows.map((r) => audio(r.id)),
    );
    assert.deepEqual(plan.check.map((c) => c.rowId).sort(), [...w.group].sort());
    record(w, plan);
    for (const id of w.group) assert.equal(reviews(w, id).length, 0);
    assert.equal(reviews(w, w.singles[0]!).length, 1);
  });

  it('writes "withdraw" for a not approve on an approve / withdraw row', () => {
    const w = world();
    const [single] = w.singles as [string];
    const { master } = w.rows.find((r) => r.id === single)!;
    const entry = w.entry(master);
    writeFileSync(
      join(w.root, `audio/te/entries/${entry.id.slice(0, 2)}/${entry.id}.json`),
      JSON.stringify({ ...entry, status: 'approved' }),
    );
    const text = w.text
      .split('\n')
      .map((l) =>
        l.startsWith(`| ${single} |`) ? l.replace('approve / reject', 'approve / withdraw') : l,
      )
      .join('\n');
    const plan = planned(w, [no(single)], text, text);
    assert.deepEqual(plan.fills.get(single), ['-', '-', '-', 'withdraw']);
    record(w, plan);
    assert.deepEqual(
      reviews(w, single).map((r) => r.verdict),
      ['withdraw'],
    );
  });

  it('writes nothing for a file with a filled cell, a changed row or a wrong answer', () => {
    const w = world();
    const [single] = w.singles as [string];
    const answers = [audio(single)];
    const filled = planned(w, answers).after.join('\n');
    const row = w.rows.find((r) => r.id === single)!;
    const changed = w.text.replace(row.rendition, sha256('another rendition'));
    const oneCell = w.text.replace(/\| \| \| \| \|$/m, '| 5 | | | |');
    const cases: [RegExp, AudioAnswer[], string, string | null][] = [
      [/filled cell/, answers, filled, w.text],
      [/filled cell/, answers, oneCell, w.text],
      [/cannot read/, answers, w.text, null],
      [/changed after/, answers, changed, w.text],
      [/Reviewer line/, [audio(single, { reviewer: 'ns-2' })], w.text, w.text],
      [/no row A1-999/, [audio('A1-999')], w.text, w.text],
      [/more than one answer/, [audio(single), no(single)], w.text, w.text],
    ];
    for (const [reason, given, current, base] of cases) {
      const plan = planAudioSet(exportSet(w, given), current, base, w.groupOf);
      assert.ok(!('refusal' in plan), 'refusal' in plan ? plan.refusal : '');
      assert.match(plan.blocked ?? '', reason);
      assert.equal(plan.fills.size, 0);
      assert.deepEqual(plan.after, plan.before);
    }
  });

  it('refuses another batch number and a master with no entry', () => {
    const w = world();
    const set = exportSet(w, [audio(w.singles[0]!)]);
    const wrong = planAudioSet({ ...set, batch_number: 'A2' }, w.text, w.text, w.groupOf);
    assert.ok('refusal' in wrong && /batch A2/.test(wrong.refusal));
    const unknown = planAudioSet(set, w.text, w.text, () => {
      throw new Error('no audio entry');
    });
    assert.ok('refusal' in unknown && /no audio entry/.test(unknown.refusal));
  });
});

describe('review:apply command with an audio set', () => {
  it('reads the example audio export', () => {
    const example = readFileSync(
      join(ROOT, 'content/fixtures/review-portal/audio-review-export.example.json'),
      'utf8',
    );
    assert.ok('data' in readExport(example, schemas));
  });

  it('prints the proposal, fills the file with --write, and does not fill it again', () => {
    const w = world();
    const git = (...args: string[]) =>
      execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.com', ...args], {
        cwd: w.repo,
        encoding: 'utf8',
      });
    git('init', '-q');
    git('add', '-A');
    git('commit', '-q', '-m', 'batch');
    const set = exportSet(
      w,
      w.rows.map((r) => (w.group.includes(r.id) ? no(r.id) : audio(r.id))),
    );
    set.source.commit = git('rev-parse', 'HEAD').trim();
    const file = join(tempFolder(), 'review-export-test.json');
    writeFileSync(file, JSON.stringify(exportOf(set)));
    const run = (...args: string[]) =>
      spawnSync(process.execPath, [CLI, file, ...args], {
        cwd: w.repo,
        encoding: 'utf8',
        // A zone where the close is on the next day, so that a UTC date fails the test.
        env: { ...process.env, CLAUDECODE: '', TZ: 'Pacific/Auckland' },
      });

    const shown = run('--patch');
    assert.equal(shown.status, 0, shown.stderr);
    assert.match(shown.stdout, new RegExp(`Rows to fill: ${w.rows.length}`));
    assert.match(
      shown.stdout,
      new RegExp(`content:audio -- --language te --record ${w.bundle.name} --date 2026-12-17`),
    );
    assert.match(shown.stdout, /^\+\| A1-001 \|/m);
    assert.equal(readFileSync(w.bundle.batchFile, 'utf8'), w.text);

    const written = run('--write');
    assert.equal(written.status, 0, written.stderr);
    const text = readFileSync(w.bundle.batchFile, 'utf8');
    assert.ok(parseBatch(text, w.groupOf).rows.every((r) => r.state === 'answered'));

    git('commit', '-q', '-am', 'answers');
    const again = run('--write');
    assert.equal(again.status, 0, again.stderr);
    assert.match(again.stdout, /NOTHING IS WRITTEN.*filled cell/);
    assert.equal(readFileSync(w.bundle.batchFile, 'utf8'), text);
  });

  it('refuses with no stack trace a master that two entries have', () => {
    const w = world();
    const entry = w.entry(w.rows[0]!.master);
    const copy = join(w.root, `audio/te/entries/${entry.id.slice(0, 2)}/copy.json`);
    writeFileSync(copy, JSON.stringify(entry));
    const file = join(tempFolder(), 'export.json');
    writeFileSync(file, JSON.stringify(exportOf(exportSet(w, [audio(w.singles[0]!)]))));
    const run = () => spawnSync(process.execPath, [CLI, file], { cwd: w.repo, encoding: 'utf8' });
    execFileSync('git', ['init', '-q'], { cwd: w.repo });
    const duplicate = run();
    assert.equal(duplicate.status, 2, duplicate.stderr);
    assert.match(duplicate.stderr, /^Refused: .*duplicate master/);
    writeFileSync(copy, 'not JSON');
    const broken = run();
    assert.equal(broken.status, 2, broken.stderr);
    assert.match(broken.stderr, /^Refused: cannot read the audio entries/);
  });

  it('refuses an audio set with no close mark', () => {
    const w = world();
    const open: Partial<AudioExportSet> = exportSet(w, [audio(w.singles[0]!)]);
    delete open.closed_at;
    const out = readExport(JSON.stringify(exportOf(open as AudioExportSet)), schemas);
    assert.ok('refusal' in out && /closed_at/.test(out.refusal));
  });
});
