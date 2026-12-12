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
    fails(add('yes'), /new row has empty answer cells.*rule 5/);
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
});
