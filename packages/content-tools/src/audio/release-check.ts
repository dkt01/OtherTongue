/** The local and GitHub release facts needed by ADR-0017 sections 3 and 4. */
import type { Asset } from './manifest.ts';

export interface ReleaseAsset {
  name: string;
  size: number;
  digest: string | null;
}

export interface Release {
  tag_name: string;
  draft: boolean;
  /** Only `compare` reads it: releases from before ADR-0017 Amendment 1 are not pre-releases. */
  prerelease?: boolean;
  immutable: boolean;
  target_commitish: string;
  assets: ReleaseAsset[];
}

/** Compare the entire release, not just the assets that happen to match. */
export function checkRelease(
  tag: string,
  expected: Asset[],
  release: Release,
  options: { draft: boolean; targetCommit?: string },
): string[] {
  const errors: string[] = [];
  if (release.tag_name !== tag) errors.push('release tag differs from the store tag');
  if (release.draft !== options.draft) errors.push('release has the wrong draft state');
  if (!options.draft && release.immutable !== true) errors.push('release is not immutable');
  if (options.targetCommit !== undefined && release.target_commitish !== options.targetCommit)
    errors.push('release target differs from the tool commit');
  const want = new Map<string, Asset>();
  for (const asset of expected) {
    if (
      !/^[a-f0-9]{64}\.(flac|webm)$/.test(asset.name) ||
      asset.name.slice(0, 64) !== asset.sha256 ||
      !Number.isSafeInteger(asset.bytes) ||
      asset.bytes < 0
    )
      errors.push(`invalid store asset: ${asset.name}`);
    if (want.has(asset.name)) errors.push(`duplicate store asset: ${asset.name}`);
    want.set(asset.name, asset);
  }
  const found = new Set<string>();
  for (const asset of release.assets) {
    if (found.has(asset.name)) errors.push(`duplicate release asset: ${asset.name}`);
    found.add(asset.name);
    const source = want.get(asset.name);
    if (!source) {
      errors.push(`extra release asset: ${asset.name}`);
      continue;
    }
    if (asset.size !== source.bytes) errors.push(`wrong size: ${asset.name}`);
    if (asset.digest !== `sha256:${source.sha256}`)
      errors.push(`wrong or missing digest: ${asset.name}`);
  }
  for (const name of want.keys())
    if (!found.has(name)) errors.push(`missing release asset: ${name}`);
  return errors;
}
