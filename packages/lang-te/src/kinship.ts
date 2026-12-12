/**
 * Kinship resolver (docs/specs/kinship.md section 6, ADR-0008 section 7): a path and a speaker
 * give terms, and a term gives paths. The caller passes the kin rule records. The resolver
 * derives no new paths and never uses the `candidates` of an open rule.
 */

import { egoPair, normalizeSteps, parsePath, sexProblems } from './kinpath.ts';
import type { Step } from './kinpath.ts';

export type Speaker = 'male' | 'female';
export type RelAge = 'older' | 'younger';

export interface KinTerm {
  id: string;
  use: 'reference' | 'address' | 'both';
}

/** The fields of a kin rule record that the resolver reads. */
export interface KinRule {
  id: string;
  paths: readonly string[];
  speaker: Speaker | 'any';
  rel_age_to_speaker: RelAge | 'any';
  terms: readonly KinTerm[];
  basis: 'native-answer' | 'seed' | 'agent-inferred' | 'open';
  superseded_by?: string;
}

/** One path of one rule, with the condition under which it applies. */
export interface KinPath {
  /** The path as the rule stores it. */
  rulePath: string;
  /** Age of the relative compared with the speaker. A one-step `eB` or `yZ` sets it. */
  relAge: RelAge | 'any';
  basis: KinRule['basis'];
  ruleId: string;
}

export interface KinMatch extends KinPath {
  /** In the speaker's order of preference. Empty for an open rule: the term is not known. */
  terms: KinTerm[];
}

export type KinErrorCode =
  /** The text is not in the path grammar. */
  | 'malformed-path'
  /** A `W` or `H` step that this speaker or person cannot have, or `M.S` or `F.D`. */
  | 'invalid-for-speaker'
  /** A one-step `eB` with `younger`, or `yB` with `older` (the same for `Z`). */
  | 'contradicting-rel-age'
  /** A valid path that no rule has. */
  | 'no-rule';

export type TermsResult =
  { ok: true; matches: KinMatch[] } | { ok: false; error: { code: KinErrorCode; message: string } };

const PREFIX_AGE = { e: 'older', y: 'younger' } as const;

interface Shape {
  steps: Step[];
  relAge: RelAge | 'any';
}

/**
 * Section 3: on a one-step path, the prefix and the age condition are the same thing. Move the
 * prefix into the condition. `null` means that the two contradict.
 */
function foldLeadingPrefix(steps: Step[], relAge: RelAge | 'any'): Shape | null {
  const [first] = steps;
  if (steps.length !== 1 || !first || first.age === null) return { steps, relAge };
  const implied = PREFIX_AGE[first.age];
  if (relAge !== 'any' && relAge !== implied) return null;
  return { steps: [{ ...first, age: null }], relAge: implied };
}

/** An unprefixed `B` or `Z`, in the query or in the rule, matches both prefixes. */
function stepsMatch(query: readonly Step[], rule: readonly Step[]): boolean {
  return (
    query.length === rule.length &&
    query.every((q, i) => {
      const r = rule[i] as Step;
      return q.atom === r.atom && (q.age === null || r.age === null || q.age === r.age);
    })
  );
}

interface Candidate {
  match: KinMatch;
  shape: Shape;
}

/**
 * Section 6 step 6, "more prefixed steps wins". Only a prefix that the query also has counts.
 * The winner must also cover every case of the other rule: where the query has no prefix, and
 * for the relative age. Otherwise both stay, and each shows its condition.
 */
function beats(winner: Shape, other: Shape, query: Shape): boolean {
  const count = (s: Shape) =>
    s.steps.filter((step, i) => step.age !== null && query.steps[i]?.age !== null).length;
  if (count(winner) <= count(other)) return false;
  const coversPrefixes = query.steps.every((q, i) => {
    const age = winner.steps[i]?.age;
    return q.age !== null || age === null || age === other.steps[i]?.age;
  });
  // With an age in the query, every rule that is left covers that age.
  const coversAge =
    query.relAge !== 'any' || winner.relAge === 'any' || winner.relAge === other.relAge;
  return coversPrefixes && coversAge;
}

