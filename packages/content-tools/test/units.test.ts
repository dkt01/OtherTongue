import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { isValidAnswer, parseBatch, rowIdFits } from '../src/batches.ts';
import {
  hasProvisionalPrefix,
  normalFormProblems,
  parsePath,
  sexProblems,
} from '../src/kinpath.ts';
import {
  disallowedScriptChars,
  findForbidden,
  hasBadSpacing,
  isCasualRomanization,
  isNfc,
  normalizeLatin,
  teluguLetters,
} from '../src/lang-te-text-stub.ts';
import { findQuoteKey, hostDenied, regionNoteProblem } from '../src/check-sources.ts';
import { repoRoot, validTree, writeTree } from './helpers.ts';

describe('text helpers (stand-in for @othertongue/lang-te/text)', () => {
  it('isNfc', () => {
    assert.equal(isNfc('కన్ను'), true);
    assert.equal(isNfc(String.fromCodePoint(0x0c46, 0x0c56)), false);
  });

  it('findForbidden names each character once', () => {
    const s = String.fromCodePoint(0x200b, 0x200b, 0xfeff, 0x200e, 0x200f, 0xad);
    assert.equal(findForbidden(s).length, 5);
    assert.deepEqual(findForbidden('కన్ను'), []);
  });

  it('hasBadSpacing', () => {
    assert.equal(hasBadSpacing(' a'), true);
    assert.equal(hasBadSpacing('a '), true);
    assert.equal(hasBadSpacing('a  b'), true);
    assert.equal(hasBadSpacing('a b'), false);
  });

  it('disallowedScriptChars by field kind', () => {
    assert.deepEqual(disallowedScriptChars('కన్ను', 'word'), []);
    assert.deepEqual(disallowedScriptChars('కన్ను.', 'word'), ['.']);
    assert.deepEqual(disallowedScriptChars('కన్ను.,?!', 'sentence'), []);
    assert.deepEqual(disallowedScriptChars('కన్ను-', 'sentence'), ['-']);
    assert.deepEqual(disallowedScriptChars('కన్ను-.', 'tts'), []);
  });

  it('teluguLetters keeps the Telugu block only', () => {
    assert.equal(teluguLetters('కన్ను, x-'), 'కన్ను');
  });

  it('normalizeLatin follows keyboard spec 6.4', () => {
    assert.equal(normalizeLatin("Kan-nu's"), 'kannus');
    assert.equal(normalizeLatin('kann' + String.fromCodePoint(0x75, 0x304)), 'kannu');
    assert.equal(normalizeLatin('kannu'), normalizeLatin(normalizeLatin('kannu')));
  });

  it('isCasualRomanization', () => {
    assert.equal(isCasualRomanization("kan-nu x'"), true);
    assert.equal(isCasualRomanization('Kannu'), false);
    assert.equal(isCasualRomanization(''), false);
  });
});

