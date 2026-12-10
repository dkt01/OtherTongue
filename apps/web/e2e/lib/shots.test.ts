import { describe, expect, it } from 'vitest';
import { assertLocalUrl, attachOptions, packetMarkdown, parseShotArgs } from './shots';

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
    ['4 routes', ['--bead', 'x', ...['a', 'b', 'c', 'd'].flatMap((r) => ['--route', r])]],
  ])('refuses %s', (_name, args) => {
    expect(() => parseShotArgs(args)).toThrow();
  });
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
