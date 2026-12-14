/**
 * The repair of a duplicate and the audio open-row fill against a base (ADR-0008 section 10, batch
 * file rule 5 and change rule 10, bead OtherTongue-i3w.58).
 */
import assert from 'node:assert/strict';
import { cpSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, test } from 'node:test';
import { validateContent } from '../src/validate.ts';
import {
  addClip,
  batchFile,
  FILLERS,
  makeClip,
  NAME,
  pairRows,
  scenario,
} from './audio-helpers.ts';
import type { Answer } from './audio-helpers.ts';
import { compare, repoWith, writeContent } from './base-helpers.ts';
import {
  assertSome,
  FILES,
  lines,
  rec,
  repoRoot,
  schemaDir,
  tempFolder,
  validTree,
} from './helpers.ts';
import type { Json, Tree } from './helpers.ts';

const FIRST = '2026-12-09-batch3';
const SECOND = '2026-12-10-batch3';
const path = (name: string) => `review/${name}.md`;
const text = (tree: Tree, name: string) => tree.get(path(name)) as string;

/** A text batch file: each row is a row ID and an answer. An empty answer is an open row. */
const file = (batch: string, rows: [string, string][]) =>
  [
    `**Batch:** ${batch}`,
    '**Reviewer:** ns-1',
    '**Date:** 2026-12-09',
    '',
    '| # | Question | Your answer |',
    '|---|---|---|',
    ...rows.map(([id, answer]) => `| ${id} | బావ? | ${answer} |`),
    '',
  ].join('\n');

/** Two files with the batch number 3 on the base: the state after two PRs merged together. */
const twoBatches =
  (first: [string, string][] = [['B3-01', '']], second: [string, string][] = [['B3-02', '']]) =>
  (base: Tree): void => {
    base.set(path(FIRST), file('3', first));
    base.set(path(SECOND), file('3', second));
  };

/** Replace `from` with `to` in a file of the head. Each `from` must be in it. */
const swap = (head: Tree, name: string, ...pairs: [string, string][]) => {
  let value = text(head, name);
  for (const [from, to] of pairs) {
    assert.ok(value.includes(from), `the test text "${from}" is not in ${name}`);
    value = value.replaceAll(from, to);
  }
  head.set(path(name), value);
};

const renumber = (name: string, to = '4') => {
  return (head: Tree) => swap(head, name, ['**Batch:** 3', `**Batch:** ${to}`], ['B3-', `B${to}-`]);
};

const bava = (tree: Tree) => rec(tree, FILES.bava);
const evidenceOf = (tree: Tree) => (bava(tree).verification as { evidence: Json[] }).evidence;
const cite = (tree: Tree, batch: string, item: string) =>
  evidenceOf(tree).push({ batch, item, reviewer: 'ns-1', covers: ['script'], revision: 1 });

