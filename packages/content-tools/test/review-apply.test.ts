import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, it } from 'node:test';
import {
  planSet,
  readExport,
  tableCell,
  type ExportAnswer,
  type ExportComment,
  type ExportSet,
  type ReviewExport,
  type SetPlan,
} from '../src/review/apply.ts';
import { fillAnswers, parseBatch } from '../src/review/batch.ts';
import { validateContent } from '../src/validate.ts';
import { git, repoWith } from './base-helpers.ts';
import { schemaDir, tempFolder, validTree } from './helpers.ts';

const ROOT = resolve(import.meta.dirname, '../../..');
const SRC = resolve(import.meta.dirname, '../src/review');
const read = (p: string) => readFileSync(join(ROOT, p), 'utf8');
const json = (p: string) => JSON.parse(read(p)) as object;
const schemas = {
  set: json('content/schema/review/v1/review-set.json'),
  export: json('content/schema/review/v1/review-export.json'),
};
const sha = (s: string) => createHash('sha256').update(s).digest('hex');

const NAME = '2026-12-12-example-portal-batch';
const FIXTURE = read('content/fixtures/review-portal/example-batch.md').replaceAll('\r\n', '\n');

const answer = (row_id: string, cell: string, more: Partial<ExportAnswer> = {}): ExportAnswer => ({
  row_id,
  reviewer: 'ns-1',
  kind: 'choice',
  cell,
  fork: false,
  ...more,
});

function exportSet(
  answers: ExportAnswer[],
  comments: ExportComment[] = [],
  text = FIXTURE,
  name = NAME,
  batch = '901',
): ExportSet {
  return {
    batch: name,
    batch_number: batch,
    language: 'te',
    source: { path: `content/review/${name}.md`, sha256: sha(text), commit: 'a'.repeat(40) },
    answers,
    comments,
  };
}

const exportOf = (...sets: ExportSet[]): ReviewExport => ({
  format: 'othertongue-review-export',
  version: 1,
  export_id: '3f1c2b6e-8a4d-4c1e-9b7a-2d5e6f708192',
  created_at: '2026-12-12T18:30:00Z',
  sets,
});

function planned(set: ExportSet, current = FIXTURE, base: string | null = FIXTURE): SetPlan {
  const plan = planSet(set, current, base);
  assert.ok(!('refusal' in plan), 'refusal' in plan ? plan.refusal : '');
  return plan;
}

const reasons = (plan: SetPlan, rowId: string) =>
  plan.check.filter((c) => c.rowId === rowId).map((c) => c.reason);

/** The fixture with one answer already in the file, as review:parse writes it. */
const answered = (rowId: string, cell: string) =>
  fillAnswers(parseBatch(FIXTURE), new Map([[rowId, cell]])).join('\n');

/** The answer cell of a row, as it is in the text. */
const cellOf = (text: string, rowId: string) => {
  const line = text.split('\n').find((l) => l.startsWith(`| ${rowId} |`));
  assert.ok(line, rowId);
  return /\|\s((?:\\\||[^|])*?)\s?\|$/.exec(line)?.[1] ?? '';
};

describe('readExport', () => {
  const example = read('content/fixtures/review-portal/review-export.example.json');

  it('takes the example export', () => {
    assert.ok('data' in readExport(example, schemas));
  });
  it('refuses a field for a person, and does not print its value', () => {
    for (const field of ['user_id', 'username', 'email', 'ip', 'account_id']) {
      const data = JSON.parse(example) as ReviewExport;
      Object.assign(data.sets[0]?.answers[0] as object, { [field]: 'SECRET-VALUE' });
      const out = readExport(JSON.stringify(data), schemas);
      assert.ok('refusal' in out, field);
      assert.match(out.refusal, new RegExp(`"${field}"`));
      assert.doesNotMatch(out.refusal, /SECRET-VALUE/);
    }
  });
  it('refuses a file that is not JSON, and does not print it', () => {
    const out = readExport('SECRET-VALUE {', schemas);
    assert.ok('refusal' in out);
    assert.doesNotMatch(out.refusal, /SECRET-VALUE/);
  });
  it('refuses a path that does not fit the batch, and a set that is there twice', () => {
    const wrong = exportSet([answer('B901-03', 'కొడుకు')]);
    wrong.source.path = 'content/review/2026-12-06-batch2.md';
    const twice = exportSet([answer('B901-03', 'కొడుకు')]);
    for (const data of [exportOf(wrong), exportOf(twice, twice)])
      assert.ok('refusal' in readExport(JSON.stringify(data), schemas));
  });
});

