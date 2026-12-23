/**
 * The due reviews of a lesson, and their count (docs/specs/spaced-repetition.md section 6). Pure:
 * the caller reads the clock, the events, the pack rows and the device.
 */
import { completedLessons, rebuildProgress } from '../events/progress';
import type { UserEvent } from '../events/types';
import { hasAudioFacet, quizFacets } from '../lesson/engine';
import { askedRefs, indexRecords } from '../lesson/refs';
import type { ContentRecord, DueReviewStep, Lesson, Quiz, Step } from '../lesson/types';
import { dueCards, MAX_DUE_IN_LESSON, schedule, type Card } from './scheduler';

/** What the device can sound now. */
export interface DueSound {
  /** The "Sound steps" setting. */
  soundSteps: boolean;
  /** The device voice can say this item. An item with a pack clip plays with no voice. */
  voiceCanSay: (ref: string) => boolean;
}

/** The lesson that starts. */
export interface CurrentLesson {
  lesson: Pick<Lesson, 'new_items' | 'steps'>;
  draft: boolean;
}

/** The fields of the pack rows that the choice reads. */
interface CourseRow {
  id: string;
  type?: string;
  units?: string[];
  lessons?: string[];
  steps?: Step[];
  draft?: boolean;
}

type SourceQuiz = DueReviewStep['quiz'];

/** With no flag, a lesson counts as a draft (docs/specs/lessons.md section 7). */
const isDraft = (lesson: CourseRow) => lesson.draft !== false;

/**
 * The lessons of the course in track order: tracks, then their units, then their lessons. A lesson
 * that no unit lists is retired, so it does not count (progress spec section 4, rule 1).
 */
function lessonsInTrackOrder(rows: readonly CourseRow[]): CourseRow[] {
  const byType = (type: string) =>
    new Map(rows.filter((r) => r.type === type).map((r) => [r.id, r]));
  const units = byType('unit');
  const lessons = byType('lesson');
  const listed = new Set(
    [...byType('track').values()]
      .flatMap((track) => track.units ?? [])
      .flatMap((unit) => units.get(unit)?.lessons ?? []),
  );
  return [...listed].flatMap((id) => lessons.get(id) ?? []);
}

/**
 * The refs that the lesson reviews anyway (step 3). A typing target is not one: a typing step
 * reviews nothing, so a due card of that item keeps its review (ADR-0010 section 5, rule 14).
 */
function reviewedBy({ new_items, steps }: CurrentLesson['lesson']): Set<string> {
  const quizzed = steps.flatMap((step) =>
    step.kind === 'quiz' && step.quiz.type !== 'typing' ? askedRefs(step.quiz) : [],
  );
  return new Set([...new_items, ...quizzed]);
}

/** The items that a quiz step with audio can sound. */
export function soundedRefs(quiz: Quiz): string[] {
  if (quiz.type === 'matching') return quiz.pairs;
  if (quiz.type === 'tracing') return [];
  // With an `audio` answer, the learner can listen to every option. Otherwise only the prompt
  // sounds. A `recall` or `typing` step never has an `audio` answer.
  return quiz.type !== 'recall' && quiz.type !== 'typing' && quizFacets(quiz).answer === 'audio'
    ? [quiz.target, ...quiz.choices]
    : [quiz.target];
}

/** Step 4: the device can sound every item that the step can sound. */
function playable(quiz: SourceQuiz, sound: DueSound, hasClip: (ref: string) => boolean): boolean {
  if (!hasAudioFacet(quiz)) return true;
  if (!sound.soundSteps) return false;
  return soundedRefs(quiz).every((ref) => hasClip(ref) || sound.voiceCanSay(ref));
}

/** What the event log says at one time. */
export interface DueHistory {
  /** The due cards, the most overdue first (step 1). */
  cards: readonly Card[];
  completed: ReadonlySet<string>;
}

/** Folds the events once, so the caller can choose again with no new fold. */
export function dueHistory(events: readonly UserEvent[], now: number): DueHistory {
  const cards = dueCards(schedule(events), now);
  const completed =
    cards.length > 0 ? completedLessons(rebuildProgress(events).lessons) : new Set<string>();
  return { cards, completed };
}

/**
 * Steps 2 to 5: one copied step for each card that a lesson can offer, in the order of the cards.
 * With no current lesson, there is no step 3, and draft lessons count (rule 4).
 */
function offerableReviews(
  { cards, completed }: DueHistory,
  rows: readonly object[],
  sound: DueSound,
  current?: CurrentLesson,
): DueReviewStep[] {
  const lessons = lessonsInTrackOrder(rows as readonly CourseRow[]);
  // Only lexemes and examples are items. A retired ref is only an `alias` row in the pack.
  const { items } = indexRecords(
    (rows as ContentRecord[]).filter((r) => r.type === 'lexeme' || r.type === 'example'),
  );
  // The installer does not store the manifest `mode` (bead OtherTongue-wuo0). A strict pack never
  // has a draft lesson, so a pack with none counts as strict.
  const strict = !lessons.some(isDraft);
  const anyway = current ? reviewedBy(current.lesson) : new Set<string>();
  // `readActivePack` adds `clip` to an item or a form with a file in the pack.
  const hasClip = (ref: string) =>
    !!(items.get(ref)?.spellings as { clip?: unknown } | undefined)?.clip;

  const usable = (ref: string) => {
    const item = items.get(ref);
    if (!item || anyway.has(ref)) return false;
    if (!strict) return true;
    // A form counts by the state of its lexeme.
    const record = (item.kind === 'form' ? item.lexeme : item.spellings) as {
      verification?: string;
    };
    return record.verification === 'native-verified';
  };

  /** The source steps of each target, in track order. */
  const sources = new Map<string, SourceQuiz[]>();
  for (const lesson of lessons) {
    // A lesson that is not a draft shows no banner, so it gets no draft step.
    if (!completed.has(lesson.id) || (current && !current.draft && isDraft(lesson))) continue;
    for (const step of lesson.steps ?? []) {
      if (step.kind !== 'quiz') continue;
      const { quiz } = step;
      // A typing step is practice with no review record, so it is never a source step.
      if (quiz.type === 'matching' || quiz.type === 'tracing' || quiz.type === 'typing') continue;
      if (!playable(quiz, sound, hasClip)) continue;
      const found = sources.get(quiz.target);
      if (found) found.push(quiz);
      else sources.set(quiz.target, [quiz]);
    }
  }

  return cards.flatMap((card): DueReviewStep[] => {
    const found = usable(card.itemRef) ? sources.get(card.itemRef) : undefined;
    if (!found) return [];
    const sameFacets = found.findLast((quiz) => {
      const { prompt, answer } = quizFacets(quiz);
      return prompt === card.facets.prompt && answer === card.facets.answer;
    });
    return [{ kind: 'quiz', quiz: sameFacets ?? found.at(-1)! }];
  });
}

/**
 * The due reviews that a lesson starts with: the most overdue first, at most
 * `MAX_DUE_IN_LESSON`. Choose them once, when the lesson starts (rule 5).
 */
export function lessonDueReviews(
  history: DueHistory,
  rows: readonly object[],
  sound: DueSound,
  current: CurrentLesson,
): DueReviewStep[] {
  if (history.cards.length === 0) return [];
  return offerableReviews(history, rows, sound, current).slice(0, MAX_DUE_IN_LESSON);
}

/** The due count of the home screen (rule 4): no current lesson and no limit. */
export function dueCount(
  events: readonly UserEvent[],
  now: number,
  rows: readonly object[],
  sound: DueSound,
): number {
  return offerableReviews(dueHistory(events, now), rows, sound).length;
}
