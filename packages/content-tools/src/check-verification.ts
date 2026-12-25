import { hasProvisionalPrefix, parsePath } from '@othertongue/lang-te/kinpath';
import type {
  Corpus,
  Evidence,
  Example,
  Festival,
  KinRule,
  Lexeme,
  Loaded,
  Note,
  Role,
} from './records.ts';
import type { Report } from './report.ts';

export type Verified = Lexeme | Example | KinRule | Note | Festival;

/** Each record that has a `verification` block: the lexemes, examples, kin rules, notes and festivals. */
export function verifiedRecords(corpus: Corpus): Loaded<Verified>[] {
  return [
    ...corpus.lexemes,
    ...corpus.examples,
    ...corpus.kinRules,
    ...corpus.notes,
    ...corpus.festivals,
  ];
}

/** Every aspect target a record requires for `native-verified` (section 10, rule 4). */
export function requiredCoverage(rec: Verified): { aspect: string; target: string | null }[] {
  const out: { aspect: string; target: string | null }[] = [];
  if (rec.type === 'lexeme') {
    const lex = rec as Lexeme;
    const forms = (lex.forms ?? []).filter((f) => f.superseded_by === undefined);
    out.push(
      { aspect: 'script', target: null },
      { aspect: 'meaning', target: null },
      { aspect: 'register', target: null },
      { aspect: 'romanization', target: lex.id },
    );
    for (const f of forms) {
      out.push({ aspect: 'romanization', target: f.id }, { aspect: 'forms', target: f.id });
    }
  } else if (rec.type === 'example') {
    out.push({ aspect: 'text', target: null }, { aspect: 'register', target: null });
  } else if (rec.type === 'note') {
    out.push({ aspect: 'note', target: null });
  } else if (rec.type === 'festival') {
    // Festival spec section 3, rule 8: a `decorate` festival also needs its drawings confirmed.
    out.push({ aspect: 'festival', target: null });
    if ((rec as Festival).kind === 'decorate') out.push({ aspect: 'drawing', target: null });
  } else if (rec.type === 'kin-rule') {
    for (const p of (rec as KinRule).paths) {
      for (const aspect of ['kin-term', 'kin-use', 'kin-path']) out.push({ aspect, target: p });
    }
  }
  return out;
}

/**
 * The evidence item that covers the aspect (and target): it has the aspect in `covers` (and the
 * target in `targets`), and its revision is at least that of every `reopened` item for the same
 * aspect and target (section 10, "Coverage"). Of several such items, the newest: the highest
 * `revision`, and the last one in `evidence` for a tie.
 */
export function coveringEvidence(
  rec: Verified,
  aspect: string,
  target: string | null,
): Evidence | undefined {
  const v = rec.verification;
  const reopened = v.reopened.filter(
    (x) => x.aspect === aspect && (target === null || (x.targets ?? []).includes(target)),
  );
  const minRevision = Math.max(0, ...reopened.map((x) => x.revision));
  return v.evidence
    .filter(
      (e) =>
        e.covers.includes(aspect) &&
        (target === null || (e.targets ?? []).includes(target)) &&
        e.revision >= minRevision,
    )
    .reduce<Evidence | undefined>(
      (best, e) => (best && best.revision > e.revision ? best : e),
      undefined,
    );
}

/** One "Rules for native-verified" check of section 10 that a record does not meet. */
export type NativeGap =
  | { rule: 'evidence' }
  | { rule: 'coverage'; aspect: string; target: string | null }
  | { rule: 'questions'; questions: string[] }
  /** `state` is `missing` if no lexeme has the ID. */
  | { rule: 'term'; index: number; id: string; state: string }
  | { rule: 'provisional'; index: number; path: string };

/**
 * The checks of "Rules for native-verified" that do not read `state`, `reviewer` or
 * `promoted_by`. The errors on a `native-verified` record and the ready list both use them.
 */
export function nativeGaps(rec: Verified, corpus: Corpus): NativeGap[] {
  const gaps: NativeGap[] = [];
  if (rec.verification.evidence.length === 0) gaps.push({ rule: 'evidence' });
  for (const { aspect, target } of requiredCoverage(rec)) {
    if (coveringEvidence(rec, aspect, target) === undefined) {
      gaps.push({ rule: 'coverage', aspect, target });
    }
  }
  const questions = rec.questions ?? [];
  if (questions.length > 0) gaps.push({ rule: 'questions', questions });
  if (rec.type !== 'kin-rule') return gaps;
  const rule = rec as KinRule;
  rule.terms.forEach(({ id }, index) => {
    const state = corpus.lexemeById.get(id)?.rec.verification.state ?? 'missing';
    if (state !== 'native-verified') gaps.push({ rule: 'term', index, id, state });
  });
  rule.paths.forEach((path, index) => {
    const parsed = parsePath(path);
    if (parsed.ok && hasProvisionalPrefix(parsed.steps)) {
      gaps.push({ rule: 'provisional', index, path });
    }
  });
  return gaps;
}

type Roles = Map<string, Role>;

