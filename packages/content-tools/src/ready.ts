/**
 * The list of items that are ready for `native-verified` (ADR-0008 section 14, "Commands"). An item
 * is ready when it is not `native-verified` and it would meet every "Rules for native-verified"
 * check of section 10. A promotion itself writes `state`, `reviewer` and `promoted_by`, so the
 * checks on those three fields are not part of this test.
 */
import { hasProvisionalPrefix, parsePath } from '@othertongue/lang-te/kinpath';
import { coveringEvidence, requiredCoverage } from './check-verification.ts';
import type { Verified } from './check-verification.ts';
import type { Corpus, KinRule } from './records.ts';
import { compareIds } from './sort.ts';

export interface ReadyItem {
  id: string;
  type: string;
  state: string;
}

/**
 * Why `rec` is not ready, for a record that passes all other checks. An empty list means ready.
 * The batch file rules of each cited row are head checks, so a row that breaks one is an error.
 */
export function notReadyReasons(rec: Verified, corpus: Corpus): string[] {
  const reasons: string[] = [];
  for (const { aspect, target } of requiredCoverage(rec)) {
    if (coveringEvidence(rec, aspect, target) === undefined) {
      reasons.push(`no evidence covers ${aspect}${target === null ? '' : ` for ${target}`}`);
    }
  }
  if ((rec.questions ?? []).length > 0) {
    reasons.push(`open questions: ${(rec.questions ?? []).join(', ')}`);
  }
  const speakers = new Set(
    corpus.roles
      .filter((role) => role.kind === 'native-speaker' && role.languages.includes(rec.language))
      .map((role) => role.id),
  );
  if (!rec.verification.evidence.some((e) => speakers.has(e.reviewer))) {
    reasons.push('no evidence from a native speaker');
  }
  if (rec.type !== 'kin-rule') return reasons;
  const rule = rec as KinRule;
  for (const { id } of rule.terms) {
    const state = corpus.lexemeById.get(id)?.rec.verification.state ?? 'missing';
    if (state !== 'native-verified') reasons.push(`kin term ${id} is ${state}`);
  }
  for (const path of rule.paths) {
    const parsed = parsePath(path);
    if (parsed.ok && hasProvisionalPrefix(parsed.steps)) {
      reasons.push(`the path "${path}" has a provisional prefix`);
    }
  }
  return reasons;
}

/** The ready items, sorted by ID. `failed` holds the record files that have an error. */
export function readyItems(corpus: Corpus, failed: ReadonlySet<string>): ReadyItem[] {
  return [...corpus.lexemes, ...corpus.examples, ...corpus.kinRules, ...corpus.notes]
    .filter(
      ({ file, rec }) =>
        rec.verification.state !== 'native-verified' &&
        // A superseded record keeps its last state (change rule 12).
        rec.superseded_by === undefined &&
        !failed.has(file) &&
        notReadyReasons(rec, corpus).length === 0,
    )
    .map(({ rec }) => ({ id: rec.id, type: rec.type, state: rec.verification.state }))
    .sort((a, b) => compareIds(a.id, b.id));
}

export function formatReady(items: ReadyItem[]): string {
  if (items.length === 0) return 'Ready for native-verified: (none)';
  return [
    `Ready for native-verified: ${items.length}`,
    ...items.map((item) => `  ${item.id} (${item.type}, ${item.state})`),
  ].join('\n');
}