describe('planSet', () => {
  it('fills the open rows, and lists the cells to read twice', () => {
    const plan = planned(
      exportSet([
        answer('B901-01a', 'yes'),
        answer('B901-01b', 'not sure', { kind: 'not_sure' }),
        answer('B901-01c', 'other: it depends', { kind: 'other' }),
        answer('B901-05', 'బడి', { kind: 'text' }),
        answer('B901-06', 'no: we say it in another way'),
        answer('B901-04', 'skipped', { kind: 'skipped' }),
      ]),
    );
    assert.deepEqual(
      [...plan.fills.keys()],
      ['B901-01a', 'B901-01b', 'B901-01c', 'B901-05', 'B901-06', 'B901-04'],
    );
    assert.deepEqual(
      plan.check.map((c) => c.rowId),
      ['B901-01b', 'B901-01c', 'B901-05', 'B901-06'],
    );
    assert.ok(plan.noAnswer.includes('B901-10'));
    assert.ok(!plan.noAnswer.includes('B901-01a'));
  });

  it('keeps a "|" and a line break inside the answer cell', () => {
    const cell = 'other: a | b\nc\r\nd\u2028e';
    const plan = planned(exportSet([answer('B901-02', cell, { kind: 'other' })]));
    assert.equal(plan.fills.get('B901-02'), 'other: a | b<br>c<br>d<br>e');
    const lines = fillAnswers(plan.batch, plan.fills);
    assert.equal(lines.length, plan.batch.lines.length);
    assert.equal(cellOf(lines.join('\n'), 'B901-02'), 'other: a \\| b<br>c<br>d<br>e');
    assert.equal(parseBatch(lines.join('\n')).skipped.length, 0);
    assert.equal(tableCell('a|b\nc'), 'a\\|b<br>c');
  });

  it('never changes a frozen row, and says whether the answers agree', () => {
    for (const [inFile, verdict] of [
      ['Yes.', /agrees/],
      ['no', /differs\. Decide which answer is right\..*new row of a later batch\.$/],
      ['-', /differs/],
    ] as const) {
      const current = answered('B901-04', inFile);
      const plan = planned(exportSet([answer('B901-04', 'yes')]), current);
      assert.equal(plan.fills.size, 0, inFile);
      assert.match(reasons(plan, 'B901-04')[0] as string, /already answered.*frozen/);
      assert.match(reasons(plan, 'B901-04')[0] as string, verdict);
      assert.ok(!plan.noAnswer.includes('B901-04'));
    }
  });

  it('compares a "|" of the file with the portal answer, also after a backslash', () => {
    for (const cell of ['other: a | b', 'other: a\\|b']) {
      const current = answered('B901-02', cell);
      const plan = planned(exportSet([answer('B901-02', cell, { kind: 'other' })]), current);
      assert.match(reasons(plan, 'B901-02')[0] as string, /agrees/, cell);
    }
  });

  it('lists a comment and never writes it, also on a frozen row (a correction)', () => {
    const current = answered('B901-04', 'yes');
    const plan = planned(
      exportSet([], [{ row_id: 'B901-04', reviewer: 'ns-1', text: 'it is no | sorry' }]),
      current,
    );
    assert.equal(plan.fills.size, 0);
    assert.match(reasons(plan, 'B901-04')[0] as string, /comment, never written.*later batch/);
    assert.deepEqual(fillAnswers(plan.batch, plan.fills), plan.batch.lines);
  });

  it('does not fill a fork: two devices gave different answers', () => {
    const plan = planned(exportSet([answer('B901-04', 'yes', { fork: true })]));
    assert.equal(plan.fills.size, 0);
    assert.match(reasons(plan, 'B901-04')[0] as string, /two devices.*fork/);
  });

  it('does not fill a row that has two answers in one export', () => {
    const plan = planned(exportSet([answer('B901-04', 'yes'), answer('B901-04', 'no')]));
    assert.equal(plan.fills.size, 0);
    assert.equal(reasons(plan, 'B901-04').length, 2);
  });

  it('lists an answer for an unknown row', () => {
    const plan = planned(exportSet([answer('B901-99', 'yes')]));
    assert.equal(plan.fills.size, 0);
    assert.match(reasons(plan, 'B901-99')[0] as string, /no such row/);
  });

  it('lists a row that was not open in the batch file of the set', () => {
    const plan = planned(exportSet([answer('B901-04', 'yes')]), FIXTURE, answered('B901-04', 'no'));
    assert.equal(plan.fills.size, 0);
    assert.match(reasons(plan, 'B901-04')[0] as string, /not open/);
  });

  it('does not fill a row whose question changed after the set was made (rule P6)', () => {
    const current = FIXTURE.replace('mean "younger brother"?', 'mean "older brother"?');
    assert.notEqual(current, FIXTURE);
    const plan = planned(
      exportSet([answer('B901-04', 'yes'), answer('B901-03', 'కొడుకు')]),
      current,
    );
    assert.deepEqual([...plan.fills.keys()], ['B901-03']);
    assert.match(reasons(plan, 'B901-04')[0] as string, /question changed/);
  });

  it('fills nothing without the batch file of the set, and still lists frozen rows', () => {
    const plan = planned(
      exportSet([answer('B901-04', 'yes'), answer('B901-03', 'కొడుకు')]),
      answered('B901-04', 'yes'),
      null,
    );
    assert.equal(plan.fills.size, 0);
    assert.match(reasons(plan, 'B901-04')[0] as string, /agrees/);
    assert.match(reasons(plan, 'B901-03')[0] as string, /cannot compare/);
  });

  it('does not fill a cell that is not canonical for its row (rule P5)', () => {
    const plan = planned(exportSet([answer('B901-04', 'maybe'), answer('B901-05', '   ')]));
    assert.equal(plan.fills.size, 0);
    for (const id of ['B901-04', 'B901-05'])
      assert.match(reasons(plan, id)[0] as string, /not canonical/);
  });

  it('does not fill a "-" or a "?", with or without choices (batch file rule 4)', () => {
    // B901-04 has choices. B901-05 has none.
    for (const id of ['B901-04', 'B901-05'])
      for (const kind of ['choice', 'other', 'text'] as const)
        for (const cell of ['-', '?', 'unknown']) {
          const plan = planned(exportSet([answer(id, cell, { kind })]));
          assert.equal(plan.fills.size, 0, `${id} ${kind} ${cell}`);
          assert.match(reasons(plan, id)[0] as string, /not canonical/);
        }
  });

  it('refuses another batch number and an audio batch', () => {
    assert.ok('refusal' in planSet(exportSet([], [], FIXTURE, NAME, '902'), FIXTURE, FIXTURE));
    const audio = FIXTURE.replace('**Batch:** 901', '**Batch:** A1');
    assert.ok('refusal' in planSet(exportSet([]), audio, audio));
  });
});

