/** The audio validator rules of ADR-0009 section 4 that need no base (bead OtherTongue-6l7.43). */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, test } from 'node:test';
import { parseBatch } from '../src/audio/batch.ts';
import { recordOf } from '../src/audio/check-records.ts';
import { approvedRenditions } from '../src/audio/check-status.ts';
import { validateContent } from '../src/validate.ts';
import {
  addClip,
  APPROVE,
  audioErrors,
  batchFile,
  FILLERS,
  kannuClip,
  makeClip,
  masterOf,
  NAME,
  pairRows,
  REJECT,
  renditionOf,
  review,
  rowId,
  scenario,
  sha,
} from './audio-helpers.ts';
import type { Answer, Clip } from './audio-helpers.ts';
import {
  cloneLexeme,
  FILES,
  rec,
  schemaDir,
  tempFolder,
  validTree,
  writeTree,
  assertSome,
} from './helpers.ts';
import type { Json, Tree } from './helpers.ts';

/** Every line must match one of the patterns, and every pattern must match a line. */
function assertErrors(lines: string[], ...patterns: RegExp[]) {
  for (const pattern of patterns) {
    assert.ok(
      lines.some((l) => pattern.test(l)),
      `no error matches ${pattern}:\n${lines.join('\n')}`,
    );
  }
}

const entryOf = (tree: Tree, clip: Clip) => tree.get(clip.path) as Json;
const reviewsOf = (tree: Tree, clip: Clip) => entryOf(tree, clip).reviews as Json[];

describe('a valid manifest', () => {
  test('a tree with no audio passes', () => {
    assert.deepEqual(audioErrors(validTree()), []);
  });

  test('an item with a screened clip passes', () => {
    const tree = validTree();
    kannuClip(tree);
    assert.deepEqual(audioErrors(tree), []);
  });

  test('approved clips with their batch and records pass (rules 4.8.5, 4.8.15, 4.8.18, 4.8.19)', () => {
    const tree = validTree();
    scenario(tree, { answers: APPROVE, records: true });
    assert.deepEqual(audioErrors(tree), []);
  });

  test('rejected clips with their records pass', () => {
    const tree = validTree();
    scenario(tree, { answers: REJECT, records: true });
    // te-kannu holds a rejected clip. Rule 4.8.6 asks only for the base to hold it already.
    assert.deepEqual(audioErrors(tree), []);
  });

  test('an open batch passes before the answers', () => {
    const tree = validTree();
    scenario(tree);
    assert.deepEqual(audioErrors(tree), []);
  });
});

