/** Plays one pack clip. It needs no network: the service worker answers from the pack cache. */
import type { Playback, PlayResult } from './speech';
import { END_TIMEOUT_MS, START_TIMEOUT_MS } from './voice';

export function playClip(url: string, rate = 1): Playback {
  let finished = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let audio: HTMLAudioElement | undefined;
  let resolve: (result: PlayResult) => void = () => {};
  const done = new Promise<PlayResult>((r) => (resolve = r));
  const finish = (result: PlayResult) => {
    if (finished) return;
    finished = true;
    clearTimeout(timer);
    // Before `resolve`, and after `finished`, so that the `pause` event changes nothing.
    if (result !== 'played') audio?.pause();
    resolve(result);
  };
  const limit = (ms: number, result: PlayResult) => {
    clearTimeout(timer);
    timer = setTimeout(() => finish(result), ms);
  };

  try {
    audio = new Audio(url);
    // A load sets `playbackRate` back to `defaultPlaybackRate`, so both get the rate.
    audio.defaultPlaybackRate = rate;
    audio.playbackRate = rate;
    // "Slow" keeps the pitch of the voice (ADR-0006 D12 rule 6).
    audio.preservesPitch = true;
    audio.onplaying = () => {
      if (!finished) limit(END_TIMEOUT_MS, 'stopped');
    };
    audio.onended = () => finish('played');
    audio.onerror = () => finish('failed');
    // The system can pause the clip, for example when headphones disconnect. A clip that reached
    // its end also sends `pause`, before `ended`.
    audio.onpause = () => {
      if (!audio?.ended) finish('stopped');
    };
    limit(START_TIMEOUT_MS, 'failed');
    // Directly in the press: iOS plays only after a user gesture.
    void audio.play().catch((error: unknown) => {
      if (finished) return;
      console.warn('lesson player: the clip did not play', error);
      finish((error as { name?: string } | null)?.name === 'AbortError' ? 'stopped' : 'failed');
    });
  } catch (error) {
    console.warn('lesson player: the clip did not play', error);
    finish('failed');
  }
  return { done, stop: () => finish('stopped') };
}
