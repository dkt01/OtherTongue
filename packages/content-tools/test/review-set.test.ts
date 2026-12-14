import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { describe, it } from 'node:test';
import type { Example, KinRule, Lexeme } from '../src/records.ts';
import { parseBatch } from '../src/review/batch.ts';
import { buildReviewSet, serialize, type Records, type ReviewSet } from '../src/review/set.ts';
import { git } from './base-helpers.ts';
import { tempFolder } from './helpers.ts';

const ROOT = resolve(import.meta.dirname, '../../..');
const CLI = resolve(import.meta.dirname, '../src/review/set-cli.ts');
const read = (p: string) => readFileSync(join(ROOT, p), 'utf8');
const schema = JSON.parse(read('content/schema/review/v1/review-set.json')) as object;
const FIXTURE = read('content/fixtures/review-portal/example-batch.md').replaceAll('\r\n', '\n');
const PATH = 'content/review/2026-12-12-example-portal-batch.md';

const lexeme = (id: string, more: Partial<Lexeme> = {}) =>
  ({
    id,
    type: 'lexeme',
    script: 'తాతయ్య',
    romanization_casual: ['thathayya', 'tatayya'],
    gloss_en: ['grandfather'],
    register: 'neutral',
    ...more,
  }) as unknown as Lexeme;
const example = (id: string, more: Partial<Example> = {}) =>
  ({
    id,
    type: 'example',
    script: 'మా తాతయ్య.',
    romanization_casual: ['maa thathayya'],
    translation_en: 'My grandfather.',
    register: 'neutral',
    ...more,
  }) as unknown as Example;
const records = (more: Partial<Records> = {}): Records => ({
  lexemes: [],
  examples: [],
  kinRules: [],
  ...more,
});

function build(text: string, recs: Records = records()) {
  return buildReviewSet({
    path: PATH,
    text,
    sha256: 'a'.repeat(64),
    commit: 'b'.repeat(40),
    records: recs,
    schema,
  });
}
function built(text: string, recs?: Records): { set: ReviewSet; warnings: string[] } {
  const r = build(text, recs);
  assert.ok('set' in r, 'refusal' in r ? r.refusal : '');
  return r;
}
function refused(text: string, pattern: RegExp, recs?: Records): void {
  const r = build(text, recs);
  assert.ok('refusal' in r, 'expected a refusal');
  assert.match(r.refusal, pattern);
}

/** A small portal batch with one table. */
const COLUMNS = ['#', 'Question', 'Category', 'Choices', 'Your answer'];
const batchOf = (rows: string, head = '**Batch:** 901', columns = COLUMNS) => `# Test batch

${head}

**Reviewer:** ns-1

## Part A

| ${columns.join(' | ')} |
|${columns.map(() => '---').join('|')}|
${rows}
`;
const ROW = '| B901-01 | Is it right? | meaning | yes; no | |';