describe('files: canonical form, NFC and integers (rule 4.8.4), kind (rule 4.8.14), key (rule 4.8.3)', () => {
  test('a compact JSON file is not canonical', () => {
    const tree = validTree();
    const clip = kannuClip(tree);
    tree.set(clip.path, JSON.stringify(clip.entry));
    assertErrors(audioErrors(tree), /not in the canonical form/);
  });

  test('a text that is not NFC fails', () => {
    const tree = validTree();
    const clip = makeClip('చేప');
    // e and U+0301 (a combining accent): not the NFC form.
    (clip.entry.recipe as Json).text = String.fromCharCode(0x65, 0x301);
    tree.set(clip.path, clip.entry);
    assertErrors(audioErrors(tree), /text must be NFC \(rule 4\.8\.4\)/);
  });

  test('a number with a fraction fails', () => {
    const tree = validTree();
    const clip = addClip(tree, makeClip('చేప'));
    (clip.entry.master as Json).bytes = 1.5;
    tree.set(clip.path, clip.entry);
    assertErrors(audioErrors(tree), /master\.bytes: .*must be an integer/);
  });

  test('a wrong key order fails, and a free object must have sorted keys', () => {
    const tree = validTree();
    const clip = addClip(tree, makeClip('చేప'));
    const { id, ...rest } = clip.entry;
    tree.set(clip.path, { ...rest, id });
    assertErrors(audioErrors(tree), /wrong key order/);
    const other = makeClip('పండు');
    (other.entry.recipe as Json).runtime = { torch: '2.6.0', python: '3.11' };
    tree.set(other.path, other.entry);
    assertErrors(audioErrors(tree), /runtime: the keys must be sorted by code point/);
  });

  test('a list of strings must be sorted', () => {
    const tree = validTree();
    const clip = addClip(tree, makeClip('చేప'));
    (clip.entry.screening as Json).flags = ['very-short', 'low-peak'];
    tree.set(clip.path, clip.entry);
    assertErrors(audioErrors(tree), /flags: a list of strings must be sorted/);
  });

  test('the text that the render container writes has a form and a bound', () => {
    const cases: [string, unknown, RegExp][] = [
      ['rendered.date', '2026-12-20 and more', /rendered\.date: value does not match/],
      ['rendered.toolchain.ffmpeg', 'x'.repeat(33), /toolchain\.ffmpeg: value does not match/],
      ['rendered.toolchain.arch', 'x86 64', /toolchain\.arch: value does not match/],
      ['screening.profile', 'Screen v1', /screening\.profile: value does not match/],
      ['screening.asr.repo', 'no-slash', /asr\.repo: value does not match/],
      ['screening.asr.revision', 'main', /asr\.revision: value does not match/],
      ['screening.transcript', 'x'.repeat(2001), /transcript: value does not match/],
      ['screening.transcript', 'a\u0000b', /transcript: value does not match/],
      ['screening.cer', '1', /screening\.cer: value does not match/],
      ['screening.flags', ['hidden text'], /flags\[0\]: value does not match/],
      ['screening.flags', Array(7).fill('low-peak'), /flags: the list is too long/],
    ];
    for (const [field, value, problem] of cases) {
      const tree = validTree();
      const clip = addClip(tree, makeClip('చేప'));
      const keys = field.split('.');
      const last = keys.pop()!;
      keys.reduce((at, key) => at[key] as Json, clip.entry)[last] = value;
      tree.set(clip.path, clip.entry);
      assertSome(audioErrors(tree), problem);
    }
  });

  test('an unknown file and an unknown field fail', () => {
    const tree = validTree();
    tree.set('audio/te/notes.txt', 'x');
    const clip = addClip(tree, makeClip('చేప'));
    tree.set(clip.path, { ...clip.entry, extra: 1 });
    assertErrors(audioErrors(tree), /unexpected file/, /extra: unknown field/);
  });

  test('an entry in the wrong folder fails', () => {
    const tree = validTree();
    const clip = makeClip('చేప');
    const folder = clip.id.startsWith('00') ? '01' : '00';
    tree.set(`audio/te/entries/${folder}/${clip.id}.json`, clip.entry);
    assertErrors(audioErrors(tree), /folder must be the first 2 characters/);
  });

  test('a recording is refused before its shape is read (rule 4.8.14)', () => {
    const tree = validTree();
    const clip = makeClip('చేప');
    tree.set(clip.path, {
      ...clip.entry,
      recipe: { kind: 'recording', source_sha256: sha('x') },
    });
    const errors = audioErrors(tree);
    assertErrors(errors, /recipe\.kind: kind "recording" is not allowed.*rule 4\.8\.14/);
    assert.equal(errors.length, 1, errors.join('\n'));
  });

  test('a key that is not the hash of its recipe fails (rule 4.8.3)', () => {
    const tree = validTree();
    const clip = makeClip('చేప');
    (clip.entry.recipe as Json).seed = 1;
    tree.set(clip.path, clip.entry);
    assertErrors(audioErrors(tree), /does not equal the hash of the recipe.*rule 4\.8\.3/);
  });

  test('the key vectors are checked (rule 4.8.3)', () => {
    const tree = validTree();
    const clip = makeClip('చేప');
    tree.set('audio/key-vectors.json', {
      vectors: [{ name: 'one', recipe: clip.entry.recipe, expected_id: sha('wrong') }],
    });
    assertErrors(audioErrors(tree), /vectors\[0\]\.expected_id: .*rule 4\.8\.3/);
    tree.set('audio/key-vectors.json', {
      vectors: [{ name: 'one', recipe: clip.entry.recipe, expected_id: clip.id }],
    });
    assert.deepEqual(audioErrors(tree), []);
  });

  test('stores, requests and overrides files have a fixed form too', () => {
    const tree = validTree();
    tree.set('audio/te/requests.json', {
      language_id: 'te',
      requests: [
        { text: 'బి', tts_text: null, seed: 1, preset: 'p' },
        { text: 'అ', tts_text: null, seed: 1, preset: 'p' },
      ],
    });
    tree.set('audio/te/overrides.json', {
      language_id: 'te',
      overrides: [
        { text: 'అ', seed: 1, preset: 'p' },
        { text: 'అ', seed: 2, preset: 'p' },
      ],
    });
    tree.set('audio/te/stores/audio-te-20261220-1.json', {
      tag: 'audio-te-20261220-2',
      language_id: 'te',
      replaced_by: null,
      assets: [],
    });
    assertErrors(
      audioErrors(tree),
      /requests must be sorted/,
      /at most one override/,
      /tag: must be "audio-te-20261220-1"/,
    );
  });
});