describe('kin path grammar (kinship spec section 2)', () => {
  const parses = (p: string) => parsePath(p).ok;

  it('accepts the grammar of section 2.2', () => {
    for (const p of ['M', 'F.yB', 'M.eZ.H', 'W.eZ', 'M.B.D', 'eB', 'yZ', 'S', 'D']) {
      assert.equal(parses(p), true, p);
    }
  });

  it('rejects what is not in the grammar', () => {
    for (const p of ['', 'm', 'B.', '.B', 'B..Z', 'eM', 'eF', 'eS', 'yD', 'xB', 'eeB', 'B Z']) {
      assert.equal(parses(p), false, p);
    }
  });

  it('normal form', () => {
    const steps = (p: string) => (parsePath(p) as { ok: true; steps: never[] }).steps;
    assert.deepEqual(normalFormProblems(steps('M.B')), []);
    for (const p of ['F.W', 'M.H', 'W.H', 'H.W', 'M.S', 'F.D']) {
      assert.equal(normalFormProblems(steps(p)).length, 1, p);
    }
  });

  it('sex of W and H steps', () => {
    const steps = (p: string) => (parsePath(p) as { ok: true; steps: never[] }).steps;
    assert.deepEqual(sexProblems(steps('W.eB'), 'male'), []);
    assert.deepEqual(sexProblems(steps('H.eB'), 'female'), []);
    assert.equal(sexProblems(steps('W.eB'), 'any').length, 1);
    assert.equal(sexProblems(steps('F.W'), 'any').length, 0);
    assert.equal(sexProblems(steps('M.eZ.H'), 'any').length, 0);
    assert.equal(sexProblems(steps('M.W'), 'male').length, 1);
  });

  it('provisional prefix: a prefixed sibling right after W or H', () => {
    const steps = (p: string) => (parsePath(p) as { ok: true; steps: never[] }).steps;
    assert.equal(hasProvisionalPrefix(steps('W.eB')), true);
    assert.equal(hasProvisionalPrefix(steps('H.yZ')), true);
    assert.equal(hasProvisionalPrefix(steps('W.B')), false);
    assert.equal(hasProvisionalPrefix(steps('F.yB')), false);
    assert.equal(hasProvisionalPrefix(steps('eB')), false);
  });
});

describe('batch file parser (ADR-0008 section 10, batch file rules)', () => {
  const file = (rows: string) =>
    [
      '# Title',
      '',
      '**Batch:** 3',
      '',
      '**Reviewer:** ns-1',
      '',
      '| # | Question | Your answer |',
      '|---|---|---|',
      rows,
    ].join('\n');

  it('valid answers: trim, lower case, one trailing dot', () => {
    for (const a of ['yes', ' Yes. ', 'no, it is X', 'both are used']) {
      assert.equal(isValidAnswer(a), true, a);
    }
    for (const a of ['', '  ', 'not sure', 'Not sure.', 'unknown', 'skipped', '?', '-', ' - ']) {
      assert.equal(isValidAnswer(a), false, a);
    }
  });

  it('reads the header lines and the rows', () => {
    const { file: f, problems } = parseBatch(
      'b3',
      'review/b3.md',
      file('| B3-01 | q | yes |\n| B3-02a | q | |\n| B3-103 | q | not sure |'),
    );
    assert.deepEqual(problems, []);
    assert.equal(f.batch, '3');
    assert.equal(f.reviewer, 'ns-1');
    assert.equal(f.rows.get('B3-01')?.answered, true);
    assert.equal(f.rows.get('B3-02a')?.answered, false);
    assert.equal(f.rows.get('B3-103')?.answered, false);
  });

  it('a row with two answer cells needs both', () => {
    const text = [
      '**Batch:** 3',
      '**Reviewer:** ns-1',
      '',
      '| # | Correct? / Your answer | Your word |',
      '|---|---|---|',
      '| B3-01 | yes | - |',
      '| B3-02 | yes | word |',
    ].join('\n');
    const { file: f } = parseBatch('b3', 'review/b3.md', text);
    assert.equal(f.rows.get('B3-01')?.answered, false);
    assert.equal(f.rows.get('B3-02')?.answered, true);
  });

  it('a table with no answer column is not a question table', () => {
    const text = '**Batch:** 3\n**Reviewer:** ns-1\n\n| Word | Meaning |\n|---|---|\n| X1 | y |\n';
    const { file: f, problems } = parseBatch('b3', 'review/b3.md', text);
    assert.equal(f.rows.size, 0);
    assert.deepEqual(problems, []);
  });

  it('header lines: missing, repeated, or after the first table', () => {
    let { problems } = parseBatch('b', 'r', '| # | Your answer |\n|---|---|\n| B1-01 | x |');
    assert.equal(problems.filter((p) => /missing header line/.test(p.problem)).length, 2);
    ({ problems } = parseBatch(
      'b',
      'r',
      '**Batch:** 1\n**Batch:** 1\n**Reviewer:** ns-1\n| # | Your answer |\n|---|---|\n| B1-01 | x |',
    ));
    assert.ok(problems.some((p) => /appears 2 times/.test(p.problem)));
    ({ problems } = parseBatch(
      'b',
      'r',
      '| # | Your answer |\n|---|---|\n| B1-01 | x |\n\n**Batch:** 1\n**Reviewer:** ns-1',
    ));
    assert.ok(problems.some((p) => /missing header line/.test(p.problem)));
  });

  it('row ID forms', () => {
    assert.equal(rowIdFits('B2-01', '2'), true);
    assert.equal(rowIdFits('B2-01b', '2'), true);
    assert.equal(rowIdFits('B2-107', '2'), true);
    assert.equal(rowIdFits('B3-01', '2'), false);
    assert.equal(rowIdFits('B2-1', '2'), false);
    assert.equal(rowIdFits('D8', '1'), true);
    assert.equal(rowIdFits('D8', '2'), true);
    assert.equal(rowIdFits('D8', '3'), false, 'the short form is for batch 1 and 2 only');
    assert.equal(rowIdFits('A1-001', 'A1'), true);
    assert.equal(rowIdFits('B1-01', 'A1'), false);
  });

  it('a row ID twice in one file', () => {
    const { problems } = parseBatch('b3', 'r', file('| B3-01 | q | |\n| B3-01 | q | |'));
    assert.ok(problems.some((p) => /appears twice/.test(p.problem)));
  });

  it('a bad batch number and a bad reviewer', () => {
    const { problems } = parseBatch(
      'b',
      'r',
      '**Batch:** two\n**Reviewer:** Dr Rao\n\n| # | Your answer |\n|---|---|\n',
    );
    assert.ok(problems.some((p) => p.field === 'batch'));
    assert.ok(problems.some((p) => p.field === 'reviewer'));
  });
});

