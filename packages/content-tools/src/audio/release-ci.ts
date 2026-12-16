/**
 * Rule 4.8.8 with the format check, and the weekly check (ADR-0017 section 4). The offline part of
 * the rules of the `stores/` files is in `check-stores.ts`.
 */
import { createHash } from 'node:crypto';
import { takenDown } from './check-takedowns.ts';
import { checkFormat, profileOfName } from './format/index.ts';
import type { Manifest, Store } from './manifest.ts';
import { checkRelease } from './release-check.ts';
import { publicAsset, publishedRelease } from './release-net.ts';
import type { GitHubApi } from './release-net.ts';

export interface ReleaseCheck {
  manifest: Manifest;
  /**
   * The text of each audio file of the base, by path. A `stores/` file is checked only if it is
   * new or changed. One that the base did not have as a live file gets the download and the format
   * check. With no base, every live file is checked and nothing is downloaded (the weekly check).
   */
  base?: ReadonlyMap<string, string>;
  /** `owner/name`. */
  repo: string;
  api: GitHubApi;
  download?: typeof publicAsset;
}

/** `post.master` or the rendition profile of each file that an entry names, by file name. */
export function profiles(manifest: Manifest): Map<string, string> {
  const out = new Map<string, string>();
  for (const { entry } of manifest.entries.values()) {
    const { master, renditions, recipe } = entry as unknown as {
      master: { sha256: string };
      renditions: { sha256: string; profile: string }[];
      recipe: { post: { master: string } };
    };
    out.set(`${master.sha256}.flac`, recipe.post.master);
    for (const r of renditions) out.set(`${r.sha256}.webm`, r.profile);
  }
  return out;
}

const unchanged = (text: string | undefined, store: Store) =>
  text !== undefined && text === `${JSON.stringify(store, null, 2)}\n`;

/** The base had this file as a live file, so its assets passed the format check before. */
const wasLive = (text: string | undefined) =>
  text !== undefined && (JSON.parse(text) as { replaced_by: unknown }).replaced_by === null;

export async function checkReleases(options: ReleaseCheck): Promise<string[]> {
  const { manifest, base, repo, api, download = publicAsset } = options;
  const taken = takenDown(manifest);
  const known = profiles(manifest);
  const errors: string[] = [];
  for (const { file, store } of manifest.stores.values()) {
    if (store.replaced_by !== null || (base && unchanged(base.get(file), store))) continue;
    // A taken-down file counts as absent from every store (section 6, rule 5).
    const expected = store.assets.filter((a) => !taken.has(a.sha256));
    if (expected.length === 0) continue;
    const fail = (problem: string) => errors.push(`${file}: ${problem}`);
    try {
      const release = await publishedRelease(api, repo, store.tag);
      if (!release) {
        fail(`no published release with the tag ${store.tag}`);
        continue;
      }
      const assets = release.assets.filter((a) => !taken.has(a.name.slice(0, 64)));
      const problems = checkRelease(store.tag, expected, { ...release, assets }, { draft: false });
      problems.forEach(fail);
      if (!base || wasLive(base.get(file)) || problems.length) continue;
      for (const asset of expected) {
        try {
          const bytes = await download(repo, store.tag, asset.name, asset.bytes);
          const digest = createHash('sha256').update(bytes).digest('hex');
          if (bytes.length !== asset.bytes || digest !== asset.sha256)
            throw new Error('the download does not match its size and SHA-256');
          checkFormat(bytes, known.get(asset.name) ?? profileOfName(asset.name));
        } catch (error) {
          fail(`${asset.name}: ${(error as Error).message}`);
        }
      }
    } catch (error) {
      fail((error as Error).message);
    }
  }
  return errors;
}