describe('keys and holders (rules 4.8.1, 4.8.2, 4.8.6, 4.8.10, 4.8.12, 4.8.16, 4.8.17)', () => {
  test('a key with no entry fails (rule 4.8.1)', () => {
    const tree = validTree();
    rec(tree, FILES.kannu).audio = [sha('no entry')];
    assertErrors(audioErrors(tree), /te-kannu: audio\[0\]: .*has no entry.*rule 4\.8\.1/);
  });

  test('an entry for another text, hint or language fails (rule 4.8.2)', () => {
    const tree = validTree();
    const other = addClip(tree, makeClip('చేప'));
    rec(tree, FILES.kannu).audio = [other.id];
    assertErrors(audioErrors(tree), /another text than script.*rule 4\.8\.2/);
    const hinted = addClip(tree, makeClip(String(rec(tree, FILES.kannu).script), { ttsText: 'x' }));
    rec(tree, FILES.kannu).audio = [hinted.id];
    assertErrors(audioErrors(tree), /another tts_text.*rule 4\.8\.2/);
    const lang = addClip(tree, makeClip(String(rec(tree, FILES.kannu).script), { language: 'xx' }));
    rec(tree, FILES.kannu).audio = [lang.id];
    assertErrors(audioErrors(tree), /another language.*rule 4\.8\.2/);
  });

  test('content that refers to a withdrawn or superseded entry fails (rule 4.8.6)', () => {
    const tree = validTree();
    const clip = kannuClip(tree);
    entryOf(tree, clip).status = 'withdrawn';
    assertErrors(
      audioErrors(tree),
      /the entry is withdrawn; content must not refer to it.*4\.8\.6/,
    );
  });

  test('a superseded record is frozen, so it may keep an old key (rule 4.8.6)', () => {
    const tree = validTree();
    const clip = kannuClip(tree);
    entryOf(tree, clip).status = 'withdrawn';
    assertErrors(audioErrors(tree), /content must not refer to it.*4\.8\.6/);
    rec(tree, FILES.kannu).superseded_by = 'te-tinu';
    assert.ok(!audioErrors(tree).some((l) => /4\.8\.6/.test(l)));
  });

  test('a request that matches a closed recipe fails, and another seed passes (rule 4.8.6)', () => {
    const tree = validTree();
    scenario(tree, { answers: REJECT, records: true });
    const request = (seed: number) => ({
      language_id: 'te',
      requests: [{ text: 'చేప', tts_text: null, seed, preset: 'te-lalitha-v1' }],
    });
    tree.set('audio/te/requests.json', request(0));
    assertErrors(audioErrors(tree), /the request matches the recipe of a rejected entry.*4\.8\.6/);
    tree.set('audio/te/requests.json', request(1));
    assert.ok(!audioErrors(tree).some((l) => /4\.8\.6/.test(l)));
  });

  test('two approved entries of one text fail (rule 4.8.10)', () => {
    const tree = validTree();
    scenario(tree, { answers: APPROVE, records: true });
    const second = addClip(tree, makeClip(String(rec(tree, FILES.kannu).script), { seed: 1 }));
    entryOf(tree, second).status = 'approved';
    assertErrors(audioErrors(tree), /2 entries of one text group are approved.*rule 4\.8\.10/);
  });

  test('a holder that does not hold the approved entry fails (rule 4.8.10)', () => {
    const tree = validTree();
    scenario(tree, { answers: APPROVE, records: true });
    rec(tree, FILES.kannu).audio = [];
    assertErrors(audioErrors(tree), /must hold that key.*rule 4\.8\.10/);
  });

  test('a master in two entries fails (rule 4.8.12)', () => {
    const tree = validTree();
    const one = addClip(tree, makeClip('చేప'));
    const two = makeClip('పండు');
    (two.entry.master as Json).sha256 = masterOf(one);
    tree.set(two.path, two.entry);
    assertErrors(audioErrors(tree), /the master is also in entry .*rule 4\.8\.12/);
  });

  test('two holders of one text with other keys or hints fail (rule 4.8.16)', () => {
    const tree = validTree();
    const file = cloneLexeme(tree, 'te-kannu', 'te-kannu-two');
    const clip = kannuClip(tree);
    assertErrors(audioErrors(tree), /must have the same script, tts_text and audio.*rule 4\.8\.16/);
    rec(tree, file).audio = [clip.id];
    assert.deepEqual(
      audioErrors(tree).filter((l) => /4\.8\.16/.test(l)),
      [],
    );
    rec(tree, file).tts_text = 'x';
    assertErrors(audioErrors(tree), /rule 4\.8\.16/);
  });

  test('superseded_by needs an entry of the same text with an approve record (rule 4.8.17)', () => {
    const tree = validTree();
    const { clips } = scenario(tree, { answers: APPROVE, records: true });
    const old = clips[0]!;
    const other = clips[1]!;
    entryOf(tree, old).status = 'superseded';
    entryOf(tree, old).superseded_by = sha('nothing');
    assertErrors(audioErrors(tree), /the target .* is not an entry.*rule 4\.8\.17/);
    entryOf(tree, old).superseded_by = other.id;
    assertErrors(audioErrors(tree), /not in the same language and text group.*rule 4\.8\.17/);
    const same = addClip(tree, makeClip(String(rec(tree, FILES.kannu).script), { seed: 1 }));
    entryOf(tree, old).superseded_by = same.id;
    assertErrors(audioErrors(tree), /the target has no approve record.*rule 4\.8\.17/);
  });

  test('a replacement that was approved passes (rules 4.8.10 and 4.8.17)', () => {
    const tree = validTree();
    const first = scenario(tree, { answers: APPROVE, records: true });
    const text = String(rec(tree, FILES.kannu).script);
    const next = addClip(tree, makeClip(text, { seed: 1 }));
    const fillers = FILLERS.slice(2, 4).map((t) => addClip(tree, makeClip(t)));
    const clips = [next, ...fillers];
    const name = '2026-12-28-audio-batch-2';
    tree.set(
      `review/${name}.md`,
      batchFile('A2', pairRows('A2', clips, [APPROVE, APPROVE, APPROVE])),
    );
    clips.forEach((clip, i) => {
      clip.entry.reviews = [review(clip, name, rowId('A2', 2 * i + 1))];
      clip.entry.status = 'approved';
      tree.set(clip.path, clip.entry);
    });
    const old = first.clips[0]!;
    entryOf(tree, old).status = 'superseded';
    entryOf(tree, old).superseded_by = next.id;
    rec(tree, FILES.kannu).audio = [next.id];
    assert.deepEqual(audioErrors(tree), []);
  });
});

