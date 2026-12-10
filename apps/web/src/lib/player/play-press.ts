/**
 * The presses of one play button. A press starts the audio, a second press stops it, and a press
 * after the end plays it again (ADR-0012 section 6, rule 3).
 *
 * The button goes away when the learner leaves the step. Then its audio stops, and a result that
 * comes late is dropped, so that it cannot change a later step.
 */
import type { Playback } from './speech';

export function createPlayPress(
  start: () => Playback,
  on: { played(): void; failed(): void; playing?(playing: boolean): void },
): { press(): void; destroy(): void } {
  let current: Playback | undefined;
  let gone = false;
  return {
    press() {
      if (current) {
        current.stop();
        current = undefined;
        on.playing?.(false);
        return;
      }
      let playback: Playback;
      try {
        playback = start();
      } catch (error) {
        console.warn('lesson player: playback failed', error);
        on.failed();
        return;
      }
      current = playback;
      on.playing?.(true);
      const ended = () => {
        if (current !== playback) return;
        current = undefined;
        on.playing?.(false);
      };
      void playback.done.then(
        (result) => {
          ended();
          if (gone) return;
          // "Listened" means that the audio reached its end (ADR-0010 section 5, rule 12).
          if (result === 'played') on.played();
          else if (result === 'failed') on.failed();
        },
        (error: unknown) => {
          ended();
          console.warn('lesson player: playback failed', error);
          if (!gone) on.failed();
        },
      );
    },
    destroy() {
      gone = true;
      current?.stop();
    },
  };
}
