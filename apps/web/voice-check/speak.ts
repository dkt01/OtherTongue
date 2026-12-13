// Speaks one text with one Telugu voice and says what the browser reported.
import { END_TIMEOUT_MS, isTeluguVoice, START_TIMEOUT_MS } from '../src/lib/player/voice';

export { END_TIMEOUT_MS, START_TIMEOUT_MS };

export const OUTCOME = {
  spoke: 'spoke',
  stopped: 'stopped',
  noVoice: 'not spoken: no Telugu voice',
  noResponse: 'no response from the browser',
  noEnd: 'started, but did not finish',
  noStart: 'finished, but never started',
} as const;

export interface Speaking {
  done: Promise<string>;
  /** Time from the start event to the end event. Nothing if one of them did not come. */
  durationMs(): number | undefined;
  stop(): void;
}

/**
 * The utterances that are speaking. Chromium can garbage-collect an utterance that no script
 * refers to, and then it never sends the end event. Each one stays here until it finishes.
 */
const speaking = new Set<SpeechSynthesisUtterance>();

/** How many utterances the page holds now. For tests. */
export function heldCount(): number {
  return speaking.size;
}

export function speak(synth: SpeechSynthesis, voice: SpeechSynthesisVoice, text: string): Speaking {
  // The last guard: Telugu text must never go to a voice of another language.
  if (!isTeluguVoice(voice)) throw new Error(`Not a Telugu voice: ${voice.lang}`);

  const utterance = new SpeechSynthesisUtterance(text);
  utterance.voice = voice;
  utterance.lang = voice.lang;

  let startedAt: number | undefined;
  let duration: number | undefined;
  let finished = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let resolve: (outcome: string) => void = () => {};
  const done = new Promise<string>((r) => (resolve = r));
  const finish = (outcome: string) => {
    if (finished) return;
    finished = true;
    speaking.delete(utterance);
    clearTimeout(timer);
    resolve(outcome);
  };
  // Some browsers send no event at all. Without a time limit the page would wait forever.
  const limit = (ms: number, outcome: string) => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      finish(outcome);
      synth.cancel();
    }, ms);
  };

  utterance.onstart = () => {
    if (finished) return;
    startedAt = Date.now();
    limit(END_TIMEOUT_MS, OUTCOME.noEnd);
  };
  utterance.onend = () => {
    if (finished) return;
    if (startedAt === undefined) return finish(OUTCOME.noStart);
    duration = Date.now() - startedAt;
    finish(OUTCOME.spoke);
  };
  utterance.onerror = (event) => finish(`error: ${event.error || 'unknown'}`);

  limit(START_TIMEOUT_MS, OUTCOME.noResponse);
  speaking.add(utterance);
  try {
    synth.speak(utterance);
  } catch (error) {
    finish(`error: ${error instanceof Error ? error.message : String(error)}`);
  }

  return {
    done,
    durationMs: () => duration,
    stop() {
      if (finished) return;
      finish(OUTCOME.stopped);
      synth.cancel();
    },
  };
}