/** A second batch file, for another reviewer. */
const SECOND = `# Second batch

**Batch:** 902

**Reviewer:** ns-2

## Part A

| # | Question | Category | Choices | Your answer |
|---|---|---|---|---|
| B902-01 | Is it right? | meaning | yes; no | |
`;
const SECOND_NAME = '2026-12-13-second-batch';

/** A repository with the fixture batch, committed, and the set sources of its files. */
function repository(files: Record<string, string> = { [NAME]: FIXTURE }) {
  const tree = validTree();
  for (const [name, text] of Object.entries(files)) tree.set(`review/${name}.md`, text);
  const repo = repoWith(tree);
  // The tree files are hard links that other trees share: replace each one before the tool writes.
  for (const [name, text] of Object.entries(files)) {
    const file = join(repo, 'content', 'review', `${name}.md`);
    rmSync(file);
    writeFileSync(file, text);
  }
  const commit = git(repo, 'rev-parse', 'HEAD').toString().trim();
  const path = (name: string) => join(repo, 'content', 'review', `${name}.md`);
  const set = (answers: ExportAnswer[], name = NAME, batch = '901'): ExportSet => {
    const made = exportSet(answers, [], files[name] as string, name, batch);
    made.source.commit = commit;
    return made;
  };
  return { repo, path, set };
}

/** The export file in a folder that no repository holds. */
function exportFile(data: unknown, folder = tempFolder()): string {
  const file = join(folder, 'review-export-test.json');
  writeFileSync(file, JSON.stringify(data));
  return file;
}

const run = (cwd: string, args: string[], env: Record<string, string> = {}, cli = 'apply-cli.ts') =>
  spawnSync(process.execPath, [join(SRC, cli), ...args], {
    cwd,
    encoding: 'utf8',
    env: { ...process.env, CLAUDECODE: '', ...env },
  });

