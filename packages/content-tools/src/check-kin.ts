import {
  hasProvisionalPrefix,
  normalFormProblems,
  parsePath,
  sexProblems,
} from '@othertongue/lang-te/kinpath';
import type { Step } from '@othertongue/lang-te/kinpath';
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
        'a rule with basis "agent-inferred" must not have evidence that covers kin-path; change basis to native-answer',
      );
    }

    // Native-verified rule 9: every term lexeme is native-verified too. A superseded rule is
    // frozen and keeps its state (change rule 12), so a later change of a term cannot lower it.
    if (v.state === 'native-verified' && rec.superseded_by === undefined) {
      rec.terms.forEach((t, i) => {
        const lex = corpus.lexemeById.get(t.id);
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

  // Rule 6: a vocative form needs a term with use address or both, in any rule. One set of
  // such lexemes for all rules. Each vocative form is reported once.
  const addressLexemes = new Set<string>();
  const usedByKin = new Set<string>();
  // Live records only: a superseded rule or lexeme is frozen and replaced (ADR-0008 section 2).
  const liveRules = corpus.kinRules.filter((x) => x.rec.superseded_by === undefined);
  for (const { rec } of liveRules) {
    for (const t of rec.terms) {
      usedByKin.add(t.id);
      if (t.use === 'address' || t.use === 'both') addressLexemes.add(t.id);
    }
  }
  for (const lexemeId of usedByKin) {
    const lex = corpus.lexemeById.get(lexemeId);
    if (!lex || lex.rec.superseded_by !== undefined || addressLexemes.has(lexemeId)) continue;
    lex.rec.forms?.forEach((f, i) => {
      if (f.kind === 'vocative') {
        r.error(
          lex.file,
          lex.rec.id,
          `forms[${i}].kind`,
          'a vocative form needs a kin rule term with use "address" or "both" for this lexeme; no rule has one',
        );
      }
    });
  }

  // Rule 8: no duplicate meaning. Group by language and path.
  const groups = new Map<string, (typeof seen)[number][]>();
  for (const x of seen) {
    const key = `${x.rule.language}|${x.path}`;
    groups.set(key, [...(groups.get(key) ?? []), x]);
  }
  for (const group of groups.values()) {
    for (let a = 0; a < group.length; a++) {
      for (let b = a + 1; b < group.length; b++) {
        const x = group[a] as (typeof seen)[number];
        const y = group[b] as (typeof seen)[number];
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
  }

  // H11: live lexemes that live kin rules use have unique scripts. Each lexeme is reported once.
  const byScript = new Map<string, string>(); // language + script -> lexeme ID
  for (const lexemeId of usedByKin) {
    const lex = corpus.lexemeById.get(lexemeId);
    if (!lex || lex.rec.superseded_by !== undefined) continue;
    const scriptKey = `${lex.rec.language}|${lex.rec.script}`;
    const prior = byScript.get(scriptKey);
    if (prior !== undefined) {
      r.error(
        lex.file,
        lex.rec.id,
        'script',
        `kin term lexemes must have unique scripts: "${prior}" has the same script`,
      );
    } else byScript.set(scriptKey, lex.rec.id);
  }
}
