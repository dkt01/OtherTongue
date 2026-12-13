/** Portal tables of text batch files (ADR-0008 section 13, Amendment 2, rules P1 to P6). */
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, test } from 'node:test';
import { parseBatch } from '../src/batches.ts';
import { isCanonicalCell, splitChoices } from '../src/portal-tables.ts';
import { fillAnswers, parseBatch as parseReviewBatch } from '../src/review/batch.ts';
import { makeMap } from '../src/review/map.ts';
import { renderEmails } from '../src/review/render.ts';
import { parseReply } from '../src/review/reply.ts';
import { compare } from './base-helpers.ts';
import { FILES, lines, rec, runWith } from './helpers.ts';
import type { Json, Tree } from './helpers.ts';

const BATCH = '2026-12-12-portal-batch';
const BATCH_FILE = `review/${BATCH}.md`;
const HEAD = ['#', 'Question', 'Category', 'Choices', 'Your answer'];

const table = (header: string[], ...rows: string[][]) =>
  [header, header.map(() => '---'), ...rows].map((cells) => `| ${cells.join(' | ')} |`).join('\n');
const text = (body: string, batch = '3') => `**Batch:** ${batch}\n**Reviewer:** ns-1\n\n${body}\n`;
const row = (id: string, category: string, choices: string, answer = '') => [
  id,
  'కన్ను and బావ?',
  category,
  choices,
  answer,
];

const problems = (body: string, batch?: string) =>
  parseBatch(BATCH, BATCH_FILE, text(body, batch)).problems.map((p) => `${p.field}: ${p.problem}`);

const passes = (body: string, batch?: string) => assert.deepEqual(problems(body, batch), []);
const fails = (body: string, pattern: RegExp) => {
  const found = problems(body);
  assert.ok(
    found.some((p) => pattern.test(p)),
    `no problem matches ${pattern}:\n${found.join('\n')}`,
  );
};
const one = (category: string, choices: string) => table(HEAD, row('B3-01', category, choices));

describe('rule P1: the two columns', () => {
  test('a portal table and an old-style table pass', () => {
    passes(one('meaning', 'yes; no'));
    passes(table(['#', 'Question', 'Your answer'], ['B3-02', 'q', '']));
  });

  test('a table has both columns or neither', () => {
    for (const name of ['Category', 'Choices']) {
      fails(
        table(['#', name, 'Your answer'], ['B3-01', 'meaning', '']),
        /both the "Category" and the "Choices" columns, or neither.*rule P1/,
      );
    }
  });

  test('the header text is exact, and a column appears once', () => {
    fails(
      table(['#', 'category', 'choices', 'Your answer'], ['B3-01', 'meaning', 'yes; no', '']),
      /header "category" must be exactly "Category"/,
    );
    fails(
      table(['#', 'Category', 'Choices', 'Choices', 'Your answer'], ['B3-01', 'a', 'b', 'c', '']),
      /"Choices" appears 2 times/,
    );
  });

  test('a header that is near to one of the two is an error', () => {
    const near = ['Choice', 'choice', 'Categories', '**Category**'];
    for (const header of near) {
      const name = /hoice/.test(header) ? 'Choices' : 'Category';
      fails(
        table(['#', header, 'Your answer'], ['B3-01', 'x', '']),
        new RegExp(`header ".*" must be exactly "${name}".*rule P1`),
      );
    }
    passes(table(['#', 'Your choice'], ['B3-02', '']));
  });

  test('a portal table has exactly one answer column', () => {
    fails(
      table([...HEAD, 'Your note'], [...row('B3-01', 'meaning', 'yes; no'), '']),
      /exactly one answer column, not 2/,
    );
    fails(
      table(['#', 'Category', 'Choices', 'Answer'], ['B3-01', 'meaning', 'yes; no', '']),
      /exactly one answer column, not 0/,
    );
  });

  test('a table with no answer column can have one of the headers', () =>
    passes(table(['Category', 'Words'], ['food', '3'])));

  test('an audio batch file has its own Choices column', () =>
    passes(table(['Row', 'Choices', 'Your verdict'], ['A1-001', 'approve / reject', '']), 'A1'));
});

describe('rule P2: the categories', () => {
  test('each category with its choices passes, also vulgar', () => {
    const withChoices = [
      'romanization',
      'main-spelling',
      'script',
      'meaning',
      'register',
      'phrase',
      'confirm-list',
      'kin',
      'forms',
      'vulgar',
    ];
    for (const category of withChoices) passes(one(category, 'yes; no'));
    for (const category of ['alt-word', 'open-question']) passes(one(category, ''));
  });

  test('the enum is closed', () => {
    for (const category of ['spelling', 'Meaning', '']) {
      fails(one(category, 'yes; no'), /row B3-01 category: .*is not a category.*rule P2/);
    }
  });

  test('audio is not allowed in a text batch file', () =>
    fails(one('audio', ''), /"audio" is not allowed in a text batch file/));
});

