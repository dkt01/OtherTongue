// The release logic of .github/workflows/ci.yml (ADR-0014). Only Node.js built-in modules, so a
// job that can write packages runs no installed dependency.
//
//   node scripts/release.mjs check              checks the release event, prints the pack mode
//   node scripts/release.mjs push-digest <tag>  reads `docker push` output on stdin, prints the digest
//   node scripts/release.mjs index              makes the multi-architecture API index
//   node scripts/release.mjs tag                writes the version tags and the digest table
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { appendFileSync, readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

// ADR-0014 section 2, rule 1.
const VERSION = /^v(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)(-alpha\.[1-9][0-9]*)?$/;
const DIGEST = /^sha256:[0-9a-f]{64}$/;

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

// Until the pack build gets the mode, an alpha release would ship strict packs under an alpha label.
function refuseAlphaUntilUei66(mode) {
  if (mode === 'alpha') {
    throw new Error(
      'Alpha releases are blocked until bead OtherTongue-uei.66: the pack build does not get ' +
        'the mode yet, so this release would ship strict packs. Nothing is published.',
    );
  }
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
  refuseAlphaUntilUei66(mode); // Bead uei.66: delete this line, its function and its test.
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
export function ghcr({ repository, user, password, fetch = globalThis.fetch }) {
  const tokens = new Map();
  async function request(image, reference, init = {}) {
    const path = `${repository.toLowerCase()}/${image}`;
    if (!tokens.has(path)) {
      const response = await fetch(
        `https://ghcr.io/token?service=ghcr.io&scope=repository:${path}:pull,push`,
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

function registryFrom(env) {
  return ghcr({
    repository: required(env, 'GITHUB_REPOSITORY'),
    user: required(env, 'GITHUB_ACTOR'),
    password: required(env, 'GH_TOKEN'),
  });
}

const commands = {
  check,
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
    await writeVersionTags(registryFrom(env), version, images);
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
