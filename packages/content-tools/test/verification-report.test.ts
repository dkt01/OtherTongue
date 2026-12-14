/** The verification report of ADR-0008 section 10. */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { describe, test } from 'node:test';
import { aspectDiff } from '../src/aspects.ts';
import { coveringEvidence } from '../src/check-verification.ts';
import type { Verified } from '../src/check-verification.ts';
import { formatReport } from '../src/verification-report.ts';
import { compare, repoWith } from './base-helpers.ts';
import { FILES, makeKannuVerified, rec, repoRoot, validTree } from './helpers.ts';
import type { Json, Tree } from './helpers.ts';

const BATCH = 'review/2026-12-09-batch3.md';

const batch = (tree: Tree, rows: [id: string, question: string, answer: string][]) =>
  void tree.set(
    BATCH,
    [
      '**Batch:** 3',
      '**Reviewer:** ns-1',
      '',
      '| # | Question | Your answer |',
      '|---|---|---|',
      ...rows.map((row) => `| ${row.join(' | ')} |`),
      '',
    ].join('\n'),
  );

const verification = (record: Json) =>
  record.verification as { evidence: Json[]; reopened: Json[] } & Json;

const evidence = (item: string, covers: string[], revision: number, extra: Json = {}): Json => ({
  batch: '2026-12-09-batch3',
  item,
  reviewer: 'ns-1',
  covers,
  revision,
  ...extra,
});

/** One change that has one item of each list. */
const before = (base: Tree) => {
  batch(base, [
    ['B3-01', 'What is this word?', 'a brother-in-law'],
    ['B3-02', 'Is it right?', ''],
  ]);
  Object.assign(rec(base, FILES.bava), { questions: ['B3-01'] });
  Object.assign(verification(makeKannuVerified(base)), {
    state: 'agent-checked',
    reviewer: 'linguist',
    promoted_by: null,
  });
};

const after = (head: Tree) => {
  batch(head, [
    ['B3-01', 'What is this word?', 'a brother-in-law'],
    ['B3-02', 'Is it right?', 'yes'],
  ]);
  const bava = rec(head, FILES.bava);
  Object.assign(bava, { questions: [], gloss_en: ['cousin'], revision: 2 });
  verification(bava).evidence.push(evidence('B3-01', ['meaning'], 2));
  verification(bava).reopened.push({ aspect: 'meaning', revision: 2 });
  makeKannuVerified(head);
};

const EXPECTED = `Verification report
1. Anomalies (check these first)
  - warning: te/lexemes/te-bava.json: te-bava: verification.evidence[0]: row B3-01 of batch 2026-12-09-batch3 names no script or kin path of te-bava; check that the row is about this record
  - answer applied as a correction: te-bava: meaning (batch 2026-12-09-batch3 row B3-01)
      gloss_en: ["brother-in-law"] -> ["cousin"]
2. Answer cells filled
  - ${BATCH} row B3-02
      question: Is it right?
      answer (Your answer): yes
3. Evidence added
  - batch 2026-12-09-batch3 row B3-01
      question: What is this word?
      answer (Your answer): a brother-in-law
      te-bava: covers meaning; targets (none)
4. Reopened items added
  - te-bava: meaning, revision 2
5. Promotions to native-verified
  - te-kannu (${FILES.kannu}): reviewer ns-1, promoted_by maintainer-1
      forms for te-kannu-oblique: batch 2026-12-05-seed-batch row B1 (ns-1, revision 1)
      forms for te-kannu-plural: batch 2026-12-05-seed-batch row B1 (ns-1, revision 1)
      meaning: batch 2026-12-05-seed-batch row A1 (ns-1, revision 1)
      register: batch 2026-12-05-seed-batch row A1 (ns-1, revision 1)
      romanization for te-kannu: batch 2026-12-05-seed-batch row B1 (ns-1, revision 1)
      romanization for te-kannu-oblique: batch 2026-12-05-seed-batch row B1 (ns-1, revision 1)
      romanization for te-kannu-plural: batch 2026-12-05-seed-batch row B1 (ns-1, revision 1)
      script: batch 2026-12-05-seed-batch row A1 (ns-1, revision 1)
6. Question IDs removed
  - te-bava: B3-01`;

const anomalies = (result: ReturnType<typeof compare>) =>
  (result.verification?.anomalies ?? []).map((entry) => entry.join('\n'));

describe('the covering evidence item', () => {
  const covering = (...items: [item: string, revision: number][]) =>
    coveringEvidence(
      {
        verification: {
          evidence: items.map(([item, revision]) => evidence(item, ['meaning'], revision)),
          reopened: [],
        },
      } as unknown as Verified,
      'meaning',
      null,
    )?.item;

  test('it has the highest revision, and it is the last one of a tie', () => {
    assert.equal(covering(['A1', 2], ['A2', 1]), 'A1');
    assert.equal(covering(['A1', 1], ['A2', 2]), 'A2');
    assert.equal(covering(['A1', 2], ['A2', 2], ['A3', 1]), 'A2');
  });
});

