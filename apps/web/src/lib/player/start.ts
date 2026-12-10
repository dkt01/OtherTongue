/** What a lesson start reads from the device: the lesson, and the events that give its reviews. */
import type { UserEvent } from '../events/types';
import { lessonDueReviews } from '../srs/due';
import type { Sound } from './session';
import { openLessonSource } from './source';
import type { LoadedLesson } from './types';

/**
 * Reads the pack, the events and the clock once. The result gives the lesson with its due reviews
 * for one sound state (docs/specs/spaced-repetition.md section 6). If the events cannot be read,
 * the lesson starts with no due reviews.
 */
export async function prepareLesson(
  lessonId: string,
  readEvents: () => Promise<UserEvent[]>,
): Promise<(sound: Sound) => LoadedLesson> {
  const [source, events] = await Promise.all([
    openLessonSource(lessonId),
    readEvents().catch((e: unknown): UserEvent[] => {
      console.warn('lesson player: no due reviews, cannot read the events', e);
      return [];
    }),
  ]);
  const now = Date.now();
  return (sound) =>
    source((rows, current) =>
      lessonDueReviews(
        events,
        now,
        rows,
        // No pack ships a clip yet (bead OtherTongue-6l7.53), so only the device voice plays.
        { soundSteps: sound.on, canPlay: () => sound.voice },
        current,
      ),
    );
}
