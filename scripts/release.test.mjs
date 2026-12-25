import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { after, before, describe, test } from 'node:test';
import { fileURLToPath } from 'node:url';

import {
  buildOptions,
  checkBuiltPacks,
  compareVersions,
  copyPacks,
  findBaselines,
  ghcr,
  githubList,
  makeIndex,
  otherTags,
  packMode,
  pushDigest,
  readBaseline,
  requireEarlierRunsDone,
  requireHighestVersion,
  requireNoNewerTag,
  saveBaseline,
  verifyImage,
  writeVersionTags,
} from './release.mjs';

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

  test('passes an alpha release and records the mode', () => {
    const result = check({ tag: 'v1.0.0-alpha.1', prerelease: 'true' });
    assert.equal(result.status, 0, result.stderr);
    assert.match(readFileSync(result.summary, 'utf8'), /pack mode `alpha`/);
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

const release = (tag_name, published_at, draft = false) => ({ tag_name, published_at, draft });

describe('earlier releases (ADR-0014 section 8)', () => {
  test('versions sort by number, and an alpha comes before its final version', () => {
    const sorted = [
      'v0.9.0',
      'v0.10.0-alpha.2',
      'v0.10.0-alpha.10',
      'v0.10.0',
      'v0.10.1-alpha.1',
      'v1.0.0',
    ];
    assert.deepEqual([...sorted].reverse().sort(compareVersions), sorted);
    assert.equal(compareVersions('v1.0.0', 'v1.0.0'), 0);
  });

  test('lists the other published version releases by version, not by publication time', () => {
    const releases = [
      release('v1.0.1', '2026-03-01T00:00:00Z'),
      release('v1.1.0', '2026-02-01T00:00:00Z'),
      release('v1.2.0', null, true),
      release('audio-te-20261209-1', '2026-04-01T00:00:00Z'),
      release('v2.0.0', '2026-04-01T00:00:00Z'),
    ];
    assert.deepEqual(otherTags(releases, 'v2.0.0'), ['v1.1.0', 'v1.0.1']);
  });

  test('a release must be higher than every other published version release', () => {
    const releases = ['v1.0.0', 'v1.1.0-alpha.1', 'v1.1.0'].map((tag) => release(tag, null));
    // A draft and a release of another kind do not count.
    releases.push(release('v9.0.0', null, true), release('audio-te-1', null));
    assert.doesNotThrow(() => requireHighestVersion(releases, 'v1.1.0'));
    assert.doesNotThrow(() => requireHighestVersion([], 'v1.0.0'));
    // A patch of an old version, and an alpha of a version that is already final.
    for (const current of ['v1.0.1', 'v1.1.0-alpha.2']) {
      assert.throws(
        () => requireHighestVersion([...releases, release(current, null)], current),
        /not higher than v1\.1\.0, .*Nothing is published\. Publish a version higher than v1\.1\.0/,
      );
    }
  });

  test('the tag job fails if a higher version has its Caddy tag', async () => {
    const releases = ['v1.0.0', 'v1.1.0', 'v1.2.0'].map((tag) => release(tag, null));
    const check = (version, ...tags) => requireNoNewerTag(tagged(...tags), releases, version);
    await assert.rejects(check('v1.0.0', 'v1.1.0'), /newer release v1\.1\.0 already has/);
    // A newer release with no tag, and an older release with one, block nothing.
    await check('v1.1.0', 'v1.0.0', 'v1.1.0');
    await check('v1.2.0', 'v1.0.0', 'v1.1.0');
  });

  /** Runs a command of the script with a GitHub and a GHCR that have `tags`, all pushed. */
  function command(name, tags, env) {
    const stub = `globalThis.fetch = async (url, init) => {
      if (init?.method === 'PUT') throw new Error('wrote ' + url);
      if (url.startsWith('https://api.github.com/'))
        return Response.json(${JSON.stringify(tags.map((tag) => release(tag, null)))});
      return url.includes('/token?') ? Response.json({ token: 't' }) : new Response('image');
    };`;
    const url = `data:text/javascript,${encodeURIComponent(stub)}`;
    return spawnSync(process.execPath, ['--import', url, script, name], {
      encoding: 'utf8',
      env: {
        ...process.env,
        GITHUB_REPOSITORY: 'o/r',
        GITHUB_ACTOR: 'a',
        GITHUB_SHA: 'abc',
        GH_TOKEN: 't',
        GITHUB_STEP_SUMMARY: '',
        ...env,
      },
    });
  }

  test('the baseline command refuses a release that is not the highest', () => {
    const result = command('baseline', ['v1.0.0', 'v1.1.0'], {
      TAG: 'v1.0.0',
      MODE: 'strict',
      BASELINE_DIR: 'unused',
    });
    assert.equal(result.status, 1);
    assert.match(result.stderr, /::error::Release v1\.0\.0 is not higher than v1\.1\.0/);
  });

  test('the tag command writes nothing for an old release after a newer one', () => {
    const result = command('tag', ['v1.0.0', 'v1.1.0'], {
      VERSION: 'v1.0.0',
      API_DIGEST: sha256('image'),
      CADDY_DIGEST: sha256('image'),
    });
    assert.equal(result.status, 1);
    assert.match(result.stderr, /::error::The newer release v1\.1\.0 already has/);
  });

  test('fails while the run of an earlier release is not completed, and names it', () => {
    const releases = [
      release('v1.0.0', '2026-01-01T00:00:00Z'),
      release('v1.1.0', '2026-02-01T00:00:00Z'),
      release('v1.2.0', '2026-03-01T00:00:00Z'),
    ];
    const run = (head_branch, status) => ({ head_branch, status, html_url: 'https://run' });
    for (const status of ['queued', 'waiting', 'pending', 'in_progress', 'requested']) {
      assert.throws(
        () => requireEarlierRunsDone(releases, [run('v1.0.0', status)], 'v1.1.0'),
        new RegExp(`v1\\.0\\.0 \\(${status}`),
      );
    }
    // Its own run, a completed run, a later release and a run of no version release.
    const runs = [
      run('v1.1.0', 'in_progress'),
      run('v1.0.0', 'completed'),
      run('v1.2.0', 'waiting'),
      run('audio-te-1', 'in_progress'),
    ];
    assert.doesNotThrow(() => requireEarlierRunsDone(releases, runs, 'v1.1.0'));
    assert.throws(() => requireEarlierRunsDone(releases, [], 'v9.9.9'), /does not have v9\.9\.9/);
  });

  /** A registry that has a Caddy version tag for each of `tags`. */
  const tagged = (...tags) => {
    const reads = [];
    return {
      reads,
      async get(image, tag) {
        assert.equal(image, 'caddy');
        reads.push(tag);
        return tags.includes(tag) ? { digest: sha256(tag) } : null;
      },
    };
  };
  const names = ({ baselines }) => baselines.map((b) => b.tag);

  test('takes the last release and the last strict release, and reads no older one', async () => {
    const tags = ['v1.2.0-alpha.2', 'v1.2.0-alpha.1', 'v1.1.0', 'v1.0.0'];
    const registry = tagged(...tags);
    const found = await findBaselines(registry, tags);
    assert.deepEqual(names(found), ['v1.2.0-alpha.2', 'v1.1.0']);
    assert.deepEqual(
      found.baselines.map((b) => b.mode),
      ['alpha', 'strict'],
    );
    assert.ok(!registry.reads.includes('v1.0.0'));
  });

  test('passes one release once when it is both', async () => {
    const found = await findBaselines(tagged('v1.1.0', 'v1.0.0'), ['v1.1.0', 'v1.0.0']);
    assert.deepEqual(names(found), ['v1.1.0']);
  });

  test('skips and lists a release with no Caddy version tag', async () => {
    const tags = ['v1.2.0', 'v1.1.0-alpha.1', 'v1.0.0'];
    const found = await findBaselines(tagged('v1.1.0-alpha.1', 'v1.0.0'), tags);
    assert.deepEqual(names(found), ['v1.1.0-alpha.1', 'v1.0.0']);
    assert.deepEqual(found.skipped, ['v1.2.0']);
  });

  test('works with no earlier release and with no strict release', async () => {
    assert.deepEqual(names(await findBaselines(tagged(), [])), []);
    const tags = ['v1.0.0-alpha.1'];
    assert.deepEqual(names(await findBaselines(tagged(...tags), tags)), tags);
  });

  test('a registry that cannot be read fails', async () => {
    const registry = {
      get: async () => {
        throw new Error('500');
      },
    };
    await assert.rejects(findBaselines(registry, ['v1.0.0']), /500/);
  });

  test('reads every page of a list, and fails on a refused read', async () => {
    const pages = [Array(100).fill(1), [2]];
    const urls = [];
    const api = {
      repository: 'Owner/Repo',
      token: 't',
      fetch: async (url) => {
        urls.push(url);
        return Response.json({ workflow_runs: pages[urls.length - 1] });
      },
    };
    const all = await githubList(api, 'actions/runs?event=release', 'workflow_runs');
    assert.equal(all.length, 101);
    assert.equal(
      urls[1],
      'https://api.github.com/repos/Owner/Repo/actions/runs?event=release&per_page=100&page=2',
    );
    const refused = { ...api, fetch: async () => new Response('', { status: 403 }) };
    await assert.rejects(githubList(refused, 'releases'), /403/);
  });
});

describe('proof of an earlier image (ADR-0014 section 4, rule 6)', () => {
  const baseline = { tag: 'v1.0.0', digest: sha256('image') };
  const answer = (...subjects) =>
    JSON.stringify([
      { verificationResult: { statement: { subject: subjects.map((name) => ({ name })) } } },
    ]);

  test('verifies the digest against the release workflow of its tag', () => {
    let seen;
    verifyImage('Owner/Repo', baseline, (file, args) => {
      seen = [file, ...args];
      return answer('ghcr.io/owner/repo/caddy');
    });
    assert.deepEqual(seen, [
      'gh',
      'attestation',
      'verify',
      `oci://ghcr.io/owner/repo/caddy@${baseline.digest}`,
      '--repo',
      'Owner/Repo',
      '--cert-identity',
      'https://github.com/Owner/Repo/.github/workflows/ci.yml@refs/tags/v1.0.0',
      '--deny-self-hosted-runners',
      '--format',
      'json',
    ]);
  });

  test('fails on another subject name, no subject or a failed command', () => {
    for (const output of [answer('ghcr.io/owner/repo/api'), answer(), '[]']) {
      assert.throws(() => verifyImage('Owner/Repo', baseline, () => output), /does not name/);
    }
    assert.throws(() =>
      verifyImage('Owner/Repo', baseline, () => {
        throw new Error('no attestation');
      }),
    );
  });

  test('copies the packs without starting a container, and removes it after a failure', () => {
    const calls = [];
    const run = (file, args) => {
      calls.push([file, ...args].join(' '));
      if (args[0] === 'cp') throw new Error('copy failed');
      return 'abc\n';
    };
    assert.throws(() => copyPacks('image@sha256:1', 'out', run), /copy failed/);
    assert.deepEqual(calls, [
      'docker create --platform linux/amd64 image@sha256:1',
      'docker cp abc:/srv/packs/. out',
      'docker rm abc',
    ]);
  });
});

describe('baseline manifests and the release build', () => {
  let folder;
  before(() => {
    folder = mkdtempSync(join(tmpdir(), 'release-baseline-'));
  });
  after(() => rmSync(folder, { recursive: true, force: true }));

  function writePacks(into, mode, packIds) {
    for (const packId of packIds) {
      mkdirSync(join(into, packId), { recursive: true });
      writeFileSync(join(into, packId, 'manifest.json'), JSON.stringify({ packId, mode }));
    }
  }

  const alphaTag = 'v1.1.0-alpha.1';
  function save(name, { tags = [alphaTag, 'v1.0.0'], mode = 'strict', ...overrides } = {}) {
    const out = join(folder, name);
    const verified = [];
    const index = saveBaseline({
      release: 'v1.1.0',
      mode,
      tags,
      registry: { get: async (_image, tag) => ({ digest: sha256(tag) }) },
      verify: async (b) => verified.push(b.tag),
      fetchPacks: async (b, into) => {
        assert.ok(verified.includes(b.tag), 'verify comes before the read');
        writePacks(into, b.tag.includes('alpha') ? 'alpha' : 'strict', ['te-core']);
      },
      folder: out,
      ...overrides,
    });
    return { out, index, verified };
  }

  test('saves the manifests of both releases with an index', async () => {
    const { out, index, verified } = save('both');
    const saved = await index;
    assert.deepEqual(verified, [alphaTag, 'v1.0.0']);
    assert.deepEqual(readBaseline(out, 'v1.1.0', 'strict'), saved);
    assert.deepEqual(buildOptions(saved, ['te-core', 'hi-core'], out), [
      '--mode',
      'strict',
      '--previous-manifest',
      join(out, `${alphaTag}/te-core.json`),
      '--previous-manifest',
      join(out, 'v1.0.0/te-core.json'),
      '--new-pack',
      'hi-core',
    ]);
  });

  test('with no earlier release, every pack is new', async () => {
    const { out, index } = save('none', { tags: [], mode: 'alpha' });
    assert.deepEqual(buildOptions(await index, ['te-core'], out), [
      '--mode',
      'alpha',
      '--new-pack',
      'te-core',
    ]);
  });

  test('passes the manifest of a pack that the content no longer has', async () => {
    const { out, index } = save('removed', { tags: ['v1.0.0'] });
    const options = buildOptions(await index, ['hi-core'], out);
    assert.ok(options.includes(join(out, 'v1.0.0/te-core.json')));
  });

  test('saves no index after a failed verify or read, or a wrong manifest', async () => {
    const failures = {
      verify: {
        verify: async () => {
          throw new Error('no attestation');
        },
      },
      read: {
        fetchPacks: async () => {
          throw new Error('no image');
        },
      },
      empty: { fetchPacks: async () => {} },
      mode: { fetchPacks: async (_b, into) => writePacks(into, 'strict', ['te-core']) },
    };
    for (const [name, override] of Object.entries(failures)) {
      const { out, index } = save(`failed-${name}`, override);
      await assert.rejects(index);
      assert.ok(!existsSync(join(out, 'index.json')), name);
    }
  });

  test('the build refuses a missing or foreign index', async () => {
    const { out, index } = save('foreign');
    await index;
    assert.throws(() => readBaseline(join(folder, 'missing'), 'v1.1.0', 'strict'), /is missing/);
    assert.throws(() => readBaseline(out, 'v1.2.0', 'strict'), /is not the baseline/);
    assert.throws(() => readBaseline(out, 'v1.1.0', 'alpha'), /is not the baseline/);
  });

  test('a strict release refuses an alpha manifest, and each pack must be built', () => {
    const dist = join(folder, 'dist');
    writePacks(dist, 'alpha', ['te-core']);
    assert.equal(checkBuiltPacks(dist, 'alpha', ['te-core'])[0].mode, 'alpha');
    assert.throws(() => checkBuiltPacks(dist, 'strict', ['te-core']), /got alpha/);
    assert.throws(() => checkBuiltPacks(dist, 'alpha', ['te-core', 'hi-core']), /got none/);
  });

  test('the release build command fails without a baseline', () => {
    const result = spawnSync(process.execPath, [script, 'build'], {
      encoding: 'utf8',
      env: {
        ...process.env,
        TAG: 'v1.0.0',
        MODE: 'strict',
        BASELINE_DIR: join(folder, 'missing'),
      },
    });
    assert.equal(result.status, 1);
    assert.match(result.stderr, /::error::.*is missing/);
  });

  // A copy of both scripts with a pack build that writes only the manifests, and no real vite.
  test('the release build passes its options through the web build and checks the packs', async () => {
    const { out, index } = save('success', { tags: ['v1.0.0'] });
    await index;
    const tree = realpathSync(mkdtempSync(join(folder, 'tree-')));
    const write = (path, text) => {
      mkdirSync(dirname(join(tree, path)), { recursive: true });
      writeFileSync(join(tree, path), text);
    };
    for (const path of ['scripts/release.mjs', 'apps/web/build.mjs', 'apps/web/build-number.ts']) {
      write(path, readFileSync(new URL(path, root), 'utf8'));
    }
    // Two commits, so the build number of this tree is 2.
    const git = (...args) => {
      const identity = ['-c', 'user.name=t', '-c', 'user.email=t@example.test'];
      execFileSync('git', [...identity, '-c', 'commit.gpgsign=false', ...args], { cwd: tree });
    };
    git('init', '--quiet');
    for (const message of ['one', 'two']) {
      git('commit', '--quiet', '--allow-empty', '--no-verify', '-m', message);
    }
    write('content/pack-version.json', JSON.stringify({ 'te-core': {}, 'hi-core': {} }));
    write(
      'packages/content-tools/src/pack/cli.ts',
      `const fs = process.getBuiltinModule('node:fs');
      const args = process.argv.slice(2);
      console.log('pack', JSON.stringify(args));
      const out = args[0] === '--out' ? args[1] : 'dist/packs';
      for (const packId of ['te-core', 'hi-core']) {
        fs.mkdirSync(out + '/' + packId, { recursive: true });
        const manifest = { packId, version: 2, mode: 'strict', lessonIds: [] };
        fs.writeFileSync(out + '/' + packId + '/manifest.json', JSON.stringify(manifest));
      }`,
    );
    write('node_modules/vite/package.json', JSON.stringify({ name: 'vite' }));
    write('node_modules/vite/bin/vite.js', '');
    const summary = join(tree, 'summary');
    const result = spawnSync(process.execPath, [join(tree, 'scripts/release.mjs'), 'build'], {
      encoding: 'utf8',
      env: {
        ...process.env,
        TAG: 'v1.1.0',
        MODE: 'strict',
        BASELINE_DIR: out,
        GITHUB_STEP_SUMMARY: summary,
      },
    });
    assert.equal(result.status, 0, result.stderr);
    const passed = JSON.parse(/^pack (.*)$/m.exec(result.stdout)[1]);
    assert.deepEqual(passed, buildOptions(await index, ['te-core', 'hi-core'], out));
    assert.match(readFileSync(summary, 'utf8'), /\| `hi-core` \| 2 \| `strict` \| 0 \|/);
    assert.match(readFileSync(summary, 'utf8'), /release notes: `App build: 2`\n/);

    // The `packs` command takes the same options, and builds into its own folder.
    const only = join(tree, 'packs-only');
    const packsSummary = join(tree, 'packs-summary');
    const signing = spawnSync(process.execPath, [join(tree, 'scripts/release.mjs'), 'packs'], {
      encoding: 'utf8',
      env: {
        ...process.env,
        TAG: 'v1.1.0',
        MODE: 'strict',
        BASELINE_DIR: out,
        PACKS_DIR: only,
        GITHUB_STEP_SUMMARY: packsSummary,
      },
    });
    assert.equal(signing.status, 0, signing.stderr);
    assert.deepEqual(JSON.parse(/^pack (.*)$/m.exec(signing.stdout)[1]), [
      '--out',
      only,
      ...passed,
    ]);
    assert.equal(checkBuiltPacks(only, 'strict', ['te-core', 'hi-core']).length, 2);
    assert.match(readFileSync(packsSummary, 'utf8'), /\| `hi-core` \| 2 \| `strict` \| 0 \|/);
  });

  test('the web build refuses every other option, such as an override', () => {
    const build = fileURLToPath(new URL('apps/web/build.mjs', root));
    for (const args of [
      ['--override-lesson', 'te-lesson-hello'],
      ['--mode'],
      ['--mode', 'beta'],
      ['--new-pack'],
      ['te-core'],
    ]) {
      const result = spawnSync(process.execPath, [build, ...args], { encoding: 'utf8' });
      assert.equal(result.status, 2, args.join(' '));
    }
  });
});

describe('workflow', () => {
  const read = (path) => readFileSync(new URL(path, root), 'utf8').replaceAll('\r\n', '\n');
  const ci = read('.github/workflows/ci.yml');

  test('every action in the release path is pinned to a commit SHA (section 5, rule 7)', () => {
    const composites = ['api-build-cache', 'push-image'].map((name) =>
      read(`.github/actions/${name}/action.yml`),
    );
    for (const file of [ci, ...composites]) {
      for (const [, action] of file.matchAll(/\buses: (\S+)/g)) {
        if (!action.startsWith('./')) assert.match(action, /@[0-9a-f]{40}$/);
      }
    }
  });

  const job = (name) => new RegExp(`\n  ${name}:\n[\\s\\S]*?(?=\n\n  \\S|$)`).exec(ci)[0];
  const jobNames = [...ci.slice(ci.indexOf('\njobs:\n')).matchAll(/^ {2}([a-z0-9-]+):$/gm)].map(
    (m) => m[1],
  );
  const releaseOnly =
    "github.event_name == 'release' && startsWith(github.event.release.tag_name, 'v')";

  test('the release check may only read, and saves the baseline', () => {
    const check = job('release-check');
    assert.match(check, /permissions:\n(?: {6}[a-z-]+: read.*\n){4} {4}outputs:/);
    for (const name of ['contents', 'packages', 'attestations', 'actions']) {
      assert.ok(check.includes(`      ${name}: read`), name);
    }
    assert.match(check, /run: node scripts\/release\.mjs baseline\n/);
    assert.match(check, /name: release-baseline\n/);
  });

  test('a release builds the Caddy image with the mode and the baseline', () => {
    const image = job('caddy-image');
    assert.ok(image.includes(`if: ${releaseOnly}\n        env:`));
    assert.ok(image.includes('MODE: ${{ needs.release-check.outputs.mode }}'));
    assert.match(image, /name: release-baseline\n[\s\S]*run: node scripts\/release\.mjs build\n/);
    // The build with no release options never runs for a version release.
    assert.match(
      image,
      /if: github\.event_name != 'release' \|\| !startsWith\(github\.event\.release\.tag_name, 'v'\)\n {8}run: npm run build -w apps\/web\n/,
    );
    assert.equal(image.match(/npm run build/g).length, 1);
  });

  // The build number counts the commits, so a shallow clone fails the build (ADR-0015).
  test('every job that builds the web app has a full clone', () => {
    const builders = ['caddy-image', 'web-test', 'web-build', 'e2e-shard', 'e2e-timing', 'e2e-api'];
    for (const name of builders) {
      assert.match(
        job(name),
        /uses: actions\/checkout@.*\n {8}with:\n(?: {10}.*\n)*? {10}fetch-depth: 0\b/,
        name,
      );
    }
    // A new job that builds the web app must join the list above.
    const builds =
      /run: (npm run build|npm test$|npm run test:e2e|node scripts\/release\.mjs build)/m;
    assert.deepEqual(
      jobNames.filter((name) => builds.test(job(name))),
      builders,
    );
  });

  // A required check must fail when one of its parts fails. A skipped job counts as passed, so
  // the gate job must always run. scripts/ci-changes.test.mjs runs the script of each gate.
  test('each split required check needs all of its parts and always runs', () => {
    const gates = {
      rust: ['rust-test', 'rust-check'],
      web: ['web-test', 'web-build'],
      e2e: ['e2e-shard', 'e2e-timing', 'e2e-api'],
    };
    for (const [name, parts] of Object.entries(gates)) {
      const text = job(name);
      assert.ok(text.includes(`\n    needs: [changes, ${parts.join(', ')}]\n`), name);
      assert.ok(text.includes('\n    if: ${{ always() }}\n'), name);
    }
  });

  // The jobs name the Playwright projects to run, so a new project could run in none of them.
  test('every end-to-end project runs in a CI job, and no shard is left out', () => {
    const config = read('apps/web/playwright.config.ts');
    const projects = [...config.matchAll(/^ {6}name: '([^']+)',$/gm)].map((m) => m[1]);
    assert.ok(projects.length >= 4);
    const run = job('e2e-shard') + job('e2e-timing');
    for (const project of projects) {
      assert.match(run, new RegExp(`--project=${project}(?![\\w-])`), project);
    }
    const entries = [
      ...job('e2e-shard').matchAll(
        /- \{\s*browser: (\w+),\s*shard: (\d+),\s*total: (\d+),\s*projects: '([^']+)',?\s*\}/g,
      ),
    ];
    for (const browser of new Set(entries.map((entry) => entry[1]))) {
      const parts = entries.filter((entry) => entry[1] === browser);
      // Each part of the browser, one time, with the same projects.
      assert.deepEqual(
        parts.map((entry) => `${entry[2]}/${entry[3]} ${entry[4]}`),
        parts.map((_, i) => `${i + 1}/${parts.length} ${parts[0][4]}`),
        browser,
      );
      // A job installs one browser only, so its projects must use that browser.
      for (const [, project] of parts[0][4].matchAll(/--project=([\w-]+)/g)) {
        assert.ok(project === browser || project.startsWith(`${browser}-`), project);
      }
    }
    // No entry of the matrix escapes the checks above.
    assert.ok(entries.length > 0);
    assert.equal(entries.length, job('e2e-shard').match(/\bbrowser: /g).length);
    assert.ok(job('e2e-shard').includes('--shard=${{ matrix.shard }}/${{ matrix.total }}'));
  });

  test('no release step overrides the release check (ADR-0014 section 8)', () => {
    for (const text of [ci, read('scripts/release.mjs'), read('apps/web/build.mjs')]) {
      assert.ok(!text.includes('--override-lesson'));
    }
  });

  const needs = (name) =>
    [.../\n {4}needs:\n((?: {6}- \S+\n)+)/.exec(job(name))[1].matchAll(/- (\S+)/g)].map(
      (m) => m[1],
    );

  // Counts the word 'secrets' in each expression: inside ${{ }}, and in an `if:` value, which
  // needs no braces. The value includes the lines of a block that are indented below the key.
  function secretUses(yaml) {
    const expressions = yaml.match(/\$\{\{[\s\S]*?\}\}/g) ?? [];
    // Without the braced expressions, so an `if:` value is not counted twice.
    const lines = yaml.replace(/\$\{\{[\s\S]*?\}\}/g, '').split(/\r?\n/);
    lines.forEach((line, i) => {
      // Also a quoted key, and a key inside a flow mapping such as `{ if: ... }`.
      const key = /^( *(?:- )?)(?:.*[{,] *)?["']?if["']?:(.*)$/.exec(line);
      if (!key) return;
      expressions.push(key[2]);
      for (const next of lines.slice(i + 1)) {
        if (next.trim() !== '' && next.search(/\S/) <= key[1].length) break;
        expressions.push(next);
      }
    });
    return expressions.flatMap((expression) => expression.match(/\bsecrets\b/g) ?? []).length;
  }

  test('the count of secret uses includes an if value with no braces', () => {
    assert.equal(secretUses("    if: secrets.A != ''\n"), 1);
    assert.equal(secretUses('      - if: >-\n          github.ref &&\n\n          secrets.A\n'), 1);
    assert.equal(secretUses('    if: ${{ secrets.A }}\n'), 1);
    assert.equal(secretUses('    if: |\n      ${{ secrets.A }}\n'), 1);
    assert.equal(secretUses('      - { if: secrets.A, run: x }\n'), 1);
    assert.equal(secretUses('      - {name: x, "if": secrets.A}\n'), 1);
    assert.equal(secretUses("    'if': secrets.A\n"), 1);
    assert.equal(secretUses('      - if: always()\n        name: no secrets here\n'), 0);
  });

  test('only the signing step of one release job reads the signing key (section 7)', () => {
    assert.equal(ci.match(/secrets\.OT_PACK_SIGNING_KEY/g).length, 1);
    // Also a use inside a function, such as toJSON(secrets) or format('{0}', secrets.NAME).
    assert.equal(secretUses(ci), 1, 'no other secret');
    assert.ok(!ci.includes('secrets: inherit'));
    const signing = job('sign-packs');
    const steps = signing.split(/\n {6}- /);
    const withKey = steps.filter((step) => step.includes('secrets.OT_PACK_SIGNING_KEY'));
    assert.equal(withKey.length, 1);
    assert.match(
      withKey[0],
      /\n {8}env:\n {10}OT_PACK_SIGNING_KEY: \$\{\{ secrets\.OT_PACK_SIGNING_KEY \}\}\n/,
    );
    assert.match(withKey[0], /\n {8}run: node scripts\/pack-signature\.mjs sign /);
    assert.ok(signing.includes(`\n    if: ${releaseOnly}\n`));
    assert.ok(signing.includes('\n    environment: release\n'));
    assert.ok(signing.includes('\n    permissions:\n      contents: read\n    outputs:\n'));
  });

  test('the signing job installs nothing and restores no cache', () => {
    const signing = job('sign-packs');
    for (const word of [/\bnpm\b/, /\bnpx\b/, /actions\/cache/, /rust-cache/, /^ +cache:/m]) {
      assert.doesNotMatch(signing.replace(/^ *#.*$/gm, ''), word);
    }
    assert.ok(signing.includes('package-manager-cache: false'));
    assert.deepEqual(
      [...signing.matchAll(/\brun: (.*)/g)].map((m) => m[1].split(' ').slice(0, 3).join(' ')),
      ['node scripts/pack-signature.mjs sign'],
    );
    // The script itself imports only Node.js built-in modules.
    const source = read('scripts/pack-signature.mjs');
    for (const [, from] of source.matchAll(/\bfrom '([^']+)'/g)) assert.match(from, /^node:/);
    assert.doesNotMatch(source, /\bimport\(/);
  });

  test('signing runs after every build and test job, and before the Caddy image', () => {
    const later = ['caddy-image', 'sign-packs'];
    assert.deepEqual(
      needs('sign-packs').sort(),
      needs('release-ready')
        .filter((name) => !later.includes(name))
        .sort(),
    );
    for (const name of ['release-packs', 'sign-packs']) {
      assert.ok(needs('release-ready').includes(name), name);
      assert.ok(job(name).includes(`\n    if: ${releaseOnly}\n`), name);
      assert.ok(jobNames.includes(name), name);
    }
    const image = job('caddy-image');
    assert.ok(image.includes('needs: [release-check, changes, sign-packs]'));
    assert.ok(
      image.includes(
        "&& (needs.sign-packs.result == 'success' || github.event_name != 'release'\n" +
          "      || !startsWith(github.event.release.tag_name, 'v'))",
      ),
    );
    // Verify and add the signatures after the release build and before the image build.
    assert.match(
      image,
      /release\.mjs build\n[\s\S]*pack-signature\.mjs attach [^\n]* apps\/web\/dist\/packs\n[\s\S]*docker build /,
    );
  });

  test('the unsigned artifact holds only manifests', () => {
    const packing = job('release-packs');
    assert.ok(packing.includes('path: ${{ runner.temp }}/release-packs/*/manifest.json\n'));
    assert.ok(!packing.includes('environment:'));
  });

  test('the push gate needs every check, build and test job', () => {
    const publish = /^release-(ready|tags)$|-push(-amd64|-arm64)?$/;
    // api-cache-prune runs after a push to main only. A release run skips it, so release-ready
    // must not need it: that would skip the release gate.
    const pushOnly = ['api-cache-prune'];
    const gate = /\n {2}release-ready:\n[\s\S]*?needs:\n((?: {6}- \S+\n)+)/.exec(ci)[1];
    assert.deepEqual(
      [...gate.matchAll(/- (\S+)/g)].map((m) => m[1]).sort(),
      jobNames.filter((j) => !publish.test(j) && !pushOnly.includes(j)).sort(),
    );
  });

  // A release must build with no cache and with the default optimization level of the Dockerfile.
  test('a release uses no API build cache, builder or lower optimization level', () => {
    const uses = [
      ...ci.matchAll(/- uses: \.\/\.github\/actions\/api-build-cache\n(?: {8}(if: .*)\n)?/g),
    ];
    assert.ok(uses.length > 0);
    assert.equal(uses.length, ci.match(/uses: \.\/\.github\/actions\/api-build-cache/g).length);
    for (const [, condition] of uses) {
      assert.equal(condition, "if: github.event_name != 'release'");
    }
    const guarded = {
      APP_OPT_LEVEL: "${{ github.event_name != 'release' && '0' || '3' }}",
      BUILDX_BUILDER: "${{ github.event_name != 'release' && 'ci' || '' }}",
    };
    for (const [name, expression] of Object.entries(guarded)) {
      const values = [...ci.matchAll(new RegExp(`\\b${name}: (.*)`, 'g'))];
      assert.ok(values.length > 0, name);
      for (const [, value] of values) assert.equal(value, expression, name);
    }
  });
});
