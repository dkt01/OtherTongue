/**
 * The plug-in point for the answer controls of each quiz type. A quiz item bead (6l7.56 to 6l7.61,
 * 6l7.163) writes a component with `QuizItemProps` and adds one line to `quizItems`.
 *
 * The player owns everything else: the task heading, the question (only the prompt facet, so no
 * romanization shows before the answer), the feedback, "Check", "Continue", "Back" and "Show
 * answer". A quiz item must not show a facet that its step does not name before the answer
 * (docs/specs/progress.md section 3.2).
 */
import type { Component } from 'svelte';
import type { QuizType, StepState } from '../lesson/types';
import type { Items } from './items';
import QuizItemPlaceholder from './QuizItemPlaceholder.svelte';
import type { AnswerValue } from './session';

export type QuizStepState = Extract<StepState, { quiz: unknown }>;

export interface QuizItemProps {
  step: QuizStepState;
  items: Items;
  /** True for an answered step and for an earlier step: show the result, take no input. */
  readOnly: boolean;
  /** The answer that is not checked yet. It stays when the learner looks back and returns. */
  draft: AnswerValue[];
  /** A choice ref, a typed text, or one matching attempt for each pair. */
  ondraft: (draft: AnswerValue[]) => void;
  /** The same as "Check", for example Enter in a text field. */
  onsubmit: () => void;
}

export const quizItems: Partial<Record<QuizType, Component<QuizItemProps>>> = {};

export function quizItemFor(type: QuizType): Component<QuizItemProps> {
  return quizItems[type] ?? QuizItemPlaceholder;
}
