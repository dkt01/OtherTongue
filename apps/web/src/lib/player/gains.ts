/**
 * The list of gains of the lesson end (docs/design-standard/components/learning.md, "List of
 * gains", and patterns/motivation.md, "Elements of stage 1"). Each number is a count of events of
 * the event log. No line of `gainLines` has a score, a percent, a time or a count of days. The
 * goal line and the day line of stage 2 are not in that list: `readEnd` reads their counts with
 * the same events (docs/specs/practice-days.md, section 4), and Gains.svelte shows them.
 */
import { compareReplayKeys, parseOccurredAt } from '../events/progress';
import type { UserEvent } from '../events/types';
import { endPractice, NO_PRACTICE, type EndPractice } from '../practice/end';
import type { PracticeStore, ReadStart } from '../practice/store.svelte';
import { readSrsPayload } from '../srs/payload';
import type { ItemKind, Items } from './items';

interface Timed {
  event: UserEvent;
  time: number;
}

const sortsAfter = (a: Timed, b: Timed) =>
  compareReplayKeys(a.time, a.event.id, b.time, b.event.id) > 0;

/**
 * The refs of the items whose first `srs.reviewed` event came in one run of a lesson. `run` has
 * the IDs of the events that the player saved for this run, and `events` is the event log. An item
 * with an earlier review, from this device or another, is not in the list. A run with no saved
 * `lesson.completed` event gives no refs: the log does not have the whole run.
 */
export function newInReview(events: readonly UserEvent[], run: ReadonlySet<string>): string[] {
  const timed = events.flatMap((event): Timed[] => {
    const time = parseOccurredAt(event.occurredAt);
    return event.rejected || Number.isNaN(time) ? [] : [{ event, time }];
  });
  // A run has one end.
  const done = timed.find(({ event }) => event.type === 'lesson.completed' && run.has(event.id));
  if (!done) return [];

  const inRun = new Set<string>();
  const earlier = new Set<string>();
  for (const item of timed) {
    if (item.event.type !== 'srs.reviewed' || sortsAfter(item, done)) continue;
    // The check of the scheduler, so that the count has only items that have a card.
    const payload = readSrsPayload(item.event.payload, item.event.v);
    if (!payload) continue;
    (run.has(item.event.id) ? inRun : earlier).add(payload.itemRef);
  }
  return [...inRun].filter((ref) => !earlier.has(ref));
}

/** The longest time that the end screen waits for the count. */
export const COUNT_LIMIT_MS = 2000;

export interface EndData {
  /** The refs of `newInReview`. */
  newInReview: string[];
  /** The day counts of the end. */
  practice: EndPractice;
}

const NO_DATA: EndData = { newInReview: [], practice: NO_PRACTICE };

/** The parts of the practice store that the read of an end uses. */
export type EndReader = Pick<PracticeStore, 'begin' | 'finish' | 'view' | 'welcomeBack'>;

/**
 * The day counts of the end of a run, from the events that the player read. The store takes the
 * events of this read, so the player reads the log one time. A log without the end of the run
 * gives no line (docs/specs/practice-days.md, section 4, rule 2).
 */
function dayCounts(
  practice: EndReader,
  start: ReadStart,
  events: readonly UserEvent[],
  completedId: string,
): EndPractice {
  try {
    practice.finish(start, events);
    if (!events.some((event) => event.id === completedId)) return NO_PRACTICE;
    return endPractice(practice.view, practice.welcomeBack(events, completedId));
  } catch (error) {
    console.warn('lesson end: cannot count the days', error);
    return NO_PRACTICE;
  }
}

/**
 * Reads the data of the end screen: the refs of `newInReview` and the day counts. The player
 * calls it before that screen renders, so each line is in its first render. `saved` gives the
 * events of the run after their writes end. The read asks the practice store for the sync state
 * first and reads the events after that (docs/specs/practice-days.md, section 7, rule 4). A
 * failure, or no answer in `COUNT_LIMIT_MS`, gives no refs and no counts, so the end screen
 * shows no line. A read that ends after the limit changes nothing in the store.
 */
export async function readEnd(
  saved: () => Promise<readonly UserEvent[]>,
  readEvents: () => Promise<UserEvent[]>,
  practice: EndReader,
): Promise<EndData> {
  let late = false;
  async function read(): Promise<EndData> {
    const run = await saved();
    const done = run.find((event) => event.type === 'lesson.completed');
    // No read for a run that is not saved: its count is 0, and it has no day line.
    if (!done) return NO_DATA;
    const start = await practice.begin();
    const events = await readEvents();
    if (late) return NO_DATA;
    const refs = newInReview(events, new Set(run.map((event) => event.id)));
    return { newInReview: refs, practice: dayCounts(practice, start, events, done.id) };
  }

  let timer: ReturnType<typeof setTimeout> | undefined;
  const limit = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      late = true;
      reject(new Error('storage: no answer'));
    }, COUNT_LIMIT_MS);
  });
  try {
    return await Promise.race([read(), limit]);
  } catch (error) {
    console.warn('lesson end: cannot count the gains', error);
    return NO_DATA;
  } finally {
    clearTimeout(timer);
  }
}

export interface GainLine {
  id: 'new-in-review';
  /** 1 or more. It shows in bold, before `text`. */
  count: number;
  text: string;
}

/** The kind of an item in review. A ref with no record has none. */
export type ReviewKind = ItemKind | null;

/**
 * The kind of each ref of `newInReview`, from the records of the lesson. The ref alone does not
 * give the kind: the ID of a phrase has no mark of its kind (ADR-0008, "Item ID rule").
 */
export function reviewKinds(refs: readonly string[], items: Pick<Items, 'item'>): ReviewKind[] {
  return refs.map((ref) => {
    try {
      return items.item(ref).kind;
    } catch (error) {
      console.warn('lesson end: no record for an item in review', ref, error);
      return null;
    }
  });
}

/** The kinds that have a noun, for 1 item and for more. An example has none. */
const NOUNS: Partial<Record<ItemKind, [one: string, many: string]>> = {
  word: ['word', 'words'],
  letter: ['letter', 'letters'],
  phrase: ['phrase', 'phrases'],
};

/**
 * The name of the items, for 1 item and for more (docs/design-standard/words.md, "Texts of the
 * review line and the table of words"). A list of one kind has the noun of that kind. Each other
 * list is "items": a list with 2 kinds or more, with an example, or with an item of no kind.
 */
function nameOf(kinds: readonly ReviewKind[]): [one: string, many: string] {
  const first = kinds[0];
  const noun = first && kinds.every((kind) => kind === first) ? NOUNS[first] : undefined;
  return noun ?? ['item', 'items'];
}

/**
 * The lines to show, in their order. A line with a count of 0 is not in the list. `newInReview`
 * has the kind of each item that the run put into review (`reviewKinds`).
 */
export function gainLines({
  newInReview: kinds,
}: {
  newInReview: readonly ReviewKind[];
}): GainLine[] {
  const count = kinds.length;
  const [one, many] = nameOf(kinds);
  const lines: GainLine[] = [
    {
      id: 'new-in-review',
      count,
      text: count === 1 ? `new ${one} is now in review` : `new ${many} are now in review`,
    },
  ];
  return lines.filter((line) => line.count > 0);
}