describe('class 1: one batch number in two files', () => {
  test('the later file takes a new number and new row IDs, and it is reported', () => {
    const result = compare(renumber(SECOND), twoBatches());
    assert.deepEqual(result.errorLines, []);
    assert.deepEqual(result.repairs, {
      lines: [{ file: path(SECOND), from: '3', to: '4' }],
      rows: [{ file: path(SECOND), from: 'B3-02', to: 'B4-02' }],
      questions: [],
      evidence: [],
      skippedAudio: [],
    });
    assert.ok(
      result.warnings.some((w) => /repair of a duplicate: batch 3 is now 4/.test(w.problem)),
    );
    assert.deepEqual(result.verification?.anomalies, [
      [`repair: ${path(SECOND)}: **Batch:** 3 -> 4`],
      [`repair: ${path(SECOND)}: row B3-02 -> B4-02`],
    ]);
  });

  test('a renamed answered row is not an answer that the change fills', () => {
    const setup = twoBatches([['B3-01', '']], [['B3-02', 'yes']]);
    assert.deepEqual(compare(renumber(SECOND), setup).verification?.answers, []);
  });

  test('an answered row of the repaired file keeps its other cells', () => {
    const setup = twoBatches([['B3-01', '']], [['B3-02', 'yes']]);
    assert.deepEqual(compare(renumber(SECOND), setup).errorLines, []);
    const changed = compare((head) => {
      renumber(SECOND)(head);
      swap(head, SECOND, ['| yes |', '| no |']);
    }, setup);
    assertSome(changed.errorLines, /changes no other line or cell/);
  });

  test('the earlier file, or both files, fails', () => {
    assertSome(
      compare(renumber(FIRST), twoBatches()).errorLines,
      /changes the later file, 2026-12-10-batch3/,
    );
    const both = compare((head) => {
      renumber(FIRST, '5')(head);
      renumber(SECOND)(head);
    }, twoBatches());
    assertSome(both.errorLines, /batch3\.md: 2026-12-09-batch3: batch: .*the later file/);
  });

  test('if a record of the base names the later file, the other file is repaired', () => {
    const setup = (base: Tree) => {
      twoBatches([['B3-01', '']], [['B3-02', 'yes']])(base);
      cite(base, SECOND, 'B3-02');
    };
    assert.deepEqual(compare(renumber(FIRST), setup).errorLines, []);
    assertSome(
      compare(renumber(SECOND), setup).errorLines,
      /names this file, so its batch number is frozen/,
    );
  });

  test('if records of the base name both files, no repair is possible', () => {
    const setup = (base: Tree) => {
      twoBatches([['B3-01', 'yes']], [['B3-02', 'yes']])(base);
      cite(base, FIRST, 'B3-01');
      cite(base, SECOND, 'B3-02');
    };
    for (const name of [FIRST, SECOND])
      assertSome(compare(renumber(name), setup).errorLines, /its batch number is frozen/);
  });

  test('a batch number in three files has no repair', () => {
    const result = compare(renumber('2026-12-11-batch3'), (base) => {
      twoBatches()(base);
      base.set(path('2026-12-11-batch3'), file('3', [['B3-03', '']]));
    });
    assertSome(result.errorLines, /batch number 3 is in 3 files, so no repair is possible: ask/);
    assert.equal(result.repairs?.lines.length, 0);
  });

  test('the new number is an unused integer, and it changes each row ID', () => {
    const used = compare(renumber(SECOND, '2'), twoBatches());
    assertSome(used.errorLines, /the new batch number "2" is not an unused integer/);
    const audio = compare(renumber(SECOND, 'A4'), twoBatches());
    assertSome(audio.errorLines, /is not an unused integer/);
    assert.ok(!audio.errorLines.some((l) => l.includes('NaN')), audio.errorLines.join('\n'));
    const kept = compare(
      (head) => swap(head, SECOND, ['**Batch:** 3', '**Batch:** 4']),
      twoBatches(),
    );
    assertSome(kept.errorLines, /with batch 4, row B3-02 becomes B4-02/);
    const other = compare((head) => {
      renumber(SECOND)(head);
      swap(head, SECOND, ['B4-02', 'B4-09']);
    }, twoBatches());
    assertSome(other.errorLines, /with batch 4, row B3-02 becomes B4-02/);
  });

  test('the repair changes no other line', () => {
    for (const [from, to] of [
      ['**Date:** 2026-12-09', '**Date:** 2026-12-11'],
      ['| # | Question |', '| # | Query |'],
      ['| B4-02 | బావ? |  |\n', '| B4-02 | బావ? |  |\n| B4-03 | New | |\n'],
    ] as [string, string][]) {
      const result = compare((head) => {
        renumber(SECOND)(head);
        swap(head, SECOND, [from, to]);
      }, twoBatches());
      assertSome(result.errorLines, /changes no other line or cell/);
    }
  });

  test('an added or removed line is named as such', () => {
    const result = compare((head) => {
      renumber(SECOND)(head);
      swap(head, SECOND, ['**Date:**', 'A note.\n**Date:**']);
    }, twoBatches());
    assertSome(result.errorLines, /a line is added or removed/);
  });

  test('a change of format alone is not another change', () => {
    const result = compare((head) => {
      renumber(SECOND)(head);
      swap(
        head,
        SECOND,
        ['| # | Question |', '|  #  |  Question |'],
        ['|---|---|---|', '| --- | --- | --- |'],
      );
    }, twoBatches());
    assert.deepEqual(result.errorLines, []);
  });
});

