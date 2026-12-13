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

/** Section 2.4: the pairs that reduce, and the result. `null` is the ego. */
const REDUCTIONS: ReadonlyMap<string, 'M' | 'F' | null> = new Map([
  ['F.W', 'M'],
  ['M.H', 'F'],
  ['W.H', null],
  ['H.W', null],
]);

/** Apply the reductions of section 2.4 until none applies. An empty result is the ego. */
export function normalizeSteps(steps: readonly Step[]): Step[] {
  const out: Step[] = [];
  for (const step of steps) {
    let next: Step | null = step;
    while (next !== null) {
      const prev: Step | undefined = out.at(-1);
      const to: Atom | null | undefined = prev && REDUCTIONS.get(`${prev.atom}.${next.atom}`);
      if (to === undefined) {
        out.push(next);
        break;
      }
      out.pop();
      next = to === null ? null : { atom: to, age: null, raw: to };
    }
  }
  return out;
}

const PREFIX_AGE = { e: 'older', y: 'younger' } as const;

/**
 * Section 3: on a one-step path, the prefix and the age condition are the same thing. Move the
 * prefix into the condition. `null` means that the two contradict.
 */
export function foldLeadingPrefix(
  steps: Step[],
  relAge: 'older' | 'younger' | 'any',
): { steps: Step[]; relAge: 'older' | 'younger' | 'any' } | null {
  const [first] = steps;
  if (steps.length !== 1 || !first || first.age === null) return { steps, relAge };
  const implied = PREFIX_AGE[first.age];
  if (relAge !== 'any' && relAge !== implied) return null;
  return { steps: [{ ...first, age: null }], relAge: implied };
}

/** Section 2.3 rule 3: these two can also mean the ego. */
const isEgoPair = (pair: string) => pair === 'M.S' || pair === 'F.D';

/** The first `M.S` or `F.D` in the path (section 2.3 rule 3), or `null`. */
export function egoPair(steps: readonly Step[]): string | null {
  for (let i = 0; i + 1 < steps.length; i++) {
    const pair = `${(steps[i] as Step).atom}.${(steps[i + 1] as Step).atom}`;
    if (isEgoPair(pair)) return pair;
  }
  return null;
}

/** Problems of a parsed path that need no speaker (section 2.3 rule 3 and section 2.4). */
export function normalFormProblems(steps: Step[]): string[] {
  const out: string[] = [];
  const names = steps.map((s) => s.atom);
  for (let i = 0; i + 1 < names.length; i++) {
    const pair = `${names[i]}.${names[i + 1]}`;
    if (isEgoPair(pair)) {
      out.push(`"${pair}" is not allowed: write B or Z (it can also mean the ego)`);
    }
    const to = REDUCTIONS.get(pair);
    if (to !== undefined) {
      out.push(`"${pair}" is not in normal form: it reduces to ${to ?? 'the ego'}`);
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
