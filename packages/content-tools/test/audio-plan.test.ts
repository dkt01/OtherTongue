import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';
import { test } from 'node:test';
import { audioId } from '../src/audio/key.ts';
import { buildPlan, checkPr, formatPlan, readTree } from '../src/audio/plan.ts';
import type { RenderProfile } from '../src/audio/plan.ts';
import { checkModels, checkMounts, downloadArgs, renderArgs } from '../src/audio/render-docker.ts';
import { AudioTool } from '../src/audio/tool.ts';
import { repoRoot, tempFolder } from './helpers.ts';

const profile = JSON.parse(
  readFileSync(join(repoRoot, 'tools/tts/profiles/te.json'), 'utf8'),
) as RenderProfile;
const none = () => false;

function content(files: Record<string, unknown>): string {
  const root = tempFolder();
  for (const [path, value] of Object.entries(files)) {
    mkdirSync(join(root, path, '..'), { recursive: true });
    writeFileSync(join(root, path), JSON.stringify(value, null, 2) + '\n');
  }
  return root;
}
const lexeme = (script: string, extra: object = {}) => ({
  id: 'x',
  language: 'te',
  script,
  audio: [],
  ...extra,
});
const requests = (...list: object[]) => ({ language_id: 'te', requests: list });
const request = (text: string, extra: object = {}) => ({
  text,
  tts_text: null,
  seed: 3,
  preset: profile.default_preset,
  ...extra,
});

/** A tree with a lexeme whose key the key tool made. */
function requested(script: string): { root: string; key: string } {
  const root = content({ 'te/lexemes/x.json': lexeme(script) });
  const tool = new AudioTool(root, 'te', profile);
  tool.request(['x']);
  tool.save();
  const item = JSON.parse(readFileSync(join(root, 'te/lexemes/x.json'), 'utf8')) as {
    audio: string[];
  };
  return { root, key: item.audio[0]! };
}

test('the plan lists the keys of the key tool and of requests.json', () => {
  const { root, key } = requested('అమ్మ');
  mkdirSync(join(root, 'audio/te'), { recursive: true });
  writeFileSync(join(root, 'audio/te/requests.json'), JSON.stringify(requests(request('నాన్న'))));
  const plan = buildPlan(root, 'te', profile, none);
  assert.equal(plan.length, 2);
  assert.equal(plan[0]!.id, key);
  for (const item of plan) assert.equal(item.id, audioId(item.recipe));
  const text = formatPlan(plan);
  assert.ok(text.startsWith('Keys to render: 2\n'));
  assert.ok(text.includes(`text: నాన్న\n   tts_text: -  seed: 3  preset: te-lalitha-v1`));
  assert.ok(text.includes(key));
  // A key with an entry is not rendered again.
  assert.deepEqual(
    buildPlan(root, 'te', profile, (id) => id === key).map((i) => i.recipe.text),
    ['నాన్న'],
  );
});

test('the plan refuses a key that differs from its rebuilt recipe', () => {
  const root = content({ 'te/lexemes/x.json': lexeme('అమ్మ', { audio: ['a'.repeat(64)] }) });
  assert.throws(
    () => buildPlan(root, 'te', profile, none),
    /differ from their rebuilt recipes[^]*--request <item-id>\nte\/lexemes\/x\.json: a{64}/,
  );
});

test('the plan refuses bad PR data and does not quote it', () => {
  const bad: [Record<string, unknown>, RegExp][] = [
    [{ 'audio/te/requests.json': requests(request('amma')) }, /Refused text/],
    [{ 'audio/te/requests.json': requests(request('అ'.repeat(301))) }, /Refused text/],
    [{ 'audio/te/requests.json': requests(request('అమ్మ', { tts_text: 'a' })) }, /Refused text/],
    [{ 'audio/te/requests.json': requests(request('అమ్మ', { seed: 100 })) }, /preset or seed/],
    [{ 'audio/te/requests.json': requests(request('అమ్మ', { preset: 'constructor' })) }, /preset/],
    [{ 'audio/te/requests.json': requests(request('అమ్మ', { preset: 'amma' })) }, /preset/],
    [{ 'te/lexemes/x.json': lexeme('అమ్మ.', { audio: ['a'.repeat(64)] }) }, /Refused text/],
    [{ 'te/lexemes/x.json': lexeme('అమ్మ', { audio: ['../x'] }) }, /Bad audio key/],
    [{ 'te/lexemes/x.json': lexeme('అమ్మ', { language: 'ta' }) }, /Wrong language/],
  ];
  for (const [files, message] of bad)
    assert.throws(
      () => buildPlan(content(files), 'te', profile, none),
      (error: Error) => message.test(error.message) && !error.message.includes('amma'),
    );
});

