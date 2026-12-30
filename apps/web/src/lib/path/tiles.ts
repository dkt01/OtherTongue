/**
 * What a word tile and a unit header show (docs/design-standard/components/learning.md: "Word
 * tile", "Unit header", "Unit stamp"). Plain data from the course and the progress.
 */
import type { LessonProgress } from '../events/progress';
import type { CourseLesson, Unit } from './course';
import { lessonState, STATE_WORDS, strandWord } from './view';
import type { Visible } from './visible';
import { longestWordClusters } from './word-fit';

/** The look of a tile. A draft lesson has one of these looks and the tag "Draft". */
export type TileState = 'done' | 'next' | 'open';

export interface TileWord {
  /** Text in the script of the language. Show it with its `lang`. */
  script: string;
  /** The count of clusters of its longest word, for the fit rule. */
  clusters: number;
  /** Not there when the helper "Romanization" is off. */
  romanization?: string;
  /** Not there when the helper "English" is off, or when the word has no meaning. */
  meaning?: string;
}

export interface TileView {
  id: string;
  /** The first new word of the lesson. A lesson with no new word shows its title only. */
  word?: TileWord;
  /** The number and the title: "8. Mother, father, older brother". */
  title: string;
  strand: CourseLesson['strand'];
  /** "Script" or "Speech". */
  strandWord: string;
  state: TileState;
  /** The state in words: "Done", "Next", "Not started" or "Started, not finished". */
  stateWord: string;
  /** The tile has the tag "Draft" (ADR-0012). */
  draft: boolean;
  /** The lesson of the tile shows beside the path. The tile is then the current item. */
  current?: boolean;
}

/**
 * One tile. `nextId` is the lesson that the "Next" rule gives (next.ts): the first lesson that the
 * learner never completed. No lesson is locked, so a tile has no state for that. `currentId` is
 * the lesson that shows beside the path on a wide screen.
 */
export function tileView(
  lesson: CourseLesson,
  {
    progress,
    nextId,
    currentId,
    visible,
  }: {
    progress: LessonProgress | undefined;
    nextId: string | undefined;
    currentId?: string;
    visible: Visible;
  },
): TileView {
  const state = lessonState(progress);
  // A done lesson is never "Next": the rule gives a lesson that was never completed.
  const look: TileState = state === 'done' ? 'done' : lesson.id === nextId ? 'next' : 'open';
  const first = lesson.words[0];
  return {
    id: lesson.id,
    word: first && {
      script: first.script,
      clusters: longestWordClusters(first.script),
      romanization: (visible.romanization && first.romanization) || undefined,
      meaning: (visible.english && first.meaning) || undefined,
    },
    title: `${lesson.number}. ${lesson.title}`,
    strand: lesson.strand,
    strandWord: strandWord(lesson),
    state: look,
    stateWord: look === 'next' ? 'Next' : STATE_WORDS[state],
    draft: lesson.draft,
    current: lesson.id === currentId,
  };
}

/** The 3 soft fills of the unit headers, in the order of the units. A fill is not a state. */
export const UNIT_FILLS = ['accent', 'second', 'deco'] as const;

export interface UnitView {
  id: string;
  number: number;
  title: string;
  /** The lessons that are done now. A lesson reset lowers it. */
  done: number;
  total: number;
  /** The unit has its stamp. */
  stamped: boolean;
  fill: (typeof UNIT_FILLS)[number];
}

/**
 * A unit has its stamp when each of its lessons was completed one time or more. `completed` holds
 * each lesson that was ever completed (`HomeData.completed`), so a lesson reset does not remove
 * the stamp.
 */
export function unitStamped(
  lessons: readonly Pick<CourseLesson, 'id'>[],
  completed: ReadonlySet<string>,
): boolean {
  return lessons.length > 0 && lessons.every((lesson) => completed.has(lesson.id));
}

/**
 * One unit header. `unit.lessons` are the lessons that the path of the unit shows: the line "n of
 * m done" counts them. `all` are all the lessons of the unit, for the stamp. Give it when the path
 * shows only a part of the unit, as the Script place does.
 */
export function unitView(
  unit: Unit,
  {
    progress,
    completed,
    all = unit.lessons,
  }: {
    progress: Readonly<Record<string, LessonProgress>>;
    completed: ReadonlySet<string>;
    all?: readonly Pick<CourseLesson, 'id'>[];
  },
): UnitView {
  return {
    id: unit.id,
    number: unit.number,
    title: unit.title,
    done: unit.lessons.filter((lesson) => lessonState(progress[lesson.id]) === 'done').length,
    total: unit.lessons.length,
    stamped: unitStamped(all, completed),
    fill: UNIT_FILLS[(unit.number - 1) % UNIT_FILLS.length]!,
  };
}