describe('status and records (rules 4.8.5, 4.8.13, section 6 rules 4 to 6 and 13)', () => {
  test('the status of an unreviewed entry follows its screening verdict (rule 4.8.13)', () => {
    const tree = validTree();
    const clip = addClip(tree, makeClip('చేప'));
    (entryOf(tree, clip).screening as Json).verdict = 'removed';
    assertErrors(audioErrors(tree), /the status is screened, but .* give screen-failed.*4\.8\.13/);
    entryOf(tree, clip).status = 'screen-failed';
    assert.deepEqual(audioErrors(tree), []);
    entryOf(tree, clip).screening = null;
    assertErrors(audioErrors(tree), /give generated/);
  });

  test('the status follows the last record (section 6, rule 4)', () => {
    const tree = validTree();
    scenario(tree, { answers: APPROVE, records: true });
    const clip = makeClip('చేప');
    const path = [...tree.keys()].find((k) => k.includes(clip.id))!;
    (tree.get(path) as Json).status = 'rejected';
    assertErrors(audioErrors(tree), /the status is rejected, but .* give approved/);
  });

  test('the order of the records is limited (section 6, rule 4)', () => {
    const tree = validTree();
    const { clips } = scenario(tree, { answers: APPROVE, records: true });
    const clip = clips[0]!;
    const rows = reviewsOf(tree, clip);
    entryOf(tree, clip).reviews = [review(clip, NAME, rowId('A1', 1), 'withdraw')];
    assertErrors(audioErrors(tree), /the first record must be approve or reject/);
    entryOf(tree, clip).reviews = [...rows, review(clip, NAME, rowId('A1', 2), 'reject')];
    assertErrors(audioErrors(tree), /after an approve record only approve and withdraw/);
    entryOf(tree, clip).reviews = [
      review(clip, NAME, rowId('A1', 1), 'reject'),
      review(clip, NAME, rowId('A1', 2)),
    ];
    assertErrors(audioErrors(tree), /no record can follow a reject record/);
  });

  test('an approve record needs a screening result (section 6, rule 4)', () => {
    const tree = validTree();
    const { clips } = scenario(tree, { answers: APPROVE, records: true });
    entryOf(tree, clips[0]!).screening = null;
    assertErrors(audioErrors(tree), /an approve record needs a screening result/);
  });

  test('the fields of a record depend on its verdict (section 6, rule 5)', () => {
    const tree = validTree();
    const { clips } = scenario(tree, { answers: APPROVE, records: true });
    const clip = clips[0]!;
    const record = reviewsOf(tree, clip)[0]!;
    (record.scores as Json).correct_sounds = 3;
    assertErrors(
      audioErrors(tree),
      /the scores miss the bars of batch 2026-12-27-audio-batch-1: correct 4, natural 3/,
    );
    (record.scores as Json).correct_sounds = 5;
    record.wrong_sound = true;
    assertErrors(audioErrors(tree), /scores from 1 to 5 and wrong_sound false/);
    record.verdict = 'withdraw';
    assertErrors(audioErrors(tree), /a withdraw record has no scores and no wrong_sound/);
    delete record.scores;
    delete record.wrong_sound;
    record.verdict = 'reject';
    assertErrors(audioErrors(tree), /a reject record needs scores and wrong_sound/);
  });

  test('a record binds the master and a rendition of its entry (section 6, rule 6)', () => {
    const tree = validTree();
    const { clips } = scenario(tree, { answers: APPROVE, records: true });
    const record = reviewsOf(tree, clips[0]!)[0]!;
    record.master_sha256 = sha('other');
    record.rendition_sha256 = sha('other');
    assertErrors(
      audioErrors(tree),
      /master_sha256 is not the master of the entry/,
      /rendition_sha256 is not a rendition of the entry/,
    );
  });

  test('a pack ships only a rendition that an approve record names (section 6, rule 13)', () => {
    const tree = validTree();
    const { clips } = scenario(tree, { answers: APPROVE, records: true });
    const entry = entryOf(tree, clips[0]!) as unknown as Parameters<typeof approvedRenditions>[0];
    assert.deepEqual(approvedRenditions(entry), [renditionOf(clips[0]!)]);
    entry.renditions = [
      ...entry.renditions,
      { ...entry.renditions[0]!, sha256: sha('new format') },
    ];
    assert.deepEqual(approvedRenditions(entry), [renditionOf(clips[0]!)]);
    assert.deepEqual(approvedRenditions({ ...entry, status: 'screened' }), []);
    assert.deepEqual(approvedRenditions({ ...entry, reviews: [] }), []);
  });
});

