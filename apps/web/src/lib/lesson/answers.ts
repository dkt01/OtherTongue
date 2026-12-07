/**
 * What a recall step accepts, and the answer-conflict pool of a quiz session
 * (ADR-0010 sections 5 and 9, keyboard.md 6.3 and 6.4, romanization.md 4.1).
 */
import type { Item, RecordIndex } from './refs';
import type { AcceptSet, CompareOptions, QuizType, RecallQuiz, Spellings, Step } from './types';

/** One constant for each quiz type. It is not a field in a lesson (section 5, rule 1). */
export const ALLOW_ROMANIZED: Readonly<Record<QuizType, boolean>> = {
  recognition: false,
  recall: true,
  listening: false,
  matching: false,
  tracing: false,
};

/** Form kinds that also answer for the headword (ADR-0008 question H8). */
const HEADWORD_FORM_KINDS: readonly string[] = ['short', 'colloquial'];

function romanizationsOf(spellings: Spellings): string[] {
  return [...spellings.romanization_casual, spellings.romanization_iso15919];
}

function itemFor(index: RecordIndex, ref: string): Item {
  const item = index.items.get(ref);
  if (!item) throw new Error(`Unknown ref: ${ref}`);
  return item;
}

/** A form counts as its lexeme. An example counts as itself. */
function entryId(item: Item): string {
  return item.kind === 'example' ? item.spellings.id : item.lexeme.id;
}

/** The spellings that answer for one ref. A headword also takes its short and colloquial forms. */
function answeringSpellings(item: Item): Spellings[] {
  if (item.kind !== 'lexeme') return [item.spellings];
  const forms = (item.lexeme.forms ?? []).filter(
    (form) => !form.superseded_by && HEADWORD_FORM_KINDS.includes(form.kind),
  );
  return [item.spellings, ...forms];
}

/**
 * One accept set for each item that the quiz steps of the session ask for: each target and each
 * item of `pairs`. Choices are not in the pool. An akshara is never a pool entry.
 */
export function answerPool(steps: readonly Step[], index: RecordIndex): AcceptSet[] {
  const pool = new Map<string, Set<string>>();
  for (const step of steps) {
    if (step.kind !== 'quiz') continue;
    const asked = step.quiz.type === 'matching' ? step.quiz.pairs : [step.quiz.target];
    for (const ref of asked) {
      const item = itemFor(index, ref);
      if (item.kind !== 'example' && item.lexeme.part_of_speech === 'akshara') continue;
      const id = entryId(item);
      const set = pool.get(id) ?? new Set<string>();
      // The lexeme's own set, plus the set of each of its forms that the session asks for.
      if (item.kind === 'form') romanizationsOf(item.lexeme).forEach((r) => set.add(r));
      romanizationsOf(item.spellings).forEach((r) => set.add(r));
      pool.set(id, set);
    }
  }
  return [...pool].map(([id, set]) => ({ id, romanizations: [...set] }));
}

export interface CompareArgs {
  expected: string;
  accepted: string[];
  opts: CompareOptions;
}

/** The arguments of `compareAnswer` for one recall step. */
export function recallCompareArgs(
  quiz: RecallQuiz,
  steps: readonly Step[],
  index: RecordIndex,
): CompareArgs {
  const target = itemFor(index, quiz.target);
  const others = (quiz.accepts ?? []).map((ref) => itemFor(index, ref));
  const spellings = [target, ...others].flatMap(answeringSpellings);
  const { script, romanization_iso15919: iso } = target.spellings;

  const accepted = new Set(spellings.flatMap((s) => [s.script, ...(s.accepted_spellings ?? [])]));
  accepted.delete(script);

  // The main form of the target stays first. The target's ISO form goes in `iso`.
  const romanizations = new Set(
    spellings.flatMap((s) => (s === target.spellings ? s.romanization_casual : romanizationsOf(s))),
  );

  // The target and the `accepts` refs never give `ambiguous` (section 5, rule 5).
  const own = new Set([target, ...others].map(entryId));

  return {
    expected: script,
    accepted: [...accepted],
    opts: {
      allowRomanized: ALLOW_ROMANIZED.recall,
      romanizations: [...romanizations],
      iso,
      otherAcceptSets: answerPool(steps, index).filter((entry) => !own.has(entry.id)),
    },
  };
}
