import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { describe, it } from 'node:test';
import { fillAnswers, parseBatch, unifiedPatch, unsupportedReason } from '../src/review/batch.ts';
import { makeMap, type ReviewMap } from '../src/review/map.ts';
import { renderEmails } from '../src/review/render.ts';
import { normalizeAnswer, parseReply } from '../src/review/reply.ts';

const BATCH = `# Sample batch (test)

**Batch:** 9 · **Reviewer:** ns-1

Please do part A first. Words in **bold** matter.

- M mother
- F father

## A. Spelling

Answer these first. Write ok when the word is right.

| # | Word in list | Our guess | Question | Your answer |
|---|---|---|---|---|
| B9-01 | Son — కోడుకు | *కొడుకు* | Is it కొడుకు (short ొ)? | |
| B9-02 | Cheek — బుగ్గా | *బుగ్గ* | Is the long ా a typo? | |
| B9-03 | Hand | *చెయ్యి* | Is it చెయ్యి or చేయి? | correct |
| B9-04 | Nail | *గోరు* | Is it గోరు? | |

## B. Words

These are about **family**.

| # | Question | Your answer |
|---|---|---|
| B9-05 | What does a man call his wife's older brother: బావ or బావమరిది? | |
| B9-06 | Do you say **అన్నయ్య** to a cousin? | |
`;

const mapOf = (b = BATCH, max = 30): ReviewMap => {
  const batch = parseBatch(b);
  return makeMap('batch.md', b, batch, renderEmails(batch, max));
};
// Numbers: B9-01=1, B9-02=2, B9-04=3, B9-05=4, B9-06=5 (B9-03 is answered).

