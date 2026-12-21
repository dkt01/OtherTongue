/**
 * What a recall step accepts, and the answer-conflict pool of a quiz session
 * (ADR-0010 sections 5 and 9, keyboard.md 6.3 and 6.4, romanization.md 4.1).
 */
import { askedRefs, type Item, type RecordIndex } from './refs';
import type {
  AcceptSet,
  AnswerResult,
  CompareAnswer,
  CompareOptions,
  LexemeRecord,
  QuizType,
  RecallQuiz,
  Spellings,
  Step,
  TypingQuiz,
} from './types';

/** One constant for each quiz type. It is not a field in a lesson (section 5, rule 1). */
export const ALLOW_ROMANIZED: Readonly<Record<QuizType, boolean>> = {
  recognition: false,
  recall: true,
  // Script only (ADR-0010 section 5, rule 14): a romanized answer gives `wrong-script`.
  typing: false,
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
export function entryId(item: Item): string {
  return item.kind === 'example' ? item.spellings.id : item.lexeme.id;
}

function headword(lexeme: LexemeRecord): Item {
  return { kind: 'lexeme', lexeme, spellings: lexeme };
}

/** The spellings that answer for one ref. A headword also takes its short and colloquial forms. */
function answeringSpellings(item: Item): Spellings[] {
  if (item.kind !== 'lexeme') return [item.spellings];
  const forms = (item.lexeme.forms ?? []).filter(
    (form) => !form.superseded_by && HEADWORD_FORM_KINDS.includes(form.kind),
  );
  return [item.spellings, ...forms];
}

/** An akshara and a digit lexeme share their romanization with a word, so neither is a pool entry. */
function isNotPoolEntry(lexeme: LexemeRecord): boolean {
  return lexeme.part_of_speech === 'akshara' || /^\p{Nd}+$/u.test(lexeme.script);
}

/**
 * One accept set for each item that the quiz steps of the session ask for: each target and each
 * item of `pairs`. The set of a word holds its own spellings, its short and colloquial forms, and
 * each other form that the session asks for. Choices are not in the pool. An akshara or a digit lexeme is never a pool entry.
 */
export function answerPool(steps: readonly Step[], index: RecordIndex): AcceptSet[] {
  const pool = new Map<string, Set<string>>();
  for (const step of steps) {
    if (step.kind !== 'quiz') continue;
    for (const ref of askedRefs(step.quiz)) {
      const item = itemFor(index, ref);
      if (item.kind !== 'example' && isNotPoolEntry(item.lexeme)) continue;
      const id = entryId(item);
      const set = pool.get(id) ?? new Set<string>();
      // Every spelling that answers for the word (so that H8 forms collide too), plus the asked form.
      const spellings =
        item.kind === 'form'
          ? [...answeringSpellings(headword(item.lexeme)), item.spellings]
          : answeringSpellings(item);
      spellings.flatMap(romanizationsOf).forEach((r) => set.add(r));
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

/**
 * The calls of `compareAnswer` for one recall or typing step. The first call is for the target. Its
 * `romanizations` are only the casual list of the target, so the feedback shows no other word
 * (keyboard.md 6.4, rules 4 and 7). Each further call is for one more spelling that also counts: a
 * short or colloquial form, or a ref in `accepts`.
 */
export function recallCompareCalls(
  quiz: RecallQuiz | TypingQuiz,
  steps: readonly Step[],
  index: RecordIndex,
): [CompareArgs, ...CompareArgs[]] {
  const target = itemFor(index, quiz.target);
  const others = (quiz.accepts ?? []).map((ref) => itemFor(index, ref));
  const alternates = [
    ...answeringSpellings(target).slice(1),
    ...others.flatMap(answeringSpellings),
  ];

  // The target and the `accepts` refs never give `ambiguous` (section 5, rule 5).
  const own = new Set([target, ...others].map(entryId));
  const otherAcceptSets = answerPool(steps, index).filter((entry) => !own.has(entry.id));

  const call = (spellings: Spellings, accepted: string[]): CompareArgs => ({
    expected: spellings.script,
    accepted,
    opts: {
      allowRomanized: ALLOW_ROMANIZED[quiz.type],
      romanizations: spellings.romanization_casual,
      iso: spellings.romanization_iso15919,
      otherAcceptSets,
    },
  });

  // The first call takes every accepted script spelling, so a script answer needs one call.
  const scripts = new Set(
    [target.spellings, ...alternates].flatMap((s) => [s.script, ...(s.accepted_spellings ?? [])]),
  );
  scripts.delete(target.spellings.script);

  return [
    call(target.spellings, [...scripts]),
    ...alternates.map((s) => call(s, s.accepted_spellings ?? [])),
  ];
}

const isCorrect = (result: AnswerResult) => result.kind === 'exact' || result.kind === 'variant';

/**
 * The result of one typed recall answer. A correct target wins, then a correct alternate, then
 * `ambiguous` (with `inTarget` if any call says so). Otherwise it is the result for the target, so
 * the diff is against the target.
 */
export function compareRecall(
  compareAnswer: CompareAnswer,
  input: string,
  calls: [CompareArgs, ...CompareArgs[]],
): AnswerResult {
  const run = (c: CompareArgs) => compareAnswer(input, c.expected, c.accepted, c.opts);
  const [first, ...rest] = calls;
  const main = run(first);
  if (isCorrect(main)) return main;

  const alternates = rest.map((c) => ({ result: run(c), expected: c.expected }));
  const hit = alternates.find((a) => isCorrect(a.result));
  if (hit) {
    const matched = hit.result.kind === 'variant' ? hit.result.matched : hit.expected;
    // The other forms are those of the target, main form first (keyboard.md 6.4, rule 7).
    return { kind: 'variant', matched, otherForms: first.opts.romanizations, alternate: true };
  }
  const ambiguous = [main, ...alternates.map((a) => a.result)].filter(
    (r) => r.kind === 'ambiguous',
  );
  return ambiguous.find((r) => r.inTarget) ?? ambiguous[0] ?? main;
}
