/**
 * The logic of the audio cards of /review (ADR-0019 sections 4 and 5; design
 * design/OtherTongue-kd8s.1, option B). A card is one clip, or the clips of one group, of which
 * the reviewer approves at most one. The app holds no verdict or score that the server returns:
 * it returns none.
 */
import type { AnswerBody, AudioBars, AudioItem } from '../api/client';
import { shuffle } from '../lesson/random';
import type { AnswerState } from './outbox.svelte';
import type { CardStatus } from './cards';

export interface ClipCard {
  /** The group ID, or the item ID of a clip with no group. */
  key: string;
  clips: AudioItem[];
  group: boolean;
}

/** The clips come in position order, and the clips of a group are next to each other. */
export function clipCards(items: readonly AudioItem[]): ClipCard[] {
  const cards = new Map<string, ClipCard>();
  for (const item of items) {
    const key = item.group_id ?? item.item_id;
    const card = cards.get(key);
    if (card) card.clips.push(item);
    else cards.set(key, { key, clips: [item], group: item.group_id !== null });
  }
  return [...cards.values()];
}

/** "Clip 3", or "Clips 5 to 8" for a group. */
export function clipName({ clips }: ClipCard): string {
  const first = clips[0]!.position;
  const last = clips.at(-1)!.position;
  return clips.length === 1 ? `Clip ${first}` : `Clips ${first} to ${last}`;
}

/** "clip 5", "clips 5 and 6" or "clips 5, 6 and 7". */
export function clipList(positions: readonly number[]): string {
  if (positions.length === 1) return `clip ${positions[0]}`;
  return `clips ${positions.slice(0, -1).join(', ')} and ${positions.at(-1)}`;
}

/** The scores of one clip, as the reviewer chose them. `wrong_sound`: null is no answer yet. */
export interface Scores {
  correct_sounds: number | null;
  natural: number | null;
  wrong_sound: boolean | null;
}

export const NO_SCORES: Scores = { correct_sounds: null, natural: null, wrong_sound: null };

/** What an approve still needs, in the words of the questions. */
export function missing(scores: Scores): string[] {
  return [
    scores.correct_sounds === null ? 'correct sounds' : '',
    scores.natural === null ? 'natural' : '',
    scores.wrong_sound === null ? 'wrong sound' : '',
  ].filter(Boolean);
}

/**
 * Why an approve counts as "Not approve" (ADR-0009 section 3, rule 10, "Standing verdict"): a
 * score below its bar, or a wrong sound. The card does not show the bars.
 */
export function countsAsReject(scores: Scores, bars: AudioBars): boolean {
  const low = (score: number | null, bar: number) => score !== null && score < bar;
  return (
    scores.wrong_sound === true ||
    low(scores.correct_sounds, bars.correct_sounds) ||
    low(scores.natural, bars.natural)
  );
}

export type Verdict = 'approve' | 'not_approve';

/** The choice of a group card: the item that is approved, "none", or nothing yet. */
export type GroupChoice = { approve: string } | 'none' | null;

/** One answer of a save. */
export type ClipAnswer = { itemId: string } & (
  { kind: 'skipped' | 'not_sure' } | ({ kind: 'audio'; verdict: Verdict } & Scores)
);

export const verdictAnswer = (itemId: string, verdict: Verdict, scores: Scores): ClipAnswer => ({
  itemId,
  kind: 'audio',
  verdict,
  ...scores,
});

/**
 * The answers of a group save, in the order of the send (ADR-0019 section 5, rule 3): first the
 * answers that remove an approve, then the new approve. With one approved clip, the other clips
 * are "skipped": the reviewer gives no verdict on them. "Approve none" rejects each clip.
 */
export function groupAnswers(
  card: ClipCard,
  choice: Exclude<GroupChoice, null>,
  scores: (itemId: string) => Scores,
): ClipAnswer[] {
  if (choice === 'none') {
    return card.clips.map((clip) =>
      verdictAnswer(clip.item_id, 'not_approve', scores(clip.item_id)),
    );
  }
  const others = card.clips
    .filter((clip) => clip.item_id !== choice.approve)
    .map((clip): ClipAnswer => ({ itemId: clip.item_id, kind: 'skipped' }));
  return [...others, verdictAnswer(choice.approve, 'approve', scores(choice.approve))];
}

/** The answer of this page that counts: a refused one does not. */
const standing = (local: AnswerState | null) =>
  local && !(local.state === 'notSent' && !local.retry) ? local.body : null;

export const isSkipped = (local: AnswerState | null) => standing(local)?.kind === 'skipped';

/**
 * The state of a card. It never says a verdict: the queue shows "Answered" only (ADR-0019 section
 * 4, rule 5). A card is skipped only when this page skipped each of its clips; after a new load of
 * the page, a skip is an answer.
 */
export function clipStatus(card: ClipCard, states: readonly (AnswerState | null)[]): CardStatus {
  if (card.clips.every((clip) => clip.state === 'exported')) return 'exported';
  const answered = card.clips.map(
    (clip, at) => standing(states[at]!) !== null || clip.state !== 'not_answered',
  );
  if (!answered.every(Boolean)) return 'open';
  return states.every(isSkipped) ? 'skipped' : 'done';
}

/** The `replaces` that the server knows for each clip. */
export const shownAnswer = (clip: AudioItem): string | null => clip.client_answer_id;

/** The order of two answers on screen, new for each show of a card (section 8, rule 12). */
export function sides(random: () => number) {
  return {
    verdicts: shuffle<Verdict>(['approve', 'not_approve'], random),
    wrongSound: shuffle([false, true], random),
  };
}

/** The fields of an answer body that only an audio answer has. */
export type AudioFields = Pick<
  AnswerBody,
  'verdict' | 'correct_sounds' | 'natural' | 'wrong_sound'
>;
