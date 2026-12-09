/**
 * Writes the engine's event intents to the event log (docs/specs/progress.md section 1, rule 7).
 */
import type { NewEvent } from '../events/log';
import type { EventInput } from '../events/types';
import type { EngineEvent } from '../lesson/types';

/** The stored event of one engine intent (docs/specs/spaced-repetition.md section 5). */
export function toEventInput(event: EngineEvent): EventInput {
  if (event.type === 'review') {
    return {
      type: 'srs.reviewed',
      payload: {
        itemRef: event.item,
        quizType: event.quizType,
        promptFacet: event.prompt,
        answerFacet: event.answer,
        grade: event.outcome,
        lessonId: event.lessonId,
      },
    };
  }
  return { type: event.type, payload: { lessonId: event.lessonId } };
}

/**
 * Appends events one at a time, in the order of the intents. An event that fails stays first in
 * the queue, so a later event is never stored before it. `onstatus(false)` tells the player to
 * tell the learner.
 */
export function createRecorder(
  append: (event: NewEvent) => Promise<unknown>,
  onstatus: (saved: boolean) => void,
) {
  const queue: NewEvent[] = [];
  let writing: Promise<void> | null = null;

  async function drain() {
    while (queue.length > 0) {
      try {
        await append(queue[0]!);
      } catch (e) {
        console.warn('lesson player: could not save an event', e);
        onstatus(false);
        return;
      }
      queue.shift();
    }
    onstatus(true);
  }

  function flush(): Promise<void> {
    writing ??= drain().finally(() => (writing = null));
    return writing;
  }

  function record(events: readonly EngineEvent[]): Promise<void> {
    if (events.length === 0) return writing ?? Promise.resolve();
    const occurredAt = new Date();
    queue.push(...events.map((e) => ({ ...toEventInput(e), occurredAt })));
    return flush();
  }

  return { record, retry: flush };
}
