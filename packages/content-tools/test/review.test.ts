import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { describe, it } from 'node:test';
import { fillAnswers, parseBatch, unifiedPatch } from '../src/review/batch.ts';
import { renderEmails } from '../src/review/render.ts';
import { normalizeAnswer, parseReply } from '../src/review/reply.ts';

const BATCH = `# Sample batch (test)

**Batch:** 9 · **Reviewer:** ns-1

## A. Spelling

| # | Word in list | Our guess | Question | Your answer |
|---|---|---|---|---|
| B9-01 | Son — కోడుకు | *కొడుకు* | Is it కొడుకు (short ొ)? | |
| B9-02 | Cheek — బుగ్గా | *బుగ్గ* | Is the long ా a typo? | |
| B9-03 | Hand | *చెయ్యి* | Is it చెయ్యి or చేయి? | correct |
| B9-04 | Nail | *గోరు* | Is it గోరు? | |

## B. Words

| # | Question | Your answer |
|---|---|---|
| B9-05 | What does a man call his wife's older brother: బావ or బావమరిది? | |
| B9-06 | Do you say **అన్నయ్య** to a cousin? | |
`;

const MESSY_REPLY = `Hi! here are my answers

1: ok
2 - yes
3) not sure
B9-05: it is బావ, but also బావమరిది
> 5: skip
9: yes
Thanks a lot
On Mon, 7 Dec ns wrote:
> 1. (row B9-01)
> Is it కొడుకు (short ొ)?
-- 
sent from my phone
7: this is after the signature
`;

describe('review batch reader', () => {
  const batch = parseBatch(BATCH);
  it('finds rows, open state and numbers', () => {
    assert.deepEqual(
      batch.rows.map((r) => [r.id, r.open, r.number]),
      [
        ['B9-01', true, 1],
        ['B9-02', true, 2],
        ['B9-03', false, 0],
        ['B9-04', true, 3],
        ['B9-05', true, 4],
        ['B9-06', true, 5],
      ],
    );
    assert.equal(batch.title, 'Sample batch (test)');
  });
  it('fills only open rows and keeps other lines', () => {
    const after = fillAnswers(
      batch,
      new Map([
        ['B9-01', 'correct'],
        ['B9-03', 'no'],
      ]),
    );
    assert.match(after[batch.rows[0]!.line]!, /\| correct \|$/);
    assert.equal(after[batch.rows[2]!.line], batch.lines[batch.rows[2]!.line]);
    const patch = unifiedPatch('x.md', batch.lines, after);
    assert.match(patch, /^--- a\/x\.md\n\+\+\+ b\/x\.md\n@@ /);
    assert.equal(patch.split('\n').filter((l) => l.startsWith('+|')).length, 1);
  });
});

describe('review email', () => {
  const batch = parseBatch(BATCH);
  it('renders open rows only, with numbers, row IDs and a format hint', () => {
    const [e] = renderEmails(batch, 30);
    assert.ok(e);
    assert.match(e.text, /^Subject: Sample batch \(test\) - part 1 of 1/);
    assert.match(e.text, /\n1\. \(row B9-01\)\n/);
    assert.match(e.text, /\n5\. \(row B9-06\)\n/);
    assert.doesNotMatch(e.text, /B9-03/);
    assert.match(e.text, /3: yes/);
    assert.match(e.text, /Our guess \(we may be wrong\)/);
    assert.doesNotMatch(e.text, /\*/);
  });
  it('puts Telugu text of a labelled cell on its own line', () => {
    const [e] = renderEmails(batch, 30);
    assert.match(e!.text, /Our guess \(we may be wrong\):\n {3}కొడుకు\n/);
  });
  it('splits a long batch into several emails with continuing numbers', () => {
    const emails = renderEmails(batch, 1.5);
    assert.ok(emails.length > 1);
    assert.equal(emails[1]!.first, emails[0]!.last + 1);
    assert.equal(emails.at(-1)!.last, 5);
  });
  it('makes simple HTML: no script, no image, Telugu marked', () => {
    const [e] = renderEmails(batch, 30);
    assert.doesNotMatch(e!.html, /<script|<img|<link|src=/i);
    assert.match(e!.html, /<span lang="te">కొడుకు<\/span>/);
  });
  it('has no email address or phone number', () => {
    const [e] = renderEmails(batch, 30);
    assert.doesNotMatch(e!.text + e!.html, /@|\+?\d{9,}/);
  });
});