function liveRules(rules: readonly KinRule[], speaker: Speaker): KinRule[] {
  return rules.filter(
    (r) => r.superseded_by === undefined && (r.speaker === 'any' || r.speaker === speaker),
  );
}

/** The shape of a stored path. `null`: the rule's age condition contradicts its prefix. */
function ruleShape(rule: KinRule, path: string): Shape | null {
  const parsed = parsePath(path);
  // Content validation stops this. A silent skip would give a wrong "no term".
  if (!parsed.ok) throw new Error(`kin rule ${rule.id}: path "${path}": ${parsed.problem}`);
  return foldLeadingPrefix(parsed.steps, rule.rel_age_to_speaker);
}

const compare = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

function byPath(a: KinPath, b: KinPath): number {
  return (
    compare(a.rulePath, b.rulePath) || compare(a.relAge, b.relAge) || compare(a.ruleId, b.ruleId)
  );
}

function fail(code: KinErrorCode, message: string): TermsResult {
  return { ok: false, error: { code, message } };
}

/**
 * The terms for a kin path. Without `relAge`, a path whose term depends on the age gives one
 * match for each age. `relAge` is the age of the relative compared with the speaker.
 */
export function termsFor(
  rules: readonly KinRule[],
  path: string,
  speaker: Speaker,
  relAge?: RelAge,
): TermsResult {
  const parsed = parsePath(path);
  if (!parsed.ok) return fail('malformed-path', `"${path}": ${parsed.problem}`);

  const [problem] = sexProblems(parsed.steps, speaker);
  if (problem !== undefined) return fail('invalid-for-speaker', `"${path}": ${problem}`);
  const steps = normalizeSteps(parsed.steps);
  const pair = egoPair(steps);
  if (pair !== null) {
    return fail(
      'invalid-for-speaker',
      `"${path}": "${pair}" is not allowed: write B or Z (it can also mean the speaker)`,
    );
  }

  const query = foldLeadingPrefix(steps, relAge ?? 'any');
  if (query === null) {
    return fail('contradicting-rel-age', `"${path}" contradicts the relative age "${relAge}"`);
  }

  const found: Candidate[] = [];
  for (const rule of liveRules(rules, speaker)) {
    for (const rulePath of rule.paths) {
      const shape = ruleShape(rule, rulePath);
      if (shape === null || !stepsMatch(query.steps, shape.steps)) continue;
      if (query.relAge !== 'any' && shape.relAge !== 'any' && shape.relAge !== query.relAge) {
        continue;
      }
      const terms = rule.basis === 'open' ? [] : rule.terms.map(({ id, use }) => ({ id, use }));
      const match = { rulePath, relAge: shape.relAge, terms, basis: rule.basis, ruleId: rule.id };
      found.push({ match, shape });
    }
  }

  const matches = found
    .filter((other) => !found.some((winner) => beats(winner.shape, other.shape, query)))
    .map((c) => c.match)
    .sort(byPath);
  if (matches.length === 0) return fail('no-rule', `"${path}": no kin rule has this path`);
  return { ok: true, matches };
}

/**
 * Every path of a term for this speaker, with its age condition. `termId` is a lexeme ID. An
 * unknown ID, and a term that is only a candidate of an open rule, give an empty list.
 */
export function pathsFor(rules: readonly KinRule[], termId: string, speaker: Speaker): KinPath[] {
  const out: KinPath[] = [];
  for (const rule of liveRules(rules, speaker)) {
    if (rule.basis === 'open' || !rule.terms.some((t) => t.id === termId)) continue;
    for (const rulePath of rule.paths) {
      const shape = ruleShape(rule, rulePath);
      if (shape === null) continue;
      out.push({ rulePath, relAge: shape.relAge, basis: rule.basis, ruleId: rule.id });
    }
  }
  return out.sort(byPath);
}
