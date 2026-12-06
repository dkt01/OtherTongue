import { hasProvisionalPrefix, normalFormProblems, parsePath, sexProblems } from './kinpath.ts';
import type { Step } from './kinpath.ts';
import type { Corpus, KinRule } from './records.ts';
import type { Report } from './report.ts';

const SPEAKERS = { male: ['male'], female: ['female'], any: ['male', 'female'] } as const;
const AGES = { older: ['older'], younger: ['younger'], any: ['older', 'younger'] } as const;

/** Check 6: kin path grammar and the kin rule rules (ADR-0008 section 7), and unique kin-term scripts (H11). */
export function checkKin(corpus: Corpus, r: Report): void {
  const seen: {
    rule: KinRule;
    file: string;
    path: string;
    speakers: readonly string[];
    ages: readonly string[];
  }[] = [];

  for (const { file, rec } of corpus.kinRules) {
    const id = rec.id;
    const live = rec.superseded_by === undefined;
    rec.paths.forEach((path, i) => {
      const field = `paths[${i}]`;
      const parsed = parsePath(path);
      if (!parsed.ok) {
        r.error(file, id, field, `"${path}": ${parsed.problem}`);
        return;
      }
      const steps: Step[] = parsed.steps;
      for (const p of normalFormProblems(steps)) r.error(file, id, field, `"${path}": ${p}`);
      for (const p of sexProblems(steps, rec.speaker)) r.error(file, id, field, `"${path}": ${p}`);

      const first = steps[0] as Step;
      if (steps.length === 1 && first.age === 'e' && rec.rel_age_to_speaker === 'younger') {
        r.error(
          file,
          id,
          'rel_age_to_speaker',
          `"${path}" (older) contradicts rel_age_to_speaker "younger"`,
        );
      }
      if (steps.length === 1 && first.age === 'y' && rec.rel_age_to_speaker === 'older') {
        r.error(
          file,
          id,
          'rel_age_to_speaker',
          `"${path}" (younger) contradicts rel_age_to_speaker "older"`,
        );
      }
      if (hasProvisionalPrefix(steps)) {
        if (rec.verification.state === 'native-verified') {
          r.error(
            file,
            id,
            field,
            `"${path}" has a provisional prefix (see B2-01); a native-verified rule cannot have it`,
          );
        } else {
          r.warn(file, id, field, `"${path}": provisional prefix, see B2-01`);
        }
      }

      if (live) {
        // Rule 8: a leading prefix on a one-step path becomes the age condition.
        let key = path;
        let ages: readonly string[] = AGES[rec.rel_age_to_speaker];
        if (steps.length === 1 && first.age !== null) {
          key = first.atom;
          ages = ages.filter((a) => a === (first.age === 'e' ? 'older' : 'younger'));
        }
        seen.push({ rule: rec, file, path: key, speakers: SPEAKERS[rec.speaker], ages });
      }
    });

    // Rule 9: basis against evidence and questions.
    const v = rec.verification;
    if (rec.basis === 'native-answer' && v.evidence.length === 0) {
      r.error(file, id, 'basis', 'basis "native-answer" needs one or more evidence items');
    }
    if (
      (rec.basis === 'agent-inferred' || rec.basis === 'open') &&
      (rec.questions ?? []).length === 0
    ) {
      r.error(file, id, 'questions', `basis "${rec.basis}" needs one or more questions`);
    }
    if (rec.basis === 'agent-inferred' && v.evidence.some((e) => e.covers.includes('kin-path'))) {
      r.error(
        file,
        id,
        'verification.evidence',
        'a rule with basis "agent-inferred" has no evidence that covers kin-path',
      );
    }

    // Rule 6: a vocative form needs an address term.
    const addressTerm = rec.terms.some((t) => t.use === 'address' || t.use === 'both');
    for (const t of rec.terms) {
      const lex = corpus.lexemes.find((l) => l.rec.id === t.id);
      if (!lex) continue;
      lex.rec.forms?.forEach((f, i) => {
        if (f.kind === 'vocative' && !addressTerm) {
          r.error(
            lex.file,
            lex.rec.id,
            `forms[${i}].kind`,
            `a vocative form needs a kin rule term with use "address" or "both" (see ${rec.id})`,
          );
        }
      });
    }

    // Native-verified rule 9: every term lexeme is native-verified too.
    if (v.state === 'native-verified') {
      rec.terms.forEach((t, i) => {
        const lex = corpus.lexemes.find((l) => l.rec.id === t.id);
        if (lex && lex.rec.verification.state !== 'native-verified') {
          r.error(
            file,
            id,
            `terms[${i}].id`,
            `"${t.id}" is ${lex.rec.verification.state}; the terms of a native-verified rule must be native-verified`,
          );
        }
      });
    }
  }

  // Rule 8: no duplicate meaning.
  for (let a = 0; a < seen.length; a++) {
    for (let b = a + 1; b < seen.length; b++) {
      const x = seen[a]!;
      const y = seen[b]!;
      if (x.rule.language !== y.rule.language || x.path !== y.path) continue;
      if (
        x.speakers.some((s) => y.speakers.includes(s)) &&
        x.ages.some((s) => y.ages.includes(s))
      ) {
        r.error(
          y.file,
          y.rule.id,
          'paths',
          `path "${y.path}" has the same meaning as in ${x.rule.id} (same speaker and age); give each speaker gender its own rule`,
        );
      }
    }
  }

  // H11: lexemes that kin rules use have unique scripts.
  const byScript = new Map<string, string>();
  for (const { rec } of corpus.kinRules) {
    for (const t of rec.terms) {
      const lex = corpus.lexemes.find((l) => l.rec.id === t.id);
      if (!lex) continue;
      const prior = byScript.get(lex.rec.script);
      if (prior !== undefined && prior !== lex.rec.id) {
        r.error(
          lex.file,
          lex.rec.id,
          'script',
          `kin term lexemes must have unique scripts: "${prior}" has the same script`,
        );
      } else byScript.set(lex.rec.script, lex.rec.id);
    }
  }
}