describe('the new row ID is unused', () => {
  const asks = (id: string) => (base: Tree) => {
    twoBatches([['B3-01', '']], [['B3-02', '']])(base);
    bava(base).questions = [id];
  };

  test('a questions list of the base uses an ID, with the letter rule', () => {
    for (const id of ['B4-02', 'B4-02a']) {
      // The head keeps the question, so its own head check fails too.
      const { errorLines } = compare(renumber(SECOND), asks(id));
      assertSome(errorLines, /the new row ID B4-02 is used/);
    }
    const bare = compare(renumber(SECOND), (base) => {
      twoBatches([['B3-01', '']], [['B3-02b', '']])(base);
      bava(base).questions = ['B4-02'];
    });
    assertSome(bare.errorLines, /the new row ID B4-02b is used/);
  });

  test('another letter of the same number is not used', () => {
    // B3-01a is used, and B3-01b is still free.
    const result = compare(
      (head) => swap(head, FIRST, ['| B3-01a | బావ? |  |', '| B3-01b | బావ? |  |']),
      (base) =>
        void base.set(
          path(FIRST),
          file('3', [
            ['B3-01a', 'x'],
            ['B3-01a', ''],
          ]),
        ),
    );
    assert.deepEqual(result.errorLines, []);
  });

  test('a planned question ID uses an ID', () => {
    const base = validTree();
    twoBatches()(base);
    const repo = repoWith(base);
    const head = structuredClone(base);
    renumber(SECOND)(head);
    writeContent(repo, head);
    const specsDir = tempFolder();
    cpSync(join(repoRoot, 'docs', 'specs'), specsDir, { recursive: true });
    const spec = join(specsDir, 'kinship.md');
    writeFileSync(spec, readFileSync(spec, 'utf8').replace(/^\| B2-01 /m, '| B4-02 | x |\n$&'));
    const result = validateContent({
      root: join(repo, 'content'),
      gitDir: repo,
      base: 'HEAD',
      schemaDir,
      specsDir,
    });
    assertSome(lines(result.errors), /the new row ID B4-02 is used/);
  });
});