describe('review:apply command', () => {
  it('prints the proposal and writes nothing; --patch prints a patch', () => {
    const t = repository();
    const file = exportFile(exportOf(t.set([answer('B901-04', 'yes')])));
    const out = run(t.repo, [file, '--patch']);
    assert.equal(out.status, 0, out.stderr);
    assert.match(out.stdout, /Cells to fill: 1\n {2}B901-04\tyes/);
    assert.match(out.stdout, /^\+\| B901-04 \|.*\| yes \|$/m);
    assert.match(out.stdout, /Delete it when the answers PR merges/);
    assert.doesNotMatch(out.stdout, /WARNING/);
    assert.equal(readFileSync(t.path(NAME), 'utf8'), FIXTURE);
  });

  it('--write fills a file that content:validate passes, also with a "|" in free text', () => {
    const t = repository();
    const file = exportFile(
      exportOf(
        t.set([
          answer('B901-01a', 'yes'),
          answer('B901-02', 'other: casual | normal', { kind: 'other' }),
          answer('B901-05', 'బడి | పాఠశాల', { kind: 'text' }),
          answer('B901-06', 'no: we say మళ్ళీ కలుస్తాం'),
          answer('B901-10', 'skipped', { kind: 'skipped' }),
        ]),
      ),
    );
    const out = run(t.repo, [file, '--write']);
    assert.equal(out.status, 0, out.stderr);
    const text = readFileSync(t.path(NAME), 'utf8');
    assert.equal(cellOf(text, 'B901-01a'), 'yes');
    assert.equal(cellOf(text, 'B901-02'), 'other: casual \\| normal');
    assert.equal(cellOf(text, 'B901-05'), 'బడి \\| పాఠశాల');
    const result = validateContent({
      root: join(t.repo, 'content'),
      schemaDir,
      base: 'HEAD',
      gitDir: t.repo,
    });
    assert.deepEqual(
      result.errors.filter((e) => e.file.includes(NAME)),
      [],
    );

    // A second run changes nothing, and says that the rows agree. The SHA-256 differs now.
    git(t.repo, 'commit', '-q', '-am', 'answers');
    const again = run(t.repo, [file, '--write']);
    assert.equal(again.status, 0, again.stderr);
    assert.match(again.stdout, /WARNING: the batch file changed/);
    assert.match(again.stdout, /agrees/);
    assert.match(again.stdout, /Nothing to write/);
    assert.equal(readFileSync(t.path(NAME), 'utf8'), text);
  });

  it('takes a CRLF checkout of the batch file: no warning, and CRLF stays', () => {
    const t = repository();
    const file = exportFile(exportOf(t.set([answer('B901-04', 'yes')])));
    git(t.repo, 'config', 'core.autocrlf', 'true');
    // A checkout, so that the index knows the CRLF file as clean.
    rmSync(t.path(NAME));
    git(t.repo, 'checkout', '-q', '--', 'content/review');
    assert.equal(readFileSync(t.path(NAME), 'utf8'), FIXTURE.replaceAll('\n', '\r\n'));
    const out = run(t.repo, [file, '--write']);
    assert.equal(out.status, 0, out.stderr);
    assert.doesNotMatch(out.stdout, /WARNING/);
    const filled = answered('B901-04', 'yes').replaceAll('\n', '\r\n');
    assert.equal(readFileSync(t.path(NAME), 'utf8'), filled);
  });

  it('fills an open row after an email answer changed the file, and keeps the email answer', () => {
    const t = repository();
    const file = exportFile(
      exportOf(t.set([answer('B901-04', 'yes'), answer('B901-03', 'కొడుకు')])),
    );
    writeFileSync(t.path(NAME), answered('B901-04', 'no'));
    git(t.repo, 'commit', '-q', '-am', 'email answer');
    const out = run(t.repo, [file, '--write']);
    assert.equal(out.status, 0, out.stderr);
    assert.match(out.stdout, /B901-04.*"no".*differs/);
    const text = readFileSync(t.path(NAME), 'utf8');
    assert.equal(cellOf(text, 'B901-04'), 'no');
    assert.equal(cellOf(text, 'B901-03'), 'కొడుకు');
  });

  it('review:parse leaves a row that the portal filled (rule P10)', () => {
    const t = repository();
    const file = exportFile(exportOf(t.set([answer('B901-04', 'yes')])));
    assert.equal(run(t.repo, [file, '--write']).status, 0);
    const filled = readFileSync(t.path(NAME), 'utf8');
    git(t.repo, 'commit', '-q', '-am', 'portal answer');
    const folder = tempFolder();
    const map = join(folder, 'map.json');
    writeFileSync(
      map,
      JSON.stringify({
        version: 1,
        batch: `${NAME}.md`,
        batchSha256: sha(FIXTURE),
        parts: [{ part: 1, first: 1, last: 1 }],
        rows: { '1': 'B901-04' },
      }),
    );
    const reply = join(folder, 'reply.txt');
    writeFileSync(reply, '1: no\n');
    const out = run(t.repo, [t.path(NAME), reply, '--map', map, '--write'], {}, 'parse-cli.ts');
    assert.equal(out.status, 0, out.stderr);
    assert.match(out.stdout, /Already answered \(not changed\):\n {2}B901-04/);
    assert.equal(readFileSync(t.path(NAME), 'utf8'), filled);
  });

  it('gives each batch file the answers of its Reviewer line only', () => {
    const t = repository({ [NAME]: FIXTURE, [SECOND_NAME]: SECOND });
    const file = exportFile(
      exportOf(
        t.set([answer('B901-04', 'yes'), answer('B901-03', 'కొడుకు', { reviewer: 'ns-2' })]),
        t.set(
          [answer('B902-01', 'no'), answer('B902-01', 'yes', { reviewer: 'ns-2' })],
          SECOND_NAME,
          '902',
        ),
      ),
    );
    const out = run(t.repo, [file, '--write']);
    assert.equal(out.status, 0, out.stderr);
    assert.match(out.stdout, /B901-03 \[ns-2\]: కొడుకు {2}\[not written: the Reviewer line/);
    assert.match(out.stdout, /B902-01 \[ns-1\]: no {2}\[not written: the Reviewer line/);
    const first = readFileSync(t.path(NAME), 'utf8');
    assert.equal(cellOf(first, 'B901-04'), 'yes');
    assert.equal(cellOf(first, 'B901-03'), '');
    assert.equal(cellOf(readFileSync(t.path(SECOND_NAME), 'utf8'), 'B902-01'), 'yes');
  });

  it('--write is refused for an agent and for a file with uncommitted changes', () => {
    const t = repository();
    const file = exportFile(exportOf(t.set([answer('B901-04', 'yes')])));
    const agent = run(t.repo, [file, '--write'], { CLAUDECODE: '1' });
    assert.equal(agent.status, 2);
    assert.match(agent.stderr, /for the human/);
    assert.equal(readFileSync(t.path(NAME), 'utf8'), FIXTURE);

    const changed = `${FIXTURE}\nA new line.\n`;
    writeFileSync(t.path(NAME), changed);
    const dirty = run(t.repo, [file, '--write']);
    assert.equal(dirty.status, 2);
    assert.match(dirty.stderr, /uncommitted changes/);
    assert.equal(readFileSync(t.path(NAME), 'utf8'), changed);
  });

  it('refuses an export file in any git work tree', () => {
    const t = repository();
    const data = exportOf(t.set([answer('B901-04', 'yes')]));
    const other = tempFolder();
    git(other, 'init', '-q', '--template=');
    const deep = join(other, 'deep');
    mkdirSync(deep);
    for (const folder of [t.repo, deep]) {
      const out = run(t.repo, [exportFile(data, folder), '--write']);
      assert.equal(out.status, 2, folder);
      assert.match(out.stderr, /in a git work tree/);
      assert.equal(out.stdout, '');
    }
    assert.equal(readFileSync(t.path(NAME), 'utf8'), FIXTURE);
  });

  it('fills nothing when git has not the commit of a changed batch file', () => {
    const t = repository();
    const set = t.set([answer('B901-04', 'yes')]);
    set.source.commit = 'f'.repeat(40);
    writeFileSync(t.path(NAME), `${FIXTURE}\nA new line.\n`);
    const out = run(t.repo, [exportFile(exportOf(set))]);
    assert.equal(out.status, 0, out.stderr);
    assert.match(out.stdout, /WARNING: git cannot read/);
    assert.match(out.stdout, /Cells to fill: 0/);
  });

  it('refuses a missing batch file, a person field and a wrong argument', () => {
    const t = repository();
    const missing = t.set([answer('B901-04', 'yes')]);
    missing.batch = '2026-12-14-gone';
    missing.source.path = 'content/review/2026-12-14-gone.md';
    const gone = run(t.repo, [exportFile(exportOf(missing))]);
    assert.equal(gone.status, 2);
    assert.match(gone.stderr, /not in this checkout/);
    const person = { ...exportOf(t.set([answer('B901-04', 'yes')])), username: 'x' };
    assert.equal(run(t.repo, [exportFile(person), '--write']).status, 2);
    const force = run(t.repo, ['--force', exportFile(exportOf(t.set([answer('B901-04', 'yes')])))]);
    assert.equal(force.status, 2);
    assert.match(force.stderr, /^Usage:/);
    assert.equal(run(t.repo, []).status, 2);
    assert.equal(run(t.repo, [join(tempFolder(), 'no.json')]).status, 2);
    assert.equal(readFileSync(t.path(NAME), 'utf8'), FIXTURE);
  });
});
