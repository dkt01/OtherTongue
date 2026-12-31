/** The byline move script and its before and after check (bead OtherTongue-vjtr.6). */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, test } from 'node:test';
import { fixBylines, moveByline } from '../src/bylines/fix.ts';
import { compare } from './base-helpers.ts';
import { FEST, festivalTree } from './festival-helpers.ts';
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

/** Compare with `PUBLISHER` as the one publisher of the move list. */
const check = (edit: (head: Tree) => void, base: (tree: Tree) => void = setup) =>
  compare(edit, base, undefined, undefined, undefined, [PUBLISHER]).errorLines;

/** Move both writers, then apply `edit`, and return the errors of the move check. */
function moved(edit: (head: Tree) => void = () => {}): string[] {
  return check((head) => {
    move(head, ONE);
    move(head, TWO);
    edit(head);
  });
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
    assertError(errors, /te-src-test-two: byline: writer name move: the name "Writer two"/);
  });

  test('every name dropped for the publisher fails', () => {
    const errors = check((head) => {
      rec(head, ONE).author = PUBLISHER;
      rec(head, TWO).author = PUBLISHER;
    });
    assertError(errors, /te-src-test-one: byline: writer name move: the name "Writer one"/);
    assertError(errors, /the name "Writer two".*separate PR/);
  });

  test('one record with its name and URL dropped fails', () => {
    const errors = check((head) => {
      rec(head, ONE).author = PUBLISHER;
      rec(head, ONE).url = null;
    });
    assertError(errors, /te-src-test-one: byline: writer name move: the name "Writer one"/);
    assertError(errors, /te-src-test-one: url: writer name move/);
  });

  test('a changed source_type or an added part_of fails', () => {
    const typed = moved((head) => void (rec(head, ONE).source_type = 'book'));
    assertError(typed, /te-src-test-one: source_type: writer name move/);
    const child = moved((head) => void (rec(head, ONE).part_of = 'te-src-test-two'));
    assertError(child, /te-src-test-one: part_of: writer name move/);
  });

  test('a changed name fails', () => {
    const errors = moved((head) => void (rec(head, TWO).byline = 'Writer 2'));
    assertError(errors, /the name "Writer two"/);
  });

  test('a dropped URL fails', () => {
    const errors = moved((head) => void (rec(head, TWO).url = null));
    assertError(errors, /te-src-test-two: url: writer name move/);
  });

  test('a URL that loses its oldid fails', () => {
    const errors = moved((head) => void (rec(head, ONE).url = 'https://example.org/one'));
    assertError(errors, /te-src-test-one: url: writer name move/);
  });

  for (const field of ['accessed', 'title', 'published', 'locator', 'licence', 'note']) {
    test(`a changed ${field} fails`, () => {
      const value = { accessed: '2026-12-02', published: '2025', licence: 'CC-BY-4.0' }[field];
      const errors = moved((head) => void (rec(head, ONE)[field] = value ?? 'other'));
      assertError(errors, new RegExp(`te-src-test-one: ${field}: writer name move`));
    });
  }

  test('an added, removed or renamed source fails', () => {
    const added = moved((head) => void head.set(file('new'), source('new')));
    assertError(added, /te-src-test-new: id: writer name move: a move must not add/);
    const removed = check((head) => {
      move(head, ONE);
      head.delete(TWO);
    });
    assertError(removed, /te-src-test-two: id: writer name move: .*removed or renamed/);
  });

  test('a changed citation fails', () => {
    const errors = moved((head) => {
      const tinu = rec(head, 'te/lexemes/te-tinu.json');
      tinu.sources = [{ source: 'te-src-test-one' }];
      tinu.revision = 2;
    });
    assertError(errors, /te-tinu: sources: writer name move: a move must not change a citation/);
  });

  for (const [folder, path, list] of [
    ['notes', FEST.harvestNote, (record: Json) => record],
    ['festivals', FEST.harvest, (record: Json) => (record.dates as Json[])[0] as Json],
  ] as const) {
    test(`a changed citation in ${folder} fails`, () => {
      const errors = compare(
        (head) => {
          move(head, ONE);
          list(rec(head, path)).sources = [{ source: 'te-src-test-one' }];
        },
        setup,
        undefined,
        festivalTree,
        undefined,
        [PUBLISHER],
      ).errorLines;
      assertError(errors, /: sources\S*: writer name move: a move must not change a citation/);
    });
  }

  test('a change that moves no name can add, edit and remove', () => {
    const errors = check((head) => {
      head.set(file('new'), source('new'));
      rec(head, ONE).url = 'https://example.org/other';
      delete rec(head, TWO).author;
    });
    assert.deepEqual(errors, []);
  });

  test('the removal of a byline on request passes', () => {
    const errors = check(
      (head) => void delete rec(head, ONE).byline,
      (base) => {
        setup(base);
        move(base, ONE);
      },
    );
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

  test('it rejects a record with no author', () => {
    const record = source('one');
    delete record.author;
    assert.throws(() => moveByline(record, PUBLISHER), /no author to move/);
  });

  test('it rejects a record whose byline differs from its author', () => {
    const record = { ...source('one'), byline: 'Other writer' };
    assert.throws(() => moveByline(record, PUBLISHER), /byline that differs/);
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
