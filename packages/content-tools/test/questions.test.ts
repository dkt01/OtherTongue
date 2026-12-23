/** Question ID kinds (ADR-0008 section 3) and change rules 9 and 10 of section 10. */
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, test } from 'node:test';
import { plannedIds } from '../src/check-questions.ts';
import { validateContent } from '../src/validate.ts';
import { assertOneError, compare } from './base-helpers.ts';
import {
  cloneLexeme,
  FILES,
  lines,
  rec,
  repoRoot,
  reusedTree,
  runWith,
  schemaDir,
  tempFolder,
  validTree,
} from './helpers.ts';
import type { Json, Tree } from './helpers.ts';

const BATCH = '2026-12-09-batch3';
const BATCH_FILE = `review/${BATCH}.md`;

/** A third batch file: each row is a row ID and an answer. An empty answer is an open row. */
function batch(tree: Tree, rows: Record<string, string>): void {
  tree.set(
    BATCH_FILE,
    [
      '**Batch:** 3',
      '**Reviewer:** ns-1',
      '',
      '| # | Question | Your answer |',
      '|---|---|---|',
      ...Object.entries(rows).map(([id, answer]) => `| ${id} | బావ? | ${answer} |`),
      '',
    ].join('\n'),
  );
}

const bava = (tree: Tree) => rec(tree, FILES.bava);
const ask = (tree: Tree, ...questions: string[]) => void Object.assign(bava(tree), { questions });
const evidenceOf = (r: Json) => (r.verification as { evidence: Json[] }).evidence;
const item = (row: string, extra: Json = {}): Json => ({
  batch: BATCH,
  item: row,
  reviewer: 'ns-1',
  covers: ['script'],
  revision: 2,
  ...extra,
});

/** A change of `questions` is a content change, so it takes the next revision. */
function change(tree: Tree, questions: string[], evidence: Json[] = []): void {
  ask(tree, ...questions);
  bava(tree).revision = 2;
  evidenceOf(bava(tree)).push(...evidence);
}

/** A base where te-bava asks `questions` and batch 3 has `rows`. */
const before =
  (questions: string[], rows: Record<string, string>) =>
  (base: Tree): void => {
    batch(base, rows);
    ask(base, ...questions);
  };

/** Errors of the question fields of te-bava, on the head checks only. */
const headErrors = (id: string, rows?: Record<string, string>) =>
  lines(
    runWith((tree) => {
      if (rows) batch(tree, rows);
      ask(tree, id);
    }).errors,
  );

describe('batch question ID (head check)', () => {
  const rows = { 'B3-01a': '', 'B3-01b': '', 'B3-02': '', 'B3-100': '' };

  test('an ID with no letter names a group, and an ID with a letter one row', () => {
    for (const id of ['B3-01', 'B3-01a', 'B3-02', 'B3-100']) {
      assert.deepEqual(headErrors(id, rows), [], id);
    }
  });

  test('an ID that names no row of an existing batch is an error', () => {
    // B3-10 is not a group of B3-100: a group takes the ID and one letter only.
    for (const id of ['B3-03', 'B3-01c', 'B3-02a', 'B3-10', 'B03-02']) {
      assertOneError(headErrors(id, rows), /te-bava: questions\[0\]: batch 3 has no question row/);
    }
  });

  test('a planned ID with no batch file gives a warning', () => {
    const result = runWith((tree) => tree.delete('review/2026-12-06-batch2.md'));
    assert.deepEqual(
      lines(result.errors).filter((l) => /questions/.test(l)),
      [],
    );
    assert.ok(
      lines(result.warnings).some((l) => /questions\[0\]: "B2-01" is a planned question/.test(l)),
      lines(result.warnings).join('\n'),
    );
  });

  test('an ID with no batch file that is not planned is an error', () => {
    assertOneError(headErrors('B9-01'), /no batch file has batch number 9.*not in the planned/);
  });

  test('the planned questions are the table of kinship spec section 9', () => {
    const ids = plannedIds(readFileSync(join(repoRoot, 'docs/specs/kinship.md'), 'utf8'));
    assert.deepEqual(
      [...ids],
      Array.from({ length: 19 }, (_, i) => `B2-${String(i + 1).padStart(2, '0')}`),
    );
    assert.deepEqual(
      [...plannedIds('| B4-01 |\n## 9. Open\n| B4-02 |\n## 10.\n| B4-03 |')],
      ['B4-02'],
    );
  });
});

