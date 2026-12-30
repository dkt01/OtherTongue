import { describe, expect, it } from 'vitest';
import { courseRows } from '../../src/test/course-fixtures';
import {
  assertKnownLesson,
  assertLocalUrl,
  attachOptions,
  normalizeRoute,
  packetMarkdown,
  parseShotArgs,
  screenNames,
} from './shots';

describe('assertLocalUrl', () => {
  it.each(['http://localhost:4174', 'http://127.0.0.1:4175/script'])('accepts %s', (url) => {
    expect(() => assertLocalUrl(url)).not.toThrow();
  });

  it.each(['https://example.com', 'http://192.0.2.1:4174', 'http://localhost.example.com'])(
    'fails for %s',
    (url) => {
      expect(() => assertLocalUrl(url)).toThrow('localhost');
    },
  );
});

describe('parseShotArgs', () => {
  it('reads the bead and the routes, with or with no leading slash', () => {
    const args = ['--bead', 'OtherTongue-6l7.1', '--route', 'home', '--route', 'script'];
    expect(parseShotArgs([...args, '--route', '/lesson/te-lesson-1'])).toEqual({
      bead: '6l7.1',
      screens: ['/', '/script', '/lesson/te-lesson-1'].map((route) => ({ route, clicks: [] })),
    });
  });

  it('gives each --click to the route before it, in order', () => {
    const lesson = ['--route', 'lesson/te-lesson-1', '--click', 'Start lesson'];
    const args = ['--bead', 'x', ...lesson, ...lesson, '--click', 'Next word', '--route', 'home'];
    expect(parseShotArgs(args).screens).toEqual([
      { route: '/lesson/te-lesson-1', clicks: ['Start lesson'] },
      { route: '/lesson/te-lesson-1', clicks: ['Start lesson', 'Next word'] },
      { route: '/', clicks: [] },
    ]);
  });

  it.each([
    ['no route', ['--bead', 'x']],
    ['no bead', ['--route', 'home']],
    ['a bead that leaves the folder', ['--bead', '..', '--route', 'home']],
    ['another server', ['--bead', 'x', '--route', '//example.com']],
    ['a path that Git Bash changed', ['--bead', 'x', '--route', 'C:/Program Files/Git/script']],
    ['the same route twice', ['--bead', 'x', '--route', 'home', '--route', '/']],
    ['a click before a route', ['--bead', 'x', '--click', 'Start lesson', '--route', 'home']],
    ['a click with no name', ['--bead', 'x', '--route', 'home', '--click', '']],
    [
      'the same clicks twice',
      ['--bead', 'x', ...Array(2).fill(['--route', 'home', '--click', 'a']).flat()],
    ],
    [
      '4 routes',
      ['--bead', 'x', ...['home', 'lessons', 'script', 'lesson/a'].flatMap((r) => ['--route', r])],
    ],
  ])('refuses %s', (_name, args) => {
    expect(() => parseShotArgs(args)).toThrow();
  });
});

describe('screenNames', () => {
  it('numbers the screens of one route', () => {
    const screens = ['/', '/lesson/a', '/lesson/a', '/lesson/a'].map((route) => ({
      route,
      clicks: [],
    }));
    expect(screenNames(screens)).toEqual(['home', 'lesson-a', 'lesson-a-2', 'lesson-a-3']);
  });
});

describe('normalizeRoute', () => {
  it.each([
    'home',
    '/',
    'lessons',
    'lessons/te-lesson-1',
    'script/',
    'script/te-lesson-2',
    'progress',
    '/progress',
    'you',
    'help',
    'privacy',
  ])('accepts %s', (route) => {
    expect(() => normalizeRoute(route)).not.toThrow();
  });

  it.each([
    'scipt',
    'lesson',
    'lessons/a/b',
    'script/A',
    'settings/x',
    'progress/x',
    'home/script',
  ])('fails for the mistyped route %s', (route) => {
    expect(() => normalizeRoute(route)).toThrow('Not a route of the app');
  });
});

describe('assertKnownLesson', () => {
  it.each(['/', '/script', '/lessons/te-lesson-1', '/script/te-lesson-2', '/lesson/te-lesson-1'])(
    'accepts %s',
    (route) => {
      expect(() => assertKnownLesson(route, courseRows)).not.toThrow();
    },
  );

  it.each(['/lessons/te-lesson-9', '/lesson/te-unit-1', '/script/te-lesson-1'])(
    'fails for %s',
    (route) => {
      expect(() => assertKnownLesson(route, courseRows)).toThrow('lesson');
    },
  );
});

describe('the markdown', () => {
  const home = [{ route: '/', clicks: [] }];

  it('says which clicks made a screen, and links its own files', () => {
    const screens = [...home, { route: '/', clicks: ['Start lesson', 'Next word'] }];
    const markdown = packetMarkdown('x', screens);
    expect(markdown).toContain('`/` after: Start lesson, Next word\n');
    expect(markdown).toContain(
      '![/ after Start lesson, Next word, dark theme, phone](scratchpad/x/shots/home-2-dark-phone.png)',
    );
    expect(attachOptions('x', screens)).toContain('scratchpad/x/shots/home-2-light-desktop.png');
  });

  it('keeps brackets and bars of a click name out of the alt text', () => {
    const markdown = packetMarkdown('x', [{ route: '/', clicks: ['Word [1] | (two)'] }]);
    const alt = /!\[([^\n]*?), light theme, phone\]\(/.exec(markdown)?.[1];
    expect(alt).toContain('/ after Word');
    expect(alt).not.toMatch(/[[\]()|]/);
  });

  it('has a 2 by 2 table with alt text, and paths that match the --attach options', () => {
    const markdown = packetMarkdown('x', home);
    expect(markdown).toBe(
      [
        '`/`',
        '',
        '| | Phone 360x800 | Desktop 1280x800 |',
        '| --- | --- | --- |',
        '| Light | ![/, light theme, phone](scratchpad/x/shots/home-light-phone.png) | ![/, light theme, desktop](scratchpad/x/shots/home-light-desktop.png) |',
        '| Dark | ![/, dark theme, phone](scratchpad/x/shots/home-dark-phone.png) | ![/, dark theme, desktop](scratchpad/x/shots/home-dark-desktop.png) |',
        '',
      ].join('\n'),
    );
    const linked = [...markdown.matchAll(/\]\(([^)]+)\)/g)].map((match) => `--attach ${match[1]}`);
    expect(attachOptions('x', home)).toBe(linked.join(' '));
  });
});
