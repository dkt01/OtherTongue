/** Batch file change rules 1, 2 and 5 against a base (ADR-0008 section 10, bead OtherTongue-i3w.56). */
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { compare } from './base-helpers.ts';
import type { Tree } from './helpers.ts';

const B1 = 'review/2026-12-05-seed-batch.md';
const B2 = 'review/2026-12-06-batch2.md';
const text = (tree: Tree, p: string) => tree.get(p) as string;
/** Replace `from` with `to` once in a batch file of the head. */
const swap = (p: string, from: string | RegExp, to: string) => (head: Tree) => {
  const old = text(head, p);
  const next = old.replace(from, to);
  assert.notEqual(next, old, `the test text "${String(from)}" is not in ${p}`);
  head.set(p, next);
};
const fails = (edit: (head: Tree) => void, pattern: RegExp, setup?: (base: Tree) => void) => {
  const { errorLines } = compare(edit, setup);
  assert.ok(
    errorLines.some((l) => pattern.test(l)),
    `no error matches ${pattern}:\n${errorLines.join('\n')}`,
  );
};
const passes = (edit: (head: Tree) => void, setup?: (base: Tree) => void) =>
  assert.deepEqual(compare(edit, setup).errorLines, []);

describe('batch file change rules against the base', () => {
  test('the current content passes', () => passes(() => {}));

  test('formatting alone is not a change', () =>
    passes(swap(B2, '| B2-01a | In general', '|   B2-01a   |  In  general')));

  test('a base file is not deleted', () =>
    fails((head) => void head.delete(B2), /batch file of the base is not deleted/));

  test('rule 1: a Reviewer line of the base does not change', () => {
    fails(swap(B1, '**Reviewer:** ns-1', '**Reviewer:** ns-2'), /Reviewer:\*\* line.*rule 1/);
    passes(swap(B1, '**Date:** 2026-12-05', '**Date:** 2026-12-07'));
  });

  test('rule 1: a Batch line of the base does not change (no repair here)', () =>
    fails(swap(B1, '**Batch:** 1', '**Batch:** 7'), /Batch:\*\* line.*rule 1/));

  test('rule 1: a base file that lacks a line can add it once', () => {
    const drop = (base: Tree) =>
      base.set(B1, text(base, B1).replace(/\*\*Reviewer:\*\* ns-1\n/, ''));
    passes(swap(B1, '**Batch:** 1', '**Batch:** 1\n\n**Reviewer:** ns-1'), drop);
  });

  test('rule 2: a new row uses the B<n>- form, not the short form', () => {
    const row = '| A99 | New | x | y | |\n';
    fails(swap(B1, /(\| A1 \|)/, `${row}$1`), /new row uses the B<n>- form.*A99.*rule 2/);
  });

  test('rule 5: a row of the base is not removed, and its ID does not change', () => {
    fails(swap(B2, /^\| B2-01a \|.*\n/m, ''), /B2-01a.*removed.*rule 5/);
    fails(swap(B2, '| B2-01a |', '| B2-01z |'), /B2-01a.*removed.*rule 5/);
  });

  test('rule 5: a header row of the base does not change', () =>
    fails(
      swap(
        B2,
        '| # | Situation | Question | Your answer |',
        '| # | Situation | Question | Answer |',
      ),
      /header row of a table of the base does not change/,
    ));

  test('rule 5: a new row has empty answer cells', () => {
    const add = (answer: string) =>
      swap(B2, /(\| B2-01a \|)/, `| B2-30 | Sit | Q | ${answer} |\n$1`);
    passes(add(''));
    fails(add('yes'), /new row has an answer; its answer cells must be empty.*rule 5/);
  });

  test('rule 5: filling an open row fills every answer cell, and nothing else', () => {
    passes(swap(B2, /^(\| B2-01a \|.*\|) \|$/m, '$1 both |'));
    fails(swap(B2, /^(\| B2-01a \| )In general/m, '$1Always'), /not an answer cell.*rule 5/);
  });

  test('rule 5: a row with only some of its answer cells filled is an error', () => {
    const two = (base: Tree) =>
      base.set(
        B2,
        `${text(base, B2)}\n| # | Q | Your A | Your B |\n|---|---|---|---|\n| B2-40 | q | | |\n`,
      );
    const fill = (a: string, b: string) => (head: Tree) =>
      head.set(B2, text(head, B2).replace('| B2-40 | q | | |', `| B2-40 | q | ${a} | ${b} |`));
    assert.deepEqual(compare(fill('yes', 'no'), two).errorLines, []);
    fails(fill('yes', ''), /fills every answer cell.*rule 5/, two);
  });

  test('rule 5: a frozen row has no changed cell', () =>
    fails(swap(B1, /^(\| A1 \|.*\|) correct \|$/m, '$1 wrong |'), /A1.*frozen.*rule 5/));

  test('rule 5: a table of the base is not removed', () => {
    const two = (base: Tree) =>
      base.set(B2, `${text(base, B2)}\n| # | Q | Your A |\n|---|---|---|\n| B2-40 | q | |\n`);
    const cut = (head: Tree) =>
      head.set(B2, text(head, B2).replace(/\n\| # \| Q \| Your A \|[\s\S]*$/, '\n'));
    fails(cut, /table of a batch file of the base is removed.*rule 5/, two);
  });

  test('rule 5: a row of the base is not moved to another table', () => {
    const two = (base: Tree) =>
      base.set(
        B2,
        `${text(base, B2)}\n| # | Q | Your A |\n|---|---|---|\n| B2-40 | q | |\n\n| # | Q | Your A |\n|---|---|---|\n| B2-41 | q | |\n`,
      );
    const move = (head: Tree) =>
      head.set(
        B2,
        text(head, B2)
          .replace('| B2-41 | q | |', '| B2-40 | q | |')
          .replace('| B2-40 | q | |\n\n', '| B2-41 | q | |\n\n'),
      );
    fails(move, /B2-4[01].*another table|B2-4[01].*removed from table/, two);
  });

  test('rule 5: the number of cells of a row does not change', () =>
    fails(swap(B2, /^(\| B2-01a \|.*\|) \|$/m, '$1 | extra |'), /number of cells of row B2-01a/));

  test('rule 5: an open row that lacks its last empty cell can be filled', () => {
    const short = (base: Tree) =>
      base.set(B2, text(base, B2).replace(/^(\| B2-01a \|.*\|) \|$/m, '$1'));
    passes(swap(B2, /^(\| B2-01a \|.*\|)$/m, '$1 both |'), short);
  });

  test('rule 5: a new batch file has open rows only', () => {
    const file = (answer: string) => (head: Tree) =>
      head.set(
        'review/2026-12-09-batch3.md',
        `**Batch:** 3\n**Reviewer:** ns-1\n\n| # | Question | Your answer |\n|---|---|---|\n| B3-01 | q | ${answer} |\n`,
      );
    passes(file(''));
    fails(file('yes'), /new row has an answer.*rule 5/);
  });

  test('an audio batch file of the base is skipped', () => {
    const audio = (batch: string, row: string) =>
      `**Batch:** ${batch}\n**Reviewer:** ns-1\n\n| Row | Your verdict |\n|---|---|\n${row}\n`;
    const file = 'review/2026-12-10-audio.md';
    const { errorLines } = compare(
      (head) => head.set(file, audio('A8', '')),
      (base) => base.set(file, audio('A9', '| A9-001 | approve |')),
    );
    assert.deepEqual(
      errorLines.filter((l) => /batch file rule [125]\)/.test(l)),
      [],
    );
  });
});