describe('records match the rows (rules 4.8.15 and 4.8.18)', () => {
  const answered = () => {
    const tree = validTree();
    const s = scenario(tree, { answers: APPROVE, records: true });
    return { tree, ...s };
  };

  test('a row that gives a record, with no record, fails (rule 4.8.18)', () => {
    const { tree, clips } = answered();
    entryOf(tree, clips[0]!).reviews = [];
    entryOf(tree, clips[0]!).status = 'screened';
    assertErrors(audioErrors(tree), /the answer gives a approve record, but the entry has none/);
  });

  test('a record that differs from its row fails (rule 4.8.18)', () => {
    const { tree, clips } = answered();
    (reviewsOf(tree, clips[0]!)[0]!.scores as Json).natural = 5;
    assertErrors(audioErrors(tree), /the record does not equal row A1-001.*rule 4\.8\.18/);
  });

  test('a record for the second row of a pair, or a missing row or batch, fails', () => {
    const { tree, clips } = answered();
    reviewsOf(tree, clips[0]!)[0]!.item = rowId('A1', 2);
    assertErrors(audioErrors(tree), /gives no record.*second row of a pair.*rule 4\.8\.18/);
    reviewsOf(tree, clips[0]!)[0]!.item = 'A1-099';
    assertErrors(audioErrors(tree), /has no row A1-099.*rule 4\.8\.15/);
    reviewsOf(tree, clips[0]!)[0]!.batch = 'A9';
    assertErrors(audioErrors(tree), /A9 is not an audio batch file.*rule 4\.8\.15/);
  });

  test('a date that does not exist, and a row used twice, fail (rule 4.8.15)', () => {
    const { tree, clips } = answered();
    reviewsOf(tree, clips[0]!)[0]!.date = '2026-02-30';
    assertErrors(audioErrors(tree), /date must be a real calendar date.*rule 4\.8\.15/);
    reviewsOf(tree, clips[0]!)[0]!.date = '2026-12-27';
    reviewsOf(tree, clips[1]!)[0]!.item = rowId('A1', 1);
    assertErrors(audioErrors(tree), /is used by another record.*rule 4\.8\.15/);
  });

  test('a record needs a committed answer (section 6, rule 7)', () => {
    // Fail: a record for a row that has no answer yet.
    const tree = validTree();
    const { clips } = scenario(tree);
    entryOf(tree, clips[0]!).reviews = [review(clips[0]!, NAME, rowId('A1', 1))];
    entryOf(tree, clips[0]!).status = 'approved';
    assertErrors(audioErrors(tree), /row A1-001 of .* gives no record: it has no valid answer/);
    // Fail: a record for a batch file that is not committed.
    const noFile = validTree();
    const made = scenario(noFile, { answers: APPROVE, records: true });
    noFile.delete(`review/${NAME}.md`);
    assertErrors(audioErrors(noFile), /is not an audio batch file of the review folder/);
    // Pass: the same record, with the answer in the file.
    const answered = validTree();
    scenario(answered, { answers: APPROVE, records: true });
    assert.deepEqual(audioErrors(answered), []);
    assert.equal(made.clips.length, 3);
  });

  test('a row that gives no record is not an error (skipped, or second row of a pair)', () => {
    const tree = validTree();
    const clips = scenario(tree, { answers: ['-', '-', '-', '-'] });
    assert.deepEqual(audioErrors(tree), []);
    assert.equal(clips.clips.length, 3);
  });
});

