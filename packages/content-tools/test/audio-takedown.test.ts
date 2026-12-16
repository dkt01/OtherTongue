import assert from 'node:assert/strict';
import { test } from 'node:test';
import { checkTakedowns } from '../src/audio/check-takedowns.ts';
import type { Manifest } from '../src/audio/manifest.ts';
import type { BaseTree } from '../src/base.ts';
import { Report } from '../src/report.ts';
import { audioErrors, kannuClip, masterOf, renditionOf } from './audio-helpers.ts';
import { validTree } from './helpers.ts';

test('takedowns require all files and prohibit holders', () => {
  const tree = validTree();
  const clip = kannuClip(tree);
  tree.set('audio/te/takedowns.json', { language_id: 'te', takedowns: [masterOf(clip)] });
  const errors = audioErrors(tree);
  assert.ok(errors.some((e) => e.includes('must list every file')));
  assert.ok(errors.some((e) => e.includes('holder must not name')));
  tree.set('audio/te/takedowns.json', {
    language_id: 'te',
    takedowns: [masterOf(clip), renditionOf(clip)].sort(),
  });
  assert.ok(!audioErrors(tree).some((e) => e.includes('must list every file')));
});

test('takedown lists are sorted and have unique hashes', () => {
  const tree = validTree();
  const a = 'a'.repeat(64);
  const b = 'b'.repeat(64);
  tree.set('audio/te/takedowns.json', { language_id: 'te', takedowns: [b, a] });
  assert.ok(audioErrors(tree).some((e) => e.includes('sorted')));
  tree.set('audio/te/takedowns.json', { language_id: 'te', takedowns: [a, a] });
  assert.ok(audioErrors(tree).some((e) => e.includes('duplicates')));
});

test('store asset names bind their SHA-256 and extension', () => {
  const tree = validTree();
  const hash = 'a'.repeat(64);
  const tag = 'audio-te-20261215-1';
  const path = `audio/te/stores/${tag}.json`;
  const store = (name: string) => ({
    tag,
    language_id: 'te',
    replaced_by: null,
    assets: [{ name, sha256: hash, bytes: 3 }],
  });
  tree.set(path, store(`${'b'.repeat(64)}.flac`));
  assert.ok(audioErrors(tree).some((e) => e.includes('assets[0].name')));
  tree.set(path, store(`${hash}.wav`));
  assert.ok(audioErrors(tree).some((e) => e.includes('assets[0].name')));
  tree.set(path, store(`${hash}.flac`));
  assert.deepEqual(audioErrors(tree), []);
});

test('rendered provenance accepts full Git object IDs and a SHA-256 image digest', () => {
  const tree = validTree();
  const clip = kannuClip(tree);
  assert.deepEqual(audioErrors(tree), []);
  const rendered = clip.entry.rendered as Record<string, unknown>;
  rendered.tool_commit = 'a'.repeat(40);
  assert.deepEqual(audioErrors(tree), []);
  rendered.tool_commit = 'a'.repeat(63);
  assert.ok(audioErrors(tree).some((e) => e.includes('rendered.tool_commit')));
  rendered.tool_commit = 'a'.repeat(64);
  rendered.image_digest = 'bad';
  assert.ok(audioErrors(tree).some((e) => e.includes('rendered.image_digest')));
});

test('a takedown hash cannot be removed from the base', () => {
  const hash = 'a'.repeat(64);
  const file = 'audio/te/takedowns.json';
  const base = {
    audio: new Map([[file, JSON.stringify({ language_id: 'te', takedowns: [hash] })]]),
    batchTexts: new Map(),
  } as unknown as BaseTree;
  const manifest: Manifest = {
    entries: new Map(),
    broken: new Set(),
    requests: [],
    takedowns: new Map([['te', { file, hashes: [] }]]),
    stores: new Map(),
  };
  const report = new Report();
  checkTakedowns(manifest, [], [], report, base);
  assert.ok(report.errors.some((e) => e.problem.includes('must not be removed')));
  manifest.takedowns.clear();
  const deleted = new Report();
  checkTakedowns(manifest, [], [], deleted, base);
  assert.ok(deleted.errors.some((e) => e.problem.includes('must not be removed')));
});
