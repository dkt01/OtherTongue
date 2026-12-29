import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { test } from 'node:test';
import { WIDTH, view } from './mockup-view.mjs';

const root = new URL('../', import.meta.url);
const read = (path) => readFileSync(new URL(path, root));

test('a long line becomes short lines, and no character is lost', () => {
  const line = '<g><path d="M0 0 L1 1"/></g>'.repeat(500) + 'x'.repeat(1000);
  const out = view(line).split('\n');
  assert.ok(out.every((part) => part.length <= WIDTH));
  assert.equal(out.join(''), line);
});

test('a line breaks between two tags', () => {
  const line = `<p>${'a'.repeat(150)}</p><p>${'b'.repeat(150)}</p>`;
  assert.deepEqual(view(line).split('\n'), [
    `<p>${'a'.repeat(150)}</p>`,
    `<p>${'b'.repeat(150)}</p>`,
  ]);
});

test('a line breaks after a CSS rule', () => {
  const rule = `.a{${'x'.repeat(150)}}`;
  assert.deepEqual(view(rule + rule).split('\n'), [rule, rule]);
});

test('a brace just past the width does not hide an earlier tag break', () => {
  const first = `<p>${'a'.repeat(100)}</p>`;
  const second = `<p>${'b'.repeat(WIDTH - first.length - 3)}}</p>`;
  assert.equal((first + second).indexOf('}'), WIDTH);
  assert.equal(view(first + second).split('\n')[0], first);
});

test('a line with no tag or rule breaks at a space', () => {
  const first = 'a'.repeat(150);
  const second = 'b'.repeat(150);
  assert.deepEqual(view(`${first} ${second}`).split('\n'), [first, ` ${second}`]);
});

test('base64 data becomes its length', () => {
  const html = `src: url(data:font/woff2;base64,${'A'.repeat(5000)})`;
  assert.equal(view(html), 'src: url(data:font/woff2;base64,[5000 characters])');
});

test('a part does not end in the middle of a surrogate pair', () => {
  const line = 'x'.repeat(WIDTH - 1) + '\u{1F600}'.repeat(10);
  assert.ok(
    view(line)
      .split('\n')
      .every((part) => part.isWellFormed()),
  );
});

test('the shared mockup font has the bytes of the app font', () => {
  const dir = 'apps/web/public/fonts/noto-sans-telugu/';
  const name = readdirSync(new URL(dir, root)).find((file) => file.endsWith('.woff2'));
  const app = read(dir + name).toString('base64');
  const css = read('design/shared/telugu-font.css').toString('utf8');
  const fonts = [...css.matchAll(/base64,([A-Za-z0-9+/=]+)/g)].map((match) => match[1]);
  assert.equal(fonts.length, 2);
  assert.ok(fonts.every((font) => font === app));
});