describe('review set from the fixture batch', () => {
  const recs = records({
    lexemes: [
      lexeme('te-tatayya', { questions: ['B901-01'], examples: ['te-ex-tata'] }),
      lexeme('te-parledu', { questions: ['B901-02'], register: 'neutral' }),
    ],
    examples: [example('te-ex-tata')],
  });
  const { set, warnings } = built(FIXTURE, recs);
  const item = (id: string) => {
    const found = set.items.find((i) => i.row_id === id);
    assert.ok(found, `item ${id}`);
    return found;
  };

  it('holds each row once, doubtful groups first, with positions 1 to n', () => {
    assert.deepEqual(
      set.items.map((i) => i.row_id),
      [
        'B901-01a',
        'B901-01b',
        'B901-01c',
        'B901-01d',
        'B901-01e',
        'B901-02',
        'B901-03',
        'B901-04',
        'B901-05',
        'B901-06',
        'B901-07a',
        'B901-07b',
        'B901-07c',
        'B901-08',
        'B901-09',
        'B901-10',
      ],
    );
    assert.deepEqual(
      set.items.map((i) => i.position),
      set.items.map((_, i) => i + 1),
    );
  });

  it('has the header fields', () => {
    assert.equal(set.batch, '2026-12-12-example-portal-batch');
    assert.equal(set.batch_number, '901');
    assert.equal(set.reviewer, 'ns-1');
    assert.equal(set.title, 'Native speaker review — batch 901 (synthetic example)');
    assert.deepEqual(set.source, { path: PATH, sha256: 'a'.repeat(64), commit: 'b'.repeat(40) });
  });

  it('drops the header lines from the intro and keeps the marks', () => {
    assert.deepEqual(
      set.intro.map((b) => b.text.slice(0, 20)),
      ['This is a synthetic ', '**How to answer:** p'],
    );
  });

  it('keeps the question cells and takes the reason out of them', () => {
    const first = item('B901-01a');
    assert.equal(first.group, 'B901-01');
    assert.equal(first.reason, 'Our sources type this word in more than one way.');
    assert.deepEqual(first.question, [
      { header: 'Question', text: 'Do people type తాతయ్య ("grandfather") as thathayya?' },
    ]);
    assert.deepEqual(first.choices, ['yes', 'no']);
    assert.deepEqual(
      item('B901-03').question.map((q) => q.header),
      ['Question'],
      'an empty cell is left out',
    );
    assert.equal(item('B901-05').category, 'alt-word');
    assert.equal(item('B901-05').reason, null);
    assert.deepEqual(item('B901-05').choices, []);
    assert.equal(item('B901-03').heading, 'Part B. Words and phrases');
    assert.deepEqual(
      item('B901-03').instructions.map((b) => b.kind),
      ['h', 'p'],
    );
  });

  it('gives the context of the records that name the row or its group', () => {
    assert.deepEqual(item('B901-01e').context, [
      {
        type: 'lexeme',
        script: 'తాతయ్య',
        romanizations: ['thathayya', 'tatayya'],
        meanings_en: ['grandfather'],
        register: 'neutral',
        example: { script: 'మా తాతయ్య.', translation_en: 'My grandfather.' },
      },
    ]);
    assert.equal(item('B901-04').context, null);
    // The register choice "normal" is the record value "neutral", and thathayya is a choice.
    assert.deepEqual(warnings, []);
  });
});

describe('review set rows and text', () => {
  it('holds only the open rows', () => {
    const { set } = built(
      batchOf(
        [
          '| B901-01 | One? | meaning | yes; no | yes |',
          '| B901-02 | Two? | meaning | yes; no | |',
          '| B901-03 | Three? | meaning | yes; no | |',
        ].join('\n'),
      ),
    );
    assert.deepEqual(
      set.items.map((i) => i.row_id),
      ['B901-02', 'B901-03'],
    );
  });

  it('puts a later doubtful group first, and its rows in suffix order', () => {
    const rows = [
      '| B901-01 | One? | | meaning | yes; no | |',
      '| B901-02b | Two b? | | meaning | yes; no | |',
      '| B901-03 | Three? | | meaning | yes; no | |',
      '| B901-02a | Two a? | We are not sure. | meaning | yes; no | |',
    ];
    const columns = [...COLUMNS.slice(0, 2), 'Why we ask', ...COLUMNS.slice(2)];
    const text = batchOf(rows.join('\n'), undefined, columns);
    assert.deepEqual(
      built(text).set.items.map((i) => i.row_id),
      ['B901-02a', 'B901-02b', 'B901-01', 'B901-03'],
    );
  });

  it('does not carry the prose after a table into the next section', () => {
    const table = (id: string) =>
      `| # | Question | Your answer |\n|---|---|---|\n| ${id} | Q? | |\n`;
    const text = [
      '# Old',
      '**Batch:** 2',
      '**Reviewer:** ns-1',
      '## A',
      table('B2-01'),
      'This belongs to part A.',
      '## B',
      'This belongs to part B.',
      table('B2-02'),
    ].join('\n\n');
    assert.deepEqual(
      built(text).set.items[1]?.instructions.map((b) => b.text),
      ['B', 'This belongs to part B.'],
    );
  });

  it('makes an old-style row an open question with no context', () => {
    const text = `# Old

**Batch:** 2

**Reviewer:** ns-1

## A

Read this first.

| # | Question | Current value | Your answer |
|---|---|---|---|
| B2-01 | Is it **బావ**? | *yes* | |

Anything else? Write it here.

| # | Note | Your answer |
|---|---|---|
| B2-02 | Other words | |
| B2-03 | More words | |
`;
    const { set } = built(
      text,
      records({ lexemes: [lexeme('te-bava', { questions: ['B2-01'], register: 'vulgar' })] }),
    );
    const [one, two, three] = set.items;
    assert.equal(one?.category, 'open-question');
    assert.deepEqual(one?.choices, []);
    assert.equal(one?.context, null);
    assert.deepEqual(one?.question, [
      { header: 'Question', text: 'Is it **బావ**?' },
      { header: 'Current value', text: '*yes*' },
    ]);
    // The prose above a second table under one heading reaches each row of that table.
    for (const item of [two, three])
      assert.deepEqual(
        item?.instructions.map((b) => b.text),
        ['A', 'Read this first.', 'Anything else? Write it here.'],
      );
  });

  it('applies NFC to the text', () => {
    const nfd = 'café'.normalize('NFD');
    const { set } = built(batchOf(`| B901-01 | ${nfd}? | meaning | yes; no | |`));
    assert.equal(set.items[0]?.question[0]?.text, 'café?');
  });

  it('takes at most 5 context records, in record ID order', () => {
    const ids = ['f', 'b', 'e', 'a', 'd', 'c'];
    const { set } = built(
      batchOf(ROW),
      records({
        lexemes: ids.map((id) => lexeme(id, { script: id, questions: ['B901-01'] })),
      }),
    );
    assert.deepEqual(
      set.items[0]?.context?.map((c) => c.script),
      ['a', 'b', 'c', 'd', 'e'],
    );
  });

  it('leaves the email parser output as it was', () => {
    const [row] = parseBatch(batchOf('| B901-01 | A **b** *c* | meaning | yes; no | |')).rows;
    assert.equal(row?.cells[0]?.text, 'A B c');
  });
});

