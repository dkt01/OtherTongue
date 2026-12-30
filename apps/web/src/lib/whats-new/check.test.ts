import { describe, expect, it } from 'vitest';
import { releaseFileErrors } from './check';
import releases from './releases.json';

const items = ['The app has a new look.', 'You can type the right answer.'];
const entry = (version: string, over: Record<string, unknown> = {}) => ({
  version,
  items,
  ...over,
});
const withItem = (item: unknown) => [entry('0.1.0', { items: [items[0], item] })];

describe('releases.json', () => {
  it('keeps the rules of the spec', () => {
    expect(releaseFileErrors(releases)).toEqual([]);
  });
});

describe('releaseFileErrors', () => {
  it.each([
    ['an empty file', []],
    [
      'entries in order, newest first',
      [entry('0.1.0'), entry('0.1.0-alpha.10'), entry('0.1.0-alpha.3')],
    ],
    ['5 items', [entry('0.1.0', { items: Array(5).fill(items[0]) })]],
    ['an item of 140 characters', withItem(`A${'a'.repeat(138)}.`)],
    ['the allowed characters', withItem(`A 1, b: c; d' "e" (f)! g? 50% h/i - j.`)],
  ])('takes %s', (_name, data) => {
    expect(releaseFileErrors(data)).toEqual([]);
  });

  it.each([
    ['an object as the file', 'is not a list', {}],
    ['a text as an entry', 'is not an object', ['0.1.0']],
    ['null as an entry', 'is not an object', [null]],
    ['an extra field', 'has the field "title"', [entry('0.1.0', { title: 'News' })]],
    ['a version with v', 'no correct version', [entry('v0.1.0')]],
    ['a version with 2 parts', 'no correct version', [entry('0.1')]],
    ['no version', 'no correct version', [{ items }]],
    [
      'alpha.10 below alpha.3',
      'is not lower than',
      [entry('0.1.0-alpha.3'), entry('0.1.0-alpha.10')],
    ],
    ['a release below its alpha', 'is not lower than', [entry('0.1.0-alpha.3'), entry('0.1.0')]],
    ['a version twice', 'is not lower than', [entry('0.1.0'), entry('0.1.0')]],
    ['1 item', '2 to 5 items', [entry('0.1.0', { items: [items[0]] })]],
    ['6 items', '2 to 5 items', [entry('0.1.0', { items: Array(6).fill(items[0]) })]],
    ['no items', '2 to 5 items', [{ version: '0.1.0' }]],
    ['a number as an item', 'is not a text', withItem(1)],
    ['141 characters', 'more than 140 characters', withItem(`A${'a'.repeat(139)}.`)],
    ['no capital', 'plain characters', withItem('the text has no capital.')],
    ['no period', 'plain characters', withItem('The text has no period')],
    ['stars', 'plain characters', withItem('The text has *stars*.')],
    ['a line break', 'plain characters', withItem('The text has a\nline break.')],
    ['a Telugu letter', 'plain characters', withItem('The letter అ is here.')],
    ['a double space', 'two spaces', withItem('Two  spaces.')],
    ['an https address', 'web address', withItem('Read https://example.com/a now.')],
    ['a www address', 'web address', withItem('Read WWW.example.com now.')],
  ])('reports %s', (_case, message, data) => {
    expect(releaseFileErrors(data)).toEqual([expect.stringContaining(message)]);
  });

  it('reports each bad item of each entry', () => {
    const bad = [entry('0.1.0', { items: ['no capital.', 'No period'] }), entry('bad')];
    expect(releaseFileErrors(bad)).toHaveLength(3);
  });
});
