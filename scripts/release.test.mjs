import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, describe, test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { ghcr, makeIndex, packMode, pushDigest, writeVersionTags } from './release.mjs';

const script = fileURLToPath(new URL('./release.mjs', import.meta.url));
const root = new URL('../', import.meta.url);
const sha256 = (bytes) => `sha256:${createHash('sha256').update(bytes).digest('hex')}`;
const MANIFEST = 'application/vnd.docker.distribution.manifest.v2+json';
const OCI_MANIFEST = 'application/vnd.oci.image.manifest.v1+json';
const OCI_INDEX = 'application/vnd.oci.image.index.v1+json';

describe('tag pattern and pre-release flag (ADR-0014 sections 2 and 3)', () => {
  test('a version tag without a suffix and without the flag is strict', () => {
    for (const tag of ['v0.1.0', 'v1.2.3', 'v10.20.30']) {
      assert.equal(packMode(tag, 'false'), 'strict');
    }
  });

  test('an alpha tag with the flag is alpha', () => {
    for (const tag of ['v0.2.0-alpha.1', 'v1.0.0-alpha.12']) {
      assert.equal(packMode(tag, 'true'), 'alpha');
    }
  });

  test('the flag and the suffix must agree', () => {
    assert.throws(() => packMode('v1.2.3', 'true'), /do not agree/);
    assert.throws(() => packMode('v1.2.3-alpha.1', 'false'), /do not agree/);
  });

  test('other tags fail', () => {
    for (const tag of [
      'v1.2',
      'v01.2.3',
      'v1.2.3-alpha.0',
      'v1.2.3-alpha',
      'v1.2.3-beta.1',
      'v1.2.3+build',
      'v1.2.3\n',
      ' v1.2.3',
      '1.2.3',
      'audio-te-20261209-1',
      'model-asr-te-1',
      '',
    ]) {
      assert.throws(() => packMode(tag, 'false'), /is not vX\.Y\.Z/, JSON.stringify(tag));
    }
  });

  test('a missing flag fails', () => {
    assert.throws(() => packMode('v1.2.3', ''), /pre-release flag/);
  });
});

describe('release check command', () => {
  let folder;
  let clone;
  let onMain;
  let offMain;
  const git = (cwd, ...args) =>
    execFileSync(
      'git',
      [
        '-c',
        'user.name=t',
        '-c',
        'user.email=t@example.com',
        '-c',
        'commit.gpgsign=false',
        ...args,
      ],
      { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] },
    ).trim();

  before(() => {
    folder = mkdtempSync(join(tmpdir(), 'release-check-'));
    const origin = join(folder, 'origin');
    git(folder, 'init', '--initial-branch=main', origin);
    git(origin, 'commit', '--allow-empty', '--no-verify', '-m', 'one');
    onMain = git(origin, 'rev-parse', 'HEAD');
    git(origin, 'switch', '-c', 'side');
    git(origin, 'commit', '--allow-empty', '--no-verify', '-m', 'two');
    offMain = git(origin, 'rev-parse', 'HEAD');
    clone = join(folder, 'clone');
    git(folder, 'clone', origin, clone);
  });

  after(() => rmSync(folder, { recursive: true, force: true }));

  function check({ tag, prerelease = 'false', ref = `refs/tags/${tag}`, sha = onMain }) {
    const summary = join(folder, `summary-${Math.random()}`);
    const result = spawnSync(process.execPath, [script, 'check'], {
      cwd: clone,
      encoding: 'utf8',
      env: {
        ...process.env,
        TAG: tag,
        PRERELEASE: prerelease,
        GITHUB_REF: ref,
        GITHUB_SHA: sha,
        GITHUB_STEP_SUMMARY: summary,
        GITHUB_OUTPUT: '',
      },
    });
    return { ...result, summary };
  }

  test('passes a strict release of a commit on main and records the mode', () => {
    const result = check({ tag: 'v1.0.0' });
    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stdout, /pack mode strict/);
    assert.match(readFileSync(result.summary, 'utf8'), /pack mode `strict`/);
  });

  // Bead uei.66 removes this test together with the line that blocks alpha releases.
  test('blocks an alpha release until bead uei.66', () => {
    const result = check({ tag: 'v1.0.0-alpha.1', prerelease: 'true' });
    assert.equal(result.status, 1);
    assert.match(result.stdout, /pack mode alpha/);
    assert.match(result.stderr, /::error::.*uei\.66/);
  });

  test('fails a commit that is not on main', () => {
    const result = check({ tag: 'v1.0.0', sha: offMain });
    assert.equal(result.status, 1);
    assert.match(result.stderr, /not on main/);
  });

  test('fails a run whose ref is not the release tag', () => {
    const result = check({ tag: 'v1.0.0', ref: 'refs/heads/main' });
    assert.equal(result.status, 1);
    assert.match(result.stderr, /not refs\/tags\/v1\.0\.0/);
  });

  test('fails a tag outside the pattern', () => {
    const result = check({ tag: 'v1.0' });
    assert.equal(result.status, 1);
    assert.match(result.stderr, /is not vX\.Y\.Z/);
  });
});