/** Evidence items: each is unique, resolves to an answered batch row and matches its reviewer. */
function checkEvidence(corpus: Corpus, r: Report, roles: Roles, file: string, rec: Verified): void {
  const id = rec.id;
  const cited = new Set<string>();
  rec.verification.evidence.forEach((e, i) => {
    const at = (f: string) => `verification.evidence[${i}].${f}`;
    const key = `${e.batch}\u0000${e.item}`;
    if (cited.has(key)) {
      r.error(
        file,
        id,
        at('item'),
        `batch ${e.batch}, row ${e.item} is cited twice in this record`,
      );
    }
    cited.add(key);
    const eRole = roles.get(e.reviewer);
    if (eRole && eRole.kind !== 'native-speaker') {
      r.error(
        file,
        id,
        at('reviewer'),
        `role "${e.reviewer}" is a ${eRole.kind}; evidence needs a native-speaker role`,
      );
    }
    if (eRole && !eRole.languages.includes(rec.language)) {
      r.error(
        file,
        id,
        at('reviewer'),
        `role "${e.reviewer}" does not cover language ${rec.language}`,
      );
    }
    if (e.revision > rec.revision) {
      r.error(
        file,
        id,
        at('revision'),
        `evidence revision ${e.revision} is higher than the record revision ${rec.revision}`,
      );
    }
    const batch = corpus.batches.files.get(e.batch);
    if (!batch) {
      r.error(file, id, at('batch'), `no batch file review/${e.batch}.md in the content folder`);
      return;
    }
    if (batch.reviewer !== null && batch.reviewer !== e.reviewer) {
      r.error(
        file,
        id,
        at('reviewer'),
        `the batch file has reviewer "${batch.reviewer}", not "${e.reviewer}"`,
      );
    }
    const row = batch.rows.get(e.item);
    if (!row) {
      r.error(file, id, at('item'), `batch ${e.batch} has no question row ${e.item}`);
    } else if (!row.answered) {
      r.error(
        file,
        id,
        at('item'),
        `row ${e.item} of batch ${e.batch} is not answered (empty, "not sure", "skipped" or "-")`,
      );
    }
  });
}

/** A reopened item is never ahead of the record. */
function checkReopened(r: Report, file: string, rec: Verified): void {
  rec.verification.reopened.forEach((x, i) => {
    if (x.revision > rec.revision) {
      r.error(
        file,
        rec.id,
        `verification.reopened[${i}].revision`,
        `revision ${x.revision} is higher than the record revision ${rec.revision}`,
      );
    }
  });
}

/** Conditions of state `agent-checked` (section 10, "Who sets each state"). */
function checkAgentChecked(r: Report, roles: Roles, file: string, rec: Verified): void {
  const v = rec.verification;
  const id = rec.id;
  const rr = v.reviewer === null ? undefined : roles.get(v.reviewer);
  if (rr && rr.kind === 'native-speaker') {
    r.error(
      file,
      id,
      'verification.reviewer',
      `role "${v.reviewer}" is a native-speaker; agent-checked needs an agent or maintainer`,
    );
  }
  const nativeEvidence = v.evidence.some((e) => roles.get(e.reviewer)?.kind === 'native-speaker');
  if (rec.type === 'lexeme' && ((rec as Lexeme).sources ?? []).length === 0 && !nativeEvidence) {
    r.error(
      file,
      id,
      'sources',
      'agent-checked needs one or more sources, or evidence from a native speaker',
    );
  }
  if (rec.type === 'kin-rule') {
    const k = rec as KinRule;
    const ok =
      (k.sources ?? []).length > 0 ||
      nativeEvidence ||
      (k.basis === 'agent-inferred' && (k.questions ?? []).length > 0);
    if (!ok) {
      r.error(
        file,
        id,
        'sources',
        'agent-checked needs sources, native speaker evidence, or basis "agent-inferred" with questions',
      );
    }
  }
}

/** Rules for state `native-verified` (section 10, "Rules for native-verified"). */
function checkNativeVerified(
  corpus: Corpus,
  r: Report,
  roles: Roles,
  file: string,
  rec: Verified,
): void {
  const v = rec.verification;
  const id = rec.id;
  const rr = v.reviewer === null ? undefined : roles.get(v.reviewer);
  if (rr && rr.kind !== 'native-speaker') {
    r.error(
      file,
      id,
      'verification.reviewer',
      `role "${v.reviewer}" is a ${rr.kind}; native-verified needs a native-speaker role`,
    );
  } else if (rr && !rr.languages.includes(rec.language)) {
    r.error(
      file,
      id,
      'verification.reviewer',
      `role "${v.reviewer}" does not cover language ${rec.language}`,
    );
  }
  const pr = v.promoted_by === null ? undefined : roles.get(v.promoted_by);
  if (pr && pr.kind !== 'maintainer') {
    r.error(
      file,
      id,
      'verification.promoted_by',
      `role "${v.promoted_by}" is a ${pr.kind}; native-verified needs a maintainer role`,
    );
  }
  // `checkKin` reports the kin gaps (terms and provisional prefixes).
  for (const gap of nativeGaps(rec, corpus)) {
    if (gap.rule === 'evidence') {
      r.error(
        file,
        id,
        'verification.evidence',
        'native-verified needs one or more evidence items',
      );
    } else if (gap.rule === 'coverage') {
      const what = gap.target === null ? gap.aspect : `${gap.aspect} for ${gap.target}`;
      r.error(
        file,
        id,
        'verification.evidence',
        `native-verified needs coverage of ${what}, and no evidence covers it`,
      );
    } else if (gap.rule === 'questions') {
      r.error(file, id, 'questions', 'a native-verified item must have no open questions');
    }
  }
}

/** Check 7: verification, coverage, evidence and the batch file rules (ADR-0008 section 10). */
export function checkVerification(corpus: Corpus, r: Report): void {
  const roles: Roles = new Map(corpus.roles.map((x) => [x.id, x]));
  for (const { file, rec } of verifiedRecords(corpus)) {
    checkEvidence(corpus, r, roles, file, rec);
    checkReopened(r, file, rec);
    if (rec.verification.state === 'agent-checked') checkAgentChecked(r, roles, file, rec);
    if (rec.verification.state === 'native-verified')
      checkNativeVerified(corpus, r, roles, file, rec);
  }
}
