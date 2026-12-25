/**
 * The list of gains of the lesson end (docs/design-standard/components/learning.md, "List of
 * gains", and patterns/motivation.md, "Elements of stage 1"). Each number is a count of events of
 * the event log. No line has a score, a percent, a time or a count of days.
 */
import { compareReplayKeys, parseOccurredAt } from '../events/progress';
import type { UserEvent } from '../events/types';
import { readSrsPayload } from '../srs/payload';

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

/**
 * Reads the refs of `newInReview` for the end screen. The player calls it before that screen
 * renders, so the line is in its first render. `saved` gives the events of the run after their
 * writes end. A failure, or no answer in `COUNT_LIMIT_MS`, gives no refs, so the end screen shows
 * no line.
 */
export async function readNewInReview(
  saved: () => Promise<readonly UserEvent[]>,
  readEvents: () => Promise<UserEvent[]>,
): Promise<string[]> {
  async function read() {
    const run = await saved();
    // No read for a run that is not saved: its count is 0.
    if (!run.some((event) => event.type === 'lesson.completed')) return [];
    return newInReview(await readEvents(), new Set(run.map((event) => event.id)));
  }

  let timer: ReturnType<typeof setTimeout> | undefined;
  const limit = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error('storage: no answer')), COUNT_LIMIT_MS);
  });
  try {
    return await Promise.race([read(), limit]);
  } catch (error) {
    console.warn('lesson end: cannot count the gains', error);
    return [];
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

/**
 * The record ID of a letter or a sign (docs/specs/lessons.md, "ID and fold"). The event log has
 * only the ref of an item, and the content validator makes each such ID from this start.
 */
const isLetter = (ref: string) => /^[a-z]+-akshara-/.test(ref);

/**
 * The record ID of an example sentence (ADR-0008, "Item ID rule", rule 4). An example is not a
 * word (docs/specs/lessons.md, "Decodable words").
 */
const isExample = (ref: string) => /^[a-z]+-ex-/.test(ref);

/**
 * The name of the items of `refs`, for 1 item and for more. Only letters are "letters". Only
 * words are "words". A list with an example sentence, or with letters and words, is "items".
 */
function nameOf(refs: readonly string[]): [one: string, many: string] {
  const letters = refs.filter(isLetter).length;
  if (letters === 0) return refs.some(isExample) ? ['item', 'items'] : ['word', 'words'];
  return letters === refs.length ? ['letter', 'letters'] : ['item', 'items'];
}

/**
 * The lines to show, in their order. A line with a count of 0 is not in the list. The refs come
 * from the function `newInReview`.
 */
export function gainLines({ newInReview: refs }: { newInReview: readonly string[] }): GainLine[] {
  const count = refs.length;
  const [one, many] = nameOf(refs);
  const lines: GainLine[] = [
    {
      id: 'new-in-review',
      count,
      text: count === 1 ? `new ${one} is now in review` : `new ${many} are now in review`,
    },
  ];
  return lines.filter((line) => line.count > 0);
}
