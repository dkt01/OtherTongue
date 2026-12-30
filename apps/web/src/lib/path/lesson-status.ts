/**
 * The state line of the page of a lesson (design/OtherTongue-cdta.1, option B, screen 4b): the
 * state as a tag, then the facts. Only the page of a lesson needs it (LessonPage.svelte), so it is
 * not in the first chunk.
 */
import type { LessonProgress } from '../events/progress';
import { lessonState, plural, STATE_WORDS, type LessonState } from './view';

export interface LessonStatus {
  /** The look of the tag (docs/design-standard/components/actions.md, "Tag"). */
  state: LessonState;
  /** The words of the tag: "Done", "Started, not finished" or "Not started". */
  word: string;
  /** What follows the tag: "1 time · last activity 3 December". Empty for a lesson with no event. */
  facts: string;
}

/**
 * For example the tag "Done", then "1 time · last activity 3 December". The date is the local
 * date. A lesson that was reset is "Not started" with the date of the reset.
 */
export function lessonStatus(progress: LessonProgress | undefined, locale = 'en-GB'): LessonStatus {
  const state = lessonState(progress);
  const facts: string[] = [];
  if (state === 'done') facts.push(plural(progress!.completions, 'time'));
  if (progress) {
    const when = new Date(progress.lastActivityAt);
    facts.push(
      `last activity ${when.toLocaleDateString(locale, { day: 'numeric', month: 'long' })}`,
    );
  }
  return { state, word: STATE_WORDS[state], facts: facts.join(' · ') };
}