// The `--\x20` line is the signature marker "-- ". The escape keeps its trailing space safe from the whitespace hook.
const MESSY_REPLY = `Hi! here are my answers

1: ok
2 - yes
3) not sure
B9-05: it is బావ, but also బావమరిది
> 5: skip
9: yes
5 minutes was not enough

On Mon, 7 Dec ns wrote:
> 1. Is it కొడుకు (short ొ)?
--\x20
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
    assert.equal(batch.batchNo, '9');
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
  it('makes a patch with CR at the end of each line for a CRLF file', () => {
    const crlf = parseBatch(BATCH.replace(/\n/g, '\r\n'));
    assert.equal(crlf.eol, '\r\n');
    const patch = unifiedPatch(
      'x.md',
      crlf.lines,
      fillAnswers(crlf, new Map([['B9-01', 'ok']])),
      crlf.eol,
    );
    assert.match(patch, /\n\+\| B9-01 .*\| ok \|\r\n/);
    assert.match(patch, /\n \| B9-02 .*\|\r\n/);
  });
  it('lists table rows with no row ID instead of skipping them silently', () => {
    const b = parseBatch(`${BATCH}\n| Note | Your answer |\n|---|---|\n| Other words | |\n`);
    assert.deepEqual(
      b.skipped.map((s) => s.text),
      ['| Other words | |'],
    );
  });
  it('detects audio batches and tables with two answer columns', () => {
    assert.match(unsupportedReason(parseBatch('**Batch:** A3 · **Reviewer:** ns-1\n'))!, /audio/);
    const two = parseBatch(
      '# T\n\n## S\n\n| # | Q | Your score | Your verdict |\n|---|---|---|---|\n| A1-001 | x | | |\n',
    );
    assert.match(unsupportedReason(two)!, /more than one answer column/);
    assert.equal(unsupportedReason(batch), undefined);
  });
});

describe('review email', () => {
  const batch = parseBatch(BATCH);
  it('renders open rows only, numbered, with no row IDs', () => {
    const [e] = renderEmails(batch, 30);
    assert.ok(e);
    assert.equal(e.subject, 'Telugu review, batch 9, part 1 of 1');
    assert.match(e.text, /^Subject: Telugu review, batch 9, part 1 of 1\n/);
    assert.match(e.text, /\nQuestion 1\nWord in list:\n {3}Son — కోడుకు\n/);
    assert.match(e.text, /\nQuestion 5\nDo you say అన్నయ్య/);
    assert.doesNotMatch(e.text + e.html, /B9-0\d|\(row /);
    assert.doesNotMatch(e.text, /Hand/);
    assert.match(e.text, /Our guess \(we may be wrong\)/);
    assert.doesNotMatch(e.text, /\*/);
  });
  it('copies prose, keeps emphasis as CAPS and keeps list items', () => {
    const [e] = renderEmails(batch, 30);
    assert.match(e!.text, /Please do part A first\. Words in BOLD matter\./);
    assert.match(e!.text, /\n- M mother\n- F father\n/);
    assert.match(
      e!.text,
      /== A\. Spelling ==\n\nAnswer these first\. Write ok when the word is right\./,
    );
    assert.match(e!.text, /These are about FAMILY\./);
    assert.match(e!.text, /Do you say అన్నయ్య to a cousin\?/);
    assert.doesNotMatch(e!.text, /Reviewer|Batch:/);
  });
  it('gives the examples numbers above the part range', () => {
    const [e] = renderEmails(batch, 30);
    assert.match(e!.text, /\n- 90: yes\n- 91: no, it is కొడుకు\n- 92: not sure\n- 93: skip\n/);
    assert.match(e!.html, /<h2>HOW TO ANSWER<\/h2>[\s\S]*<ul>\n<li>90: yes<\/li>/);
  });
  it('keeps the real column name of a "Current value" cell and drops the italics note', () => {
    const b = parseBatch(
      '# T\n\n**Batch:** 4\n\nWords in *italics* are our guesses.\n\n## C\n\n| # | Question | Current value | Your answer |\n|---|---|---|---|\n| B4-01 | Is it x? | *y* | |\n',
    );
    const [e] = renderEmails(b, 30);
    assert.match(e!.text, /Current value: y/);
    assert.doesNotMatch(e!.text, /italics|Our guess/);
  });
  it('writes the email text in NFC', () => {
    const b = parseBatch(
      '# T\n\n**Batch:** 4\n\n## C\n\n| # | Question | Your answer |\n|---|---|---|\n| B4-01 | క\u0C46\u0C56 | |\n',
    );
    const [e] = renderEmails(b, 30);
    assert.ok(e!.text.includes('క\u0C48'));
    assert.ok(!e!.text.includes('\u0C46\u0C56'));
  });
  it('puts Telugu text of a labelled cell on its own line', () => {
    const [e] = renderEmails(batch, 30);
    assert.match(e!.text, /Our guess \(we may be wrong\):\n {3}కొడుకు\n/);
  });
  it('splits a long batch: continuing numbers, the headings repeat in the next part', () => {
    const emails = renderEmails(batch, 1.5);
    assert.deepEqual(
      emails.map((x) => [x.first, x.last]),
      [
        [1, 2],
        [3, 4],
        [5, 5],
      ],
    );
    assert.match(emails[1]!.subject, /part 2 of /);
    const two = emails.find((x) => x.first > 3)!;
    assert.match(two.text, /== B\. Words ==\n\nThese are about FAMILY\./);
    assert.match(two.text, /Please do part A first/);
    assert.match(two.text, /The letters A, B, C and D below are the sections of the whole batch/);
    assert.doesNotMatch(emails[0]!.text, /The letters A, B, C and D/);
    assert.match(two.text, /- 90: yes/);
  });
  it('makes simple HTML: Telugu font stack, large Telugu, no script, no image', () => {
    const [e] = renderEmails(batch, 30);
    assert.doesNotMatch(e!.html, /<script|<img|<link|src=/i);
    assert.match(
      e!.html,
      /<span lang="te" style="[^"]*Noto Sans Telugu[^"]*Nirmala UI[^"]*Gautami[^"]*">కొడుకు<\/span>/,
    );
    assert.match(e!.html, /font-size:1\.2em/);
    assert.match(e!.html, /-webkit-text-size-adjust:100%/);
  });
});

describe('review reply parser', () => {
  const batch = parseBatch(BATCH);
  const map = mapOf();
  it('keeps her words and changes only skip to skipped', () => {
    assert.equal(normalizeAnswer(' OK '), 'OK');
    assert.equal(normalizeAnswer('Yes.'), 'Yes.');
    assert.equal(normalizeAnswer('ok'), 'ok');
    assert.equal(normalizeAnswer('skip'), 'skipped');
    assert.equal(normalizeAnswer('Skip.'), 'skipped');
    assert.equal(normalizeAnswer('it is కొడుకు'), 'it is కొడుకు');
  });
  it('reads a messy phone reply, by map number', () => {
    const r = parseReply(batch, MESSY_REPLY, map);
    assert.deepEqual(Object.fromEntries(r.answers), {
      'B9-01': 'ok',
      'B9-02': 'yes',
      'B9-04': 'not sure',
      'B9-05': 'it is బావ, but also బావమరిది',
    });
    assert.deepEqual(r.unknown, [{ ref: '9', answer: 'yes' }]);
    assert.deepEqual(r.noAnswer, ['B9-06']);
    const unreadable = r.unreadable.map((u) => u.text);
    assert.ok(unreadable.includes('Hi! here are my answers'));
    assert.ok(unreadable.includes('5 minutes was not enough'));
    assert.ok(![...r.answers.values()].some((a) => a.includes('after the signature')));
  });
  it('does not take a prose line that starts with a digit as an answer', () => {
    const r = parseReply(batch, 'Hello\n\n5 minutes was not enough\n1: ok\n', map);
    assert.deepEqual([...r.answers], [['B9-01', 'ok']]);
    assert.deepEqual(
      r.unreadable.map((u) => u.text),
      ['Hello', '5 minutes was not enough'],
    );
  });
  it('reads "4:" with an empty answer as the start of an entry; never joins a line that starts with a digit', () => {
    const r = parseReply(batch, '3：బావమరిది\n4:\nవదిన\n5: మరదలు\nThanks, Amma\n', map);
    assert.equal(r.answers.get('B9-04'), 'బావమరిది');
    assert.equal(r.answers.get('B9-05'), 'వదిన');
    assert.equal(r.answers.get('B9-06'), 'మరదలు Thanks, Amma');
    assert.deepEqual(
      r.check.filter((c) => /several lines/.test(c.reason)).map((c) => c.id),
      ['B9-06'],
    );
    const r2 = parseReply(batch, '1: ok\n2 minutes later\nB9-02 yes\n౩ more\n', map);
    assert.deepEqual([...r2.answers], [['B9-01', 'ok']]);
    assert.equal(r2.unreadable.length, 3);
  });
  it('lists an empty "4:" with no answer line as unreadable', () => {
    const r = parseReply(batch, '4:\n\n5: ok\n', map);
    assert.deepEqual([...r.answers], [['B9-06', 'ok']]);
    assert.deepEqual(r.unreadable, [{ line: 1, text: '4:' }]);
  });
  it('does not read a clock time as an answer', () => {
    const r = parseReply(batch, '8:45 pm\n1: ok\n', map);
    assert.deepEqual([...r.answers], [['B9-01', 'ok']]);
    assert.deepEqual(
      r.unreadable.map((u) => u.text),
      ['8:45 pm'],
    );
  });
  it('lists no-answer rows only for the parts she answered (3-part map)', () => {
    const m3 = mapOf(BATCH, 1.5);
    assert.equal(m3.parts.length, 3);
    const r = parseReply(batch, '3: ok\n', m3);
    assert.deepEqual(r.parts, [2]);
    assert.deepEqual(r.noAnswer, ['B9-05']);
    assert.deepEqual(parseReply(batch, 'B9-01: ok\n', m3).noAnswer, [
      'B9-02',
      'B9-04',
      'B9-05',
      'B9-06',
    ]);
  });
  it('lists rows that are no longer open as already answered and never moves a number', () => {
    // After B9-01 is answered, a count of the open rows would make 1 = B9-02. The map keeps 1 = B9-01.
    const filled = BATCH.replace('| Is it కొడుకు (short ొ)? | |', '| Is it కొడుకు (short ొ)? | ok |');
    const r = parseReply(parseBatch(filled), '1: no\n2: yes\n', map);
    assert.deepEqual(r.alreadyAnswered, ['B9-01']);
    assert.deepEqual([...r.answers], [['B9-02', 'yes']]);
  });
  it('reads part 2 with the map made before part 1 was written', () => {
    const big = parseBatch(BATCH);
    const emails = renderEmails(big, 1.5);
    const m = makeMap('batch.md', BATCH, big, emails);
    const p1 = parseReply(big, '1: ok\n2: ok\n', m);
    assert.deepEqual([...p1.answers.keys()], ['B9-01', 'B9-02']);
    const written = parseBatch(fillAnswers(big, p1.answers).join('\n'));
    const p2 = parseReply(written, '3: no\n4: yes\n', m);
    assert.deepEqual(
      [...p2.answers],
      [
        ['B9-04', 'no'],
        ['B9-05', 'yes'],
      ],
    );
    const again = parseReply(written, '1: ok\n2: ok\n', m);
    assert.equal(again.answers.size, 0);
    assert.deepEqual(again.alreadyAnswered, ['B9-01', 'B9-02']);
  });
  it('reads a range, a row ID of an answered row, and a duplicate', () => {
    const r = parseReply(batch, '1-2: ok\nB9-03: no\n1: no', map);
    assert.equal(r.answers.get('B9-02'), 'ok');
    assert.equal(r.answers.get('B9-01'), 'no');
    assert.deepEqual(r.alreadyAnswered, ['B9-03']);
    assert.deepEqual(r.duplicates, ['B9-01']);
  });
  it('accepts a row ID with a colon, case-insensitive', () => {
    const r = parseReply(batch, 'b9-04: gOru\n', map);
    assert.equal(r.answers.get('B9-04'), 'gOru');
  });
  it('ignores all quoted lines, and everything after an "On ... wrote:" header', () => {
    const r = parseReply(
      batch,
      '> > 1: ok\n>2: yes\n> some text\n3: yes\nOn Mon, 7 Dec 2026 at 10:00, X <x@y>\nwrote:\n4: after\n',
      map,
    );
    assert.deepEqual([...r.answers], [['B9-04', 'yes']]);
    assert.equal(r.quotedIgnored, 3);
    assert.equal(r.unreadable.length, 0);
  });
  it('finds no answers when the email is quoted back, whole and without a header', () => {
    const [e] = renderEmails(batch, 30);
    const quoted = e!.text
      .split('\n')
      .map((l) => `> ${l}`)
      .join('\n');
    const r1 = parseReply(batch, `On Tue, 8 Dec 2026, A wrote:\n${quoted}\n`, map);
    assert.equal(r1.answers.size, 0);
    const r2 = parseReply(batch, `2: yes\n\n${quoted}\n`, map);
    assert.deepEqual([...r2.answers], [['B9-02', 'yes']]);
    // Even unquoted, the examples match no row.
    const r3 = parseReply(batch, e!.text, map);
    assert.equal(r3.answers.size, 0);
  });
  it('reads Telugu digits, the full-width colon, and joins a wrapped answer', () => {
    const r = parseReply(batch, '౧：అవును\n౨: బావ\nఅని అంటారు\n\n౩) కాదు\n', map);
    assert.equal(r.answers.get('B9-01'), 'అవును');
    assert.equal(r.answers.get('B9-02'), 'బావ అని అంటారు');
    assert.equal(r.answers.get('B9-04'), 'కాదు');
    assert.ok(r.check.some((c) => c.id === 'B9-02' && /several lines/.test(c.reason)));
  });
  it('turns Telugu text to NFC', () => {
    const r = parseReply(batch, `1: క\u0C46\u0C56\n`, map);
    assert.equal(r.answers.get('B9-01'), 'క\u0C48');
  });
  it('lists unsure answers and a plain yes to an "or" question under "check"', () => {
    const r = parseReply(batch, '1: I don’t know\n2: not sure\n3: బావ?\n4: ok\n5: yes\n', map);
    assert.deepEqual(
      r.check.map((c) => c.id),
      ['B9-01', 'B9-02', 'B9-04', 'B9-05'],
    );
    assert.equal(r.check.length, 4);
    assert.ok(r.check.find((c) => c.id === 'B9-05' && /or/.test(c.reason)));
    assert.ok(!r.check.some((c) => c.id === 'B9-06'));
  });
  it('handles CRLF and a BOM', () => {
    const r = parseReply(batch, '\uFEFF1: ok\r\n2: no\r\n', map);
    assert.deepEqual(
      [...r.answers],
      [
        ['B9-01', 'ok'],
        ['B9-02', 'no'],
      ],
    );
  });
});

describe('review CLIs', () => {
  const src = resolve(import.meta.dirname, '../src/review');
  const run = (env: Record<string, string>, script: string, ...args: string[]) =>
    spawnSync(process.execPath, [join(src, script), ...args], {
      encoding: 'utf8',
      env: { ...process.env, CLAUDECODE: '', ...env },
    });
  const setup = (batchText = BATCH, name = 'batch.md') => {
    const dir = mkdtempSync(join(tmpdir(), 'review-'));
    const batchFile = join(dir, name);
    const out = join(dir, 'out');
    writeFileSync(batchFile, batchText);
    const r = run({}, 'email-cli.ts', batchFile, '--out', out);
    return { dir, batchFile, out, map: join(out, 'batch-map.json'), email: r };
  };
  const reply = (dir: string, text: string) => {
    const f = join(dir, `reply-${Math.random().toString(36).slice(2)}.txt`);
    writeFileSync(f, text);
    return f;
  };

  it('review:email writes .txt, .html and the map', () => {
    const t = setup();
    assert.equal(t.email.status, 0, t.email.stderr);
    assert.match(readFileSync(join(t.out, 'batch-email-1-of-1.txt'), 'utf8'), /^Subject: /);
    assert.match(readFileSync(join(t.out, 'batch-email-1-of-1.html'), 'utf8'), /<!doctype html>/);
    const map = JSON.parse(readFileSync(t.map, 'utf8')) as ReviewMap;
    assert.equal(map.rows['3'], 'B9-04');
    assert.match(map.batchSha256, /^[0-9a-f]{64}$/);
  });
  it('review:email will not replace a map with different numbers without --force', () => {
    const t = setup();
    writeFileSync(
      t.batchFile,
      BATCH.replace('Is it కొడుకు (short ొ)? | |', 'Is it కొడుకు (short ొ)? | ok |'),
    );
    const r = run({}, 'email-cli.ts', t.batchFile, '--out', t.out);
    assert.equal(r.status, 2);
    assert.match(r.stderr, /--force/);
    assert.equal(run({}, 'email-cli.ts', t.batchFile, '--out', t.out, '--force').status, 0);
  });
  it('review:email refuses audio batches and a folder inside content/', () => {
    const audio = setup(
      '**Batch:** A1 · **Reviewer:** ns-1\n\n| # | Your score |\n|---|---|\n| A1-001 | |\n',
    );
    assert.equal(audio.email.status, 2);
    assert.match(audio.email.stderr, /audio/);
    const t = setup();
    const inContent = run(
      {},
      'email-cli.ts',
      t.batchFile,
      '--out',
      resolve(import.meta.dirname, '../../../content/review/x'),
    );
    assert.equal(inContent.status, 2);
  });
  it('review:parse does not write without --write', () => {
    const t = setup();
    const r = run(
      {},
      'parse-cli.ts',
      t.batchFile,
      reply(t.dir, '1: ok\n2: yes\n'),
      '--map',
      t.map,
      '--patch',
    );
    assert.equal(r.status, 0, r.stderr);
    assert.equal(readFileSync(t.batchFile, 'utf8'), BATCH);
    assert.match(r.stdout, /^@@ /m);
    assert.match(r.stdout, /Rows still open with NO answer/);
  });
  it('review:parse --write fills the file, and a second --write changes nothing', () => {
    const t = setup();
    const f = reply(t.dir, '1: ok\n2: yes\n');
    const r = run({}, 'parse-cli.ts', t.batchFile, f, '--map', t.map, '--write');
    assert.equal(r.status, 0, r.stderr);
    const once = readFileSync(t.batchFile, 'utf8');
    assert.match(once, /\| ok \|\n\| B9-02 \|.*\| yes \|/);
    const r2 = run({}, 'parse-cli.ts', t.batchFile, f, '--map', t.map, '--write');
    assert.equal(r2.status, 0, r2.stderr);
    assert.match(r2.stdout, /Already answered/);
    assert.equal(readFileSync(t.batchFile, 'utf8'), once);
  });
  it('review:parse reads part 2 after part 1 was written', () => {
    const t = setup();
    assert.equal(
      run(
        {},
        'parse-cli.ts',
        t.batchFile,
        reply(t.dir, '1: ok\n2: yes\n'),
        '--map',
        t.map,
        '--write',
      ).status,
      0,
    );
    const r = run(
      {},
      'parse-cli.ts',
      t.batchFile,
      reply(t.dir, '3: gOru\n4: no\n'),
      '--map',
      t.map,
      '--write',
    );
    assert.equal(r.status, 0, r.stderr);
    const text = readFileSync(t.batchFile, 'utf8');
    assert.match(text, /\| B9-04 \|.*\| gOru \|/);
    assert.match(text, /\| B9-05 \|.*\| no \|/);
  });
  it('review:parse refuses --write for an agent (CLAUDECODE)', () => {
    const t = setup();
    const r = run(
      { CLAUDECODE: '1' },
      'parse-cli.ts',
      t.batchFile,
      reply(t.dir, '1: ok\n'),
      '--map',
      t.map,
      '--write',
      '--force',
    );
    assert.equal(r.status, 2);
    assert.match(r.stderr, /human/);
    assert.equal(readFileSync(t.batchFile, 'utf8'), BATCH);
  });
  it('review:parse refuses --write with unreadable lines or duplicates', () => {
    const t = setup();
    for (const text of ['Thanks!\n\n1: ok\n', '1: ok\n1: no\n']) {
      const r = run({}, 'parse-cli.ts', t.batchFile, reply(t.dir, text), '--map', t.map, '--write');
      assert.equal(r.status, 2, text);
    }
    assert.equal(readFileSync(t.batchFile, 'utf8'), BATCH);
  });
  it('review:parse refuses --write when the batch file has uncommitted changes, unless --force', () => {
    const t = setup();
    const git = (...a: string[]) =>
      spawnSync(
        'git',
        ['-c', 'user.name=t', '-c', 'user.email=t@t', '-c', 'commit.gpgsign=false', ...a],
        { cwd: t.dir, encoding: 'utf8' },
      );
    git('init', '-q');
    git('add', 'batch.md');
    assert.equal(git('commit', '-q', '-m', 'x').status, 0);
    writeFileSync(t.batchFile, `${BATCH}\n`);
    const f = reply(t.dir, '1: ok\n');
    const r = run({}, 'parse-cli.ts', t.batchFile, f, '--map', t.map, '--write');
    assert.equal(r.status, 2);
    assert.match(r.stderr, /uncommitted/);
    assert.equal(
      run({}, 'parse-cli.ts', t.batchFile, f, '--map', t.map, '--write', '--force').status,
      0,
    );
  });
  it('review:parse refuses --write for a wrapped answer or an unknown number, unless --force', () => {
    for (const text of ['4: one\ntwo\n', '9: yes\n1: ok\n']) {
      const t = setup();
      const r = run({}, 'parse-cli.ts', t.batchFile, reply(t.dir, text), '--map', t.map, '--write');
      assert.equal(r.status, 2, text);
      assert.equal(readFileSync(t.batchFile, 'utf8'), BATCH);
    }
    const t = setup();
    const f = reply(t.dir, '9: yes\n1: ok\n');
    const args = ['parse-cli.ts', t.batchFile, f, '--map', t.map, '--write', '--force'] as const;
    assert.equal(run({ CLAUDECODE: '1' }, ...args).status, 2);
    assert.equal(run({}, ...args).status, 0);
  });
  it('review:parse warns when the map is for another batch file', () => {
    const t = setup();
    const other = join(t.dir, 'other.md');
    writeFileSync(other, BATCH);
    const r = run({}, 'parse-cli.ts', other, reply(t.dir, '1: ok\n'), '--map', t.map);
    assert.match(r.stdout, /WARNING: this map was made for batch\.md/);
  });
  it('review:parse refuses an audio batch', () => {
    const t = setup();
    const audio = join(t.dir, 'audio.md');
    writeFileSync(audio, '**Batch:** A1 · **Reviewer:** ns-1\n');
    const r = run({}, 'parse-cli.ts', audio, reply(t.dir, '1: ok\n'), '--map', t.map);
    assert.equal(r.status, 2);
    assert.match(r.stderr, /audio/);
  });
  it('review:parse says what is wrong when the map is missing', () => {
    const t = setup();
    const r = run(
      {},
      'parse-cli.ts',
      t.batchFile,
      reply(t.dir, '1: ok\n'),
      '--map',
      join(t.dir, 'nope.json'),
    );
    assert.equal(r.status, 2);
    assert.match(r.stderr, /Cannot read map file/);
  });
  it('review:parse finds a CRLF batch and writes CRLF back', () => {
    const t = setup(BATCH.replace(/\n/g, '\r\n'));
    const r = run(
      {},
      'parse-cli.ts',
      t.batchFile,
      reply(t.dir, '1: ok\r\n'),
      '--map',
      t.map,
      '--write',
    );
    assert.equal(r.status, 0, r.stderr);
    assert.match(readFileSync(t.batchFile, 'utf8'), /\| ok \|\r\n/);
  });
});

const PORTAL = `# Portal batch (test)

