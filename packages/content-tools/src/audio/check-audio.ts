/**
 * The audio validator of ADR-0009 section 4, rule 8, and section 6. It needs no render workflow
 * and no network. `release-cli.ts` checks the releases of the
 * `stores/` files (rule 4.8.8). Rule 4.8.9 (provenance) dropped (ADR-0017).
 */
import type { BaseTree } from '../base.ts';
import type { BatchSet } from '../batches.ts';
import type { RepairReport } from '../check-repair.ts';
import type { Corpus } from '../records.ts';
import type { Report } from '../report.ts';
import { checkBatchChanges } from './check-batch-changes.ts';
import { checkBatches, loadAudioBatches } from './check-batches.ts';
import { checkEntryChanges } from './check-base.ts';
import { checkNoAudioFiles } from './check-files.ts';
import { checkHolders } from './check-holders.ts';
import { checkRecords } from './check-records.ts';
import { checkStatus } from './check-status.ts';
import { checkStores } from './check-stores.ts';
import { checkTakedowns } from './check-takedowns.ts';
import { holdersOf } from './holders.ts';
import { loadManifest } from './manifest.ts';

export interface AudioCheckOptions {
  /** The `content/` folder. */
  root: string;
  corpus: Corpus;
  batches: BatchSet;
  report: Report;
  /** The base, for the rules that compare with it. Without it they are skipped. */
  base?: BaseTree;
  /** The git working folder in which rule 4.8.7 looks for audio files. Without it the rule is skipped. */
  repoDir?: string;
  /** Gets the audio repairs and the skipped files, for the verification report. */
  repairs?: RepairReport;
}

export function checkAudio(options: AudioCheckOptions) {
  const { root, corpus, batches, report, base, repoDir, repairs } = options;
  const manifest = loadManifest(root, report);
  const holders = holdersOf(corpus);
  const { parsed, texts } = loadAudioBatches(root, batches, manifest, report);
  checkHolders(holders, manifest, report);
  checkStatus(manifest, parsed, report);
  checkBatches(parsed, manifest, corpus.roles, report);
  checkRecords(parsed, manifest, report);
  checkTakedowns(manifest, holders, parsed, report, base);
  checkStores(manifest, report, base);
  if (base) {
    checkEntryChanges(manifest, holders, parsed, base, report);
    checkBatchChanges({ texts, parsed, manifest, corpus, base, batches, repairs }, report);
  }
  if (repoDir !== undefined) checkNoAudioFiles(repoDir, report);
  return manifest;
}