describe('batch files (rule 4.8.19)', () => {
  const setup = (answers?: Answer) => {
    const tree = validTree();
    const s = scenario(tree, { answers });
    return {
      tree,
      ...s,
      rows: () =>
        pairRows(
          'A1',
          s.clips,
          s.clips.map(() => answers),
        ),
    };
  };
  const path = `review/${NAME}.md`;
  const text = (tree: Tree) => tree.get(path) as string;

  test('a missing or repeated header line fails', () => {
    const { tree } = setup();
    tree.set(path, text(tree).replace('**Noise:** 2/3\n', ''));
    assertErrors(audioErrors(tree), /must come before the first table, once each, in this order/);
    tree.set(path, `**Reviewer:** ns-1\n${text(setup().tree)}`);
    assertErrors(audioErrors(tree), /must come before the first table/);
  });

  test('a batch with too few repeat pairs fails', () => {
    const { tree, clips } = setup();
    tree.set(path, batchFile('A1', pairRows('A1', clips.slice(0, 2))));
    assertErrors(audioErrors(tree), /Pair floor not met.*rule 4\.8\.19/);
  });

  test('a batch of approve / withdraw rows needs no pair', () => {
    const tree = validTree();
    const clip = kannuClip(tree, { status: 'approved' });
    clip.entry.reviews = [review(clip, 'A0', 'A0-001')];
    const rows = [{ id: 'A2-001', clip, choices: 'approve / withdraw' }];
    tree.set('review/2026-12-30-audio-batch-2.md', batchFile('A2', rows));
    assert.ok(!audioErrors(tree).some((l) => /Pair floor/.test(l)));
  });

  test('a batch that mixes open and answered rows fails', () => {
    const { tree, clips } = setup();
    const rows = pairRows('A1', clips);
    rows[0]!.answer = APPROVE;
    tree.set(path, batchFile('A1', rows));
    assertErrors(audioErrors(tree), /cannot mix open and answered rows/);
  });

  test('a row with a master or a rendition that no entry has fails', () => {
    const { tree, clips } = setup();
    const rows = pairRows('A1', clips);
    const stranger = makeClip('పాలు');
    const moved = {
      ...clips[0]!,
      entry: { ...clips[0]!.entry, renditions: stranger.entry.renditions },
    };
    rows[0]!.clip = rows[1]!.clip = moved;
    rows[2]!.clip = rows[3]!.clip = stranger;
    tree.set(path, batchFile('A1', rows));
    assertErrors(
      audioErrors(tree),
      /A1-001: .*is not a rendition of its entry/,
      /A1-003: .*is not the master of any entry/,
    );
  });

  test('the reviewer is a native speaker of the language', () => {
    const { tree } = setup();
    tree.set(path, text(tree).replace('**Reviewer:** ns-1', '**Reviewer:** linguist'));
    assertErrors(audioErrors(tree), /"linguist" is not a native-speaker role/);
    tree.set(path, text(tree).replace('**Reviewer:** linguist', '**Reviewer:** nobody'));
    assertErrors(audioErrors(tree), /"nobody" is not a native-speaker role/);
  });

  test('two batches with an open row for one master or text fail', () => {
    const { tree, clips } = setup();
    const more = FILLERS.slice(2, 4).map((t) => addClip(tree, makeClip(t)));
    tree.set(
      'review/2026-12-28-audio-batch-2.md',
      batchFile('A2', pairRows('A2', [clips[0]!, ...more])),
    );
    assertErrors(audioErrors(tree), /A2-001: its master has an open row in .*one batch/);
    const sameText = addClip(tree, makeClip(String(rec(tree, FILES.kannu).script), { seed: 1 }));
    tree.set(
      'review/2026-12-28-audio-batch-2.md',
      batchFile('A2', pairRows('A2', [sameText, ...more])),
    );
    assertErrors(audioErrors(tree), /A2-001: its text has an open row in .*one batch/);
  });

  test('a row that is not open frees its master for a later batch', () => {
    const tree = validTree();
    const { clips } = scenario(tree, { answers: ['-', '-', '-', '-'] });
    tree.set('review/2026-12-28-audio-batch-2.md', batchFile('A2', pairRows('A2', clips)));
    assert.deepEqual(audioErrors(tree), []);
  });
});

