/**
 * The reads of GitHub releases for the import tool and the CI checks (ADR-0017 sections 3 and 4).
 * Nothing here writes to GitHub: only the human uploads, publishes and deletes a release.
 */
import { createHash } from 'node:crypto';
import type { Release, ReleaseAsset } from './release-check.ts';
import { readBody } from './rework.ts';

/** A GET of the REST API. `asset` gives the bytes of one release asset by its API path. */
export interface GitHubApi {
  /** `undefined` for HTTP 404. */
  json(path: string): Promise<unknown>;
  asset(path: string, limit: number): Promise<Uint8Array>;
}

type FoundAsset = ReleaseAsset & { id: number };
export type FoundRelease = Release & { id: number; assets: FoundAsset[] };

const PAGE = 100;
/** A release has at most 1000 assets, and the repository far fewer than 100 pages of releases. */
const MAX_PAGES = 100;

async function pages(api: GitHubApi, path: string): Promise<unknown[]> {
  const all: unknown[] = [];
  for (let page = 1; page <= MAX_PAGES; page++) {
    const part = await api.json(`${path}?per_page=${PAGE}&page=${page}`);
    if (!Array.isArray(part)) throw new Error(`GitHub gave no list for ${path}`);
    all.push(...(part as unknown[]));
    if (part.length < PAGE) return all;
  }
  throw new Error(`Too many pages for ${path}`);
}

/** The release with all its assets: the list inside a release object can be short. */
async function withAssets(api: GitHubApi, repo: string, release: FoundRelease) {
  const assets = await pages(api, `repos/${repo}/releases/${release.id}/assets`);
  return { ...release, assets: assets as FoundAsset[] };
}

export const allReleases = async (api: GitHubApi, repo: string): Promise<FoundRelease[]> =>
  (await pages(api, `repos/${repo}/releases`)) as FoundRelease[];

/** A published release. GitHub does not give a draft by its tag. */
export async function publishedRelease(
  api: GitHubApi,
  repo: string,
  tag: string,
): Promise<FoundRelease | undefined> {
  const found = await api.json(`repos/${repo}/releases/tags/${tag}`);
  return found === undefined ? undefined : withAssets(api, repo, found as FoundRelease);
}

/** The one draft with this tag. It needs the credentials of a person who can write. */
export async function draftRelease(
  api: GitHubApi,
  repo: string,
  tag: string,
): Promise<FoundRelease> {
  const found = (await allReleases(api, repo)).filter((r) => r.tag_name === tag);
  if (found.length !== 1) throw new Error(`Expected one release with the tag ${tag}`);
  return withAssets(api, repo, found[0]!);
}

/** GitHub Docs do not promise a digest for a draft asset. Download each asset with no digest. */
export async function fillDigests(
  api: GitHubApi,
  repo: string,
  release: FoundRelease,
  limit: number,
): Promise<FoundRelease> {
  const assets: FoundAsset[] = [];
  for (const asset of release.assets) {
    if (asset.digest !== null) {
      assets.push(asset);
      continue;
    }
    const bytes = await api.asset(`repos/${repo}/releases/assets/${asset.id}`, limit);
    const digest = `sha256:${createHash('sha256').update(bytes).digest('hex')}`;
    assets.push({ ...asset, digest });
  }
  return { ...release, assets };
}

/** The API over HTTPS. A token only raises the rate limit; the releases are public. */
export function httpApi(token: string | undefined, get: typeof fetch = fetch): GitHubApi {
  const request = async (path: string, accept: string) =>
    get(`https://api.github.com/${path}`, {
      headers: {
        accept,
        'user-agent': 'othertongue-audio-check',
        ...(token ? { authorization: `Bearer ${token}` } : {}),
      },
      signal: AbortSignal.timeout(120_000),
    });
  return {
    async json(path) {
      const answer = await request(path, 'application/vnd.github+json');
      if (answer.status === 404) return undefined;
      if (!answer.ok) throw new Error(`HTTP ${answer.status} from GitHub for ${path}`);
      return answer.json();
    },
    async asset(path, limit) {
      const answer = await request(path, 'application/octet-stream');
      if (!answer.ok) throw new Error(`HTTP ${answer.status} from GitHub for ${path}`);
      return readBody(answer, path, limit);
    },
  };
}

/** The public download of an asset. It needs no credentials. */
export async function publicAsset(
  repo: string,
  tag: string,
  name: string,
  limit: number,
  get: typeof fetch = fetch,
): Promise<Uint8Array> {
  const answer = await get(`https://github.com/${repo}/releases/download/${tag}/${name}`, {
    signal: AbortSignal.timeout(120_000),
  });
  if (!answer.ok)
    throw new Error(`The download of ${name} from ${tag} failed: HTTP ${answer.status}`);
  return readBody(answer, name, limit);
}
