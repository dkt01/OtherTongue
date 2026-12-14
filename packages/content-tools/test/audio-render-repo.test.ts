import assert from 'node:assert/strict';
import { copyFileSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import type { RenderProfile } from '../src/audio/plan.ts';
import {
  existingFromRepo,
  githubRepo,
  localDate,
  planFromRepo,
  requireAsrRecord,
  toolCommit,
} from '../src/audio/render-repo.ts';
import { audioId } from '../src/audio/key.ts';
import { AudioTool } from '../src/audio/tool.ts';
import { git } from './base-helpers.ts';
import { repoRoot, tempFolder } from './helpers.ts';

const profilePath = 'tools/tts/profiles/te.json';
const profile = JSON.parse(readFileSync(join(repoRoot, profilePath), 'utf8')) as RenderProfile;

function write(repo: string, path: string, value: unknown): void {
  mkdirSync(join(repo, path, '..'), { recursive: true });
  writeFileSync(join(repo, path), JSON.stringify(value, null, 2) + '\n');
}

/** Add one lexeme with a key that the key tool made. Gives the key. */
function request(repo: string, id: string, script: string): string {
  const path = `content/te/lexemes/${id}.json`;
  write(repo, path, { id, language: 'te', script, audio: [] });
  const tool = new AudioTool(join(repo, 'content'), 'te', profile);
  tool.request([id]);
  tool.save();
  return (JSON.parse(readFileSync(join(repo, path), 'utf8')) as { audio: string[] }).audio[0]!;
}

const entry = (repo: string, key: string) =>
  write(repo, `content/audio/te/entries/${key.slice(0, 2)}/${key}.json`, {});

const head = (repo: string) => git(repo, 'rev-parse', 'HEAD').toString().trim();

function commit(repo: string): string {
  git(repo, 'add', '-A');
  git(repo, 'commit', '-q', '-m', 'x');
  return head(repo);
}

/** An `origin` with one commit on main, and a function that clones it. */
function repos() {
  const origin = tempFolder();
  git(origin, 'init', '-q', '-b', 'main', '--template=');
  mkdirSync(join(origin, 'tools/tts/profiles'), { recursive: true });
  copyFileSync(join(repoRoot, profilePath), join(origin, profilePath));
  const first = commit(origin);
  const clone = () => {
    const work = join(tempFolder(), 'work');
    git(origin, 'clone', '-q', '--template=', origin, work);
    return work;
  };
  return { origin, first, clone };
}

const pr = (sha: string) => ({
  head: { ref: 'words', sha, repo: { full_name: 'o/r' } },
  base: { ref: 'main', repo: { full_name: 'o/r' } },
});

test('the tool commit is HEAD of a clean checkout that is on origin/main', () => {
  const { origin, first, clone } = repos();
  const work = clone();
  assert.equal(toolCommit(work), first);
  // An older commit of main is good too.
  writeFileSync(join(origin, 'new.txt'), 'x\n');
  commit(origin);
  assert.equal(toolCommit(work), first);

  writeFileSync(join(work, 'untracked.txt'), 'x\n');
  assert.throws(() => toolCommit(work), /not clean/);
  rmSync(join(work, 'untracked.txt'));
  writeFileSync(join(work, profilePath), '{}\n');
  assert.throws(() => toolCommit(work), /not clean/);
  commit(work);
  assert.throws(() => toolCommit(work), /not on origin\/main/);
});

test('the plan reads the PR head with no checkout and skips entries of the head and of main', () => {
  const { origin, first, clone } = repos();
  const work = clone();

  git(origin, 'checkout', '-q', '-b', 'words');
  const keys = ['అమ్మ', 'నాన్న', 'అక్క'].map((script, i) => request(origin, `x${i}`, script));
  entry(origin, keys[1]!);
  const sha = commit(origin);
  git(origin, 'checkout', '-q', 'main');
  entry(origin, keys[2]!);
  commit(origin);
  git(work, 'fetch', '-q', 'origin', 'main');

  assert.deepEqual(
    planFromRepo(work, pr(sha), sha, 'te').map((i) => i.id),
    [keys[0]],
  );
  assert.equal(head(work), first);
  assert.equal(toolCommit(work), first);
  assert.throws(() => planFromRepo(work, pr(sha), 'f'.repeat(40), 'te'), /PR head is/);
});

test('the plan refuses a symbolic link in the PR data', () => {
  const { origin, clone } = repos();
  const work = clone();
  git(origin, 'checkout', '-q', '-b', 'words');
  request(origin, 'x', 'అమ్మ');
  git(origin, 'add', '-A');
  const blob = git(origin, 'hash-object', '-w', profilePath).toString().trim();
  git(origin, 'update-index', '--add', '--cacheinfo', `120000,${blob},content/te/lexemes/l.json`);
  git(origin, 'commit', '-q', '-m', 'link');
  const sha = head(origin);
  assert.throws(() => planFromRepo(work, pr(sha), sha, 'te'), /Not a regular file/);
});

test('the existing entries come from the PR head, the releases from live stores files', () => {
  const { origin, clone } = repos();
  const work = clone();
  git(origin, 'checkout', '-q', '-b', 'words');
  const recipe = {
    ...(profile as unknown as { recipe: object }).recipe,
    language_id: 'te',
    text: 'అమ్మ',
    tts_text: null,
    voice: { preset: profile.default_preset, ...profile.presets[profile.default_preset] },
    seed: 0,
  };
  const key = audioId(recipe);
  const [master, rendition] = ['a'.repeat(64), 'b'.repeat(64)];
  write(origin, `content/audio/te/entries/${key.slice(0, 2)}/${key}.json`, {
    id: key,
    recipe,
    master: { sha256: master },
    renditions: [{ profile: 'webm-opus-32k-v1', sha256: rendition }],
    status: 'generated',
    screening: null,
  });
  write(origin, 'content/audio/te/requests.json', {
    language_id: 'te',
    requests: [{ text: 'అమ్మ', tts_text: null, seed: 0, preset: profile.default_preset }],
  });
  write(origin, 'content/audio/te/stores/audio-te-20260102-1.json', {
    tag: 'audio-te-20260102-1',
    replaced_by: null,
    assets: [{ name: `${master}.flac` }],
  });
  const sha = commit(origin);
  git(origin, 'checkout', '-q', 'main');

  const found = existingFromRepo(work, pr(sha), sha, 'te', 'screen-only');
  assert.deepEqual(
    found.items.map((i) => i.id),
    [key],
  );
  assert.deepEqual([...found.assets], [[`${master}.flac`, 'audio-te-20260102-1']]);
});

test('render and screen-only need the recorded SHA-256 of the converted ASR weights', () => {
  const repo = tempFolder();
  const record = (converted_sha256: string | null) =>
    write(repo, profilePath, { models: { asr: { converted_sha256 } } });
  record(null);
  assert.throws(() => requireAsrRecord(repo, 'te'), /records no SHA-256.*tts -- convert/);
  record('a'.repeat(64));
  requireAsrRecord(repo, 'te');
});

test('the repository of origin is read from its URL', () => {
  for (const url of [
    'https://github.com/o/r.git\n',
    'https://github.com/o/r',
    'git@github.com:o/r.git',
    'ssh://git@github.com/o/r.git',
  ])
    assert.equal(githubRepo(url), 'o/r');
  for (const url of ['https://example.com/o/r', 'C:/x/r', 'https://github.com.example/o/r'])
    assert.throws(
      () => githubRepo(url),
      (error: Error) => !error.message.includes(url),
    );
});

test('the render date is YYYY-MM-DD of the local date', () => {
  assert.equal(localDate(new Date(2026, 0, 2, 23, 59)), '2026-01-02');
});