describe('review reply parser', () => {
  const batch = parseBatch(BATCH);
  it('normalizes common short answers', () => {
    assert.equal(normalizeAnswer(' OK '), 'correct');
    assert.equal(normalizeAnswer('Yes.'), 'yes');
    assert.equal(normalizeAnswer('skip'), 'skipped');
    assert.equal(normalizeAnswer('Not sure'), 'not sure');
    assert.equal(normalizeAnswer('it is కొడుకు'), 'it is కొడుకు');
  });
  it('reads a messy phone reply', () => {
    const r = parseReply(batch, MESSY_REPLY);
    assert.deepEqual(Object.fromEntries(r.answers), {
      'B9-01': 'correct',
      'B9-02': 'yes',
      'B9-04': 'not sure',
      'B9-05': 'it is బావ, but also బావమరిది',
      'B9-06': 'skipped',
    });
    assert.deepEqual(r.unknown, [{ ref: '9', answer: 'yes' }]);
    assert.deepEqual(r.noAnswer, []);
    const unreadable = r.unreadable.map((u) => u.text);
    assert.ok(unreadable.includes('Hi! here are my answers'));
    assert.ok(unreadable.includes('Thanks a lot'));
    assert.ok(!unreadable.some((t) => t.includes('after the signature')));
  });
  it('reports rows with no answer, and number 3 as the third open row', () => {
    const r = parseReply(batch, '3: not sure\n1: ok');
    assert.equal(r.answers.get('B9-04'), 'not sure');
    assert.deepEqual(r.noAnswer, ['B9-02', 'B9-05', 'B9-06']);
  });
  it('reads a range, a row ID of an answered row, and a duplicate', () => {
    const r = parseReply(batch, '1-2: ok\nB9-03: no\n1: no');
    assert.equal(r.answers.get('B9-02'), 'correct');
    assert.equal(r.answers.get('B9-01'), 'no');
    assert.deepEqual(r.alreadyAnswered, ['B9-03']);
    assert.deepEqual(r.duplicates, ['B9-01']);
  });
  it('reads answers that carry ">" quoting from a forward', () => {
    const r = parseReply(batch, '> > 1: ok\n>2: yes\n> some text');
    assert.equal(r.answers.size, 2);
    assert.equal(r.unreadable.length, 0);
  });
});

describe('review CLIs', () => {
  const dir = mkdtempSync(join(tmpdir(), 'review-'));
  const batchFile = join(dir, 'batch.md');
  const replyFile = join(dir, 'reply.txt');
  writeFileSync(batchFile, BATCH);
  writeFileSync(replyFile, '1: ok\n2: yes\n');
  const src = resolve(import.meta.dirname, '../src/review');
  const run = (script: string, ...args: string[]) =>
    spawnSync(process.execPath, [join(src, script), ...args], { encoding: 'utf8' });

  it('review:email writes .txt and .html files', () => {
    const out = join(dir, 'out');
    const r = run('email-cli.ts', batchFile, '--out', out);
    assert.equal(r.status, 0, r.stderr);
    assert.match(readFileSync(join(out, 'batch-email-1-of-1.txt'), 'utf8'), /^Subject: /);
    assert.match(readFileSync(join(out, 'batch-email-1-of-1.html'), 'utf8'), /<!doctype html>/);
  });
  it('review:parse does not write without --write', () => {
    const r = run('parse-cli.ts', batchFile, replyFile, '--patch');
    assert.equal(r.status, 0, r.stderr);
    assert.equal(readFileSync(batchFile, 'utf8'), BATCH);
    assert.match(r.stdout, /^@@ /m);
    assert.match(r.stdout, /Rows with NO answer/);
  });
  it('review:parse --write fills the file', () => {
    const r = run('parse-cli.ts', batchFile, replyFile, '--write');
    assert.equal(r.status, 0, r.stderr);
    assert.match(readFileSync(batchFile, 'utf8'), /\| correct \|\n\| B9-02 \|.*\| yes \|/);
  });
});