describe('the field diff of an aspect', () => {
  const form = (id: string, extra: Json = {}): Json => ({ id, ...extra });
  const lexeme = {
    register: 'neutral',
    romanization_casual: ['a'],
    forms: [form('f1', { register: 'neutral', romanization_casual: ['b'] })],
  };
  const edited = {
    register: 'formal',
    romanization_casual: ['c'],
    forms: [
      form('f1', { register: 'informal', romanization_casual: ['d'] }),
      form('f2', { kind: 'plural' }),
    ],
  };
  const diff = (aspect: string, target: string | null) =>
    aspectDiff(lexeme, edited, aspect, target);

  test('register: of the record and of each form', () => {
    assert.deepEqual(diff('register', null), [
      { field: 'register', from: 'neutral', to: 'formal' },
      { field: 'forms[f1].register', from: 'neutral', to: 'informal' },
    ]);
  });

  test('romanization: of a form target and of the lexeme ID', () => {
    assert.deepEqual(diff('romanization', 'f1'), [
      { field: 'forms[f1].romanization_casual', from: ['b'], to: ['d'] },
    ]);
    assert.deepEqual(diff('romanization', 'te-x'), [
      { field: 'romanization_casual', from: ['a'], to: ['c'] },
    ]);
  });

  test('forms: an added form', () => {
    assert.deepEqual(diff('forms', 'f2'), [
      { field: 'forms[f2].kind', from: undefined, to: 'plural' },
    ]);
  });

  test('kin-path: the condition and the paths', () => {
    assert.deepEqual(
      aspectDiff(
        { speaker: 'male', paths: ['B'], terms: [] },
        { speaker: 'any', paths: ['B', 'Z'], terms: [{ id: 'x' }] },
        'kin-path',
        'Z',
      ),
      [
        { field: 'speaker', from: 'male', to: 'any' },
        { field: 'paths', from: ['B'], to: ['B', 'Z'] },
      ],
    );
  });
});

describe('the verification report', () => {
  test('the full text of a change with one item of each list', () => {
    const result = compare(after, before);
    assert.deepEqual(result.errorLines, []);
    assert.equal(formatReport(result.verification!), EXPECTED);
  });

  test('a change with nothing to report prints (none) in every list', () => {
    const result = compare(() => {});
    const lines = formatReport(result.verification!).split('\n');
    assert.equal(lines.filter((line) => line === '  (none)').length, 6);
    assert.equal(lines.length, 13);
  });

  test('a demotion, a removed target and a replaced question are anomalies', () => {
    const result = compare(
      (head) => {
        const kannu = rec(head, FILES.kannu);
        kannu.forms = (kannu.forms as Json[]).filter((form) => form.id !== 'te-kannu-oblique');
        Object.assign(kannu, { revision: 2 });
        Object.assign(verification(kannu), {
          state: 'agent-checked',
          reviewer: 'linguist',
          promoted_by: null,
        });
        Object.assign(rec(head, FILES.bava), { questions: ['pending-bava'], revision: 2 });
      },
      (base) => {
        makeKannuVerified(base);
        batch(base, [['B3-01', 'What is this word?', '']]);
        Object.assign(rec(base, FILES.bava), { questions: ['B3-01'] });
      },
    );
    assert.deepEqual(result.errorLines, []);
    assert.deepEqual(anomalies(result), [
      'demoted from native-verified: te-kannu: now agent-checked',
      'targets removed from a native-verified record: te-kannu: te-kannu-oblique',
      'question replaced: te-bava: B3-01 -> pending-bava',
    ]);
    assert.deepEqual(result.verification?.removedQuestions, [['te-bava: B3-01']]);
  });

  test('a deleted native-verified record is an anomaly', () => {
    const result = compare(
      (head) => void head.delete(FILES.kannu),
      (base) => void makeKannuVerified(base),
    );
    assert.deepEqual(anomalies(result), [
      `native-verified record removed: te-kannu (${FILES.kannu})`,
    ]);
  });

  test('the question IDs of a deleted record are removed', () => {
    const result = compare(
      (head) => void head.delete(FILES.bava),
      (base) => void Object.assign(rec(base, FILES.bava), { questions: ['pending-bava'] }),
    );
    assert.deepEqual(result.verification?.removedQuestions, [['te-bava: pending-bava']]);
  });

  test('a covers aspect outside the row category is an anomaly (rule P2)', () => {
    const result = compare(
      (head) =>
        void verification(rec(head, FILES.bava)).evidence.push(evidence('B3-01', ['script'], 1)),
      (base) =>
        void base.set(
          BATCH,
          [
            '**Batch:** 3',
            '**Reviewer:** ns-1',
            '',
            '| # | Question | Category | Choices | Your answer |',
            '|---|---|---|---|---|',
            '| B3-01 | Is బావ a brother-in-law? | meaning | yes; no | yes |',
            '',
          ].join('\n'),
        ),
    );
    assert.equal(anomalies(result).length, 1, anomalies(result).join('\n'));
    assert.match(anomalies(result)[0]!, /^warning: .*te-bava: .*\(rule P2\)$/);
  });

  test('a cell cannot hide text or add a line', () => {
    const result = compare(
      (head) => batch(head, [['B3-01', 'Right?', 'yes\u202eon']]),
      (base) => batch(base, [['B3-01', 'Right?', '']]),
    );
    assert.match(formatReport(result.verification!), /answer \(Your answer\): yes\\u\{202e\}on/);
  });

  test('the command prints the report only with a base, and the ready list every time', () => {
    const tree = validTree();
    before(tree);
    const repo = repoWith(tree);
    const cli = join(repoRoot, 'packages/content-tools/src/cli.ts');
    const run = (...args: string[]) =>
      execFileSync(process.execPath, [cli, '--root', join(repo, 'content'), ...args], {
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'pipe'],
      });
    const without = run();
    assert.doesNotMatch(without, /^Verification report$/m);
    assert.match(
      without,
      /^Ready for native-verified: 1\n {2}te-kannu \(lexeme, agent-checked\)$/m,
    );
    assert.match(without, /the verification report is not printed/);

    const withBase = run('--base', 'HEAD');
    assert.match(withBase, /^Verification report$/m);
    assert.match(
      withBase,
      /^Ready for native-verified: 1\n {2}te-kannu \(lexeme, agent-checked\)$/m,
    );
  });
});
