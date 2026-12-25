import type { Corpus } from './records.ts';

export interface Summary {
  /**
   * Entries are the records that carry a verification block: lexemes, examples, kin rules, notes
   * and festivals.
   */
  entries: number;
  byState: Record<string, number>;
  byType: Record<string, number>;
  byTag: Record<string, number>;
  untagged: number;
}

function bump(o: Record<string, number>, k: string): void {
  o[k] = (o[k] ?? 0) + 1;
}

/** Count entries by verification state, by record type and by topic tag (the G1 report uses this). */
export function summarize(corpus: Corpus): Summary {
  const s: Summary = { entries: 0, byState: {}, byType: {}, byTag: {}, untagged: 0 };
  const verified = [
    ...corpus.lexemes,
    ...corpus.examples,
    ...corpus.kinRules,
    ...corpus.notes,
    ...corpus.festivals,
  ];
  for (const x of verified) {
    s.entries++;
    bump(s.byState, x.rec.verification.state);
  }
  for (const x of corpus.byId.values()) bump(s.byType, x.rec.type);
  for (const x of corpus.languages) bump(s.byType, x.rec.type);
  // The tag counts cover lexemes and examples. Kin rules have no tags; note tags are not counted.
  for (const x of [...corpus.lexemes, ...corpus.examples]) {
    const tags = x.rec.tags ?? [];
    if (tags.length === 0) s.untagged++;
    for (const t of tags) bump(s.byTag, t);
  }
  return s;
}

function line(label: string, o: Record<string, number>, order?: string[]): string {
  const keys = order
    ? [
        ...order.filter((k) => k in o),
        ...Object.keys(o)
          .filter((k) => !order.includes(k))
          .sort(),
      ]
    : Object.keys(o).sort();
  return `${label}: ${keys.length === 0 ? '(none)' : keys.map((k) => `${k} ${o[k]}`).join(', ')}`;
}

export function formatSummary(s: Summary): string {
  return [
    `Entries: ${s.entries}`,
    line('By state', s.byState, ['draft', 'agent-checked', 'native-verified']),
    line('By type', s.byType),
    line('By tag', s.byTag) + (s.untagged > 0 ? `, (no tag) ${s.untagged}` : ''),
  ].join('\n');
}
