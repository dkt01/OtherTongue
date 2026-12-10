/**
 * The line beside an English prompt that tells two words with the same meaning apart: the register
 * and, for a kin term, the kin path of its kin rule (ADR-0010 section 5, rule 4).
 */

/** The fields of a kin rule record that the line uses (ADR-0008 section 7). */
export interface KinRule {
  type: 'kin-rule';
  id: string;
  /** For example `M.eB`: mother, then older brother (docs/specs/kinship.md section 2). */
  paths: string[];
  speaker: string;
  rel_age_to_speaker: string;
  terms: { id: string }[];
}

const ATOMS: Record<string, string> = {
  M: 'mother',
  F: 'father',
  B: 'brother',
  Z: 'sister',
  S: 'son',
  D: 'daughter',
  H: 'husband',
  W: 'wife',
};
const AGES: Record<string, string> = { e: 'older ', y: 'younger ' };
/** Only `B` and `Z` can have an age prefix (kinship.md section 2.2). */
const STEP = /^(?:([ey]?)([BZ])|([MFSDHW]))$/;
/** The registers of ADR-0008. An unknown value gets no label (section 13, rule 7). */
const REGISTERS: readonly string[] = [
  'colloquial',
  'neutral',
  'formal',
  'literary',
  'old-fashioned',
  'slang',
  'vulgar',
];

/** A kin path in English, for example "your mother’s older brother". Null for an unknown path. */
export function describePath(path: string): string | null {
  const words: string[] = [];
  for (const step of path.split('.')) {
    const found = STEP.exec(step);
    if (!found) return null;
    const [, age = '', sibling, atom] = found;
    words.push(`${AGES[age] ?? ''}${ATOMS[sibling ?? atom!]!}`);
  }
  return `your ${words.join('’s ')}`;
}

/** One kin rule in English, with its conditions on age and on who speaks. */
function describeRule(rule: KinRule): string[] {
  const age =
    rule.rel_age_to_speaker === 'older' || rule.rel_age_to_speaker === 'younger'
      ? `, ${rule.rel_age_to_speaker} than you`
      : '';
  const speaker =
    rule.speaker === 'male'
      ? ' (said by a man)'
      : rule.speaker === 'female'
        ? ' (said by a woman)'
        : '';
  return rule.paths.flatMap((path) => {
    const words = describePath(path);
    return words ? [`${words}${age}${speaker}`] : [];
  });
}

/** For example "Kin term · your younger brother · neutral register". Empty with no data. */
export function disambiguator(
  lexemeId: string,
  register: string | undefined,
  kinRules: readonly KinRule[],
): string {
  const paths = kinRules
    .filter((rule) => rule.terms.some((term) => term.id === lexemeId))
    .flatMap(describeRule);
  const kin = paths.length > 0 ? ['Kin term', [...new Set(paths)].join(' or ')] : [];
  const known = register && REGISTERS.includes(register) ? [`${register} register`] : [];
  return [...kin, ...known].join(' · ');
}
