/**
 * The rules of the `stores/` files that need no network: the `stores/` part of rule 4.8.1
 * (ADR-0009 section 3, rule 7), the `replaced_by` part of rule 4.8.8, and ADR-0017 section 6,
 * rule 5. The release itself is checked by `release-cli.ts`.
 */
import type { BaseTree } from '../base.ts';
import type { Report } from '../report.ts';
import { takenDown } from './check-takedowns.ts';
import type { Manifest, Store } from './manifest.ts';

/** ADR-0017 section 3: at most 900 assets in one release. */
export const MAX_ASSETS = 900;

export function checkStores(manifest: Manifest, report: Report, base?: BaseTree): void {
  const taken = takenDown(manifest);
  const live = new Set<string>();
  const byTag = new Map<string, Store>();
  for (const { store } of manifest.stores.values()) {
    byTag.set(`${store.language_id}/${store.tag}`, store);
    if (store.replaced_by !== null) continue;
    for (const { name } of store.assets) live.add(`${store.language_id}/${name}`);
  }

  for (const { file, entry } of manifest.entries.values()) {
    const language = entry.recipe.language_id;
    const files = [
      { field: 'master.sha256', name: `${entry.master.sha256}.flac`, hash: entry.master.sha256 },
      ...entry.renditions.map((r, i) => ({
        field: `renditions[${i}].sha256`,
        name: `${r.sha256}.webm`,
        hash: r.sha256,
      })),
    ];
    for (const { field, name, hash } of files)
      if (!taken.has(hash) && !live.has(`${language}/${name}`))
        report.error(
          file,
          entry.id,
          field,
          `no live stores file of ${language} lists ${name} (rule 4.8.1)`,
        );
  }

  if (!base) return;
  for (const { file, store } of manifest.stores.values()) {
    const fail = (field: string, problem: string) => report.error(file, store.tag, field, problem);
    const text = base.audio.get(file);
    if (text === undefined) {
      if (store.assets.length > MAX_ASSETS)
        fail('assets', `a release holds at most ${MAX_ASSETS} assets`);
      if (store.replaced_by === null && store.assets.some((a) => taken.has(a.sha256)))
        fail('assets', 'a new live stores file must not list a taken-down file');
    }
    if (store.replaced_by === null || (text !== undefined && replacedOnBase(text))) continue;
    const next = byTag.get(`${store.language_id}/${store.replaced_by}`);
    if (!next || next.replaced_by !== null) {
      fail('replaced_by', 'replaced_by must name a live stores file (rule 4.8.8)');
      continue;
    }
    const held = new Set(next.assets.map((a) => a.sha256));
    const lost = store.assets.filter((a) => !held.has(a.sha256) && !taken.has(a.sha256));
    if (lost.length) fail('replaced_by', `the new stores file lacks ${lost[0]!.name} (rule 4.8.8)`);
  }
}

function replacedOnBase(text: string): boolean {
  try {
    return (JSON.parse(text) as { replaced_by?: unknown }).replaced_by !== null;
  } catch {
    return false;
  }
}
