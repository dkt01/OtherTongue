// The release logic of .github/workflows/ci.yml (ADR-0014). Only Node.js built-in modules, so a
// job that can write packages runs no installed dependency.
//
//   node scripts/release.mjs check              checks the release event, prints the pack mode
//   node scripts/release.mjs baseline           saves the pack manifests of the earlier releases
//   node scripts/release.mjs build              builds the web app, checks the packs and
//                                               prints the app build number
//   node scripts/release.mjs packs              builds the packs of the release only, and checks
//                                               them; the signing job signs their manifests
//   node scripts/release.mjs push-digest <tag>  reads `docker push` output on stdin, prints the digest
//   node scripts/release.mjs index              makes the multi-architecture API index
//   node scripts/release.mjs tag                writes the version tags and the digest table
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  appendFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { buildNumber } from '../apps/web/build-number.ts';

// ADR-0014 section 2, rule 1.
const VERSION = /^v(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)(-alpha\.[1-9][0-9]*)?$/;
const DIGEST = /^sha256:[0-9a-f]{64}$/;
const PACK_ID = /^[a-z]{2,3}-core$/;
const root = fileURLToPath(new URL('../', import.meta.url));

const OCI_INDEX = 'application/vnd.oci.image.index.v1+json';
const OCI_MANIFEST = 'application/vnd.oci.image.manifest.v1+json';
const DOCKER_LIST = 'application/vnd.docker.distribution.manifest.list.v2+json';
const DOCKER_MANIFEST = 'application/vnd.docker.distribution.manifest.v2+json';
const MANIFEST_TYPES = [OCI_INDEX, OCI_MANIFEST, DOCKER_LIST, DOCKER_MANIFEST];

/** The pack mode of a release (ADR-0014 section 3). Throws unless the tag and the flag agree. */
export function packMode(tag, prerelease) {
  const match = VERSION.exec(tag);
  if (!match) {
    throw new Error(
      `Tag ${JSON.stringify(tag)} is not vX.Y.Z or vX.Y.Z-alpha.N. Nothing is published.`,
    );
  }
  if (prerelease !== 'true' && prerelease !== 'false') {
    throw new Error('The pre-release flag must be "true" or "false".');
  }
  const alpha = match[4] !== undefined;
  if (alpha !== (prerelease === 'true')) {
    throw new Error(
      `Tag ${tag} and the pre-release flag (${prerelease}) do not agree. ` +
        'Set the flag for vX.Y.Z-alpha.N only. Nothing is published.',
    );
  }
  return alpha ? 'alpha' : 'strict';
}

/** Fails unless the commit is on main (ADR-0014 section 2, rule 3). */
function requireOnMain(commit) {
  const git = (...args) => execFileSync('git', args, { stdio: 'inherit' });
  git('fetch', '--no-tags', 'origin', '+refs/heads/main:refs/remotes/origin/main');
  try {
    git('merge-base', '--is-ancestor', commit, 'refs/remotes/origin/main');
  } catch {
    throw new Error(`Commit ${commit} is not on main. Nothing is published.`);
  }
}

function check(env) {
  const { TAG: tag = '', PRERELEASE: prerelease = '', GITHUB_REF: ref, GITHUB_SHA: sha } = env;
  // The pattern comes first: nothing else uses the tag before it passes.
  const mode = packMode(tag, prerelease);
  if (ref !== `refs/tags/${tag}`) {
    throw new Error(`The run ref is ${ref}, not refs/tags/${tag}. Nothing is published.`);
  }
  requireOnMain(required(env, 'GITHUB_SHA', sha));
  console.log(`Release ${tag}: pack mode ${mode}.`);
  append(env.GITHUB_STEP_SUMMARY, `Release \`${tag}\`: pack mode \`${mode}\`.\n`);
  append(env.GITHUB_OUTPUT, `mode=${mode}\n`);
}

// The mode of an earlier release comes from its tag, not from the flag, which stays editable.
const tagMode = (tag) => (VERSION.exec(tag)[4] === undefined ? 'strict' : 'alpha');

/** Sort order of two version tags. X.Y.Z-alpha.N comes before X.Y.Z. */
export function compareVersions(a, b) {
  const parts = (tag) => {
    const [, major, minor, patch, suffix] = VERSION.exec(tag);
    const alpha = suffix === undefined ? Infinity : Number(suffix.slice('-alpha.'.length));
    return [Number(major), Number(minor), Number(patch), alpha];
  };
  const other = parts(b);
  for (const [i, part] of parts(a).entries()) {
    if (part !== other[i]) return part < other[i] ? -1 : 1;
  }
  return 0;
}

