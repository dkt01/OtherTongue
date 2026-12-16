import type { BaseTree } from '../base.ts';
import type { Report } from '../report.ts';
import { splitBatch } from './batch.ts';
import type { ParsedBatch } from './check-batches.ts';
import { recipeKey } from './check-holders.ts';
import type { Holder } from './holders.ts';
import type { Manifest } from './manifest.ts';

/**
 * The taken-down SHA-256 values of every language. Each counts as absent from every store and never
 * ships: the pack build stops on a listed file (ADR-0017 section 6, rule 5).
 */
export const takenDown = (manifest: Manifest): Set<string> =>
  new Set([...manifest.takedowns.values()].flatMap((list) => list.hashes));

/** The list of a `takedowns.json` of the base, or `undefined` if it has none. */
function listOf(text: string): unknown[] | undefined {
  try {
    const list = (JSON.parse(text) as { takedowns?: unknown } | null)?.takedowns;
    return Array.isArray(list) ? list : undefined;
  } catch {
    return undefined;
  }
}

/** ADR-0017 section 6, rule 5: listed audio cannot be requested or added to a review. */
export function checkTakedowns(
  manifest: Manifest,
  holders: Holder[],
  batches: ParsedBatch[],
  report: Report,
  base?: BaseTree,
): void {
  for (const [language, list] of manifest.takedowns) {
    const hashes = new Set(list.hashes);
    for (const { file, entry } of manifest.entries.values()) {
      if (entry.recipe.language_id !== language) continue;
      const files = [entry.master.sha256, ...entry.renditions.map((r) => r.sha256)];
      if (!files.some((hash) => hashes.has(hash))) continue;
      if (!files.every((hash) => hashes.has(hash)))
        report.error(file, entry.id, '', 'a takedown must list every file of the entry');
      for (const holder of holders.filter((h) => h.audio.includes(entry.id)))
        report.error(
          holder.file,
          holder.id,
          holder.field,
          'a holder must not name a taken-down entry',
        );
      for (const requests of manifest.requests.filter((r) => r.language === language)) {
        const key = recipeKey(
          entry.recipe.text,
          entry.recipe.tts_text,
          entry.recipe.seed,
          entry.recipe.voice.preset,
        );
        if (requests.requests.some((r) => recipeKey(r.text, r.tts_text, r.seed, r.preset) === key))
          report.error(
            requests.file,
            language,
            'requests',
            'a request must not match a taken-down entry',
          );
      }
    }
    if (!base) continue;
    const oldText = base.audio.get(list.file);
    if (oldText !== undefined) {
      const old = listOf(oldText);
      if (!old)
        report.error(list.file, language, 'takedowns', 'cannot read takedowns from the base');
      else if (old.some((value) => typeof value !== 'string' || !hashes.has(value)))
        report.error(list.file, language, 'takedowns', 'a takedown value must not be removed');
    }
    for (const { name, rel, batch } of batches) {
      const oldRows = new Set(
        splitBatch(base.batchTexts.get(name) ?? '').rows.map((r) => (r[0] ?? '').toLowerCase()),
      );
      for (const row of batch.rows)
        if (
          !oldRows.has(row.id.toLowerCase()) &&
          (hashes.has(row.master) || hashes.has(row.rendition))
        )
          report.error(rel, name, row.id, 'a new review row must not name taken-down audio');
    }
  }
  if (base)
    for (const [file] of base.audio) {
      const match = /^audio\/([a-z]{2,3})\/takedowns\.json$/.exec(file);
      if (match && !manifest.takedowns.has(match[1]!))
        report.error(file, match[1]!, '', 'a takedown list must not be removed');
    }
}
