/** The byline move script and its before and after check (bead OtherTongue-vjtr.6). */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, test } from 'node:test';
import { fixBylines, moveByline } from '../src/bylines/fix.ts';
import { compare } from './base-helpers.ts';
import { rec, writeTree } from './helpers.ts';
import type { Json, Tree } from './helpers.ts';

const source = (name: string): Json => ({
  schema_version: 1,
  type: 'source',
  id: `te-src-test-${name}`,
  language: 'te',
  source_type: 'website',
  title: `Page ${name}`,
  url: `https://example.org/${name}?oldid=1`,
  accessed: '2026-12-01',
  published: '2026-11',
  author: `Writer ${name}`,
  locator: 'section 1',
  licence: 'all-rights-reserved',
  note: 'A note.',
});

const file = (name: string) => `te/sources/te-src-test-${name}.json`;
const ONE = file('one');
const TWO = file('two');
const PUBLISHER = 'Example Press';

const setup = (tree: Tree) => {
  tree.set(ONE, source('one'));
  tree.set(TWO, source('two'));
};

const move = (tree: Tree, path: string) =>
  void tree.set(path, moveByline(rec(tree, path), PUBLISHER) as Json);

/** Move both writers, then apply `edit`, and return the errors of the move check. */
function moved(edit: (head: Tree) => void = () => {}): string[] {
  return compare((head) => {
    move(head, ONE);
    move(head, TWO);
    edit(head);
  }, setup).errorLines;
}

const assertError = (errors: string[], pattern: RegExp) =>
  assert.ok(
    errors.some((line) => pattern.test(line)),
    errors.join('\n'),
  );

describe('byline move check', () => {
  test('a move of the writer names passes', () => {
    assert.deepEqual(moved(), []);
  });

  test('a dropped name fails', () => {
    const errors = moved((head) => void delete rec(head, TWO).byline);
    assertError(errors, /te-src-test-two: byline: byline move: the name "Writer two"/);
  });

  test('a changed name fails', () => {
    const errors = moved((head) => void (rec(head, TWO).byline = 'Writer 2'));
    assertError(errors, /the name "Writer two"/);
  });

  test('a dropped URL fails', () => {
    const errors = moved((head) => void (rec(head, TWO).url = null));
    assertError(errors, /te-src-test-two: url: byline move/);
  });

  test('a URL that loses its oldid fails', () => {
    const errors = moved((head) => void (rec(head, ONE).url = 'https://example.org/one'));
    assertError(errors, /te-src-test-one: url: byline move/);
  });

  for (const field of ['accessed', 'title', 'published', 'locator', 'licence', 'note']) {
    test(`a changed ${field} fails`, () => {
      const value = { accessed: '2026-12-02', published: '2025', licence: 'CC-BY-4.0' }[field];
      const errors = moved((head) => void (rec(head, ONE)[field] = value ?? 'other'));
      assertError(errors, new RegExp(`te-src-test-one: ${field}: byline move`));
    });
  }

  test('an added, removed or renamed source fails', () => {
    const added = moved((head) => void head.set(file('new'), source('new')));
    assertError(added, /te-src-test-new: id: byline move: a move must not add/);
    const removed = compare((head) => {
      move(head, ONE);
      head.delete(TWO);
    }, setup).errorLines;
    assertError(removed, /te-src-test-two: id: byline move: .*removed or renamed/);
  });

  test('a changed citation fails', () => {
    const errors = moved((head) => {
      const tinu = rec(head, 'te/lexemes/te-tinu.json');
      tinu.sources = [{ source: 'te-src-test-one' }];
      tinu.revision = 2;
    });
    assertError(errors, /te-tinu: sources: byline move: a move must not change a citation/);
  });

  test('a change that moves no name can add, edit and remove', () => {
    const errors = compare((head) => {
      head.set(file('new'), source('new'));
      rec(head, ONE).url = 'https://example.org/other';
      delete rec(head, TWO).author;
    }, setup).errorLines;
    assert.deepEqual(errors, []);
  });

  test('the removal of a byline on request passes', () => {
    const errors = compare(
      (head) => void delete rec(head, ONE).byline,
      (base) => {
        setup(base);
        move(base, ONE);
      },
    ).errorLines;
    assert.deepEqual(errors, []);
  });
});

describe('byline move script', () => {
  test('it puts byline after author and keeps the other fields', () => {
    const next = moveByline(source('one'), PUBLISHER) as Json;
    assert.equal(next.author, PUBLISHER);
    assert.equal(next.byline, 'Writer one');
    const keys = Object.keys(source('one'));
    keys.splice(keys.indexOf('author') + 1, 0, 'byline');
    assert.deepEqual(Object.keys(next), keys);
  });

  test('it changes only the listed records, and a second run changes nothing', () => {
    const tree: Tree = new Map();
    setup(tree);
    const root = writeTree(tree);
    const text = (path: string) => readFileSync(join(root, path), 'utf8');
    const other = text(TWO);
    const moves = { [PUBLISHER]: ['te-src-test-one'] };
    assert.deepEqual(fixBylines(root, moves), [ONE]);
    const first = text(ONE);
    assert.deepEqual(fixBylines(root, moves), []);
    assert.equal(text(ONE), first);
    assert.equal(text(TWO), other);
  });

  test('it writes nothing when a listed record cannot be moved', () => {
    const tree: Tree = new Map();
    setup(tree);
    const root = writeTree(tree);
    const before = readFileSync(join(root, ONE), 'utf8');
    const moves = { [PUBLISHER]: ['te-src-test-one', 'te-src-test-missing'] };
    assert.throws(() => fixBylines(root, moves), /te-src-test-missing/);
    assert.equal(readFileSync(join(root, ONE), 'utf8'), before);
  });
});
