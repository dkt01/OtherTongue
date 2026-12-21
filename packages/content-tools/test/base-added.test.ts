/**
 * The rules for added evidence and `reopened` items (ADR-0008 section 10: change rule 6, the
 * evidence target rule and batch file rule 6; section 7: kin rule 7).
 */
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { assertOneError, compare } from './base-helpers.ts';
import { cloneLexeme, FILES, lines, makeKannuVerified, rec } from './helpers.ts';
import type { Json, Tree } from './helpers.ts';

const BATCH = '2026-12-09-batch3';
const BATCH_FILE = `review/${BATCH}.md`;

const verification = (r: Json) => r.verification as { evidence: Json[]; reopened: Json[] };
const kannu = (tree: Tree) => rec(tree, FILES.kannu);
const bava = (tree: Tree) => rec(tree, FILES.bava);
const kin = (tree: Tree) => rec(tree, FILES.kin);

/** A third batch file with one table: each row is a row ID, a question and an answer. */
function batch(tree: Tree, rows: [id: string, question: string, answer?: string][]): void {
  tree.set(
    BATCH_FILE,
    [
      '**Batch:** 3',
      '**Reviewer:** ns-1',
      '',
      '| # | Question | Your answer |',
      '|---|---|---|',
      ...rows.map(([id, question, answer = 'correct']) => `| ${id} | ${question} | ${answer} |`),
      '',
    ].join('\n'),
  );
}

/** One answered row that names కన్ను and బావ. */
const answered = (tree: Tree) => batch(tree, [['B3-01', 'కన్ను and బావ?']]);

const evidence = (extra: Json = {}): Json => ({
  batch: BATCH,
  item: 'B3-01',
  reviewer: 'ns-1',
  covers: ['script'],
  revision: 1,
  ...extra,
});

const cite =
  (file: string, extra: Json = {}) =>
  (tree: Tree) =>
    void verification(rec(tree, file)).evidence.push(evidence(extra));

/** These tests add answered rows in one change. Drop the expected batch file rule 5 error for them. */
const withoutNewAnswer = (list: string[]) => list.filter((l) => !/a new row has an answer/.test(l));
const rowWarnings = (warnings: Parameters<typeof lines>[0]) =>
  lines(warnings).filter((line) => /names no script or kin path/.test(line));

describe('new evidence cites an answered row of the base (change rule 6)', () => {
  test('a row that is answered in the base passes', () => {
    const result = compare(cite(FILES.bava), answered);
    assert.deepEqual(result.errorLines, []);
    assert.deepEqual(rowWarnings(result.warnings), []);
  });

  test('an answer and the evidence that cites it in one change is an error', () => {
    const result = compare(
      (head) => {
        answered(head);
        cite(FILES.bava)(head);
      },
      (base) => batch(base, [['B3-01', 'కన్ను and బావ?', '']]),
    );
    assertOneError(
      result.errorLines,
      /te-bava: verification\.evidence\[0\]\.item: .*row B3-01 .*is not answered in the base/,
    );
  });

  test('a row that is not in the base is an error', () => {
    const result = compare(
      (head) => {
        batch(head, [
          ['B3-01', 'కన్ను and బావ?'],
          ['B3-02', 'బావ?'],
        ]);
        cite(FILES.bava, { item: 'B3-02' })(head);
      },
      (base) => batch(base, [['B3-01', 'కన్ను and బావ?']]),
    );
    assertOneError(
      withoutNewAnswer(result.errorLines),
      /evidence\[0\]\.item: .*has no row B3-02 in the base/,
    );
  });

  test('a batch file that is not in the base is an error', () => {
    const result = compare((head) => {
      answered(head);
      cite(FILES.bava)(head);
    });
    assertOneError(
      withoutNewAnswer(result.errorLines),
      /evidence\[0\]\.batch: .*review\/2026-12-09-batch3\.md is not in the base/,
    );
  });

  test('an item of the base is not checked again', () => {
    // The base row is open, which the rule rejects only for a new item.
    const result = compare(
      (head) => answered(head),
      (base) => {
        batch(base, [['B3-01', 'కన్ను and బావ?', '']]);
        cite(FILES.bava)(base);
      },
    );
    assert.deepEqual(result.errorLines, []);
  });
});

describe('a new item has the revision of the record', () => {
  /** A content change outside all aspects, so that it needs no reopened item. */
  const revise = (head: Tree) => void Object.assign(bava(head), { note: 'x', revision: 2 });

  test('new evidence with an older revision is an error', () => {
    const run = (revision: number) =>
      compare((head) => {
        revise(head);
        cite(FILES.bava, { revision })(head);
      }, answered).errorLines;
    assertOneError(
      run(1),
      /te-bava: verification\.evidence\[0\]\.revision: a new item needs the revision of the record, 2, not 1/,
    );
    assert.deepEqual(run(2), []);
  });

  test('a new reopened item with an older revision is an error', () => {
    const run = (revision: number) =>
      compare((head) => {
        revise(head);
        verification(bava(head)).reopened.push({ aspect: 'meaning', revision });
      }).errorLines;
    assertOneError(
      run(1),
      /te-bava: verification\.reopened\[0\]\.revision: a new item needs the revision of the record, 2, not 1/,
    );
    assert.deepEqual(run(2), []);
  });

  test('items of the base keep their older revision', () => {
    const result = compare(revise, (base) => {
      answered(base);
      cite(FILES.bava)(base);
      verification(bava(base)).reopened.push({ aspect: 'meaning', revision: 1 });
    });
    assert.deepEqual(result.errorLines, []);
  });
});

