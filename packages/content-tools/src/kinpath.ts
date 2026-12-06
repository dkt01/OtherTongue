/** Kin path grammar (docs/specs/kinship.md sections 2.2 to 2.4) and the checks on one path. */

export type Atom = 'M' | 'F' | 'B' | 'Z' | 'S' | 'D' | 'H' | 'W';

export interface Step {
  atom: Atom;
  age: 'e' | 'y' | null;
  raw: string;
}

const MALE = new Set<string>(['F', 'B', 'S', 'H']);

export function atomIsMale(atom: Atom): boolean {
  return MALE.has(atom);
}

export type ParseResult = { ok: true; steps: Step[] } | { ok: false; problem: string };

/** Parse `path = step { "." step }`, `step = [e|y] (B|Z) | M|F|S|D|H|W`. */
export function parsePath(path: string): ParseResult {
  if (path === '') return { ok: false, problem: 'path is empty' };
  const steps: Step[] = [];
  for (const raw of path.split('.')) {
    const m = /^([ey]?)([MFBZSDHW])$/.exec(raw);
    if (!m) {
      return {
        ok: false,
        problem: `step "${raw}" is not valid; a step is M, F, S, D, H, W, or B or Z with an optional e or y prefix`,
      };
    }
    const age = m[1] === '' ? null : (m[1] as 'e' | 'y');
    const atom = m[2] as Atom;
    if (age !== null && (atom === 'S' || atom === 'D')) {
      return {
        ok: false,
        problem: `step "${raw}": no e or y prefix on S or D; use rel_age_to_speaker`,
      };
    }
    if (age !== null && atom !== 'B' && atom !== 'Z') {
      return { ok: false, problem: `step "${raw}": an age prefix goes on B or Z only` };
    }
    steps.push({ atom, age, raw });
  }
  return { ok: true, steps };
}

/** Problems of a parsed path that need no speaker (section 2.3 rule 3 and section 2.4). */
export function normalFormProblems(steps: Step[]): string[] {
  const out: string[] = [];
  const names = steps.map((s) => s.atom);
  for (let i = 0; i + 1 < names.length; i++) {
    const pair = `${names[i]}.${names[i + 1]}`;
    if (pair === 'M.S' || pair === 'F.D') {
      out.push(`"${pair}" is not allowed: write B or Z (it can also mean the ego)`);
    }
    const reduces: Record<string, string> = {
      'F.W': 'M',
      'M.H': 'F',
      'W.H': 'the ego',
      'H.W': 'the ego',
    };
    if (pair in reduces && Object.hasOwn(reduces, pair)) {
      out.push(`"${pair}" is not in normal form: it reduces to ${reduces[pair]}`);
    }
  }
  return out;
}

/** Sex check of W and H steps (section 2.3 rules 1 and 2, ADR-0008 section 7 rule 3). */
export function sexProblems(steps: Step[], speaker: 'male' | 'female' | 'any'): string[] {
  const out: string[] = [];
  steps.forEach((s, i) => {
    if (s.atom !== 'W' && s.atom !== 'H') return;
    const needMale = s.atom === 'W';
    if (i === 0) {
      const want = needMale ? 'male' : 'female';
      if (speaker !== want) {
        out.push(`path starts with ${s.atom}: speaker must be ${want}, not ${speaker}`);
      }
    } else {
      const prev = steps[i - 1] as Step;
      if (atomIsMale(prev.atom) !== needMale) {
        out.push(`step ${s.atom} follows ${prev.raw}, who is ${needMale ? 'female' : 'male'}`);
      }
    }
  });
  return out;
}

/** The first prefixed sibling that follows W or H: the provisional prefix of B2-01. */
export function hasProvisionalPrefix(steps: Step[]): boolean {
  return steps.some(
    (s, i) =>
      i > 0 &&
      s.age !== null &&
      ((steps[i - 1] as Step).atom === 'W' || (steps[i - 1] as Step).atom === 'H'),
  );
}
