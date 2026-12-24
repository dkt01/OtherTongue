import { describe, expect, it } from 'vitest';
import { courseRows } from '../../src/test/course-fixtures';
import {
  assertKnownLesson,
  assertLocalUrl,
  attachOptions,
  normalizeRoute,
  packetMarkdown,
  parseShotArgs,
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
      routes: ['/', '/script', '/lesson/te-lesson-1'],
    });
  });

  it.each([
    ['no route', ['--bead', 'x']],
    ['no bead', ['--route', 'home']],
    ['a bead that leaves the folder', ['--bead', '..', '--route', 'home']],
    ['another server', ['--bead', 'x', '--route', '//example.com']],
    ['a path that Git Bash changed', ['--bead', 'x', '--route', 'C:/Program Files/Git/script']],
    ['the same route twice', ['--bead', 'x', '--route', 'home', '--route', '/']],
    [
      '4 routes',
      ['--bead', 'x', ...['home', 'lessons', 'script', 'lesson/a'].flatMap((r) => ['--route', r])],
    ],
  ])('refuses %s', (_name, args) => {
    expect(() => parseShotArgs(args)).toThrow();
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
  it('has a 2 by 2 table with alt text, and paths that match the --attach options', () => {
    const markdown = packetMarkdown('x', ['/']);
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
    expect(attachOptions('x', ['/'])).toBe(linked.join(' '));
  });
});