describe('every item of a new file is new', () => {
  const FILE = 'te/lexemes/te-bava-two.json';
  const add = (extra: Json) => (head: Tree) => {
    cloneLexeme(head, 'te-bava', 'te-bava-two');
    cite(FILE, extra)(head);
  };

  test('an item at the revision of the new file passes', () => {
    assert.deepEqual(compare(add({}), answered).errorLines, []);
  });

  test('a file that comes back with evidence of a later revision is an error', () => {
    // The head check of a revision above the record revision also reports it.
    const errors = compare(add({ revision: 3 }), answered).errorLines;
    assert.ok(
      errors.some((e) => /te-bava-two: .*a new item needs the revision .*, 1, not 3/.test(e)),
      errors.join('\n'),
    );
  });

  test('the cited row and the targets are checked too', () => {
    assertOneError(
      compare(add({}), (base) => batch(base, [])).errorLines.filter((e) => /in the base/.test(e)),
      /te-bava-two: .*has no row B3-01 in the base/,
    );
    assertOneError(
      compare(add({ covers: ['romanization'], targets: ['te-bava'] }), answered).errorLines,
      /te-bava-two: .*"te-bava" is not a target of this record/,
    );
  });
});

describe('the targets of new evidence (section 10)', () => {
  const run = (file: string, covers: string[], targets: string[], setup = answered) =>
    compare(cite(file, { covers, targets }), setup).errorLines;
  const bad = (target: string) =>
    new RegExp(
      `evidence\\[1\\]\\.targets: new evidence: "${target.replace('.', '\\.')}" is not a target`,
    );

  test('romanization takes the lexeme ID or a form ID of the record', () => {
    assert.deepEqual(run(FILES.kannu, ['romanization'], ['te-kannu', 'te-kannu-plural']), []);
    assertOneError(run(FILES.kannu, ['romanization'], ['te-bava']), bad('te-bava'));
    assertOneError(run(FILES.kannu, ['romanization'], ['te-kannu-dative']), bad('te-kannu-dative'));
  });

  test('forms takes a form ID, not the lexeme ID', () => {
    assert.deepEqual(run(FILES.kannu, ['forms'], ['te-kannu-oblique']), []);
    assertOneError(run(FILES.kannu, ['forms'], ['te-kannu']), bad('te-kannu'));
  });

  test('a target is valid if it fits one aspect in covers', () => {
    assert.deepEqual(run(FILES.kannu, ['script', 'forms', 'romanization'], ['te-kannu']), []);
    assertOneError(run(FILES.kannu, ['script'], ['te-kannu']), bad('te-kannu'));
    // An empty covers allows no target. It also gets its own error, because it closes no question.
    const [covers, target, ...rest] = run(FILES.kannu, [], ['te-kannu']);
    assert.deepEqual(rest, []);
    assert.match(covers ?? '', /covers is empty/);
    assert.match(target ?? '', bad('te-kannu'));
  });

  test('a kin aspect takes a path of the rule', () => {
    // Kin rule 9: only a rule with this basis can have evidence that covers kin-path.
    const native = (base: Tree) => {
      answered(base);
      kin(base).basis = 'native-answer';
    };
    for (const aspect of ['kin-term', 'kin-use', 'kin-path']) {
      assert.deepEqual(run(FILES.kin, [aspect], ['W.eB'], native), []);
      assertOneError(run(FILES.kin, [aspect], ['W.yB'], native), bad('W.yB'));
    }
  });

  test('an old item with a target that the record no longer has stays', () => {
    const result = compare(
      (head) => {
        (kannu(head).forms as Json[]).pop();
        kannu(head).revision = 2;
      },
      (base) => {
        answered(base);
        cite(FILES.kannu, { covers: ['forms'], targets: ['te-kannu-oblique'] })(base);
      },
    );
    assert.deepEqual(result.errorLines, []);
  });
});