describe('rule P3: the choices', () => {
  test('the choices are split at ";", trimmed and collapsed', () => {
    assert.deepEqual(splitChoices(' chinna  amma ;pinni '), ['chinna amma', 'pinni']);
    assert.deepEqual(splitChoices(''), []);
  });

  test('the number of choices follows the category', () => {
    fails(one('alt-word', 'yes; no'), /Choices cell of a "alt-word" row is empty/);
    fails(one('open-question', 'x'), /is empty \(rule P3\)/);
    fails(one('meaning', ''), /two or more choices/);
    fails(one('meaning', 'yes'), /two or more choices/);
  });

  test('choices are unique', () =>
    fails(one('meaning', 'Yes; no; yes'), /the choice "yes" appears twice/));

  test('each choice is a valid answer', () => {
    for (const choice of ['Not sure.', '?', '-', 'skipped', 'unknown']) {
      fails(one('meaning', `yes; ${choice}`), /must pass the test of a valid answer/);
    }
    fails(one('meaning', 'yes; no;'), /"" is not a choice/);
  });

  test('a choice does not start with "other:" or "no:"', () => {
    for (const choice of ['other: x', 'no: x', 'Other:x']) {
      fails(one('meaning', `yes; ${choice}`), /must not start with "other:" or "no:"/);
    }
  });

  test('a choice has no Markdown mark', () => {
    for (const choice of ['*pinni*', '**pinni**', '`pinni`', '[pinni](x)', 'pinni*']) {
      fails(one('meaning', `yes; ${choice}`), /has a Markdown mark.*rule P3/);
    }
  });

  test('a choice is NFC text', () => {
    fails(one('meaning', 'yes; క\u0C46\u0C56'), /is not NFC text.*rule P3/);
    passes(one('meaning', 'yes; క\u0C48'));
  });

  test('a choice has no "|", escaped or not', () => {
    fails(one('meaning', 'a\\|b; c'), /has a "\|"/);
    fails(one('meaning', 'a|b; c'), /the row has 6 cells and the header has 5/);
  });
});

describe('the validator reports the portal rules', () => {
  test('a bad portal row fails the run and names the file and the row', () => {
    const { errors } = runWith((tree) => void tree.set(BATCH_FILE, text(one('spelling', 'a; b'))));
    const found = lines(errors);
    assert.equal(found.length, 1, found.join('\n'));
    assert.match(found[0] ?? '', /review\/2026-12-12-portal-batch\.md: .*row B3-01 category/);
  });

  test('every committed batch file still passes', () => {
    const dir = resolve(import.meta.dirname, '../../../content/review');
    for (const file of readdirSync(dir).filter((f) => f.endsWith('.md'))) {
      const found = parseBatch(file, file, readFileSync(resolve(dir, file), 'utf8')).problems;
      assert.deepEqual(found, [], file);
    }
  });
});

describe('rule P5: canonical cells', () => {
  const ok = (cell: string, choices = ['yes', 'no']) => isCanonicalCell(cell, choices);

  test('the forms of the table', () => {
    for (const cell of ['yes', 'no', 'no: we say x', 'other: both', '-']) assert.ok(ok(cell), cell);
    for (const cell of ['not sure', 'Not sure.', 'NOT SURE', 'skipped', 'Skipped.']) {
      assert.ok(ok(cell), cell);
    }
    assert.ok(ok('no: x', ['yes', 'No']), 'the no choice is compared in lower case');
  });

  test('no other variant', () => {
    for (const cell of ['Yes', 'yes.', 'ok', 'unknown', '?', 'skip', 'other:x', 'Other: x']) {
      assert.ok(!ok(cell), cell);
    }
    for (const cell of ['other: ?', 'no: -', 'other: not sure.', 'No: x']) {
      assert.ok(!ok(cell), cell);
    }
    assert.ok(!ok('no: x', ['thatha', 'tata']), '"no:" needs the choice no');
  });
});

/** A base batch with one row with choices, one free row and one row of an old-style table. */
const baseBody = (choicesAnswer = '') =>
  [
    table(
      HEAD,
      row('B3-01', 'meaning', 'yes; no', choicesAnswer),
      row('B3-02', 'open-question', ''),
    ),
    table(['#', 'Question', 'Your answer'], ['B3-03', 'q', '']),
  ].join('\n\n');

const setBatch = (body: string) => (tree: Tree) => void tree.set(BATCH_FILE, text(body));
const change =
  (from: string, to: string, body = baseBody()) =>
  (head: Tree) => {
    assert.ok(body.includes(from), from);
    setBatch(body.replace(from, to))(head);
  };
const against = (edit: (head: Tree) => void, body = baseBody()) =>
  compare(edit, setBatch(body)).errorLines;
const fill = (id: string, answer: string) => (head: Tree) =>
  setBatch(baseBody().replace(new RegExp(`^(\\| ${id} \\|.*\\|)  \\|$`, 'm'), `$1 ${answer} |`))(
    head,
  );