describe('class 1: one row ID in two files', () => {
  const B1 = '2026-12-05-seed-batch';
  const B2 = '2026-12-06-batch2';
  /** The batch 2 file gets the short row ID A1 too, which batch 1 has. */
  const duplicate = (base: Tree) =>
    void base.set(path(B2), `${text(base, B2)}\n| # | Q | Your A |\n|---|---|---|\n| A1 | q | |\n`);
  const rename = (to: string) => (head: Tree) => swap(head, B2, ['| A1 | q |', `| ${to} | q |`]);

  test('the later file changes that ID only', () => {
    const result = compare(rename('B2-90'), duplicate);
    assert.deepEqual(result.errorLines, []);
    assert.deepEqual(result.repairs?.lines, []);
    assert.deepEqual(result.repairs?.rows, [{ file: path(B2), from: 'A1', to: 'B2-90' }]);
  });

  test('the new ID has the B<n>- form of its file', () => {
    for (const id of ['B9-90', 'A99'])
      assertSome(compare(rename(id), duplicate).errorLines, /must have the form B2-/);
  });

  test('a batch number with no duplicate does not change', () => {
    const result = compare(
      (head) => swap(head, B2, ['**Batch:** 2', '**Batch:** 7'], ['| A1 | q |', '| B7-90 | q |']),
      duplicate,
    );
    assertSome(result.errorLines, /batch number 2 has no duplicate to repair/);
  });

  test('a row ID with no duplicate does not change', () => {
    const result = compare((head) => swap(head, B1, ['| A2 |', '| B1-90 |']), duplicate);
    assertSome(result.errorLines, /row A2 of the base is removed.*rule 5/);
  });

  const renameFirst = (head: Tree) => swap(head, B1, ['| A1 |', '| B1-90 |']);

  /** No record cites a batch file. The records of `validTree` cite the earlier file, B1. */
  const uncited = (base: Tree) => {
    for (const value of base.values()) {
      if (typeof value === 'string' || !('verification' in value)) continue;
      value.verification = {
        state: 'draft',
        reviewer: null,
        promoted_by: null,
        evidence: [],
        reopened: [],
      };
    }
    duplicate(base);
  };

  test('a repair in the earlier file fails', () => {
    const result = compare(renameFirst, uncited);
    assertSome(result.errorLines, /changes the later file, 2026-12-06-batch2/);
  });

  test('if a record of the base names the later file, the earlier file is repaired', () => {
    const result = compare(renameFirst, (base) => {
      uncited(base);
      // An evidence item needs an answered row.
      base.set(path(B2), text(base, B2).replace(/^(\| B2-01a \|.*\|) *\|$/m, '$1 yes |'));
      cite(base, B2, 'B2-01a');
    });
    assert.deepEqual(result.errorLines, []);
    assert.deepEqual(result.repairs?.rows, [{ file: path(B1), from: 'A1', to: 'B1-90' }]);
  });

  test('if records of the base name both files, no repair is possible', () => {
    const setup = (base: Tree) => {
      duplicate(base);
      cite(base, B1, 'A1');
      cite(base, B2, 'B2-01a');
    };
    for (const edit of [renameFirst, rename('B2-90')])
      assertSome(compare(edit, setup).errorLines, /names this file, so its row IDs are frozen/);
  });

  test('a row ID in three files has no repair', () => {
    const third = '2026-12-11-batch3';
    const result = compare(
      (head) => swap(head, third, ['| B3-01 |', '| B3-09 |']),
      (base) => {
        twoBatches([['B3-01', '']], [['B3-01', '']])(base);
        base.set(path(third), file('3', [['B3-01', '']]));
      },
    );
    assertSome(result.errorLines, /row ID B3-01 is in 3 files, so no repair is possible: ask/);
  });

  test('a file that a record of the base names keeps its row IDs', () => {
    const result = compare(rename('B2-90'), (base) => {
      duplicate(base);
      cite(base, B2, 'B2-01a');
    });
    assertSome(result.errorLines, /names this file, so its row IDs are frozen/);
  });
});

