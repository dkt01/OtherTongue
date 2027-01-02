// The messages of NVDA for one key, with their order, and the check of a word move. Guidepup keeps
// only the text that NVDA speaks. It does not keep the "cancel" message, which NVDA sends when it
// stops its speech. A text that NVDA stops is in the log of Guidepup like a text that the learner
// heard to its end. So `record` reads the two message types from the NVDA client of Guidepup.
import { EventEmitter } from 'node:events';

/** One message of NVDA. */
export interface SpeechEvent {
  /** `speak`: NVDA starts or queues a text. `cancel`: NVDA stops its speech and drops its queue. */
  type: 'speak' | 'cancel';
  /** The text of a `speak` message. Empty for `cancel`. */
  text: string;
  /** The time in ms after the start of `record`. */
  at: number;
}

/**
 * The class of Guidepup that gets the messages of NVDA
 * (`@guidepup/guidepup/lib/windows/NVDA/NVDAClient.js`). It sends each message as an event.
 */
const CLIENT = 'NVDAClient';

/**
 * Runs `action`, and gives each `speak` and `cancel` message that NVDA sent while it ran, in their
 * order. Run one `record` at a time.
 *
 * The NVDA client of Guidepup is a private field, so a test cannot listen to it. `record` replaces
 * `emit` of all event emitters while `action` runs, and keeps only the events of that client.
 *
 * A key of Guidepup gives some `cancel` messages before its speech: Guidepup stops the speech
 * before it sends the key, and NVDA stops the speech when it gets a key.
 */
export async function record(action: () => Promise<unknown>): Promise<SpeechEvent[]> {
  const events: SpeechEvent[] = [];
  const start = performance.now();
  const emit = EventEmitter.prototype.emit;
  EventEmitter.prototype.emit = function (this: EventEmitter, name, ...values: unknown[]) {
    const type = name === 'speak' ? 'speak' : name === 'cancel' ? 'cancel' : null;
    if (type && this.constructor.name === CLIENT) {
      const text = type === 'speak' && typeof values[0] === 'string' ? values[0] : '';
      events.push({ type, text, at: Math.round(performance.now() - start) });
    }
    return emit.call(this, name, ...values);
  };
  try {
    await action();
  } finally {
    EventEmitter.prototype.emit = emit;
  }
  return events;
}

/** A problem in what NVDA said after a move from word to word. */
export type WordMoveProblem = 'not said' | 'double read' | 'cut';

const count = (text: string, part: string) => text.split(part).length - 1;

/**
 * Checks what NVDA said after "Next word" or "Back" on a "New words" step
 * (docs/screen-reader-checklist.md, row L6). `events` are the messages of that key. `place` is the
 * place of the new word, for example "Word 2 of 3". `word` is the new word in the script. It must
 * not be a part of another text of the screen.
 *
 * The result is empty when NVDA said the place one time and the word one time, and did not stop its
 * speech after that. Each problem is in the result one time:
 * - `not said`: the place or the word is not in the speech.
 * - `double read`: the place or the word is in the speech 2 times or more.
 * - `cut`: NVDA stopped its speech after it started the place or the word. The learner then hears
 *   only a part of the text, or none of it. A stop before the first of these texts is not a
 *   problem: the key itself stops the speech.
 */
export function wordMoveProblems(
  events: readonly SpeechEvent[],
  place: string,
  word: string,
): WordMoveProblem[] {
  const spoken = events.filter((event) => event.type === 'speak').map((event) => event.text);
  const times = [place, word].map((part) =>
    spoken.reduce((sum, text) => sum + count(text, part), 0),
  );
  const first = events.findIndex(
    (event) => event.type === 'speak' && (event.text.includes(place) || event.text.includes(word)),
  );
  const cut = first >= 0 && events.slice(first + 1).some((event) => event.type === 'cancel');

  const problems: WordMoveProblem[] = [];
  if (times.some((n) => n === 0)) problems.push('not said');
  if (times.some((n) => n > 1)) problems.push('double read');
  if (cut) problems.push('cut');
  return problems;
}