test('the plan stops at nothing to render and above 450 keys', () => {
  assert.throws(() => buildPlan(content({}), 'te', profile, none), /Nothing to render/);
  const many = Array.from({ length: 451 }, (_, i) =>
    request('అ'.repeat((i % 300) + 1), { seed: Math.floor(i / 300) }),
  );
  assert.throws(
    () => buildPlan(content({ 'audio/te/requests.json': requests(...many) }), 'te', profile, none),
    /451 keys to render/,
  );
});

test('checkPr takes only a branch of this repository into main at the named SHA', () => {
  const sha = 'a'.repeat(40);
  const pr = (head: object = {}, base: object = {}) => ({
    head: { ref: 'content/words', sha, repo: { full_name: 'o/r' }, ...head },
    base: { ref: 'main', repo: { full_name: 'o/r' }, ...base },
  });
  checkPr(pr(), sha);
  assert.throws(() => checkPr(pr({ repo: { full_name: 'fork/r' } }), sha), /fork/);
  assert.throws(() => checkPr(pr({ repo: null }), sha), /fork/);
  assert.throws(() => checkPr(pr({}, { ref: 'other' }), sha), /base is not main/);
  assert.throws(() => checkPr(pr({ ref: 'main' }), sha), /head is main/);
  assert.throws(() => checkPr(pr(), 'b'.repeat(40)), /not bbbb/);
});

test('readTree takes JSON data only and refuses links', () => {
  const id = 'e'.repeat(64);
  const list = (...paths: string[]) => paths.map((p) => `100644 blob abc\t${p}\0`).join('');
  const tree = readTree(
    list(
      'content/te/lexemes/a.json',
      'content/te/examples/sub/b.json',
      'content/audio/te/requests.json',
      `content/audio/te/entries/ee/${id}.json`,
      'content/te/notes/n.md',
    ),
    'te',
  );
  assert.deepEqual(
    tree.files.map((f) => f.path),
    [
      'content/te/lexemes/a.json',
      'content/te/examples/sub/b.json',
      'content/audio/te/requests.json',
    ],
  );
  assert.deepEqual([...tree.entries], [id]);
  for (const mode of ['120000 blob', '160000 commit'])
    assert.throws(() => readTree(`${mode} abc\tcontent/te/lexemes\0`, 'te'), /Not a regular file/);
  for (const path of ['content/te/lexemes/../../x.json', 'content/te/lexemes/.git/x.json'])
    assert.throws(() => readTree(list(path), 'te'), /Unexpected file name/);
  const twice = list('content/te/lexemes/a.json', 'content/te/lexemes/A.json');
  assert.throws(() => readTree(twice, 'te'), /differ only in case/);
});

test('only the download step has a network, and only it gets the token', () => {
  const down = downloadArgs('sha256:img', '1:1', '/m', '/t', 'te');
  const render = renderArgs('sha256:img', '1:1', '/m', '/o', { TOOL_COMMIT: 'c' });
  for (const args of [down, render]) {
    const line = args.join(' ');
    for (const flag of ['--read-only', '--cap-drop ALL', 'no-new-privileges:true', '--user 1:1'])
      assert.ok(line.includes(flag), flag);
  }
  assert.ok(render.join(' ').includes('--network none'));
  assert.ok(render.includes('type=bind,source=/m,target=/models,readonly'));
  assert.ok(render.includes('type=bind,source=/o,target=/out'));
  assert.ok(!render.join(' ').includes('token'));
  assert.ok(down.includes('type=bind,source=/t,target=/run/secrets/hf_token,readonly'));
  assert.ok(!down.includes('--network'));
});

test('a mount cannot overlap the checkout, the home folder or another mount', () => {
  const home = resolve(homedir());
  const repo = join(home, 'repo');
  const away = join(home, 'tts');
  checkMounts({ models: join(away, 'm'), out: join(away, 'o') }, repo, home);
  const bad = [home, resolve(home, '..'), repo, join(repo, 'x'), `${away},x`];
  for (const path of bad) assert.throws(() => checkMounts({ models: path }, repo, home));
  assert.throws(() => checkMounts({ models: away, token: join(away, 't') }, repo, home));
});

test('a models folder holds only the two model folders', () => {
  const models = tempFolder();
  mkdirSync(join(models, 'parler'));
  mkdirSync(join(models, 'desc'));
  checkModels(models);
  mkdirSync(join(models, 'gh'));
  assert.throws(() => checkModels(models), /only parler\/ and desc\/, not: gh/);
});
