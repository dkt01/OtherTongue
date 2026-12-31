/**
 * The steps of the import tool, from a render output to a content tree that the validator accepts
 * (ADR-0017 sections 3 and 6). Temporary git repositories stand in for GitHub. No network.
 */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { copyFileSync, cpSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { checkFlac } from '../src/audio/format/flac.ts';
import {
  applyStep,
  checkStep,
  readReleasePlan,
  restoreStep,
  trustedFromRepo,
} from '../src/audio/import-flow.ts';
import type { Github } from '../src/audio/import-flow.ts';
import { planFromRepo } from '../src/audio/render-repo.ts';
import { RECIPE } from '../src/audio/shape.ts';
import { validateContent } from '../src/validate.ts';
import { flac, webm } from './audio-format-helpers.ts';
import { commitContent, git } from './base-helpers.ts';
import { lines, repoRoot, schemaDir, tempFolder, validTree } from './helpers.ts';
import type { Json } from './helpers.ts';

const hash = (value: Buffer) => createHash('sha256').update(value).digest('hex');
const json = (value: unknown) => Buffer.from(`${JSON.stringify(value, null, 2)}\n`);
const PROFILE = 'tools/tts/profiles/te.json';
const profile = JSON.parse(readFileSync(join(repoRoot, PROFILE), 'utf8')) as {
  default_preset: string;
  screening: { asr: Json };
};

const master = flac('tone');
const rendition = webm('tone');
const assets = [
  { name: `${hash(master)}.flac`, sha256: hash(master), bytes: master.length },
  { name: `${hash(rendition)}.webm`, sha256: hash(rendition), bytes: rendition.length },
].sort((a, b) => (a.name < b.name ? -1 : 1));

const head = (repo: string) => git(repo, 'rev-parse', 'HEAD').toString().trim();

function clone(origin: string, branch = 'main'): string {
  const work = join(tempFolder(), 'work');
  git(origin, 'clone', '-q', '--template=', '--branch', branch, origin, work);
  return work;
}

/** `origin` with a valid content tree on main, and a PR branch that requests one text. */
function origin() {
  const repo = tempFolder();
  git(repo, 'init', '-q', '-b', 'main', '--template=');
  mkdirSync(join(repo, dirname(PROFILE)), { recursive: true });
  copyFileSync(join(repoRoot, PROFILE), join(repo, PROFILE));
  commitContent(repo, validTree());
  const main = head(repo);
  git(repo, 'checkout', '-q', '-b', 'words');
  const tree = validTree();
  tree.set('audio/te/requests.json', {
    language_id: 'te',
    requests: [{ text: 'చేప', tts_text: null, seed: 0, preset: profile.default_preset }],
  });
  commitContent(repo, tree);
  const sha = head(repo);
  git(repo, 'checkout', '-q', 'main');
  return { repo, main, sha };
}

const pullRequest = (sha: string) => ({
  head: { ref: 'words', sha, repo: { full_name: 'o/r' } },
  base: { ref: 'main', repo: { full_name: 'o/r' } },
});

/** A GitHub with one pull request, and the releases that are in `published`. */
function github(sha: string, published: string[] = [], drafts: string[] = []): Github {
  const release = (tag: string, id: number) => ({
    id,
    tag_name: tag,
    draft: false,
    immutable: true,
    target_commitish: '',
  });
  const all = () => [...published, ...drafts].map(release);
  return {
    name: 'o/r',
    api: {
      async json(path) {
        if (path === 'repos/o/r/pulls/7') return pullRequest(sha);
        const tag = /releases\/tags\/(.+)$/.exec(path)?.[1];
        if (tag) return all().find((r) => r.tag_name === tag && published.includes(tag));
        if (/releases\/[0-9]+\/assets/.test(path))
          return assets.map((a, id) => ({
            id,
            name: a.name,
            size: a.bytes,
            digest: `sha256:${a.sha256}`,
          }));
        if (path.startsWith('repos/o/r/releases?')) return all();
        return undefined;
      },
      async asset() {
        throw new Error('no download');
      },
    },
  };
}

/** The output folder that the render container writes for the one key of the plan. */
function render(source: string, commit: string, sha: string): { out: string; id: string } {
  const out = tempFolder();
  const [item] = planFromRepo(source, pullRequest(sha), sha, 'te');
  const { id, recipe } = item!;
  const order = Object.keys((RECIPE as { fields: object }).fields);
  const info = checkFlac(master);
  const entry = {
    id,
    recipe: Object.fromEntries(order.map((key) => [key, (recipe as unknown as Json)[key]])),
    master: {
      sha256: hash(master),
      bytes: master.length,
      duration_ms: Math.round((info.samples * 1000) / info.sampleRate),
      sample_rate: info.sampleRate,
    },
    renditions: [{ profile: 'webm-opus-32k-v1', sha256: hash(rendition), bytes: rendition.length }],
    rendered: {
      date: '2026-12-16',
      tool_commit: commit,
      image_digest: `sha256:${'b'.repeat(64)}`,
      toolchain: { ffmpeg: '7.0.2-static', arch: 'x86_64' },
    },
    screening: {
      profile: 'screen-v1',
      asr: profile.screening.asr,
      transcript: 'చేప',
      cer: '0.00',
      flags: [],
      verdict: 'pass',
    },
    status: 'screened',
    superseded_by: null,
    reviews: [],
  };
  const files = new Map<string, Buffer>([
    [`files/${hash(master)}.flac`, master],
    [`files/${hash(rendition)}.webm`, rendition],
    [`content/audio/te/entries/${id.slice(0, 2)}/${id}.json`, json(entry)],
    [
      'content/audio/te/stores/audio-te-20261216-1.json',
      json({ tag: 'audio-te-20261216-1', language_id: 'te', replaced_by: null, assets }),
    ],
    [
      'plan.json',
      json({
        mode: 'render',
        language_id: 'te',
        tool_commit: commit,
        pr: 7,
        head_sha: sha,
        items: [{ id }],
      }),
    ],
  ]);
  const sums = [...files].map(([path, bytes]) => `${hash(bytes)}  ${path}\n`);
  files.set('SHA256SUMS', Buffer.from(sums.sort().join('')));
  for (const [path, bytes] of files) {
    mkdirSync(dirname(join(out, path)), { recursive: true });
    writeFileSync(join(out, path), bytes);
  }
  return { out, id };
}

/** The errors of the validator for a checkout, against its `HEAD`. */
const validate = (repo: string) =>
  lines(
    validateContent({ root: join(repo, 'content'), gitDir: repo, base: 'HEAD', schemaDir }).errors,
  );

const NOW = new Date(2026, 11, 16, 12);

test('an import and a restore give a content tree that the validator accepts', async () => {
  const { repo, main, sha } = origin();
  const work = clone(repo);
  const { out, id } = render(work, main, sha);

  // A draft holds the first tag of the date, so the import takes the next one.
  const drafts = ['audio-te-20261216-1'];
  const text = await checkStep(work, out, github(sha, [], drafts), NOW);
  assert.match(text, /1 entries, 2 files/);
  const release = readReleasePlan(out);
  assert.equal(release.tag, 'audio-te-20261216-2');
  // A second run keeps the release.
  assert.equal(await checkStep(work, out, github(sha, [], drafts), NOW), text);

  const into = clone(repo, 'words');
  await assert.rejects(applyStep(work, out, into, github(sha)), /no published release/);
  git(repo, 'tag', release.tag, main);
  const written = await applyStep(work, out, into, github(sha, [release.tag]));
  assert.deepEqual(written, [
    `audio/te/stores/${release.tag}.json`,
    `audio/te/entries/${id.slice(0, 2)}/${id}.json`,
  ]);
  // Each file of the entry is in the live stores file, with its SHA-256.
  assert.deepEqual(validate(into), []);

  // Merge the PR. Then restore the release from a copy of its files.
  git(repo, 'checkout', '-q', 'words');
  cpSync(join(into, 'content/audio'), join(repo, 'content/audio'), { recursive: true });
  git(repo, 'add', '-A');
  git(repo, 'commit', '-q', '-m', 'import');
  git(repo, 'checkout', '-q', 'main');
  git(repo, 'merge', '-q', 'words');
  git(work, 'pull', '-q', 'origin', 'main');
  const merged = head(work);

  const restored = tempFolder();
  const request = {
    language: 'te',
    oldTag: release.tag,
    from: join(out, 'files'),
    out: restored,
    without: [],
  };
  const published = [release.tag];
  await assert.rejects(
    restoreStep(work, { ...request, language: '..' }, github(sha), NOW),
    /Invalid language/,
  );
  await assert.rejects(
    restoreStep(work, { ...request, without: ['x'] }, github(sha), NOW),
    /takes a SHA-256/,
  );
  await assert.rejects(restoreStep(work, { ...request, out }, github(sha), NOW), /not empty/);
  await assert.rejects(
    restoreStep(work, { ...request, oldTag: 'audio-te-20261216-9' }, github(sha), NOW),
    /No live stores file/,
  );
  const commandsText = await restoreStep(work, request, github(sha, published), NOW);
  const next = readReleasePlan(restored);
  assert.equal(next.tag, 'audio-te-20261216-3');
  assert.equal(next.replaces, release.tag);
  assert.match(commandsText, new RegExp(`gh release create ${next.tag} .*--draft --prerelease`));
  // A restore stays with the human: create, upload and publish.
  assert.match(commandsText, /Only the human makes the draft, uploads and publishes/);
  assert.doesNotMatch(commandsText, /agent in an audio render bead/);

  const branch = clone(repo);
  git(repo, 'tag', next.tag, merged);
  await applyStep(work, restored, branch, github(sha, [...published, next.tag]));
  assert.deepEqual(validate(branch), []);

  // Only the newest main can restore.
  git(repo, 'commit', '-q', '--allow-empty', '-m', 'newer');
  await assert.rejects(
    restoreStep(work, { ...request, out: tempFolder() }, github(sha), NOW),
    /newest origin\/main/,
  );
});

test('screen-only takes the entry of the PR head and the masters and takedowns of each ref', () => {
  const { repo, main, sha } = origin();
  const work = clone(repo);
  const { out, id } = render(work, main, sha);
  const path = `content/audio/te/entries/${id.slice(0, 2)}/${id}.json`;
  const entry = JSON.parse(readFileSync(join(out, path), 'utf8')) as Json;
  Object.assign(entry, { screening: null, status: 'generated' });
  git(repo, 'checkout', '-q', 'words');
  mkdirSync(dirname(join(repo, path)), { recursive: true });
  writeFileSync(join(repo, path), json(entry));
  writeFileSync(
    join(repo, 'content/audio/te/takedowns.json'),
    json({ language_id: 'te', takedowns: ['c'.repeat(64)] }),
  );
  git(repo, 'add', '-A');
  git(repo, 'commit', '-q', '-m', 'entry');
  const next = head(repo);
  git(repo, 'checkout', '-q', 'main');

  const trusted = trustedFromRepo(work, pullRequest(next), {
    mode: 'screen-only',
    language_id: 'te',
    head_sha: next,
    tool_commit: main,
    pr: 7,
    items: [{ id }],
  });
  assert.equal(trusted.encoding, 'webm-opus-32k-v1');
  assert.deepEqual(trusted.items.get(id), entry);
  assert.deepEqual([...trusted.masters], [hash(master)]);
  assert.deepEqual([...trusted.takedowns], ['c'.repeat(64)]);
});

test('a release.json that the render output holds cannot turn an import into a restore', async () => {
  const { repo, main, sha } = origin();
  const work = clone(repo);
  const { out } = render(work, main, sha);
  const planted = {
    tag: 'audio-te-20261216-5',
    tool_commit: main,
    language_id: 'te',
    replaces: 'audio-te-20261216-1',
    assets,
  };
  const plant = (change: object) =>
    writeFileSync(join(out, 'release.json'), json({ ...planted, ...change }));
  const into = clone(repo, 'words');
  for (const change of [{}, { replaces: null, tool_commit: 'a'.repeat(40) }]) {
    plant(change);
    await assert.rejects(checkStep(work, out, github(sha), NOW), /not of this output/);
    await assert.rejects(applyStep(work, out, into, github(sha)), /not of this output/);
  }
  // Another list of assets.
  plant({ replaces: null, assets: assets.slice(1) });
  await assert.rejects(checkStep(work, out, github(sha), NOW), /does not hold the assets/);
});

test('the check needs a clean checkout of the tool commit, and the pull request', async () => {
  const { repo, main, sha } = origin();
  const work = clone(repo);
  const { out } = render(work, main, sha);
  const none: Github = { name: 'o/r', api: { ...github(sha).api, json: async () => undefined } };
  await assert.rejects(checkStep(work, out, none, NOW), /No pull request 7/);
  git(work, 'commit', '-q', '--allow-empty', '-m', 'local');
  await assert.rejects(checkStep(work, out, github(sha), NOW), /not on origin\/main/);
  git(repo, 'commit', '-q', '--allow-empty', '-m', 'newer');
  git(work, 'fetch', '-q', 'origin');
  git(work, 'reset', '-q', '--hard', 'origin/main');
  await assert.rejects(checkStep(work, out, github(sha), NOW), /clean checkout of the tool commit/);
});

test('compare and published run in an agent session', () => {
  const cli = join(repoRoot, 'packages/content-tools/src/audio/import-cli.ts');
  const out = tempFolder();
  for (const command of ['compare', 'published']) {
    const run = spawnSync(process.execPath, [cli, command, '--out', out], {
      encoding: 'utf8',
      env: { ...process.env, CLAUDECODE: '1' },
    });
    // It gets to the read of the folder, which has no release.json. No network.
    assert.equal(run.status, 1);
    assert.match(run.stderr, /ENOENT.*release\.json/);
  }
});
