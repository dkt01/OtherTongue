import assert from 'node:assert/strict';
import { existsSync, mkdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';
import { test } from 'node:test';
import { audioId } from '../src/audio/key.ts';
import { buildPlan, checkPr, formatPlan, readTree } from '../src/audio/plan.ts';
import type { RenderProfile } from '../src/audio/plan.ts';
import {
  checkModels,
  checkMounts,
  downloadArgs,
  offlineArgs,
  realPath,
} from '../src/audio/render-docker.ts';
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
  assert.deepEqual([...tree.entries.keys()], [id]);
  const stores = readTree(
    list('content/audio/te/stores/audio-te-20260102-1.json', 'content/audio/te/stores/x.json'),
    'te',
  ).stores;
  assert.deepEqual(
    stores.map((f) => f.path),
    ['content/audio/te/stores/audio-te-20260102-1.json'],
  );
  for (const mode of ['120000 blob', '160000 commit'])
    assert.throws(() => readTree(`${mode} abc\tcontent/te/lexemes\0`, 'te'), /Not a regular file/);
  for (const path of ['content/te/lexemes/../../x.json', 'content/te/lexemes/.git/x.json'])
    assert.throws(() => readTree(list(path), 'te'), /Unexpected file name/);
  const twice = list('content/te/lexemes/a.json', 'content/te/lexemes/A.json');
  assert.throws(() => readTree(twice, 'te'), /differ only in case/);
});

test('only the download step has a network, and only it gets the token', () => {
  const down = downloadArgs('sha256:img', '1:1', '/m', '/t', 'te');
  const env = { TOOL_COMMIT: 'c' };
  const step = (name: string, mounts: object) =>
    offlineArgs('sha256:img', '1:1', [name], mounts, env);
  const render = step('render', { models: '/m', out: '/o' });
  const screen = step('screen-only', { models: '/m', input: '/i', out: '/o' });
  const add = step('add-rendition', { input: '/i', out: '/o' });
  const convert = offlineArgs('sha256:img', '1:1', ['convert', 'te'], {
    models: '/m',
    spike: '/s',
  });
  for (const args of [down, render, screen, add, convert]) {
    const line = args.join(' ');
    for (const flag of ['--read-only', '--cap-drop ALL', 'no-new-privileges:true', '--user 1:1'])
      assert.ok(line.includes(flag), flag);
  }
  for (const args of [render, screen, add, convert]) {
    assert.ok(args.join(' ').includes('--network none'));
    assert.ok(!args.join(' ').includes('token'));
  }
  const models = 'type=bind,source=/m,target=/models';
  assert.ok(render.includes(`${models},readonly`));
  assert.ok(screen.includes(`${models},readonly`));
  assert.ok(screen.includes('type=bind,source=/i,target=/in,readonly'));
  assert.ok(render.includes('type=bind,source=/o,target=/out'));
  assert.ok(!add.join(' ').includes('/models'));
  // Only the conversion writes the models folder. It has no output folder.
  assert.ok(convert.includes(models));
  assert.ok(convert.includes('type=bind,source=/s,target=/spike,readonly'));
  assert.ok(!convert.join(' ').includes('target=/out'));
  assert.deepEqual(convert.slice(-3), ['sha256:img', 'convert', 'te']);
  assert.ok(down.includes('type=bind,source=/t,target=/run/secrets/hf_token,readonly'));
  assert.ok(!down.includes('--network'));
  assert.deepEqual(down.slice(-3), ['sha256:img', 'download', 'te']);
});

test('no mount takes a host path with a comma', () => {
  const steps = [
    () => downloadArgs('sha256:img', '1:1', '/m', '/t,x', 'te'),
    ...['models', 'spike', 'input', 'out'].map(
      (name) => () => offlineArgs('sha256:img', '1:1', ['render'], { [name]: '/a,x' }),
    ),
  ];
  for (const step of steps) assert.throws(step, /must not contain a comma/);
});

test('the real path of a new folder', () => {
  const root = realpathSync(tempFolder());
  assert.equal(realPath(join(root, 'a', 'b')), join(root, 'a', 'b'));
});

// A drive letter with no drive: the search must stop at the root, not call itself for ever.
const freeDrive = [...'QXYZ'].find((letter) => !existsSync(`${letter}:\\`));
test(
  'the real path of a drive that does not exist is refused',
  { skip: (process.platform !== 'win32' || !freeDrive) && 'needs Windows and a free drive letter' },
  () => assert.throws(() => realPath(`${freeDrive}:\\x\\y`), /does not exist/),
);

test('a mount cannot overlap the checkout, the home folder or another mount', () => {
  const home = resolve(homedir());
  const repo = join(home, 'repo');
  const away = join(home, 'tts');
  checkMounts({ models: join(away, 'm'), out: join(away, 'o') }, repo, home);
  const bad = [home, resolve(home, '..'), repo, join(repo, 'x'), `${away},x`];
  for (const path of bad) assert.throws(() => checkMounts({ models: path }, repo, home));
  assert.throws(() => checkMounts({ models: away, token: join(away, 't') }, repo, home));
});

test('a models folder holds only the three model folders', () => {
  const models = tempFolder();
  mkdirSync(join(models, 'parler'));
  mkdirSync(join(models, 'desc'));
  mkdirSync(join(models, 'asr'));
  checkModels(models);
  mkdirSync(join(models, 'gh'));
  assert.throws(() => checkModels(models), /only asr\/, desc\/ and parler\/, not: gh/);
});