describe('review set current value warnings', () => {
  const warningsFor = (row: string, recs: Records) => built(batchOf(row), recs).warnings;
  const REGISTER = '| B901-01 | How formal? | register | casual; normal; bookish | |';

  it('maps the register choices to record values', () => {
    for (const register of ['colloquial', 'neutral', 'literary'] as const) {
      const recs = records({ lexemes: [lexeme('te-a', { questions: ['B901-01'], register })] });
      assert.deepEqual(warningsFor(REGISTER, recs), [], register);
    }
    const slang = records({
      lexemes: [lexeme('te-a', { questions: ['B901-01'], register: 'slang' })],
    });
    assert.match(warningsFor(REGISTER, slang)[0] ?? '', /row B901-01: .*"slang" of te-a/);
  });

  it('warns for a spelling that is not a choice', () => {
    const recs = records({ lexemes: [lexeme('te-a', { questions: ['B901-01'] })] });
    const row = '| B901-01 | Which one? | main-spelling | tatayya; taatayya | |';
    assert.match(warningsFor(row, recs)[0] ?? '', /"thathayya" of te-a/);
  });

  it('skips a row with the choices yes and no', () => {
    const recs = records({ lexemes: [lexeme('te-a', { questions: ['B901-01'] })] });
    const row = '| B901-01 | Say it? | romanization | yes; only about him; no | |';
    assert.deepEqual(warningsFor(row, recs), []);
  });

  it('compares the values that the category asks about, also of the forms', () => {
    const named = { questions: ['B901-01'] };
    const word = lexeme('te-a', {
      ...named,
      forms: [{ script: 'తాతలు', romanization_casual: ['thathalu'], gloss_en: ['elders'] }],
    } as Partial<Lexeme>);
    const sentence = example('te-ex-a', named);
    const recs = records({ lexemes: [word], examples: [sentence] });
    const ask = (category: string, choices: string) =>
      warningsFor(`| B901-01 | Which? | ${category} | ${choices} | |`, recs).map(
        (w) => /value "(.*)" of (\S+)/.exec(w)?.slice(1) ?? w,
      );
    const lexemeAs = (values: string) => [values, 'te-a'];
    const exampleAs = (value: string) => [value, 'te-ex-a'];

    for (const category of ['script', 'phrase', 'forms']) {
      assert.deepEqual(ask(category, 'x; y'), [lexemeAs('తాతయ్య", "తాతలు'), exampleAs('మా తాతయ్య.')]);
      assert.deepEqual(ask(category, 'తాతలు; మా తాతయ్య.'), [], category);
    }
    assert.deepEqual(ask('meaning', 'x; y'), [
      lexemeAs('grandfather", "elders'),
      exampleAs('My grandfather.'),
    ]);
    assert.deepEqual(ask('meaning', 'Elders; my  grandfather.'), []);
    assert.deepEqual(ask('romanization', 'thathalu; maa thathayya'), []);
    assert.deepEqual(ask('confirm-list', 'x; y'), []);
  });

  it('skips a kin row with no Telugu choice', () => {
    const recs = records({ lexemes: [lexeme('te-a', { questions: ['B901-01'] })] });
    const row = '| B901-01 | Which? | kin | elder brother; younger brother | |';
    assert.deepEqual(warningsFor(row, recs), []);
  });

  it('needs one of the words of a kin row among the choices', () => {
    const row = '| B901-01 | Which word? | kin | బావ; మరిది | |';
    const kinRules = [
      { id: 'te-kin-a', questions: ['B901-01'], terms: [{ id: 'te-bava', use: 'both' }] },
    ] as unknown as KinRule[];
    const bava = lexeme('te-bava', { script: 'బావ' });
    const other = lexeme('te-vadina', { script: 'వదిన', questions: ['B901-01'] });
    assert.deepEqual(warningsFor(row, records({ kinRules, lexemes: [bava, other] })), []);
    assert.equal(warningsFor(row, records({ lexemes: [other] })).length, 1);
  });
});

