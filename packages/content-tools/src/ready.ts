/**
 * The list of items that are ready for `native-verified` (ADR-0008 section 14, "Commands"). An item
 * is ready when it is not `native-verified` and it would meet every "Rules for native-verified"
 * check of section 10. A promotion itself writes `state`, `reviewer` and `promoted_by`, so the
 * checks on those three fields are not part of this test.
 */
import { nativeGaps } from './check-verification.ts';
import type { NativeGap, Verified } from './check-verification.ts';
import type { Corpus } from './records.ts';
import { compareIds } from './sort.ts';

export interface ReadyItem {
  id: string;
  type: string;
  state: string;
}

function reason(gap: Exclude<NativeGap, { rule: 'evidence' }>): string {
  switch (gap.rule) {
    case 'coverage':
      return `no evidence covers ${gap.aspect}${gap.target === null ? '' : ` for ${gap.target}`}`;
    case 'questions':
      return `open questions: ${gap.questions.join(', ')}`;
    case 'term':
      return `kin term ${gap.id} is ${gap.state}`;
    case 'provisional':
      return `the path "${gap.path}" has a provisional prefix`;
  }
}

/**
 * Why `rec` is not ready, for a record that passes all other checks. An empty list means ready.
 * The batch file rules of each cited row are head checks, so a row that breaks one is an error.
 */
export function notReadyReasons(rec: Verified, corpus: Corpus): string[] {
  const speakers = new Set(
    corpus.roles
      .filter((role) => role.kind === 'native-speaker' && role.languages.includes(rec.language))
      .map((role) => role.id),
  );
  // Evidence from a native speaker is stronger than the `evidence` gap (one or more items).
  const reasons = nativeGaps(rec, corpus).flatMap((gap) =>
    gap.rule === 'evidence' ? [] : [reason(gap)],
  );
  if (!rec.verification.evidence.some((e) => speakers.has(e.reviewer))) {
    reasons.push('no evidence from a native speaker');
  }
  return reasons;
}

/** The ready items, sorted by ID. `failed` holds the record files that have an error. */
export function readyItems(corpus: Corpus, failed: ReadonlySet<string>): ReadyItem[] {
  return [
    ...corpus.lexemes,
    ...corpus.examples,
    ...corpus.kinRules,
    ...corpus.notes,
    ...corpus.festivals,
  ]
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