**Batch:** 9 · **Reviewer:** ns-1

## A. Words

| # | Question | Why we ask | Category | Choices | Your answer |
|---|---|---|---|---|---|
| B9-01 | Is "aunt" right for అత్త? | Two lists differ. | meaning | yes; no | |
| B9-02 | Which spelling of తాతయ్య do you type? | | main-spelling | thathayya; tatayya | |
| B9-03 | What do you call a ladle? | | open-question | | |
`;

describe('review tools with a portal table (ADR-0008 rule P10)', () => {
  const [email] = renderEmails(parseBatch(PORTAL));

  it('shows the choices as numbered options and hides the category', () => {
    const body = email?.text ?? '';
    assert.match(body, /Why we ask: Two lists differ\.\nChoices:\n {3}\(1\) yes\n {3}\(2\) no\n/);
    assert.match(body, /Choices:\n {3}\(1\) thathayya\n {3}\(2\) tatayya\n/);
    assert.doesNotMatch(body, /Category|main-spelling|open-question/);
    assert.equal(body.match(/^Choices:$/gm)?.length, 2);
    assert.match(body, /Write the words of your choice, not its number/);
    assert.match(body, /You can copy them from the list\./);
    assert.match(body, /^- 90: other: I say something else$/m);
    assert.match(body, /^- 91: no: we say కొడుకు$/m);
    assert.match(body, /^- 91: no: it is కొడుకు$/m);
    assert.doesNotMatch(body, /91: no,/);
    assert.match(email?.html ?? '', /Choices:<\/p>\n<ul [^>]*>\n<li>\(1\) yes<\/li>/);
  });

  it('keeps the "no," example and no "no:" line when no choice is "no"', () => {
    const [other] = renderEmails(parseBatch(PORTAL.replace('| yes; no |', '| yes; maybe |')));
    assert.match(other?.text ?? '', /^- 91: no, it is కొడుకు$/m);
    assert.match(other?.text ?? '', /^- 90: other: /m);
    assert.doesNotMatch(other?.text ?? '', /no: /);
  });

  it('gives no choices text to a batch with no choices', () => {
    const [plain] = renderEmails(parseBatch(BATCH));
    assert.doesNotMatch(plain?.text ?? '', /Choices|numbered choices/);
  });

  it('does not read a copied option line as an answer', () => {
    const batch = parseBatch(PORTAL);
    const map = makeMap('portal.md', PORTAL, batch, renderEmails(batch));
    const reply = parseReply(batch, 'my list:\n\n(1) yes\n(2) no\n\n1: yes\n2: tatayya\n', map);
    assert.deepEqual(
      [...reply.answers],
      [
        ['B9-01', 'yes'],
        ['B9-02', 'tatayya'],
      ],
    );
    assert.match(fillAnswers(batch, reply.answers).join('\n'), /\| meaning \| yes; no \| yes \|$/m);
  });

  it('refuses a row of the category vulgar or audio', () => {
    for (const category of ['vulgar', 'audio']) {
      const batch = parseBatch(PORTAL.replace('| meaning |', `| ${category} |`));
      assert.match(unsupportedReason(batch) ?? '', /audio or vulgar yet \(rows B9-01\)/);
    }
    assert.equal(unsupportedReason(parseBatch(PORTAL)), undefined);
  });
});