describe('review set refusals', () => {
  it('refuses an audio batch', () => {
    refused(batchOf(ROW, '**Batch:** A1'), /audio batch/);
  });

  it('refuses a row of the category audio or vulgar, also an answered one', () => {
    for (const category of ['audio', 'vulgar'])
      refused(
        batchOf(`${ROW}\n| B901-02 | Q? | ${category} | yes; no | yes |`),
        /audio or vulgar.*B901-02/,
      );
  });

  it('refuses a table with two answer columns', () => {
    refused(
      `# T\n\n**Batch:** 901\n\n**Reviewer:** ns-1\n\n## A\n\n| # | Your word | Your answer |\n|---|---|---|\n| B901-01 | | |\n`,
      /more than one answer column/,
    );
  });

  it('refuses a batch with no open row', () => {
    refused(batchOf('| B901-01 | Q? | meaning | yes; no | yes |'), /no open row/);
  });

  it('refuses a choice with a Markdown mark or text that is not NFC, and names the row', () => {
    const nfd = 'café'.normalize('NFD');
    for (const choice of ['*yes*', '`yes`', '[yes](x)', nfd])
      refused(
        batchOf(`| B901-01 | Q? | meaning | ${choice}; other one | |`),
        /row B901-01 choices/,
      );
  });

  it('refuses a row that it cannot read, and does not drop it', () => {
    refused(batchOf(`${ROW}\n| B901-02 | Q? | meaning | yes; no | `), /B901-02/);
  });

  it('refuses an old-style row with an extra cell, which the validator accepts', () => {
    const text = `# Old

**Batch:** 2

**Reviewer:** ns-1

## A

| # | Question | Your answer |
|---|---|---|
| B2-01 | One? | |
| B2-02 | Two? | | extra |
`;
    refused(text, /cannot read the table row of B2-02 /);
  });

  it('refuses a context record with the register vulgar', () => {
    const named = { questions: ['B901-01'] };
    refused(
      batchOf(ROW),
      /row B901-01: the context record te-a .*vulgar/,
      records({ lexemes: [lexeme('te-a', { ...named, register: 'vulgar' })] }),
    );
    refused(
      batchOf(ROW),
      /te-ex-a .*vulgar/,
      records({
        lexemes: [lexeme('te-a', { ...named, examples: ['te-ex-a'] })],
        examples: [example('te-ex-a', { register: 'vulgar' })],
      }),
    );
  });

  it('refuses a set that fails the schema', () => {
    const romanization_casual = Array.from({ length: 51 }, (_, i) => `t${i}`);
    refused(
      batchOf(ROW),
      /fails its schema[\s\S]*row B901-01/,
      records({
        lexemes: [lexeme('te-a', { questions: ['B901-01'], romanization_casual })],
      }),
    );
  });
});