describe('spec and pending question IDs (head check)', () => {
  /** Validate the valid tree with `id` as the question of te-bava, against small spec files. */
  function withSpecs(id: string): string[] {
    const specsDir = tempFolder();
    writeFileSync(join(specsDir, 'romanization.md'), 'See R13. Also B2-01.\n');
    writeFileSync(join(specsDir, 'kinship.md'), 'Rule K-2.\n## 9. Open\n| B2-01 |\n');
    writeFileSync(join(specsDir, 'keyboard.md'), '(Q4)\n');
    const tree = validTree();
    ask(tree, id);
    return lines(validateContent({ root: reusedTree(tree), schemaDir, specsDir }).errors).filter(
      (l) => l.includes('te-bava: questions'),
    );
  }

  test('the part after the prefix appears in its document', () => {
    for (const id of ['spec-rom-R13', 'spec-kin-K-2', 'spec-kbd-Q4']) {
      assert.deepEqual(withSpecs(id), [], id);
    }
  });

  test('a part that is not in its document is an error', () => {
    // R1 is only a piece of R13, and Q4 is in another document.
    assertOneError(
      withSpecs('spec-rom-R1'),
      /"R1" does not appear in docs\/specs\/romanization\.md/,
    );
    assertOneError(withSpecs('spec-kin-Q4'), /does not appear in docs\/specs\/kinship\.md/);
    assertOneError(withSpecs('spec-kbd-R13'), /does not appear in docs\/specs\/keyboard\.md/);
  });

  test('a batch question ID cannot hide behind a spec prefix', () => {
    assertOneError(withSpecs('spec-rom-B2-01'), /"B2-01" is a batch question ID/);
  });

  test('the default documents are those of the repository', () => {
    assert.deepEqual(headErrors('spec-rom-R13'), []);
    assertOneError(headErrors('spec-rom-R999'), /does not appear/);
  });

  test('a part before a hyphen is not a whole word', () => {
    // The spec has K-2 and no K.
    assertOneError(withSpecs('spec-kin-K'), /"K" does not appear in docs\/specs\/kinship\.md/);
  });

  test('a spec document that cannot be read stops the run and names the file', () => {
    const tree = validTree();
    ask(tree, 'spec-rom-R13');
    assert.throws(
      () => validateContent({ root: reusedTree(tree), schemaDir, specsDir: tempFolder() }),
      /cannot read the spec document .*romanization\.md/,
    );
  });

  test('a pending ID needs only its schema pattern', () => {
    assert.deepEqual(headErrors('pending-anything'), []);
  });
});

describe('closing a question (change rule 9)', () => {
  const answered = { 'B3-01a': 'yes', 'B3-01b': 'no', 'B3-02': 'yes' };
  const half = { 'B3-01a': 'yes', 'B3-01b': '', 'B3-02': 'yes' };
  const run = (
    questions: string[],
    rows: Record<string, string>,
    edit: (head: Tree) => void,
    setup: (base: Tree) => void = () => {},
  ) =>
    compare(edit, (base) => {
      before(questions, rows)(base);
      setup(base);
    }).errorLines;

  test('a group with every row answered closes with evidence for one of its rows', () => {
    assert.deepEqual(
      run(['B3-01'], answered, (head) => change(head, [], [item('B3-01b')])),
      [],
    );
  });

  test('an ID with a letter closes with evidence for that row', () => {
    assert.deepEqual(
      run(['B3-01a'], half, (head) => change(head, [], [item('B3-01a')])),
      [],
    );
    assertOneError(
      run(['B3-01a'], answered, (head) => change(head, [], [item('B3-01b')])),
      /questions: "B3-01a" cannot close: add an evidence item for one of its rows \(B3-01a\)/,
    );
  });

  test('evidence that the base already has counts', () => {
    assert.deepEqual(
      run(
        ['B3-02'],
        answered,
        (head) => change(head, []),
        (base) => void evidenceOf(bava(base)).push(item('B3-02', { revision: 1 })),
      ),
      [],
    );
  });

  test('a group with one unanswered case cannot close', () => {
    assertOneError(
      run(['B3-01'], half, (head) => change(head, [], [item('B3-01a')])),
      /"B3-01" cannot close: not answered at the base: B3-01b;/,
    );
  });

  test('a question with no evidence for its rows cannot close', () => {
    for (const evidence of [[], [item('B3-02')]]) {
      assertOneError(
        run(['B3-01'], answered, (head) => change(head, [], evidence)),
        /"B3-01" cannot close: add an evidence item/,
      );
    }
  });

  test('the last answer and the close of its question are not in one change', () => {
    const lines = run(['B3-01'], half, (head) => {
      batch(head, answered);
      change(head, [], [item('B3-01a')]);
    });
    assertOneError(
      lines,
      /"B3-01" cannot close: not answered at the base: B3-01b; merge the answer/,
    );
  });

  test('a new open row in the same change keeps the group open', () => {
    const lines = run(['B3-01'], answered, (head) => {
      batch(head, { ...answered, 'B3-01c': '' });
      change(head, [], [item('B3-01a')]);
    });
    assertOneError(lines, /"B3-01" cannot close: not answered at the base: B3-01c/);
  });

  test('evidence cites a row by its batch file and row ID', () => {
    const lines = run(['B3-01'], answered, (head) =>
      change(head, [], [item('B3-01a', { batch: '2026-12-06-batch2' })]),
    );
    assert.ok(
      lines.some((l) => /"B3-01" cannot close: add an evidence item/.test(l)),
      lines.join('\n'),
    );
  });

  test('the removal of a spec ID or a pending ID is always allowed', () => {
    assert.deepEqual(
      run(['spec-rom-R13', 'pending-kandlu'], answered, (head) => change(head, [])),
      [],
    );
  });
});