describe('rule P5 against the base: the cells that the change fills', () => {
  test('a canonical text passes', () => {
    for (const answer of ['yes', 'no: it means aunt', 'other: both', 'Not sure.', '-']) {
      assert.deepEqual(against(fill('B3-01', answer)), [], answer);
    }
  });

  test('another text is an error', () => {
    for (const answer of ['Yes', 'ok', 'other: ?']) {
      const found = against(fill('B3-01', answer));
      assert.equal(found.length, 1, found.join('\n'));
      assert.match(found[0] ?? '', /row B3-01: the answer ".*" is not canonical.*rule P5/);
    }
  });

  test('a filled cell with an escaped "|" or a "<br>"', () => {
    for (const answer of ['other: a \\| b', 'no: a \\| b', 'other: one<br>two']) {
      assert.deepEqual(against(fill('B3-01', answer)), [], answer);
    }
    for (const answer of ['yes \\| no', 'yes<br>']) {
      assert.match(against(fill('B3-01', answer)).join('\n'), /is not canonical.*rule P5/, answer);
    }
  });

  test('a reply that copies the choice from the email passes', () => {
    const body = table(
      HEAD,
      row('B3-01', 'meaning', 'పిన్ని;  chinna  amma (younger) '),
      row('B3-02', 'register', 'casual_form; "formal"'),
    );
    const source = text(body);
    const batch = parseReviewBatch(source);
    const emails = renderEmails(batch);
    const shown = [...(emails[0]?.text ?? '').matchAll(/^ {3}\([0-9]+\) (.*)$/gm)].map((m) => m[1]);
    assert.deepEqual(shown, ['పిన్ని', 'chinna amma (younger)', 'casual_form', '"formal"']);
    const map = makeMap('portal.md', source, batch, emails);
    const reply = parseReply(batch, `1: ${shown[1]}\n2: ${shown[3]}\n`, map);
    const filled = fillAnswers(batch, reply.answers).join('\n');
    assert.notEqual(filled, source);
    assert.deepEqual(
      compare((head) => void head.set(BATCH_FILE, filled), setBatch(body)).errorLines,
      [],
    );
  });

  test('a row with no choices and an old-style row take free text', () => {
    assert.deepEqual(against(fill('B3-02', 'we say something else')), []);
    assert.deepEqual(against(fill('B3-03', 'ok')), []);
  });

  test('a row that is filled in the base never fails later', () =>
    assert.deepEqual(
      against(() => {}, baseBody('ok')),
      [],
    ));
});

describe('rule P6: Category and Choices are frozen like other question cells', () => {
  const frozen = /not an answer cell and does not change \(batch file rule 5\)/;

  test('an open row of the base keeps its cells', () => {
    for (const [from, to] of [
      ['| meaning |', '| register |'],
      ['| yes; no |', '| yes; no; maybe |'],
    ] as const) {
      const found = against(change(from, to));
      assert.ok(
        found.some((l) => frozen.test(l)),
        found.join('\n'),
      );
    }
  });

  test('a filled row of the base is frozen', () => {
    const body = baseBody('yes');
    const found = against(change('| yes; no |', '| yes; no; maybe |', body), body);
    assert.ok(
      found.some((l) => /is frozen.*rule 5/.test(l)),
      found.join('\n'),
    );
  });

  test('an old-style table of the base cannot get the columns', () => {
    const found = against(
      change(
        table(['#', 'Question', 'Your answer'], ['B3-03', 'q', '']),
        table(HEAD, ['B3-03', 'q', 'meaning', 'yes; no', '']),
      ),
    );
    assert.ok(
      found.some((l) => /header row of a table of the base does not change/.test(l)),
      found.join('\n'),
    );
  });
});

describe('rule P2: evidence that covers more than the category may cover', () => {
  const warnings = (category: string, choices: string, covers: string[]) => {
    const result = compare(
      (head) => {
        const k = rec(head, FILES.bava).verification as { evidence: Json[] };
        k.evidence.push({ batch: BATCH, item: 'B3-01', reviewer: 'ns-1', covers, revision: 1 });
      },
      setBatch(table(HEAD, row('B3-01', category, choices, choices === '' ? 'atta' : 'yes'))),
    );
    assert.deepEqual(result.errorLines, []);
    return lines(result.warnings).filter((l) => l.includes('rule P2'));
  };

  test('an aspect outside the list is a warning, not an error', () => {
    const found = warnings('meaning', 'yes; no', ['meaning', 'register']);
    assert.equal(found.length, 1, found.join('\n'));
    assert.match(
      found[0] ?? '',
      /te-bava: verification\.evidence\[0\]\.covers: .*category "meaning", which may cover meaning; check register/,
    );
    assert.match(
      warnings('alt-word', '', ['meaning'])[0] ?? '',
      /may cover no aspect; check meaning/,
    );
  });

  test('an aspect of the list, or a confirm-list row, gives no warning', () => {
    assert.deepEqual(warnings('meaning', 'yes; no', ['meaning']), []);
    assert.deepEqual(warnings('confirm-list', 'yes; no', ['script', 'register']), []);
  });
});
