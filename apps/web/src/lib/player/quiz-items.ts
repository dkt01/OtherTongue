/**
 * The plug-in point for the answer controls of each quiz type. A quiz item bead (6l7.56 to 6l7.61,
 * 6l7.163) writes a component with `QuizItemProps` and adds one line to `quizItems`.
 *
 * The player owns everything else: the task heading, the question (only the prompt facet, so no
 * romanization shows before the answer), the feedback, "Check", "Continue", "Back" and "Show
 * answer". A quiz item must not show a facet that its step does not name before the answer
 * (docs/specs/progress.md section 3.2).
 */
import type { Component, Snippet } from 'svelte';
import type { QuizType, StepState } from '../lesson/types';
import ChoiceItem from './ChoiceItem.svelte';
import type { Items } from './items';
import MatchingItem from './MatchingItem.svelte';
import RecallItem from './RecallItem.svelte';
import TracingItem from './TracingItem.svelte';
import TypingItem from './TypingItem.svelte';
import type { AnswerValue } from './session';

export type QuizStepState = Extract<StepState, { quiz: unknown }>;

/** What the result of the current step needs for its retype after a miss. */
export interface RetypeControls {
  /** The retype text that is not checked yet. */
  value: string;
  ontext: (text: string) => void;
  /** The same as "Check". */
  onsubmit: () => void;
  /** "Continue without typing". */
  onwithout: (event: MouseEvent) => void;
}

export interface QuizItemProps {
  step: QuizStepState;
  items: Items;
  /** True for an answered step and for an earlier step: show the result, take no input. */
  readOnly: boolean;
  /** True for an earlier step only. */
  earlier: boolean;
  /** The answer that is not checked yet. It stays when the learner looks back and returns. */
  draft: AnswerValue[];
  /** A choice ref, a typed text, or one matching attempt for each pair. */
  ondraft: (draft: AnswerValue[]) => void;
  /** The same as "Check", for example Enter in a text field. */
  onsubmit: () => void;
  /** Moves the focus to the heading of the result, or to the main button when there is none. */
  focusMain: () => void;
  /** The number of the step on screen. Play buttons use it in their names. */
  number: number;
  /** The refs of the audio choices or audio tiles that the learner listened to. */
  played: readonly string[];
  /** The learner listened to this choice or tile. "Check" needs it for an audio one. */
  onplayed: (ref: string) => void;
  /** The audio of a choice did not play. */
  onfail: () => void;
  /**
   * On a step with the Telugu keyboard only: the status region of the text that asks again. The
   * item puts it directly after its field, in one element with the field. The player scrolls that
   * element into view, above the keyboard panel.
   */
  ask?: Snippet;
}

/** Each quiz type has a line, so that `svelte-check` fails for a new type with none. */
export const quizItems: Record<QuizType, Component<QuizItemProps>> = {
  recognition: ChoiceItem,
  recall: RecallItem,
  typing: TypingItem,
  listening: ChoiceItem,
  matching: MatchingItem,
  tracing: TracingItem,
};

export function quizItemFor(type: QuizType): Component<QuizItemProps> {
  return quizItems[type];
}