describe('digest from the push result', () => {
  const digest = `sha256:${'a'.repeat(64)}`;
  const output = [
    'The push refers to repository [ghcr.io/o/r/caddy]',
    '5f70bf18a086: Pushed',
    `sha-abc: digest: ${digest} size: 1234`,
    '',
  ].join('\r\n');

  test('reads the digest line of the pushed tag', () => {
    assert.equal(pushDigest(output, 'sha-abc'), digest);
  });

  test('fails without exactly one digest line for the tag', () => {
    assert.throws(() => pushDigest(output, 'sha-other'), /got 0/);
    assert.throws(() => pushDigest('', 'sha-abc'), /got 0/);
    assert.throws(() => pushDigest(output + output, 'sha-abc'), /got 2/);
  });
});

/** A registry in memory. A manifest is reachable by its digest and by each tag written to it. */
function fakeRegistry() {
  const store = new Map();
  const writes = [];
  const add = (image, content, mediaType = MANIFEST) => {
    const body = Buffer.from(typeof content === 'string' ? content : JSON.stringify(content));
    const manifest = { digest: sha256(body), mediaType, body };
    store.set(`${image} ${manifest.digest}`, manifest);
    return manifest.digest;
  };
  return {
    add,
    writes,
    tagged: (image, tag) => store.get(`${image} ${tag}`)?.digest,
    async get(image, reference) {
      return store.get(`${image} ${reference}`) ?? null;
    },
    async put(image, tag, mediaType, body) {
      writes.push(`${image}:${tag}`);
      const digest = add(image, body.toString(), mediaType);
      store.set(`${image} ${tag}`, store.get(`${image} ${digest}`));
    },
  };
}

describe('version tags never move (ADR-0014 section 6)', () => {
  function setup() {
    const registry = fakeRegistry();
    const api = registry.add('api', 'api index');
    const caddy = registry.add('caddy', 'caddy image');
    const images = [
      { image: 'api', digest: api },
      { image: 'caddy', digest: caddy },
    ];
    return { registry, api, caddy, images };
  }

  test('writes a new tag with the same digest, in order', async () => {
    const { registry, api, caddy, images } = setup();
    await writeVersionTags(registry, 'v1.0.0', images);
    assert.deepEqual(registry.writes, ['api:v1.0.0', 'caddy:v1.0.0']);
    assert.equal(registry.tagged('api', 'v1.0.0'), api);
    assert.equal(registry.tagged('caddy', 'v1.0.0'), caddy);
  });

  test('a re-run keeps a tag that holds the same digest', async () => {
    const { registry, images } = setup();
    await writeVersionTags(registry, 'v1.0.0', images);
    registry.writes.length = 0;
    await writeVersionTags(registry, 'v1.0.0', images);
    assert.deepEqual(registry.writes, []);
  });

  test('fails on a tag that holds another digest, and does not write Caddy', async () => {
    const { registry, images } = setup();
    const other = Buffer.from('another image');
    await registry.put('api', 'v1.0.0', MANIFEST, other);
    registry.writes.length = 0;
    await assert.rejects(writeVersionTags(registry, 'v1.0.0', images), /never moves/);
    assert.deepEqual(registry.writes, []);
    assert.equal(registry.tagged('api', 'v1.0.0'), sha256(other));
  });

  test('writes nothing if one digest is missing or unknown', async () => {
    const { registry, images } = setup();
    for (const digest of [undefined, '', 'sha-abc', `sha256:${'0'.repeat(64)}`]) {
      await assert.rejects(
        writeVersionTags(registry, 'v1.0.0', [images[0], { image: 'caddy', digest }]),
      );
    }
    assert.deepEqual(registry.writes, []);
  });

  test('refuses to write a tag that is not a version', async () => {
    const { registry, images } = setup();
    await assert.rejects(writeVersionTags(registry, 'latest', images), /not a version/);
    assert.deepEqual(registry.writes, []);
  });
});

