import { describe, expect, test } from 'vitest';
import { deal, parseShard, testLines, type Suite } from './split.ts';

const spec = (title: string, ...projects: string[]) => ({
  title,
  tests: projects.map((projectName) => ({ projectName })),
});

const files: Suite[] = [
  {
    title: 'a.spec.ts',
    file: 'a.spec.ts',
    specs: [spec('top', 'chromium', 'firefox')],
    suites: [
      {
        title: 'group',
        file: 'a.spec.ts',
        suites: [{ title: 'inner', file: 'a.spec.ts', specs: [spec('deep > one', 'chromium')] }],
      },
    ],
  },
  { title: 'b.spec.ts', file: 'b.spec.ts', specs: [spec('x', 'chromium'), spec('y', 'chromium')] },
];

describe('testLines', () => {
  test('gives one line for each test and project, with the describe titles', () => {
    expect(testLines(files)).toEqual([
      '[chromium] › a.spec.ts › top',
      '[firefox] › a.spec.ts › top',
      '[chromium] › a.spec.ts › group › inner › deep > one',
      '[chromium] › b.spec.ts › x',
      '[chromium] › b.spec.ts › y',
    ]);
  });

  test('refuses a title that holds the separator', () => {
    const bad = [{ title: 'c.spec.ts', file: 'c.spec.ts', specs: [spec('a › b', 'chromium')] }];
    expect(() => testLines(bad)).toThrow('must not contain');
  });

  test.each([' a', 'a ', 'a\nb', 'a\rb'])('refuses the title %j', (title) => {
    const file = 'c.spec.ts';
    const inSpec = [{ title: file, file, specs: [spec(title, 'chromium')] }];
    const inDescribe = [
      { title: file, file, suites: [{ title, file, specs: [spec('x', 'chromium')] }] },
    ];
    expect(() => testLines(inSpec)).toThrow('line break');
    expect(() => testLines(inDescribe)).toThrow('line break');
  });

  test('leaves out the title of an anonymous describe', () => {
    const file = 'c.spec.ts';
    const anonymous = { title: '', file, specs: [spec('x', 'chromium')] };
    expect(testLines([{ title: file, file, suites: [anonymous] }])).toEqual([
      '[chromium] › c.spec.ts › x',
    ]);
  });
});

describe('deal', () => {
  test('puts each line in one shard only, and the sizes differ by 1 at most', () => {
    const lines = Array.from({ length: 23 }, (_, i) => String(i));
    const parts = [1, 2, 3, 4, 5].map((current) => deal(lines, current, 5));
    expect(parts.flat().sort((a, b) => Number(a) - Number(b))).toEqual(lines);
    expect(parts.map((part) => part.length)).toEqual([5, 5, 5, 4, 4]);
  });
});

describe('parseShard', () => {
  test('reads <current>/<total>', () => {
    expect(parseShard('3/7')).toEqual({ current: 3, total: 7 });
  });

  test.each([undefined, '', '0/7', '8/7', '1', '1/0', 'a/b'])('refuses %s', (text) => {
    expect(() => parseShard(text)).toThrow('--shard=');
  });
});