describe('replacing a question (change rule 10)', () => {
  const rows = { 'B3-01a': 'yes', 'B3-01b': '', 'B3-02': '', 'B3-03': 'yes' };
  const replace = (from: string[], to: string[]) =>
    compare((head) => change(head, to), before(from, rows)).errorLines;

  test('an ID with an unanswered row can become a batch ID or a pending ID', () => {
    assert.deepEqual(replace(['B3-01'], ['pending-bava']), []);
    assert.deepEqual(replace(['B3-02'], ['B3-01b']), []);
  });

  test('an ID that names no row can be replaced', () => {
    assert.deepEqual(replace(['B9-01'], ['pending-bava']), []);
  });

  test('one new ID can replace more than one unanswered ID', () => {
    assert.deepEqual(replace(['B3-01', 'B3-02'], ['pending-bava']), []);
  });

  test('a removal with no replacement is an error', () => {
    assertOneError(
      replace(['B3-02'], []),
      /"B3-02" cannot close: not answered at the base: B3-02;/,
    );
    assertOneError(replace(['B9-01'], []), /"B9-01" names no batch row/);
  });

  test('a spec ID, or a question that the base already has, is not a replacement', () => {
    assertOneError(replace(['B3-02'], ['spec-rom-R13']), /"B3-02" cannot close/);
    assertOneError(replace(['B3-02', 'pending-bava'], ['pending-bava']), /"B3-02" cannot close/);
  });

  test('an answered question cannot be replaced', () => {
    assertOneError(
      replace(['B3-03'], ['pending-bava']),
      /"B3-03" cannot close: add an evidence item.*cannot be replaced/,
    );
  });
});

describe('an evidence item with an empty covers', () => {
  const rows = { 'B3-01': 'yes', 'B3-02': 'yes' };
  const empty = (row: string, extra: Json = {}) => item(row, { covers: [], ...extra });

  test('it is allowed when it closes a question of the record', () => {
    const result = compare((head) => change(head, [], [empty('B3-01')]), before(['B3-01'], rows));
    assert.deepEqual(result.errorLines, []);
  });

  test('it is an error when it closes no question', () => {
    const result = compare(
      (head) => change(head, [], [item('B3-01'), empty('B3-02')]),
      before(['B3-01'], rows),
    );
    assertOneError(
      result.errorLines,
      /evidence\[1\]\.covers: .*no question with row B3-02 closes here/,
    );
  });

  test('it is an error in a new record', () => {
    const result = compare(
      (head) => {
        const file = cloneLexeme(head, 'te-bava', 'te-bava-two');
        Object.assign(rec(head, file), { script: 'బావగారు', romanization_iso15919: 'bāvagāru' });
        evidenceOf(rec(head, file)).push(empty('B3-01', { revision: 1 }));
      },
      (base) => batch(base, rows),
    );
    assertOneError(result.errorLines, /te-bava-two: verification\.evidence\[0\]\.covers/);
  });

  test('an item of the base stays valid', () => {
    const result = compare(
      () => {},
      (base) => {
        batch(base, rows);
        evidenceOf(bava(base)).push(empty('B3-01', { revision: 1 }));
      },
    );
    assert.deepEqual(result.errorLines, []);
  });
});