describe('API index', () => {
  const parts = (amd64, arm64) => [
    { architecture: 'amd64', digest: amd64 },
    { architecture: 'arm64', digest: arm64 },
  ];

  test('lists both pushed digests and gives the same digest on a re-run', async () => {
    const registry = fakeRegistry();
    const amd64 = registry.add('api', 'amd64 image');
    const arm64 = registry.add('api', 'arm64 image');
    const digest = await makeIndex(registry, 'api', parts(amd64, arm64), 'sha-abc');
    assert.equal(await makeIndex(registry, 'api', parts(amd64, arm64), 'sha-abc'), digest);
    assert.equal(registry.tagged('api', 'sha-abc'), digest);
    const index = JSON.parse((await registry.get('api', digest)).body);
    assert.deepEqual(
      index.manifests.map((m) => [m.platform.architecture, m.digest, m.size]),
      [
        ['amd64', amd64, 11],
        ['arm64', arm64, 11],
      ],
    );
  });

  test('takes the entries of a part that is itself an index', async () => {
    const registry = fakeRegistry();
    const entry = (name) => ({ mediaType: OCI_MANIFEST, digest: name, size: 1 });
    const amd64 = registry.add('api', { manifests: [entry('a'), entry('b')] }, OCI_INDEX);
    const arm64 = registry.add('api', { manifests: [entry('c')] }, OCI_INDEX);
    const digest = await makeIndex(registry, 'api', parts(amd64, arm64), 'sha-abc');
    const index = JSON.parse((await registry.get('api', digest)).body);
    assert.equal(index.mediaType, OCI_INDEX);
    assert.deepEqual(
      index.manifests.map((m) => m.digest),
      ['a', 'b', 'c'],
    );
  });

  test('fails without both digests', async () => {
    const registry = fakeRegistry();
    const amd64 = registry.add('api', 'amd64 image');
    await assert.rejects(makeIndex(registry, 'api', parts(amd64, ''), 'sha-abc'));
    assert.deepEqual(registry.writes, []);
  });
});

describe('GHCR client', () => {
  const client = (respond) =>
    ghcr({
      repository: 'Owner/Repo',
      user: 'u',
      password: 'p',
      fetch: async (url, init) =>
        url.startsWith('https://ghcr.io/token?')
          ? Response.json({ token: 't' })
          : respond(url, init),
    });

  test('reads a manifest of the lowercase repository and computes its digest', async () => {
    let seen;
    const registry = client((url) => {
      seen = url;
      return new Response('body', { headers: { 'content-type': MANIFEST } });
    });
    const manifest = await registry.get('caddy', 'v1.0.0');
    assert.equal(seen, 'https://ghcr.io/v2/owner/repo/caddy/manifests/v1.0.0');
    assert.equal(manifest.digest, sha256('body'));
    assert.equal(manifest.mediaType, MANIFEST);
  });

  test('only 404 means that a tag does not exist', async () => {
    assert.equal(await client(() => new Response('', { status: 404 })).get('caddy', 'v1'), null);
    for (const status of [401, 403, 429, 500]) {
      await assert.rejects(client(() => new Response('', { status })).get('caddy', 'v1'));
    }
  });

  test('fails on content that does not match the requested digest', async () => {
    const registry = client(() => new Response('changed'));
    await assert.rejects(registry.get('caddy', sha256('body')), /The registry sent/);
  });

  test('fails on a refused write or sign-in', async () => {
    const refused = client(() => new Response('', { status: 403 }));
    await assert.rejects(refused.put('caddy', 'v1', MANIFEST, Buffer.from('x')), /Cannot write/);
    const noToken = ghcr({
      repository: 'o/r',
      user: 'u',
      password: 'p',
      fetch: async () => new Response('', { status: 401 }),
    });
    await assert.rejects(noToken.get('caddy', 'v1'), /sign-in/);
  });
});

describe('workflow', () => {
  const read = (path) => readFileSync(new URL(path, root), 'utf8').replaceAll('\r\n', '\n');
  const ci = read('.github/workflows/ci.yml');

  test('every action in the release path is pinned to a commit SHA (section 5, rule 7)', () => {
    for (const file of [ci, read('.github/actions/push-image/action.yml')]) {
      for (const [, action] of file.matchAll(/\buses: (\S+)/g)) {
        if (!action.startsWith('./')) assert.match(action, /@[0-9a-f]{40}$/);
      }
    }
  });

  test('the push gate needs every check, build and test job', () => {
    const jobs = [...ci.slice(ci.indexOf('\njobs:\n')).matchAll(/^ {2}([a-z0-9-]+):$/gm)].map(
      (m) => m[1],
    );
    const publish = /^release-(ready|tags)$|-push(-amd64|-arm64)?$/;
    const gate = /\n {2}release-ready:\n[\s\S]*?needs:\n((?: {6}- \S+\n)+)/.exec(ci)[1];
    assert.deepEqual(
      [...gate.matchAll(/- (\S+)/g)].map((m) => m[1]).sort(),
      jobs.filter((j) => !publish.test(j)).sort(),
    );
  });
});