describe('source helpers', () => {
  it('findQuoteKey finds a key at any depth', () => {
    assert.equal(findQuoteKey({ a: 1 }), null);
    assert.equal(findQuoteKey({ quote: 'x' }), 'quote');
    assert.equal(findQuoteKey({ sources: [{ a: 1 }, { quote: 'x' }] }), 'sources[1].quote');
    assert.equal(findQuoteKey({ note: 'the quote is here' }), null);
  });

  it('hostDenied matches a host and its subdomains', () => {
    assert.equal(hostDenied('https://wa.me/1'), 'wa.me');
    assert.equal(hostDenied('https://www.movierulz.com/x'), 'movierulz.com');
    assert.equal(hostDenied('https://te.wiktionary.org/x'), null);
    assert.equal(hostDenied('https://notwa.me/x'), null);
    assert.equal(hostDenied('not a url'), null);
  });

  it('regionNoteProblem', () => {
    assert.equal(regionNoteProblem('rare in Telangana'), null);
    assert.match(regionNoteProblem('a Krishna district word') ?? '', /district/);
    assert.match(regionNoteProblem('heard in Warangal') ?? '', /warangal/);
  });
});

describe('command line summary', () => {
  const cli = join(repoRoot, 'packages/content-tools/src/cli.ts');

  it('prints the counts by state, type and tag, and the warnings', () => {
    const r = spawnSync(process.execPath, [cli, '--root', writeTree(validTree())], {
      encoding: 'utf8',
      env: { ...process.env, NODE_NO_WARNINGS: '1' },
    });
    assert.equal(r.status, 0, r.stderr);
    assert.match(r.stdout, /^Entries: 5$/m);
    assert.match(r.stdout, /^By state: draft 3, agent-checked 2$/m);
    assert.match(r.stdout, /^By type: example 1, kin-rule 1, language 1, lexeme 3, source 2$/m);
    assert.match(r.stdout, /^By tag: body 1, food 2, verbs 1, \(no tag\) 1$/m);
    assert.match(r.stdout, /0 error\(s\), 1 warning\(s\)\.$/m);
    assert.match(r.stderr, /^warning: te\/kin\/te-kin-bava-w-eb\.json/m);
  });
});