/** The tags of the other published version releases, highest version first. */
export function otherTags(releases, current) {
  return releases
    .filter((r) => !r.draft && VERSION.test(r.tag_name) && r.tag_name !== current)
    .map((r) => r.tag_name)
    .sort((a, b) => compareVersions(b, a));
}

/**
 * Fails unless `current` is higher than every other published version release, given-up ones
 * included. A lower release could ship a pack version that later baselines never see.
 */
export function requireHighestVersion(releases, current) {
  const [highest] = otherTags(releases, current);
  if (highest && compareVersions(highest, current) > 0) {
    throw new Error(
      `Release ${current} is not higher than ${highest}, which is already published. Nothing is ` +
        `published. Publish a version higher than ${highest}.`,
    );
  }
}

/**
 * Fails if a higher version already has its Caddy version tag. "Re-run failed jobs" of an old
 * release does not repeat the release check, so the tag job checks again.
 */
export async function requireNoNewerTag(registry, releases, version) {
  for (const tag of otherTags(releases, version)) {
    if (compareVersions(tag, version) > 0 && (await registry.get('caddy', tag))) {
      throw new Error(
        `The newer release ${tag} already has its version tag, so ${version} gets none. ` +
          `Publish a version higher than ${tag}.`,
      );
    }
  }
}

/**
 * Fails while the run of a release that was published before this one is not completed. Such a
 * release has no version tag yet, so the check would skip it, and two releases could ship one pack
 * version with different content.
 */
export function requireEarlierRunsDone(releases, runs, current) {
  const published = new Map(
    releases
      .filter((r) => !r.draft && VERSION.test(r.tag_name))
      .map((r) => [r.tag_name, Date.parse(r.published_at)]),
  );
  const own = published.get(current);
  if (own === undefined) throw new Error(`The list of releases does not have ${current}.`);
  // The run of a release has the tag name as its branch name.
  const open = runs.filter(
    (run) =>
      run.status !== 'completed' &&
      run.head_branch !== current &&
      published.get(run.head_branch) <= own,
  );
  if (open.length > 0) {
    const names = open.map((run) => `${run.head_branch} (${run.status}, ${run.html_url})`);
    throw new Error(
      `An earlier release is not finished: ${names.join('; ')}. Approve, reject or cancel its ` +
        'run, wait for it to end, then re-run this job. Nothing is published.',
    );
  }
}

/**
 * The last release and the last strict release, by version. A release with no Caddy version tag
 * was given up (ADR-0014 section 6, rule 5), so it is skipped.
 */
export async function findBaselines(registry, tags) {
  const skipped = [];
  let last;
  let lastStrict;
  for (const tag of tags) {
    const image = await registry.get('caddy', tag);
    if (!image) {
      skipped.push(tag);
      continue;
    }
    const release = { tag, mode: tagMode(tag), digest: image.digest };
    last ??= release;
    if (release.mode === 'strict') {
      lastStrict = release;
      break;
    }
  }
  // One release can be both. It is passed to the pack build once.
  const baselines = [...new Set([last, lastStrict])].filter(Boolean);
  return { baselines, skipped };
}

/** Fails unless the release workflow of this tag built the image (ADR-0014 section 4, rule 6). */
export function verifyImage(repository, { tag, digest }, run) {
  const name = `ghcr.io/${repository.toLowerCase()}/caddy`;
  const output = run('gh', [
    'attestation',
    'verify',
    `oci://${name}@${digest}`,
    '--repo',
    repository,
    '--cert-identity',
    `https://github.com/${repository}/.github/workflows/ci.yml@refs/tags/${tag}`,
    '--deny-self-hosted-runners',
    '--format',
    'json',
  ]);
  const subjects = JSON.parse(output).flatMap((r) => r.verificationResult.statement.subject);
  if (subjects.length === 0 || subjects.some((subject) => subject.name !== name)) {
    throw new Error(`The attestation of ${name}@${digest} does not name this image.`);
  }
}