describe('parseBatch: each failure and the pair and set rows (rule 4.8.19)', () => {
  const clips = ['అ', 'ఆ', 'ఇ', 'ఈ'].map((t) => makeClip(t));
  const three = clips.slice(0, 3);
  const same = (master: string) => master;
  const valid = (answer: Answer | undefined = APPROVE) =>
    batchFile('A1', pairRows('A1', three, [answer, answer, answer]));
  const mutate = (answer: Answer): string => valid(answer);
  const fails = (text: string, pattern: RegExp) =>
    assert.throws(() => parseBatch(text, same), pattern);

  test('an invalid repeat pair fails: not mutual, other master, or in a set', () => {
    const rows = pairRows('A1', three);
    rows[1]!.repeat = rowId('A1', 3);
    fails(batchFile('A1', rows), /Invalid repeat pair A1-001/);
    const other = pairRows('A1', three);
    other[1]!.clip = clips[3]!;
    fails(batchFile('A1', other), /Invalid repeat pair A1-001/);
    const set = pairRows('A1', three);
    set[0]!.choices = set[1]!.choices = 'pick / reject';
    fails(batchFile('A1', set), /Invalid repeat pair A1-001/);
  });

  test('an invalid row or Choices value fails', () => {
    const rows = pairRows('A1', three);
    fails(batchFile('A1', rows).replace(masterOf(three[0]!), 'abc'), /Invalid row A1-001/);
    rows[0]!.choices = 'approve / approve';
    fails(batchFile('A1', rows), /Invalid row A1-001/);
  });

  test('an invalid verdict, score, wrong sound or incomplete approval fails', () => {
    fails(mutate(['5', '4', 'no', 'pick']), /Invalid verdict in A1-001/);
    fails(mutate(['5', '4', 'no', 'maybe']), /Invalid verdict in A1-001/);
    fails(mutate(['9', '4', 'no', 'approve']), /Invalid score: 9/);
    fails(mutate(['5', '4', 'maybe', 'approve']), /Invalid wrong sound in A1-001/);
    fails(mutate(['5', '-', 'no', 'approve']), /Incomplete approval in A1-001/);
    fails(mutate(['-', '4', 'no', 'approve']), /Incomplete approval in A1-001/);
    fails(mutate(['5', '4', '-', 'approve']), /Incomplete approval in A1-001/);
  });

  test('duplicate row IDs, an invalid audio row ID and a wrong table heading fail', () => {
    const rows = pairRows('A1', three);
    rows[2]!.id = rows[0]!.id;
    fails(batchFile('A1', rows), /duplicate row IDs/);
    fails(`${valid()}| junk | x |\n`, /Invalid audio row ID/);
    fails(valid().replace('Your verdict', 'Verdict'), /Invalid audio table header/);
  });

  test('invalid Pair floor or Noise values fail', () => {
    fails(valid().replace('**Pair floor:** 3', '**Pair floor:** 0'), /Invalid batch thresholds/);
    fails(valid().replace('**Pair floor:** 3', '**Pair floor:** x'), /Invalid batch thresholds/);
    fails(valid().replace('**Noise:** 2/3', '**Noise:** 3/2'), /Invalid batch thresholds/);
    fails(valid().replace('**Noise:** 2/3', '**Noise:** 0/3'), /Invalid batch thresholds/);
    fails(valid().replace('**Noise:** 2/3', '**Noise:** x'), /Invalid audio batch header/);
  });

  test('a reviewer who is not for the language fails the validator', () => {
    const tree = validTree();
    scenario(tree);
    tree.set('reviewers.json', {
      schema_version: 1,
      reviewers: [{ id: 'ns-1', kind: 'native-speaker', languages: ['hi'] }],
    });
    assertErrors(audioErrors(tree), /"ns-1" is not a reviewer for language te/);
  });

  test('a batch with repeat pairs and a set parses', () => {
    const [a, b] = [makeClip('ఉ'), makeClip('ఉ', { seed: 1 })];
    const set = [a, b].map((clip, i) => ({
      id: rowId('A1', i + 1),
      clip,
      choices: 'pick / reject',
      answer: ['5', '4', 'no', i === 0 ? 'pick' : 'reject'] as Answer,
    }));
    const text = batchFile('A1', [
      ...set,
      ...pairRows('A1', three, [APPROVE, APPROVE, APPROVE], 2),
    ]);
    const batch = parseBatch(text, (m) => (m === masterOf(a) || m === masterOf(b) ? 'g' : m));
    assert.equal(batch.rows.length, 8);
    assert.deepEqual(
      batch.records.map((r) => [r.id, r.verdict]),
      [
        ['A1-001', 'approve'],
        ['A1-002', 'reject'],
        ['A1-003', 'approve'],
        ['A1-005', 'approve'],
        ['A1-007', 'approve'],
      ],
    );
  });

  test('an approve / withdraw row that misses a bar gives a withdraw record with no scores', () => {
    const clip = makeClip('ఊ', { status: 'approved' });
    const row = (answer: Answer) => ({
      id: 'A2-001',
      clip,
      choices: 'approve / withdraw',
      answer,
    });
    const [low] = parseBatch(batchFile('A2', [row(['2', '4', 'no', 'approve'])]), same).records;
    assert.equal(low?.verdict, 'withdraw');
    assert.equal(low?.turned, true);
    const record = recordOf(low!, 'b', 'ns-1');
    assert.equal(record.verdict, 'withdraw');
    assert.equal('scores' in record, false);
    assert.equal('wrong_sound' in record, false);
    const [wrong] = parseBatch(batchFile('A2', [row(['5', '4', 'yes', 'approve'])]), same).records;
    assert.equal(wrong?.verdict, 'withdraw');
    const [ok] = parseBatch(batchFile('A2', [row(['5', '4', 'no', 'approve'])]), same).records;
    assert.equal(ok?.verdict, 'approve');
  });
});

