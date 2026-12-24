/**
 * The "Next" rule of design option B (design/OtherTongue-6l7.32/README.md, "The Next rule").
 * `lessons` are in course order. `completed` holds every lesson that was ever completed, so a
 * reset never moves "Next" (step 6).
 */
export interface Ranked {
  id: string;
  strand: 'speech' | 'script';
}

/** The main "Next": the earlier of what the two strands offer (steps 1 to 4). */
export function mainNext<T extends Ranked>(
  lessons: readonly T[],
  completed: ReadonlySet<string>,
): T | null {
  /** The position of the last completed lesson that passes `keep`, or -1. */
  const furthest = (keep: (lesson: T) => boolean) =>
    lessons.reduce((last, l, i) => (completed.has(l.id) && keep(l) ? i : last), -1);

  const offer = (strand: Ranked['strand']) => {
    const own = furthest((l) => l.strand === strand);
    // A script strand with nothing completed starts near the learner's place (step 2).
    const after = own >= 0 || strand === 'speech' ? own : furthest(() => true);
    return lessons.findIndex((l, i) => i > after && l.strand === strand && !completed.has(l.id));
  };

  const offers = [offer('speech'), offer('script')].filter((i) => i >= 0);
  return offers.length > 0 ? lessons[Math.min(...offers)]! : null;
}

/** The "Next" of the place "Script": the first script lesson that was never completed (step 5). */
export function scriptNext<T extends Ranked>(
  lessons: readonly T[],
  completed: ReadonlySet<string>,
): T | null {
  return lessons.find((l) => l.strand === 'script' && !completed.has(l.id)) ?? null;
}