/** Copies the packs out of an image. It makes a container, and never starts it. */
export function copyPacks(image, folder, run) {
  const id = run('docker', ['create', '--platform', 'linux/amd64', image]).trim();
  try {
    run('docker', ['cp', `${id}:/srv/packs/.`, folder]);
  } finally {
    run('docker', ['rm', id]);
  }
}

/** The pack manifests below `folder`, by pack ID. */
function readManifests(folder) {
  const manifests = new Map();
  for (const entry of readdirSync(folder, { withFileTypes: true })) {
    if (!entry.isDirectory() || !PACK_ID.test(entry.name)) continue;
    const text = readFileSync(join(folder, entry.name, 'manifest.json'), 'utf8');
    const manifest = JSON.parse(text);
    if (manifest.packId !== entry.name) {
      throw new Error(`The manifest in ${entry.name} names the pack ${manifest.packId}.`);
    }
    manifests.set(entry.name, { manifest, text });
  }
  return manifests;
}

/**
 * Saves the manifests of the baseline releases in `folder`, with `index.json` that lists them.
 * `verify(release)` and `fetchPacks(release, folder)` throw on any failure, which stops the run.
 */
export async function saveBaseline({ release, mode, tags, registry, verify, fetchPacks, folder }) {
  const { baselines, skipped } = await findBaselines(registry, tags);
  const index = { release, mode, baselines: [], skipped };
  mkdirSync(folder, { recursive: true });
  for (const baseline of baselines) {
    // Verify first: nothing reads an image that this workflow did not build.
    await verify(baseline);
    const packs = mkdtempSync(join(tmpdir(), 'release-packs-'));
    try {
      await fetchPacks(baseline, packs);
      const manifests = readManifests(packs);
      if (manifests.size === 0) throw new Error(`The image of ${baseline.tag} has no pack.`);
      const files = {};
      mkdirSync(join(folder, baseline.tag), { recursive: true });
      for (const [packId, { manifest, text }] of manifests) {
        if (manifest.mode !== baseline.mode) {
          throw new Error(
            `${baseline.tag} is a ${baseline.mode} release, but its ${packId} manifest has ` +
              `mode ${manifest.mode}.`,
          );
        }
        files[packId] = `${baseline.tag}/${packId}.json`;
        writeFileSync(join(folder, files[packId]), text);
      }
      index.baselines.push({ ...baseline, manifests: files });
    } finally {
      rmSync(packs, { recursive: true, force: true });
    }
  }
  writeFileSync(join(folder, 'index.json'), `${JSON.stringify(index, null, 2)}\n`);
  return index;
}

/** The index that the release check saved. A missing or foreign index stops the build. */
export function readBaseline(folder, release, mode) {
  const file = join(folder, 'index.json');
  if (!existsSync(file)) {
    throw new Error(`${file} is missing: the release check saved no baseline. Nothing is built.`);
  }
  const index = JSON.parse(readFileSync(file, 'utf8'));
  if (index.release !== release || index.mode !== mode || !Array.isArray(index.baselines)) {
    throw new Error(`${file} is not the baseline of the ${mode} release ${release}.`);
  }
  return index;
}

/**
 * The options of the release build. Every pack gets its previous manifests or `--new-pack`, so
 * the release check always runs. There is no override in v1 (ADR-0014 section 8).
 */
export function buildOptions(index, packIds, folder) {
  if (packIds.length === 0) throw new Error('The content has no pack.');
  const options = ['--mode', index.mode];
  const released = new Set();
  for (const { manifests } of index.baselines) {
    for (const [packId, file] of Object.entries(manifests)) {
      released.add(packId);
      // Also for a pack that the content no longer has: the pack build then fails.
      options.push('--previous-manifest', join(folder, file));
    }
  }
  for (const packId of packIds) {
    if (!released.has(packId)) options.push('--new-pack', packId);
  }
  return options;
}

/** Fails unless the build made each pack in the mode of the release (ADR-0010 section 6, rule 5). */
export function checkBuiltPacks(folder, mode, packIds) {
  const built = readManifests(folder);
  return packIds.map((packId) => {
    const manifest = built.get(packId)?.manifest;
    if (manifest?.mode !== mode) {
      throw new Error(
        `The ${mode} release needs a ${mode} ${packId} manifest, got ${manifest?.mode ?? 'none'}.`,
      );
    }
    return manifest;
  });
}

const code = (text) => `\`${text}\``;