describe('noise and the rows that give a record (section 6, rule 8)', () => {
  const clips = ['అ', 'ఆ', 'ఇ'].map((t) => makeClip(t));
  const group = (master: string) => master;
  const file = (answers: Answer[], repeat: Answer[]) =>
    batchFile(
      'A1',
      clips.flatMap((clip, i) => {
        const a = rowId('A1', 2 * i + 1);
        const b = rowId('A1', 2 * i + 2);
        return [
          { id: a, clip, repeat: b, answer: answers[i] },
          { id: b, clip, repeat: a, answer: repeat[i] },
        ];
      }),
    );
  const low: Answer = ['2', '4', 'no', 'approve']; // misses the bar: a negative verdict
  const near: Answer = ['4', '4', 'no', 'approve'];

  test('a batch with no disagreement gives the approve record of the lower row', () => {
    const batch = parseBatch(file([APPROVE, APPROVE, APPROVE], [APPROVE, near, APPROVE]), group);
    assert.deepEqual(
      batch.records.map((r) => r.id),
      ['A1-001', 'A1-003', 'A1-005'],
    );
  });

  test('two disagreeing pairs of three make the batch noisy: no approve record', () => {
    const batch = parseBatch(file([APPROVE, APPROVE, APPROVE], [low, low, APPROVE]), group);
    // Both low rows stand as reject, so they give their records. No approve row gives one.
    assert.deepEqual(
      batch.records.map((r) => [r.id, r.verdict]),
      [
        ['A1-002', 'reject'],
        ['A1-004', 'reject'],
      ],
    );
  });

  test('one disagreeing pair of three is not noisy', () => {
    const batch = parseBatch(file([APPROVE, APPROVE, APPROVE], [low, APPROVE, APPROVE]), group);
    assert.deepEqual(
      batch.records.map((r) => [r.id, r.verdict]),
      [
        ['A1-002', 'reject'],
        ['A1-003', 'approve'],
        ['A1-005', 'approve'],
      ],
    );
  });

  test('a score that differs by more than 1 point counts toward the noise', () => {
    const high: Answer = ['5', '5', 'no', 'approve'];
    const far: Answer = ['5', '3', 'no', 'approve'];
    const batch = parseBatch(file([high, high, APPROVE], [far, far, APPROVE]), group);
    assert.deepEqual(
      batch.records.map((r) => r.id),
      [],
    );
  });

  test('a skipped row makes its pair disagree, and a skipped pair gives no record', () => {
    const skip: Answer = ['-', '-', '-', '-'];
    const batch = parseBatch(file([APPROVE, skip, skip], [skip, skip, skip]), group);
    assert.deepEqual(batch.records, []);
  });

  test('a withdraw or reject answer always gives its record', () => {
    const batch = parseBatch(
      file([REJECT, REJECT, APPROVE], [['-', '-', '-', 'reject'], REJECT, APPROVE]),
      group,
    );
    assert.deepEqual(
      batch.records.map((r) => r.id),
      ['A1-001', 'A1-003', 'A1-005'],
    );
    assert.equal(batch.records[0]?.correct, 2);
  });

  test('a batch reads its bars from its own header', () => {
    const strict = file([APPROVE, APPROVE, APPROVE], [APPROVE, APPROVE, APPROVE]).replace(
      'correct=4 natural=3',
      'correct=5 natural=5',
    );
    const batch = parseBatch(strict, group);
    // natural 4 misses the bar of 5, so every row stands as reject.
    assert.ok(batch.records.every((r) => r.verdict === 'reject'));
  });

  test('a set with two picks that meet the bars gives no record for them', () => {
    const a = makeClip('ఈ');
    const b = makeClip('ఈ', { seed: 1 });
    const pick: Answer = ['5', '4', 'no', 'pick'];
    const set = [a, b].map((clip, i) => ({
      id: rowId('A1', i + 1),
      clip,
      choices: 'pick / reject',
      answer: pick,
    }));
    const rows = [...set, ...pairRows('A1', clips, [APPROVE, APPROVE, APPROVE], 2)];
    const text = batchFile('A1', rows);
    const grouped = (master: string) =>
      master === masterOf(a) || master === masterOf(b) ? 'same' : master;
    assert.deepEqual(
      parseBatch(text, grouped).records.map((r) => r.id),
      ['A1-003', 'A1-005', 'A1-007'],
    );
    // One pick and one reject in the set: the pick stands.
    rows[1]!.answer = ['2', '4', 'no', 'reject'];
    assert.deepEqual(
      parseBatch(batchFile('A1', rows), grouped).records.map((r) => r.id),
      ['A1-001', 'A1-002', 'A1-003', 'A1-005', 'A1-007'],
    );
  });
});

describe('no audio file outside spikes (rule 4.8.7)', () => {
  const run = (files: string[]) => {
    const repo = tempFolder();
    for (const file of files) {
      mkdirSync(join(repo, file, '..'), { recursive: true });
      writeFileSync(join(repo, file), 'x');
    }
    const root = writeTree(validTree());
    return validateContent({ root, schemaDir, repoDir: repo })
      .errors.map((e) => e.file)
      .sort();
  };

  test('an audio file fails, also with capital letters', () => {
    assert.deepEqual(run(['apps/web/clip.OPUS', 'a/b.webm', 'README.md']), [
      'a/b.webm',
      'apps/web/clip.OPUS',
    ]);
  });

  test('a file under spikes, and a file with another extension, pass', () => {
    assert.deepEqual(run(['spikes/tts/samples/01.opus', 'notes/audio.txt']), []);
  });

  test('with git, it lists tracked files and untracked files that git does not ignore (rule 4.8.7)', () => {
    const repo = tempFolder();
    const git = (...args: string[]) => execFileSync('git', args, { cwd: repo, stdio: 'pipe' });
    git('init', '-q', '--template=');
    for (const file of ['tracked.wav', 'untracked.mp3', 'ignored.opus', '.gitignore'])
      writeFileSync(join(repo, file), file === '.gitignore' ? '*.opus\n' : 'x');
    git('add', 'tracked.wav');
    const root = writeTree(validTree());
    const files = validateContent({ root, schemaDir, repoDir: repo })
      .errors.map((e) => e.file)
      .sort();
    assert.deepEqual(files, ['tracked.wav', 'untracked.mp3']);
  });
});