describe('class 2: one row ID twice in one file', () => {
  const twice =
    (a = '', b = '') =>
    (base: Tree): void =>
      void base.set(
        path(FIRST),
        file('3', [
          ['B3-01', a],
          ['B3-01', b],
        ]),
      );
  /** Rename the row ID of the question row at `index`, counted from 0. */
  const renameRow =
    (index: number, to = 'B3-02') =>
    (head: Tree) => {
      let seen = 0;
      head.set(
        path(FIRST),
        text(head, FIRST).replace(/\| B3-01 \|/g, (m) => (seen++ === index ? `| ${to} |` : m)),
      );
    };

  test('two open rows: the lower one is renamed', () => {
    const lower = compare(renameRow(1), twice());
    assert.deepEqual(lower.errorLines, []);
    assert.deepEqual(lower.repairs?.rows, [{ file: path(FIRST), from: 'B3-01', to: 'B3-02' }]);
    assertSome(compare(renameRow(0), twice()).errorLines, /the lower one if both are open/);
  });

  test('one open row: it is renamed, also if it is the upper one', () => {
    assert.deepEqual(compare(renameRow(0), twice('', 'yes')).errorLines, []);
    assert.deepEqual(compare(renameRow(1), twice('yes', '')).errorLines, []);
    assertSome(compare(renameRow(1), twice('', 'yes')).errorLines, /the repair renames one row/);
  });

  test('no open row: no repair is possible', () => {
    assertSome(compare(renameRow(1), twice('yes', 'no')).errorLines, /no repair is possible/);
  });

  test('a row ID three times in one file has no repair', () => {
    const result = compare(renameRow(2), (base) => {
      const rows: [string, string][] = [
        ['B3-01', ''],
        ['B3-01', ''],
        ['B3-01', ''],
      ];
      base.set(path(FIRST), file('3', rows));
    });
    assertSome(result.errorLines, /row ID B3-01 is 3 times in one file, so no repair is possible/);
  });

  test('only the first cell of that row changes', () => {
    const cell = compare((head) => {
      renameRow(1)(head);
      swap(head, FIRST, ['| B3-02 | బావ? |', '| B3-02 | Other |']);
    }, twice());
    assertSome(cell.errorLines, /changes no other line or cell/);
    const both = compare((head) => swap(head, FIRST, ['| B3-01 |', '| B3-02 |']), twice());
    assertSome(both.errorLines, /the repair renames one row/);
  });

  test('a row of a batch file uses the new ID', () => {
    const rows: [string, string][] = [
      ['B3-01', ''],
      ['B3-01', ''],
      ['B3-07', ''],
    ];
    const result = compare(
      renameRow(1, 'B3-07'),
      (base) => void base.set(path(FIRST), file('3', rows)),
    );
    assertSome(result.errorLines, /the new row ID B3-07 is used/);
  });

  test('the new ID is unused', () => {
    const result = compare(renameRow(1, 'B3-07'), (base) => {
      twice()(base);
      bava(base).questions = ['B3-01', 'B3-07'];
    });
    assertSome(result.errorLines, /the new row ID B3-07 is used/);
  });
});

describe('a repair and the questions of a record (change rule 10)', () => {
  const setup =
    (question: string, id: string) =>
    (base: Tree): void => {
      twoBatches([[id, 'yes']], [[id, '']])(base);
      bava(base).questions = [question];
      cite(base, FIRST, id);
    };
  const ask =
    (...questions: string[]) =>
    (head: Tree) => {
      renumber(SECOND)(head);
      Object.assign(bava(head), { questions, revision: 2 });
    };

  test('the old ID can become the new ID, also if the other file has the row answered', () => {
    const result = compare(ask('B4-01'), setup('B3-01', 'B3-01'));
    assert.deepEqual(result.errorLines, []);
    assert.deepEqual(result.repairs?.questions, [
      { file: FILES.bava, id: 'te-bava', question: 'B4-01' },
    ]);
    assert.deepEqual(result.repairs?.evidence, [
      { file: FILES.bava, id: 'te-bava', batch: FIRST, item: 'B3-01' },
    ]);
    const report = (result.verification?.anomalies ?? []).map((entry) => entry.join('\n'));
    for (const line of [
      `repair: te-bava (${FILES.bava}) has "B4-01" in questions; check the row`,
      `repair: te-bava (${FILES.bava}) cites the old ID B3-01 of batch ${FIRST}; check the file`,
    ]) {
      assert.ok(report.includes(line), report.join('\n'));
    }
  });

  test('a group ID follows its renumbered rows', () => {
    const result = compare(ask('B4-01'), setup('B3-01', 'B3-01a'));
    assert.deepEqual(result.errorLines, []);
    assert.deepEqual(
      result.repairs?.questions.map((q) => q.question),
      ['B4-01'],
    );
  });

  test('a record that keeps the old ID is reported', () => {
    const result = compare(renumber(SECOND), setup('B3-01', 'B3-01'));
    assert.deepEqual(result.errorLines, []);
    assert.deepEqual(
      result.repairs?.questions.map((q) => q.question),
      ['B3-01'],
    );
  });

  test('an ID that is not the new ID of the row does not replace an answered question', () => {
    const result = compare(ask('pending-bava'), (base) => {
      twoBatches([['B3-01', 'yes']], [['B3-01', '']])(base);
      bava(base).questions = ['B3-01'];
    });
    assertSome(result.errorLines, /"B3-01" cannot close: add an evidence item/);
  });
});