function baselineSummary({ baselines, skipped }) {
  const lines = baselines.map(
    (b) => `- Compared with ${b.mode} release ${code(b.tag)} (${code(b.digest)}).`,
  );
  if (baselines.length === 0) lines.push('- No earlier release: every pack is new.');
  if (!baselines.some((b) => b.mode === 'strict')) {
    lines.push('- No earlier strict release: no lesson coverage check.');
  }
  for (const tag of skipped) lines.push(`- Skipped ${code(tag)}: it has no Caddy version tag.`);
  return lines.join('\n');
}

/** Every entry of a GitHub API list. */
export async function githubList({ repository, token, fetch = globalThis.fetch }, path, key) {
  const all = [];
  for (let page = 1; ; page++) {
    const url = new URL(`https://api.github.com/repos/${repository}/${path}`);
    url.searchParams.set('per_page', '100');
    url.searchParams.set('page', String(page));
    const response = await fetch(url.href, {
      headers: { accept: 'application/vnd.github+json', authorization: `Bearer ${token}` },
    });
    if (!response.ok) throw new Error(`Cannot list ${url.pathname}: ${response.status}.`);
    const body = await response.json();
    const entries = key ? body[key] : body;
    all.push(...entries);
    if (entries.length < 100) return all;
  }
}

const runTool = (file, args) =>
  execFileSync(file, args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] });

async function baseline(env) {
  const release = required(env, 'TAG');
  const mode = required(env, 'MODE');
  const repository = required(env, 'GITHUB_REPOSITORY');
  const api = { repository, token: required(env, 'GH_TOKEN') };
  const releases = await githubList(api, 'releases');
  requireHighestVersion(releases, release);
  // Read the runs before the registry: a run that ends in between has written its tag.
  const runs = await githubList(
    api,
    'actions/workflows/ci.yml/runs?event=release',
    'workflow_runs',
  );
  requireEarlierRunsDone(releases, runs, release);
  const image = (digest) => `ghcr.io/${repository.toLowerCase()}/caddy@${digest}`;
  const index = await saveBaseline({
    release,
    mode,
    tags: otherTags(releases, release),
    registry: registryFrom(env, 'pull'),
    verify: (b) => verifyImage(repository, b, runTool),
    fetchPacks: (b, folder) => copyPacks(image(b.digest), folder, runTool),
    folder: resolve(required(env, 'BASELINE_DIR')),
  });
  const summary = baselineSummary(index);
  console.log(summary);
  append(env.GITHUB_STEP_SUMMARY, `\n${summary}\n`);
}

/** What a release build of the packs takes: the mode, the pack IDs and the release options. */
function releaseInputs(env) {
  const release = required(env, 'TAG');
  const mode = required(env, 'MODE');
  if (mode !== 'strict' && mode !== 'alpha') throw new Error(`Unknown pack mode: ${mode}`);
  // The web build runs in another folder, and takes absolute paths only.
  const folder = resolve(required(env, 'BASELINE_DIR'));
  const index = readBaseline(folder, release, mode);
  const versions = JSON.parse(readFileSync(join(root, 'content', 'pack-version.json'), 'utf8'));
  const packIds = Object.keys(versions);
  return { release, mode, index, packIds, options: buildOptions(index, packIds, folder) };
}

const web = join(root, 'apps', 'web');
const runInWeb = (args) => execFileSync(process.execPath, args, { cwd: web, stdio: 'inherit' });

/** The run summary of the packs that a release built. */
function packSummary(release, mode, built) {
  return [
    `## Content packs of release ${release}`,
    '',
    `Pack mode: ${code(mode)}.`,
    '',
    '| Pack | Version | Mode in the manifest | Lessons |',
    '|---|---|---|---|',
    ...built.map(
      (m) => `| ${code(m.packId)} | ${m.version} | ${code(m.mode)} | ${m.lessonIds.length} |`,
    ),
    '',
  ].join('\n');
}

/** The packs of the release build with no web app, in the folder PACKS_DIR. */
function packs(env) {
  const { release, mode, packIds, options } = releaseInputs(env);
  const out = resolve(required(env, 'PACKS_DIR'));
  const cli = join(root, 'packages', 'content-tools', 'src', 'pack', 'cli.ts');
  runInWeb([cli, '--out', out, ...options]);
  const summary = packSummary(release, mode, checkBuiltPacks(out, mode, packIds));
  console.log(summary);
  append(env.GITHUB_STEP_SUMMARY, summary);
}

