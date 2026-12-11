/** Rule 4.8.19 (batch files) of ADR-0009 section 4. These checks need no base. */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { BatchSet } from '../batches.ts';
import type { Role } from '../records.ts';
import type { Report } from '../report.ts';
import { parseBatch } from './batch.ts';
import type { AudioBatch } from './batch.ts';
import { groupKey } from './holders.ts';
import type { Manifest, Placed } from './manifest.ts';

export interface ParsedBatch {
  name: string;
  rel: string;
  text: string;
  batch: AudioBatch;
}

/** The audio batch files of the review folder, with each master found in the manifest. */
export function loadAudioBatches(
  root: string,
  batches: BatchSet,
  manifest: Manifest,
  report: Report,
): { parsed: ParsedBatch[]; texts: Map<string, string> } {
  const byMaster = new Map<string, Placed>();
  for (const placed of manifest.entries.values()) byMaster.set(placed.entry.master.sha256, placed);
  const out: ParsedBatch[] = [];
  const texts = new Map<string, string>();
  for (const file of batches.files.values()) {
    if (!/^A\d+$/.test(file.batch ?? '')) continue;
    const text = readFileSync(join(root, file.rel), 'utf8');
    texts.set(file.name, text);
    try {
      const batch = parseBatch(text, (master) => {
        const entry = byMaster.get(master)?.entry;
        return entry ? groupKey(entry.recipe.language_id, entry.recipe.text) : `unknown ${master}`;
      });
      out.push({ name: file.name, rel: file.rel, text, batch });
    } catch (e) {
      report.error(file.rel, file.name, '', `${(e as Error).message} (rule 4.8.19)`);
    }
  }
  return { parsed: out, texts };
}

export function checkBatches(
  parsed: ParsedBatch[],
  manifest: Manifest,
  roles: Role[],
  report: Report,
): void {
  const byMaster = new Map<string, Placed>();
  for (const placed of manifest.entries.values()) byMaster.set(placed.entry.master.sha256, placed);
  const open = {
    master: new Map<string, string>(),
    group: new Map<string, string>(),
  };
  for (const { name, rel, batch } of parsed) {
    const fail = (field: string, problem: string) => report.error(rel, name, field, problem);
    const reviewer = roles.find((r) => r.id === batch.reviewer);
    const languages = new Set<string>();
    for (const row of batch.rows) {
      const placed = byMaster.get(row.master);
      if (!placed) {
        if (manifest.broken.size === 0)
          fail(row.id, `master ${row.master} is not the master of any entry (rule 4.8.19)`);
        continue;
      }
      languages.add(placed.entry.recipe.language_id);
      if (!placed.entry.renditions.some((r) => r.sha256 === row.rendition))
        fail(row.id, `rendition ${row.rendition} is not a rendition of its entry (rule 4.8.19)`);
      if (row.state !== 'open') continue;
      // A repeat pair counts as one open row, so the second row of a pair is not counted.
      if (row.repeat !== '' && row.id > row.repeat) continue;
      for (const [map, key, what] of [
        [open.master, row.master, 'master'],
        [open.group, row.group, 'text'],
      ] as const) {
        const other = map.get(key);
        if (other !== undefined && other !== rel)
          fail(
            row.id,
            `its ${what} has an open row in ${other} too; ask in one batch (rule 4.8.19)`,
          );
        else map.set(key, rel);
      }
    }
    if (!reviewer || reviewer.kind !== 'native-speaker')
      fail('reviewer', `"${batch.reviewer}" is not a native-speaker role of reviewers.json`);
    else {
      for (const language of languages) {
        if (!reviewer.languages.includes(language))
          fail('reviewer', `"${batch.reviewer}" is not a reviewer for language ${language}`);
      }
    }
  }
}