describe('the open-row conflict of audio rows', () => {
  const skip: Answer = ['-', '-', '-', '-'];
  const OTHER = '2026-12-28-audio-batch-2';
  /** Two files with an open row for each master on the base. */
  const conflict = (base: Tree) => {
    const { clips } = scenario(base);
    base.set(path(OTHER), batchFile('A2', pairRows('A2', clips)));
  };
  const fill = (tree: Tree, answer: Answer) => {
    const clips = [
      makeClip(String(rec(tree, FILES.kannu).script)),
      ...FILLERS.slice(0, 2).map((t) => addClip(tree, makeClip(t))),
    ];
    tree.set(
      path(OTHER),
      batchFile(
        'A2',
        pairRows(
          'A2',
          clips,
          clips.map(() => answer),
        ),
      ),
    );
  };

  test('a "-" in each answer cell of every open row of one file is accepted and returned', () => {
    const result = compare((head) => fill(head, skip), conflict);
    assert.deepEqual(result.errorLines, []);
    const rows = [1, 2, 3, 4, 5, 6].map((n) => `A2-00${n}`);
    assert.deepEqual(result.repairs?.skippedAudio, [{ file: path(OTHER), rows }]);
    assert.deepEqual(result.verification?.anomalies, [
      [`open audio rows filled with "-": ${path(OTHER)}: rows ${rows.join(', ')}`],
    ]);
    assert.equal(result.verification?.answers.length, 6);
  });

  test('the conflict stays an error without the fill, and a partial fill fails', () => {
    assertSome(compare(() => {}, conflict).errorLines, /ask in one batch/);
    const partial = compare((head) => {
      head.set(path(OTHER), text(head, OTHER).replace('|  |  |  |  |', '| - | - | - | - |'));
    }, conflict);
    assertSome(partial.errorLines, /cannot mix open and answered rows/);
  });
});

describe('the repair of an audio file (batch file rule 7)', () => {
  const duplicate = (base: Tree) => {
    const clips = FILLERS.map((t) => addClip(base, makeClip(t)));
    base.set(path(NAME), batchFile('A1', pairRows('A1', clips.slice(0, 3))));
    base.set(path('2026-12-28-audio-batch-1'), batchFile('A1', pairRows('A1', clips.slice(3))));
  };
  const second = '2026-12-28-audio-batch-1';
  const repair = (head: Tree) =>
    swap(head, second, ['**Batch:** A1', '**Batch:** A2'], ['A1-', 'A2-']);

  test('each changed line and row ID is returned', () => {
    const result = compare(repair, duplicate);
    assert.deepEqual(result.errorLines, []);
    assert.deepEqual(result.repairs?.lines, [{ file: path(second), from: 'A1', to: 'A2' }]);
    assert.equal(result.repairs?.rows.length, 6);
    assert.deepEqual(result.repairs?.rows[0], { file: path(second), from: 'A1-001', to: 'A2-001' });
  });

  test('a batch number in three files has no repair', () => {
    const result = compare(repair, (base) => {
      duplicate(base);
      base.set(path('2026-12-29-audio-batch-1'), text(base, second));
    });
    assertSome(result.errorLines, /batch number A1 is in 3 files, so no repair is possible: ask/);
  });

  test('a changed line outside the table, or a new row number, fails', () => {
    const line = compare((head) => {
      repair(head);
      head.set(path(second), `${text(head, second)}\nA new note.\n`);
    }, duplicate);
    assertSome(line.errorLines, /changes no other line/);
    assert.deepEqual(line.repairs?.rows, []);
    assert.ok(!line.warnings.some((w) => /repair of a duplicate/.test(w.problem)));
    const number = compare((head) => {
      repair(head);
      swap(head, second, ['A2-001', 'A2-101']);
    }, duplicate);
    assertSome(number.errorLines, /the new row ID A2-101 must be A2-001/);
  });
});