function build(env) {
  const { release, mode, index, packIds, options } = releaseInputs(env);
  // The number that Vite puts in the app. It fails here, before the build, in a shallow clone.
  const appBuild = buildNumber(web);
  runInWeb(['build.mjs', ...options]);
  const built = checkBuiltPacks(join(web, 'dist', 'packs'), mode, packIds);
  const summary = [
    `## App build of release ${release}`,
    '',
    // The workflow cannot edit the release (ADR-0014 section 4, rule 7), so a person does.
    `Add this line to the release notes: ${code(`App build: ${appBuild}`)}`,
    '',
    packSummary(release, mode, built),
    baselineSummary(index),
    '',
  ].join('\n');
  console.log(summary);
  append(env.GITHUB_STEP_SUMMARY, summary);
}

/** The digest that `docker push` reports for the tag. No tag is read from the registry. */
export function pushDigest(output, tag) {
  const found = output.split(/\r?\n/).flatMap((line) => {
    const match = /^(\S+): digest: (sha256:[0-9a-f]{64}) size: [0-9]+$/.exec(line.trim());
    return match && match[1] === tag ? [match[2]] : [];
  });
  if (found.length !== 1) {
    throw new Error(`Expected one digest line for ${tag} in the push output, got ${found.length}.`);
  }
  return found[0];
}

const sha256 = (bytes) => `sha256:${createHash('sha256').update(bytes).digest('hex')}`;

/** The two registry calls that the tag job needs (OCI distribution API). */
export function ghcr({
  repository,
  user,
  password,
  scope = 'pull,push',
  fetch = globalThis.fetch,
}) {
  const tokens = new Map();
  async function request(image, reference, init = {}) {
    const path = `${repository.toLowerCase()}/${image}`;
    if (!tokens.has(path)) {
      const response = await fetch(
        `https://ghcr.io/token?service=ghcr.io&scope=repository:${path}:${scope}`,
        {
          headers: {
            authorization: `Basic ${Buffer.from(`${user}:${password}`).toString('base64')}`,
          },
        },
      );
      if (!response.ok) throw new Error(`GHCR sign-in for ${path} failed: ${response.status}.`);
      tokens.set(path, (await response.json()).token);
    }
    return fetch(`https://ghcr.io/v2/${path}/manifests/${reference}`, {
      ...init,
      headers: { ...init.headers, authorization: `Bearer ${tokens.get(path)}` },
    });
  }
  return {
    /** The manifest at a tag or digest, or null if the registry does not have it. */
    async get(image, reference) {
      const response = await request(image, reference, {
        headers: { accept: MANIFEST_TYPES.join(', ') },
      });
      if (response.status === 404) return null;
      // Any other failure stops the run: "cannot read" must never count as "does not exist".
      if (!response.ok) {
        throw new Error(`Cannot read ${image} at ${reference}: ${response.status}.`);
      }
      const body = Buffer.from(await response.arrayBuffer());
      const digest = sha256(body);
      if (DIGEST.test(reference) && digest !== reference) {
        throw new Error(`The registry sent ${digest} for ${image}@${reference}.`);
      }
      return { digest, mediaType: response.headers.get('content-type'), body };
    },
    async put(image, tag, mediaType, body) {
      const response = await request(image, tag, {
        method: 'PUT',
        headers: { 'content-type': mediaType },
        body,
      });
      if (!response.ok) throw new Error(`Cannot write ${image}:${tag}: ${response.status}.`);
    },
  };
}

async function mustGet(registry, image, digest) {
  if (!DIGEST.test(digest ?? '')) throw new Error(`No valid digest for ${image}.`);
  const manifest = await registry.get(image, digest);
  if (!manifest) throw new Error(`The registry does not have ${image}@${digest}.`);
  return manifest;
}

/** Makes the API index from the pushed digests, not from tags (ADR-0014 section 6, rule 1). */
export async function makeIndex(registry, image, parts, tag) {
  const manifests = [];
  for (const { architecture, digest } of parts) {
    const part = await mustGet(registry, image, digest);
    if (part.mediaType === OCI_INDEX || part.mediaType === DOCKER_LIST) {
      manifests.push(...JSON.parse(part.body).manifests);
    } else {
      manifests.push({
        mediaType: part.mediaType,
        size: part.body.length,
        digest,
        platform: { architecture, os: 'linux' },
      });
    }
  }
  const mediaType = manifests.some((m) => m.mediaType === OCI_MANIFEST) ? OCI_INDEX : DOCKER_LIST;
  // The same parts give the same bytes, so a re-run gives the same digest.
  const body = Buffer.from(JSON.stringify({ schemaVersion: 2, mediaType, manifests }));
  await registry.put(image, tag, mediaType, body);
  return sha256(body);
}

