/**
 * The list of gains of the lesson end (docs/design-standard/components/learning.md, "List of
 * gains", and patterns/motivation.md, "Elements of stage 1"). Each number is a count of events of
 * the event log. No line has a score, a percent, a time or a count of days.
 */
import { compareReplayKeys, parseOccurredAt } from '../events/progress';
import type { UserEvent } from '../events/types';
import { readSrsPayload } from '../srs/payload';

/**
 * The longest time from the `lesson.completed` event to the end screen. The player stamps the
 * event and then decides about the install box, which is one read of the device database. An
 * older `lesson.completed` event is of another run, for example when the events of this run are
 * not saved.
 */
export const RUN_END_WINDOW_MS = 15_000;

interface Timed {
  event: UserEvent;
  time: number;
}

const sortsAfter = (a: Timed, b: Timed) =>
  compareReplayKeys(a.time, a.event.id, b.time, b.event.id) > 0;

const lessonIdOf = ({ payload }: UserEvent) =>
  typeof payload?.lessonId === 'string' ? payload.lessonId : null;

/** The item of `list` that sorts last in replay order and passes `test`. */
function last(list: readonly Timed[], test: (item: Timed) => boolean): Timed | undefined {
  let found: Timed | undefined;
  for (const item of list) if (test(item) && (!found || sortsAfter(item, found))) found = item;
  return found;
}

/**
 * The refs of the items whose first `srs.reviewed` event came in the run of the lesson that ended
 * just before `endedAt` (ms since the epoch). An item with an earlier review, from this device or
 * another, is not in the list.
 *
 * The run is the events of one device from its `lesson.started` event to its `lesson.completed`
 * event. `null` means that the log does not have the `lesson.completed` event of this run. It can
 * come later: the player saves events one at a time.
 */
export function newInReview(events: readonly UserEvent[], endedAt: number): string[] | null {
  const timed = events.flatMap((event): Timed[] => {
    const time = parseOccurredAt(event.occurredAt);
    return event.rejected || Number.isNaN(time) ? [] : [{ event, time }];
  });
  const done = last(
    timed,
    ({ event, time }) =>
      event.type === 'lesson.completed' && time <= endedAt && time >= endedAt - RUN_END_WINDOW_MS,
  );
  if (!done) return null;
  const { deviceId } = done.event;
  // A later start on this device: `done` is the end of an earlier run, and the end of the run on
  // the screen is not in the log yet.
  const startedLater = timed.some(
    (item) =>
      item.event.type === 'lesson.started' &&
      item.event.deviceId === deviceId &&
      item.time <= endedAt &&
      sortsAfter(item, done),
  );
  if (startedLater) return null;
  const lessonId = lessonIdOf(done.event);
  const started = last(
    timed,
    (item) =>
      item.event.type === 'lesson.started' &&
      item.event.deviceId === deviceId &&
      lessonIdOf(item.event) === lessonId &&
      sortsAfter(done, item),
  );
  // A run with no start in the log: the app cannot tell its reviews from earlier ones.
  if (!started) return [];

  const inRun = new Set<string>();
  const earlier = new Set<string>();
  for (const item of timed) {
    if (item.event.type !== 'srs.reviewed' || sortsAfter(item, done)) continue;
    // The check of the scheduler, so that the count has only items that have a card.
    const payload = readSrsPayload(item.event.payload, item.event.v);
    if (!payload) continue;
    const ofRun = item.event.deviceId === deviceId && sortsAfter(item, started);
    (ofRun ? inRun : earlier).add(payload.itemRef);
  }
  return [...inRun].filter((ref) => !earlier.has(ref));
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

/** What `watchNewInReview` reads. The end screen gives the event log of the learner. */
export interface RunEvents {
  events(): Promise<UserEvent[]>;
  /** Calls `listener` after each event that this tab stores. Returns the function that stops it. */
  onAppended(listener: () => void): () => void;
}

/**
 * Reads the refs of `newInReview` for the end screen, and gives them to `report` one time. While
 * the log does not have the end of the run, it reads again after each stored event. A failure
 * gives no refs, so the end screen shows no line. Returns the function that stops it.
 */
export function watchNewInReview(
  open: () => RunEvents,
  endedAt: number,
  report: (refs: string[]) => void,
): () => void {
  let stopListening = () => {};
  let stopped = false;
  let reads = 0;
  const stop = () => {
    stopped = true;
    stopListening();
  };
  const failed = (error: unknown) => console.warn('lesson end: cannot count the gains', error);

  async function read(source: RunEvents) {
    reads += 1;
    const mine = reads;
    const refs = newInReview(await source.events(), endedAt);
    // A later read has newer events, so only the last one reports.
    if (stopped || mine !== reads || refs === null) return;
    stop();
    report(refs);
  }

  try {
    const source = open();
    const check = () => void read(source).catch(failed);
    stopListening = source.onAppended(check);
    check();
  } catch (error) {
    failed(error);
  }
  return stop;
}