describe('kin paths in new items (kin rule 7)', () => {
  const reopen = (targets: string[]) => (head: Tree) =>
    void verification(kin(head)).reopened.push({ aspect: 'kin-term', targets, revision: 1 });

  test('a new reopened item takes a path of the rule', () => {
    assert.deepEqual(compare(reopen(['W.eB'])).errorLines, []);
    assertOneError(
      compare(reopen(['W.eB', 'W.yB'])).errorLines,
      /te-kin-bava-w-eb: verification\.reopened\[0\]\.targets: .*"W\.yB" is not one of the paths/,
    );
  });

  /** Rewrite the one path of the rule, as bead i3w.22 can do. The new path is reopened. */
  const rewrite = (head: Tree) => {
    Object.assign(kin(head), { paths: ['W.B'], rel_age_to_speaker: 'older', revision: 2 });
    for (const aspect of ['kin-term', 'kin-use', 'kin-path']) {
      verification(kin(head)).reopened.push({ aspect, targets: ['W.B'], revision: 2 });
    }
  };

  test('base items for a path that the rule no longer has give no error', () => {
    const result = compare(rewrite, (base) => reopen(['W.eB'])(base));
    assert.deepEqual(result.errorLines, []);
  });

  test('they do not count for coverage', () => {
    const result = compare((head) => {
      rewrite(head);
      Object.assign(kin(head), { questions: [] });
      Object.assign(verification(kin(head)), {
        state: 'native-verified',
        reviewer: 'ns-1',
        promoted_by: 'maintainer-1',
      });
    });
    assert.ok(
      result.errorLines.some((e) => /needs coverage of kin-term for W\.B/.test(e)),
      result.errorLines.join('\n'),
    );
  });
});

describe('a row that does not name the record gives a warning (batch file rule 6)', () => {
  /** The warnings when `file` cites a new answered row with this question text. */
  const warnings = (question: string, file: string, setup: (base: Tree) => void = () => {}) => {
    const result = compare(cite(file), (base) => {
      setup(base);
      batch(base, [['B3-01', question]]);
    });
    // A warning does not fail the run.
    assert.deepEqual(result.errorLines, []);
    return rowWarnings(result.warnings);
  };

  test('the warning names the record, the batch and the row', () => {
    const [warning, ...rest] = warnings('Something else?', FILES.kannu);
    assert.deepEqual(rest, []);
    assert.match(
      warning ?? '',
      /te-kannu: verification\.evidence\[1\]: row B3-01 of batch 2026-12-09-batch3 names no script or kin path of te-kannu/,
    );
  });

  test('the script of the record or of a form is enough', () => {
    assert.deepEqual(warnings('Is కన్ను right?', FILES.kannu), []);
    assert.deepEqual(warnings('Is *కళ్ళు* right?', FILES.kannu), []);
  });

  test('the script must match whole aksharas', () => {
    // కంటి is a form. కంటికి holds it as whole aksharas. కంటిం holds its characters, but the
    // last akshara there is టిం, not టి.
    assert.deepEqual(warnings('Is కంటికి right?', FILES.kannu), []);
    assert.equal(warnings('Is కంటిం right?', FILES.kannu).length, 1);
    // బావి holds the characters of the term బావ, and ends in వి.
    assert.equal(warnings('Is it బావి?', FILES.kin).length, 1);
  });

  test('a conjunct is one akshara', () => {
    const conjunct = (base: Tree) =>
      void Object.assign(kannu(base), { script: 'క్ష', romanization_iso15919: 'kṣa' });
    // పక్ష is the aksharas ప and క్ష. So it holds the script క్ష, but not the script ష.
    assert.deepEqual(warnings('Is పక్ష right?', FILES.kannu, conjunct), []);
    const tail = (base: Tree) =>
      void Object.assign(kannu(base), { script: 'ష', romanization_iso15919: 'ṣa' });
    assert.equal(warnings('Is పక్ష right?', FILES.kannu, tail).length, 1);
  });

  test('a kin path of the rule or the script of a term is enough', () => {
    assert.deepEqual(warnings('Who is W.eB?', FILES.kin), []);
    assert.deepEqual(warnings('Is it బావ?', FILES.kin), []);
    assert.equal(warnings('Who is W.yB?', FILES.kin).length, 1);
  });

  test('a path inside a longer path does not count', () => {
    const shortPath = (base: Tree) => void (kin(base).paths = ['B']);
    for (const text of ['Who is W.B?', 'Who is eB?', 'Who is B.W?', 'See B3-02.']) {
      assert.equal(warnings(text, FILES.kin, shortPath).length, 1, text);
    }
    assert.deepEqual(warnings('Who is B?', FILES.kin, shortPath), []);
    assert.deepEqual(warnings('The path is B.', FILES.kin, shortPath), []);
  });

  test('the script of a candidate is enough', () => {
    const open = (base: Tree) =>
      void Object.assign(kin(base), { basis: 'open', terms: [], candidates: ['te-bava'] });
    assert.deepEqual(warnings('Is it బావ?', FILES.kin, open), []);
    assert.equal(warnings('Something else?', FILES.kin, open).length, 1);
  });

  test('an item of the base gives no warning', () => {
    const result = compare(() => {}, makeKannuVerified);
    assert.deepEqual(rowWarnings(result.warnings), []);
  });
});