/**
 * Writes the version tag on each image, in the given order. A version tag never moves
 * (ADR-0014 section 6, rule 2).
 */
export async function writeVersionTags(registry, version, images) {
  if (!VERSION.test(version)) throw new Error(`${JSON.stringify(version)} is not a version.`);
  // Read every digest before the first write.
  const sources = [];
  for (const { image, digest } of images) {
    sources.push({ image, manifest: await mustGet(registry, image, digest) });
  }
  for (const { image, manifest } of sources) {
    const current = await registry.get(image, version);
    if (!current) {
      await registry.put(image, version, manifest.mediaType, manifest.body);
      console.log(`Wrote ${image}:${version}.`);
    } else if (current.digest === manifest.digest) {
      console.log(`Kept ${image}:${version}.`);
    } else {
      throw new Error(
        `${image}:${version} holds ${current.digest}, not ${manifest.digest}. A version tag ` +
          'never moves. Publish a new version (docs/deploy.md, Make a release).',
      );
    }
  }
}

function required(env, name, value = env[name]) {
  if (!value) throw new Error(`${name} is not set.`);
  return value;
}

function append(file, text) {
  if (file) appendFileSync(file, text);
}

function registryFrom(env, scope) {
  return ghcr({
    scope,
    repository: required(env, 'GITHUB_REPOSITORY'),
    user: required(env, 'GITHUB_ACTOR'),
    password: required(env, 'GH_TOKEN'),
  });
}

const commands = {
  check,
  baseline,
  build,
  packs,
  'push-digest': (_env, [tag]) => console.log(pushDigest(readFileSync(0, 'utf8'), tag)),
  async index(env) {
    const digest = await makeIndex(
      registryFrom(env),
      'api',
      [
        { architecture: 'amd64', digest: env.API_AMD64_DIGEST },
        { architecture: 'arm64', digest: env.API_ARM64_DIGEST },
      ],
      `sha-${required(env, 'GITHUB_SHA')}`,
    );
    console.log(`API index: ${digest}`);
    append(env.GITHUB_OUTPUT, `digest=${digest}\n`);
  },
  async tag(env) {
    const version = required(env, 'VERSION');
    const sha = required(env, 'GITHUB_SHA');
    // Caddy stays last: its version tag shows that the version is complete.
    const images = [
      { image: 'api', digest: env.API_DIGEST },
      { image: 'caddy', digest: env.CADDY_DIGEST },
    ];
    const registry = registryFrom(env);
    const api = { repository: env.GITHUB_REPOSITORY, token: env.GH_TOKEN };
    await requireNoNewerTag(registry, await githubList(api, 'releases'), version);
    await writeVersionTags(registry, version, images);
    const name = (image) => `ghcr.io/${env.GITHUB_REPOSITORY.toLowerCase()}/${image}`;
    // The digests come from the outputs of this run, never from a tag.
    const rows = [
      ['caddy', version, env.CADDY_DIGEST],
      ['api', version, env.API_DIGEST],
      ['api', `sha-${sha}-amd64`, env.API_AMD64_DIGEST],
      ['api', `sha-${sha}-arm64`, env.API_ARM64_DIGEST],
    ];
    append(
      env.GITHUB_STEP_SUMMARY,
      [
        `## Images of release ${version}`,
        '',
        '| Image | Tag | Digest |',
        '|---|---|---|',
        ...rows.map(
          ([image, tag, digest]) => `| \`${name(image)}\` | \`${tag}\` | \`${digest}\` |`,
        ),
        '',
      ].join('\n'),
    );
  },
};

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const [command, ...args] = process.argv.slice(2);
  try {
    if (!Object.hasOwn(commands, command)) throw new Error(`Unknown command: ${command}`);
    await commands[command](process.env, args);
  } catch (error) {
    // `::error::` shows the message on the run page.
    console.error(`::error::${error.message}`);
    process.exitCode = 1;
  }
}
