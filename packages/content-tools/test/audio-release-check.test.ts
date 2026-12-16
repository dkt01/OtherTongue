import assert from 'node:assert/strict';
import { test } from 'node:test';
import { checkRelease } from '../src/audio/release-check.ts';

test('release facts must match all assets, including digest and immutability', () => {
  const sha256 = 'a'.repeat(64);
  const name = `${sha256}.flac`;
  const expected = [{ name, sha256, bytes: 12 }];
  const release = {
    tag_name: 'audio-te-20261215-1',
    draft: false,
    immutable: true,
    target_commitish: 'c'.repeat(64),
    assets: [{ name, size: 12, digest: `sha256:${sha256}` }],
  };
  const check = () => checkRelease(release.tag_name, expected, release, { draft: false });
  assert.deepEqual(check(), []);
  release.assets[0]!.digest = null as unknown as string;
  assert.ok(check().some((e) => e.includes('digest')));
  release.assets[0]!.digest = `sha256:${sha256}`;
  release.assets[0]!.size = 13;
  assert.ok(check().some((e) => e.includes('size')));
  release.assets = [];
  assert.ok(check().some((e) => e.includes('missing')));
  release.immutable = false;
  assert.ok(check().some((e) => e.includes('immutable')));
});