/** A repository with the batch file and one record committed. */
function repo(text: string): { dir: string; file: string; out: string } {
  const dir = tempFolder();
  git(dir, 'init', '-q', '--template=');
  const write = (path: string, content: string) => {
    mkdirSync(dirname(join(dir, path)), { recursive: true });
    writeFileSync(join(dir, path), content);
  };
  write(PATH, text);
  write('content/te/language.json', '{}');
  write('content/te/lexemes/te-a.json', JSON.stringify(lexeme('te-a', { questions: ['B901-01'] })));
  git(dir, 'add', '.');
  git(dir, 'commit', '-q', '-m', 'batch');
  return {
    dir,
    file: join(dir, PATH),
    out: join(dir, 'review-email-out/2026-12-12-example-portal-batch-set.json'),
  };
}

const run = (file: string) => spawnSync(process.execPath, [CLI, file], { encoding: 'utf8' });

describe('review:set command', () => {
  it('writes the same bytes, with the commit that last changed the file', () => {
    const { dir, file, out } = repo(FIXTURE);
    const commit = String(git(dir, 'rev-parse', 'HEAD')).trim();
    const first = run(file);
    assert.equal(first.status, 0, first.stderr);
    const bytes = readFileSync(out, 'utf8');
    assert.ok(!bytes.includes('\r') && bytes.endsWith('}\n') && bytes.includes('తాతయ్య'));
    const set = JSON.parse(bytes) as ReviewSet;
    assert.equal(serialize(set), bytes);
    assert.deepEqual(set.source, {
      path: PATH,
      sha256: createHash('sha256').update(FIXTURE).digest('hex'),
      commit,
    });
    assert.equal(set.items[0]?.context?.[0]?.script, 'తాతయ్య');
    git(dir, 'commit', '-q', '--allow-empty', '-m', 'unrelated');
    assert.equal(run(file).status, 0);
    assert.equal(readFileSync(out, 'utf8'), bytes);
  });

  it('refuses a file with uncommitted changes and writes nothing', () => {
    const { file, out } = repo(FIXTURE);
    writeFileSync(file, `${FIXTURE}\nMore.\n`);
    const r = run(file);
    assert.equal(r.status, 2);
    assert.match(r.stderr, /uncommitted changes/);
    assert.ok(!existsSync(out));
  });

  it('refuses a file that is not in HEAD, or not in content/review', () => {
    const { dir } = repo(FIXTURE);
    const untracked = join(dir, 'content/review/2026-12-13-new.md');
    writeFileSync(untracked, FIXTURE);
    assert.match(run(untracked).stderr, /not in HEAD/);
    assert.match(run(join(dir, 'content/te/language.json')).stderr, /not a batch file/);
  });

  it('warns for a commit that is not on origin/main and for changed content', () => {
    const { dir, file } = repo(FIXTURE);
    const notOnMain = /is not on origin\/main/;
    const changed = /content\/ has uncommitted changes/;
    git(dir, 'update-ref', 'refs/remotes/origin/main', 'HEAD');
    const clean = run(file);
    assert.equal(clean.status, 0, clean.stderr);
    assert.doesNotMatch(clean.stderr, notOnMain);
    assert.doesNotMatch(clean.stderr, changed);

    // Another batch file does not give context, so it gives no warning.
    writeFileSync(join(dir, 'content/review/2026-12-13-new.md'), FIXTURE);
    assert.doesNotMatch(run(file).stderr, changed);

    writeFileSync(file, `${FIXTURE}\nMore.\n`);
    git(dir, 'commit', '-q', '-am', 'edit the batch');
    writeFileSync(join(dir, 'content/te/language.json'), '{ }');
    const r = run(file);
    assert.equal(r.status, 0, r.stderr);
    assert.match(r.stderr, notOnMain);
    assert.match(r.stderr, changed);
  });

  it('gives the usage with no file', () => {
    const r = spawnSync(process.execPath, [CLI], { encoding: 'utf8' });
    assert.equal(r.status, 2);
    assert.match(r.stderr, /Usage/);
  });
});
